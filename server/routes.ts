import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  extractBearerToken,
  getAdminPermissions,
  hashPassword,
  hasAdminPermission,
  sanitizeAdminUser,
  sanitizeOwnerAccount,
  sanitizeStaffAccount,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from './auth';
import { ALL_PERMISSIONS, appendAuditLog, getStorageStatus, readDb, runTransaction } from './db';
import {
  AdminPermission,
  AdminUser,
  ApplicationStatus,
  BillingCycle,
  BusinessApplication,
  CashRegisterShift,
  MethodTotals,
  OwnerAccount,
  PaymentProvider,
  PaymentStatus,
  PlanRecord,
  StaffAccount,
  StaffRole,
  SubscriptionRecord,
} from './types';

interface AuthedRequest extends Request {
  owner?: OwnerAccount;
  staff?: StaffAccount;
  actorOwnerId?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: StaffRole;
  actorType?: 'owner' | 'staff';
  admin?: AdminUser;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendError(res: Response, err: unknown) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  return res.status(500).json({ error: message });
}

const OWNER_SESSION_COOKIE = 'gp_owner_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return proto === 'https';
}

function isSameOriginMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function setOwnerSessionCookie(req: Request, res: Response, token: string): void {
  const encoded = encodeURIComponent(token);
  if (isHttpsRequest(req)) {
    res.append(
      'Set-Cookie',
      `${OWNER_SESSION_COOKIE}=${encoded}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=86400`
    );
  } else {
    res.append(
      'Set-Cookie',
      `${OWNER_SESSION_COOKIE}=${encoded}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`
    );
  }
}

function clearOwnerSessionCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.append(
      'Set-Cookie',
      `${OWNER_SESSION_COOKIE}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
    );
  } else {
    res.append(
      'Set-Cookie',
      `${OWNER_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
    );
  }
}

function requireOwnerAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const cookieToken = parseCookies(req.headers.cookie)[OWNER_SESSION_COOKIE];
  const usingCookieOnly = !bearerToken && Boolean(cookieToken);

  if (usingCookieOnly && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!isSameOriginMutation(req)) {
      return res.status(403).json({ error: 'Cross-origin cookie mutation rejected.' });
    }
  }

  const token = bearerToken || cookieToken;
  const payload = verifyAuthToken(token);
  if (!payload || payload.kind !== 'owner') {
    return res.status(401).json({ error: 'Owner authentication required.' });
  }
  const db = readDb();
  const owner = db.ownerAccounts.find((o) => o.id === payload.sub);
  if (!owner) {
    return res.status(401).json({ error: 'Owner session is invalid or expired.' });
  }
  req.owner = owner;
  req.actorOwnerId = owner.id;
  req.actorId = owner.id;
  req.actorName = owner.fullName;
  req.actorRole = 'owner';
  req.actorType = 'owner';
  return next();
}

function requireBusinessActorAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const cookieToken = parseCookies(req.headers.cookie)[OWNER_SESSION_COOKIE];
  const usingCookieOnly = !bearerToken && Boolean(cookieToken);

  if (usingCookieOnly && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!isSameOriginMutation(req)) {
      return res.status(403).json({ error: 'Cross-origin cookie mutation rejected.' });
    }
  }

  const token = bearerToken || cookieToken;
  const payload = verifyAuthToken(token);
  if (!payload || (payload.kind !== 'owner' && payload.kind !== 'staff')) {
    return res.status(401).json({ error: 'Business authentication required.' });
  }

  const db = readDb();
  if (payload.kind === 'owner') {
    const owner = db.ownerAccounts.find((o) => o.id === payload.sub);
    if (!owner) {
      return res.status(401).json({ error: 'Owner session is invalid or expired.' });
    }
    req.owner = owner;
    req.actorOwnerId = owner.id;
    req.actorId = owner.id;
    req.actorName = owner.fullName;
    req.actorRole = 'owner';
    req.actorType = 'owner';
    return next();
  }

  const staff = (db.staffAccounts || []).find((s) => s.id === payload.sub);
  if (!staff || staff.status !== 'active') {
    return res.status(401).json({ error: 'Staff session is invalid or account disabled.' });
  }
  const owner = db.ownerAccounts.find((o) => o.id === staff.ownerId);
  if (!owner) {
    return res.status(401).json({ error: 'Associated business owner account not found.' });
  }
  req.owner = owner;
  req.staff = staff;
  req.actorOwnerId = staff.ownerId;
  req.actorId = staff.id;
  req.actorName = staff.name;
  req.actorRole = staff.role;
  req.actorType = 'staff';
  return next();
}

function requireBusinessRoles(allowedRoles: StaffRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role = req.actorRole;
    if (!role) {
      return res.status(401).json({ error: 'Business authentication required.' });
    }
    if (role === 'owner' || role === 'admin' || allowedRoles.includes(role)) {
      return next();
    }
    return res.status(403).json({ error: `Role '${role}' is not permitted to perform this action.` });
  };
}

function requireAdminAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  const payload = verifyAuthToken(token);
  if (!payload || payload.kind !== 'admin') {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }
  const db = readDb();
  const admin = db.adminUsers.find((a) => a.id === payload.sub);
  if (!admin || admin.status !== 'Active') {
    return res.status(401).json({ error: 'Admin session is invalid or account suspended.' });
  }
  req.admin = admin;
  return next();
}

function requirePermission(perm: AdminPermission) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Admin authentication required.' });
    }
    const db = readDb();
    if (!hasAdminPermission(req.admin, db.roles, perm)) {
      return res.status(403).json({ error: `Permission denied: requires ${perm}.` });
    }
    return next();
  };
}

function addDaysIso(days: number, from = Date.now()): string {
  return new Date(from + days * 86400000).toISOString();
}

function computePlanPrice(plan: PlanRecord, cycle: BillingCycle): number {
  return cycle === 'annual' ? Number(plan.annualPrice) : Number(plan.monthlyPrice);
}

export function createApiRouter() {
  const router = express.Router();

  // ============================================================================
  // 1. PUBLIC ENDPOINTS (Health, Plans, Settings, Contact Inquiry)
  // ============================================================================
  router.get('/health', (_req, res) => {
    const status = getStorageStatus();
    res.json({
      ok: true,
      storage: status.mode,
      supabaseConfigured: status.configured,
      schemaReady: status.schemaReady,
      workspaceTableReady: status.workspaceTableReady,
      erpTablesReady: status.erpTablesReady,
      keyRole: status.keyRole,
      diagnostic: status.diagnostic,
    });
  });

  function slugifyStoreName(name: string): string {
    return String(name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  function findActiveBusinessByKey(businesses: ReturnType<typeof readDb>['businesses'], storeKey: string) {
    const clean = decodeURIComponent(String(storeKey || '')).trim().toLowerCase();
    return businesses.find((b) => {
      if (b.status !== 'Active') return false;
      const baseSlug = slugifyStoreName(b.name);
      const idSlug = `${baseSlug}-${b.id.toLowerCase()}`;
      return (
        b.id.toLowerCase() === clean ||
        baseSlug === clean ||
        idSlug === clean
      );
    });
  }

  router.get('/public/bootstrap', (_req, res) => {
    const db = readDb();
    const activePlans = [...db.plans]
      .filter((p) => p.active)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const activeBiz = db.businesses.filter((b) => b.status === 'Active');

    res.json({
      plans: activePlans,
      paymentInstructions: db.settings.payments,
      currencies: db.settings.currencies,
      languages: db.settings.languages,
      localization: db.settings.localization,
      registrationConfig: db.settings.registration,
      platform: {
        brandName: db.settings.platform.brandName,
        supportEmail: db.settings.platform.supportEmail,
        supportPhone: db.settings.platform.supportPhone,
        defaultTimezone: db.settings.platform.defaultTimezone,
      },
      stats: {
        activeBusinesses: activeBiz.length,
        totalBranches: activeBiz.reduce((sum, b) => sum + b.branches.length, 0),
        registeredBusinesses: db.businesses.length,
      },
      activeMerchants: activeBiz.slice(0, 12).map((b) => {
        const ws = (db.workspaces || []).find(
          (w) => w.businessId === b.id || w.ownerId === b.ownerId
        );
        const appState = (ws?.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
        const wsProducts = Array.isArray(appState.products)
          ? (appState.products as Array<Record<string, unknown>>).filter((p) => p.status !== 'inactive')
          : [];
        const wsBiz = (appState.business && typeof appState.business === 'object' ? appState.business : {}) as Record<string, unknown>;
        const app = db.applications.find((a) => a.id === b.applicationId);
        const baseSlug = slugifyStoreName(b.name);
        return {
          id: b.id,
          slug: baseSlug ? `${baseSlug}-${b.id.toLowerCase()}` : b.id,
          name: b.name,
          category: b.category,
          city: b.city,
          country: b.country,
          logo: b.logo || (typeof wsBiz.logo === 'string' ? wsBiz.logo : ''),
          planName: db.subscriptions.find((s) => s.id === b.subscriptionId)?.planName || '',
          tagline:
            (typeof wsBiz.brandTagline === 'string' && wsBiz.brandTagline) ||
            (typeof wsBiz.description === 'string' && wsBiz.description) ||
            app?.businessInfo?.description ||
            '',
          productCount: wsProducts.length,
        };
      }),
    });
  });

  router.get('/public/stores/:storeId', (req, res) => {
    try {
      const db = readDb();
      const biz = findActiveBusinessByKey(db.businesses, req.params.storeId);
      if (!biz) {
        throw new HttpError(404, 'Verified business storefront not found or currently inactive.');
      }
      const app = db.applications.find((a) => a.id === biz.applicationId);
      const sub = db.subscriptions.find((s) => s.id === biz.subscriptionId);
      const ws = (db.workspaces || []).find(
        (w) => w.businessId === biz.id || w.ownerId === biz.ownerId
      );
      const appState = (ws?.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
      const wsBiz = (appState.business && typeof appState.business === 'object' ? appState.business : {}) as Record<string, unknown>;

      const rawCategories = Array.isArray(appState.categories)
        ? (appState.categories as Array<Record<string, unknown>>)
        : [];
      const rawBrands = Array.isArray(appState.brands)
        ? (appState.brands as Array<Record<string, unknown>>).filter((br) => br.status !== 'inactive')
        : [];
      const rawProducts = Array.isArray(appState.products)
        ? (appState.products as Array<Record<string, unknown>>).filter((p) => p.status !== 'inactive')
        : [];
      const rawBranches: Array<Record<string, unknown>> =
        Array.isArray(appState.branches) && appState.branches.length > 0
          ? (appState.branches as Array<Record<string, unknown>>)
          : (biz.branches as unknown as Array<Record<string, unknown>>);
      const rawServices = Array.isArray(appState.services)
        ? (appState.services as Array<Record<string, unknown>>)
        : [];

      const enabledPaymentMethods =
        wsBiz.enabledPaymentMethods && typeof wsBiz.enabledPaymentMethods === 'object'
          ? (wsBiz.enabledPaymentMethods as Record<string, boolean>)
          : { cash: true, zaad: true, edahab: true, bank: true, card: false, credit: false };

      res.json({
        store: {
          id: biz.id,
          slug: `${slugifyStoreName(biz.name)}-${biz.id.toLowerCase()}`,
          name: (typeof wsBiz.name === 'string' && wsBiz.name.trim()) || biz.name,
          legalName: biz.legalName,
          logo: (typeof wsBiz.logo === 'string' && wsBiz.logo) || biz.logo || '',
          category: (typeof wsBiz.category === 'string' && wsBiz.category) || biz.category,
          tagline:
            (typeof wsBiz.brandTagline === 'string' && wsBiz.brandTagline) ||
            `${biz.category} · ${biz.city}`,
          description:
            (typeof wsBiz.description === 'string' && wsBiz.description) ||
            app?.businessInfo?.description ||
            `${biz.name} is a verified merchant operating in ${biz.city}, ${biz.country} on GanacsiPro.`,
          phone: (typeof wsBiz.phone === 'string' && wsBiz.phone) || biz.phone,
          email: (typeof wsBiz.email === 'string' && wsBiz.email) || biz.email,
          website: (typeof wsBiz.website === 'string' && wsBiz.website) || app?.businessInfo?.website || '',
          country: (typeof wsBiz.country === 'string' && wsBiz.country) || biz.country,
          city: (typeof wsBiz.city === 'string' && wsBiz.city) || biz.city,
          address: (typeof wsBiz.address === 'string' && wsBiz.address) || biz.address,
          currency: (typeof wsBiz.currency === 'string' && wsBiz.currency) || biz.currency || 'USD',
          secondaryCurrency:
            (typeof wsBiz.secondaryCurrency === 'string' && wsBiz.secondaryCurrency) || 'SOS',
          planName: sub?.planName || '',
          brandTheme:
            wsBiz.brandTheme && typeof wsBiz.brandTheme === 'object' ? wsBiz.brandTheme : null,
          enabledPaymentMethods,
        },
        branches: rawBranches.map((br) => ({
          id: String(br.id || ''),
          name: String(br.name || ''),
          location: String(br.location || br.address || br.city || ''),
          phone: String(br.phone || ''),
          isMain: Boolean(br.isMain),
        })),
        categories: rawCategories.map((c) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          emoji: String(c.emoji || ''),
          image: typeof c.image === 'string' ? c.image : undefined,
        })),
        brands: rawBrands.map((br) => ({
          id: String(br.id || ''),
          name: String(br.name || ''),
          country: String(br.country || ''),
        })),
        services: rawServices.map((sv) => ({
          id: String(sv.id || ''),
          name: String(sv.name || ''),
          category: String(sv.category || ''),
          price: Number(sv.price || 0),
          duration: Number(sv.duration || 0),
          description: String(sv.description || ''),
        })),
        products: rawProducts.map((p) => ({
          id: String(p.id || ''),
          name: String(p.name || ''),
          slug: typeof p.slug === 'string' ? p.slug : undefined,
          sku: String(p.sku || ''),
          categoryId: String(p.categoryId || ''),
          subCategory: typeof p.subCategory === 'string' ? p.subCategory : undefined,
          brand: String(p.brand || ''),
          description: typeof p.description === 'string' ? p.description : undefined,
          image: typeof p.image === 'string' ? p.image : undefined,
          images: Array.isArray(p.images) ? p.images.filter((x): x is string => typeof x === 'string') : undefined,
          sellingType: p.sellingType === 'retail' || p.sellingType === 'wholesale' ? p.sellingType : 'both',
          productType: p.productType === 'variable' ? 'variable' : 'single',
          price: Number(p.price || 0),
          wholesalePrice: Number(p.wholesalePrice || p.price || 0),
          minWholesaleQty: Number(p.minWholesaleQty || 1),
          wholesaleTiers: Array.isArray(p.wholesaleTiers) ? p.wholesaleTiers : undefined,
          discountType:
            p.discountType === 'fixed' || p.discountType === 'percent' ? p.discountType : 'none',
          discountValue: Number(p.discountValue || 0),
          unit: String(p.unit || 'pc'),
          wholesaleUnit: typeof p.wholesaleUnit === 'string' ? p.wholesaleUnit : undefined,
          unitsPerPack: Number(p.unitsPerPack || 1),
          stock: Number(p.stock || 0),
          trackInventory: p.trackInventory !== false,
          emoji: String(p.emoji || ''),
          warranty: typeof p.warranty === 'string' ? p.warranty : undefined,
          manufacturer: typeof p.manufacturer === 'string' ? p.manufacturer : undefined,
          variants: Array.isArray(p.variants)
            ? (p.variants as Array<Record<string, unknown>>).map((v) => ({
                id: String(v.id || ''),
                name: String(v.name || ''),
                price: Number(v.price || p.price || 0),
                wholesalePrice: Number(v.wholesalePrice || p.wholesalePrice || v.price || 0),
                stock: v.stock !== undefined ? Number(v.stock) : undefined,
                sku: typeof v.sku === 'string' ? v.sku : undefined,
              }))
            : [],
        })),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/public/stores/:storeId/order', async (req, res) => {
    try {
      const { customerName, customerPhone, deliveryAddress, paymentMethod, notes, items } = req.body ?? {};
      if (!customerName || !String(customerName).trim() || !customerPhone || !String(customerPhone).trim()) {
        throw new HttpError(400, 'Customer name and phone number are required.');
      }
      if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, 'At least one item is required to place an order.');
      }

      const result = await runTransaction((db) => {
        const biz = findActiveBusinessByKey(db.businesses, req.params.storeId);
        if (!biz) {
          throw new HttpError(404, 'Verified business storefront not found or inactive.');
        }
        if (!Array.isArray(db.workspaces)) db.workspaces = [];
        const targetId = `ws_${biz.id}`;
        let ws = db.workspaces.find(
          (w) => w.id === targetId || w.businessId === biz.id || w.ownerId === biz.ownerId
        );
        const now = new Date().toISOString();
        if (!ws) {
          ws = { id: targetId, ownerId: biz.ownerId, businessId: biz.id, updatedAt: now, appState: {} };
          db.workspaces.unshift(ws);
        }
        const appState = (ws.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
        const wsProducts = Array.isArray(appState.products)
          ? (appState.products as Array<Record<string, unknown>>)
          : [];
        const wsBranches = Array.isArray(appState.branches)
          ? (appState.branches as Array<Record<string, unknown>>)
          : [];
        const mainBranchId = String(wsBranches[0]?.id || biz.branches[0]?.id || 'br-main');

        let subtotal = 0;
        const lineItems: Array<Record<string, unknown>> = [];

        for (const rawItem of items as Array<Record<string, unknown>>) {
          const prod = wsProducts.find((p) => String(p.id) === String(rawItem.productId));
          if (!prod || prod.status === 'inactive') {
            throw new HttpError(400, 'One or more selected products are no longer available.');
          }
          const qty = Math.max(1, Math.floor(Number(rawItem.qty || 1)));
          const saleMode = rawItem.saleMode === 'wholesale' ? 'wholesale' : 'retail';
          const variants = Array.isArray(prod.variants)
            ? (prod.variants as Array<Record<string, unknown>>)
            : [];
          const variant = rawItem.variantId
            ? variants.find((v) => String(v.id) === String(rawItem.variantId))
            : undefined;

          let unitPrice =
            saleMode === 'wholesale'
              ? Number(variant?.wholesalePrice ?? prod.wholesalePrice ?? prod.price ?? 0)
              : Number(variant?.price ?? prod.price ?? 0);

          if (prod.discountType === 'percent' && Number(prod.discountValue || 0) > 0) {
            unitPrice = Math.max(0, +(unitPrice * (1 - Number(prod.discountValue) / 100)).toFixed(2));
          } else if (prod.discountType === 'fixed' && Number(prod.discountValue || 0) > 0) {
            unitPrice = Math.max(0, +(unitPrice - Number(prod.discountValue)).toFixed(2));
          }

          const unitFactor =
            saleMode === 'wholesale' ? Math.max(1, Number(prod.unitsPerPack || 1)) : 1;
          const unitShort =
            saleMode === 'wholesale'
              ? String(prod.wholesaleUnit || prod.unit || 'ctn')
              : String(prod.unit || 'pc');
          const lineTotal = +(unitPrice * qty).toFixed(2);
          subtotal = +(subtotal + lineTotal).toFixed(2);

          lineItems.push({
            productId: String(prod.id),
            name: variant ? `${String(prod.name)} (${String(variant.name)})` : String(prod.name),
            sku: String(variant?.sku || prod.sku || ''),
            qty,
            saleMode,
            unitShort,
            unitFactor,
            baseQty: qty * unitFactor,
            price: unitPrice,
            discount: 0,
            total: lineTotal,
          });
        }

        const orderNumber = `WEB-${Date.now().toString().slice(-6)}`;
        const allowedMethods = ['cash', 'zaad', 'edahab', 'bank', 'card'];
        const safeMethod = allowedMethods.includes(String(paymentMethod))
          ? String(paymentMethod)
          : 'cash';

        const saleRecord = {
          id: `sale_web_${Date.now()}`,
          number: orderNumber,
          customerId: 'web-customer',
          customerName: String(customerName).trim(),
          customerPhone: String(customerPhone).trim(),
          date: now.slice(0, 10),
          branchId: mainBranchId,
          employee: 'Online Storefront',
          createdBy: 'Storefront Web Checkout',
          saleMode: lineItems.some((l) => l.saleMode === 'wholesale') ? 'mixed' : 'retail',
          items: lineItems,
          grossSubtotal: subtotal,
          itemDiscountTotal: 0,
          subtotal,
          discount: 0,
          tax: 0,
          total: subtotal,
          paid: 0,
          payments: [],
          status: 'unpaid',
          orderStatus: 'pending',
          notes: [
            `Online Order (${safeMethod.toUpperCase()})`,
            deliveryAddress ? `Address: ${String(deliveryAddress).trim()}` : '',
            notes ? `Notes: ${String(notes).trim()}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        };

        const existingSales = Array.isArray(appState.sales)
          ? (appState.sales as Array<Record<string, unknown>>)
          : [];
        appState.sales = [saleRecord, ...existingSales];
        ws.appState = appState;
        ws.updatedAt = now;

        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'owner',
          targetOwnerId: biz.ownerId,
          channel: 'in_app',
          title: `New Storefront Order ${orderNumber}`,
          message: `${String(customerName).trim()} (${String(customerPhone).trim()}) placed an online order for ${biz.currency} ${subtotal.toFixed(2)}.`,
          read: false,
          link: '/business/sales',
          createdBy: 'Online Storefront',
          createdAt: now,
        });

        appendAuditLog(db, {
          actorType: 'system',
          actorId: 'storefront_web',
          actorName: String(customerName).trim(),
          actorRole: 'Customer',
          action: 'STOREFRONT_ORDER_PLACED',
          entityType: 'sale',
          entityId: saleRecord.id,
          summary: `Online storefront order ${orderNumber} (${biz.currency} ${subtotal.toFixed(2)}) placed for ${biz.name}.`,
          metadata: { businessId: biz.id, ownerId: biz.ownerId, total: subtotal },
        });

        return {
          orderNumber,
          total: subtotal,
          currency: biz.currency || 'USD',
          status: 'pending',
          businessName: biz.name,
        };
      });

      res.status(201).json({ ok: true, order: result });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/public/stores/:storeId/orders/:orderNumber', (req, res) => {
    try {
      const db = readDb();
      const biz = findActiveBusinessByKey(db.businesses, req.params.storeId);
      if (!biz) {
        throw new HttpError(404, 'Storefront not found.');
      }
      const ws = (db.workspaces || []).find(
        (w) => w.businessId === biz.id || w.ownerId === biz.ownerId
      );
      const appState = (ws?.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
      const sales = Array.isArray(appState.sales)
        ? (appState.sales as Array<Record<string, unknown>>)
        : [];
      const targetNum = String(req.params.orderNumber || '').trim().toUpperCase();
      const match = sales.find((s) => String(s.number || '').trim().toUpperCase() === targetNum);
      if (!match) {
        throw new HttpError(404, `Order ${targetNum} was not found for ${biz.name}.`);
      }
      res.json({
        order: {
          orderNumber: String(match.number || targetNum),
          date: String(match.date || ''),
          total: Number(match.total || 0),
          currency: biz.currency || 'USD',
          paymentStatus: String(match.status || 'unpaid'),
          orderStatus: String(match.orderStatus || 'pending'),
          itemsCount: Array.isArray(match.items) ? match.items.length : 0,
        },
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/contact', async (req, res) => {
    try {
      const { name, email, phone, businessName, topic, message } = req.body ?? {};
      if (!name || !email || !message) {
        throw new HttpError(400, 'Name, email, and message are required.');
      }
      const created = await runTransaction((db) => {
        const inquiry = {
          id: `CNT-${Date.now()}`,
          name: String(name).trim(),
          email: String(email).trim(),
          phone: String(phone || '').trim(),
          businessName: String(businessName || '').trim(),
          topic: String(topic || 'General Inquiry').trim(),
          message: String(message).trim(),
          createdAt: new Date().toISOString(),
        };
        db.contactInquiries.unshift(inquiry);
        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'admin',
          channel: 'in_app',
          title: `New Contact Inquiry: ${inquiry.topic}`,
          message: `${inquiry.name} (${inquiry.email}) sent a message.`,
          read: false,
          link: '/admin/support',
          createdBy: inquiry.name,
          createdAt: inquiry.createdAt,
        });
        return inquiry;
      });
      res.status(201).json({ ok: true, inquiryId: created.id });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/support/tickets', requireOwnerAuth, async (req: AuthedRequest, res) => {
    try {
      const { subject, category, priority, message } = req.body ?? {};
      if (!subject || !String(subject).trim() || !message || !String(message).trim()) {
        throw new HttpError(400, 'Ticket subject and message are required.');
      }
      const owner = req.owner!;
      const allowedPriorities = ['Low', 'Medium', 'High', 'Urgent'] as const;
      const safePriority = allowedPriorities.includes(priority) ? priority : 'Medium';

      const created = await runTransaction((db) => {
        const ownerBiz = db.businesses.find((b) => b.ownerId === owner.id);
        const ownerApp = db.applications.find((a) => a.ownerId === owner.id);
        const now = new Date().toISOString();
        const ticket = {
          id: `TCK-${Date.now()}`,
          businessId: ownerBiz?.id,
          businessName: ownerBiz?.name || ownerApp?.businessInfo.businessName || owner.fullName,
          requesterName: owner.fullName,
          requesterEmail: owner.email,
          subject: String(subject).trim(),
          category: String(category || 'Technical Support').trim(),
          priority: safePriority,
          status: 'Open' as const,
          replies: [
            {
              id: `rep_${Date.now()}`,
              senderType: 'owner' as const,
              senderName: owner.fullName,
              message: String(message).trim(),
              createdAt: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        db.supportTickets.unshift(ticket);
        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'admin',
          channel: 'in_app',
          title: `New Support Ticket: ${ticket.subject}`,
          message: `${ticket.businessName || owner.fullName} opened ticket ${ticket.id}.`,
          read: false,
          link: '/admin/support',
          createdBy: owner.fullName,
          createdAt: now,
        });
        appendAuditLog(db, {
          actorType: 'owner',
          actorId: owner.id,
          actorName: owner.fullName,
          actorRole: 'Owner',
          action: 'SUPPORT_TICKET_CREATED',
          entityType: 'support',
          entityId: ticket.id,
          summary: `Owner opened support ticket ${ticket.id}: ${ticket.subject}`,
        });
        return ticket;
      });
      res.status(201).json({ ticket: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 2. OWNER AUTH WORKFLOW
  // ============================================================================
  router.post('/auth/register-owner', async (req, res) => {
    try {
      const { fullName, phone, email, password, acceptTerms } = req.body ?? {};
      if (!fullName || !phone || !email || !password) {
        throw new HttpError(400, 'Full name, phone, email, and password are required.');
      }
      if (!acceptTerms) {
        throw new HttpError(400, 'You must accept the Terms and Subscription Terms.');
      }
      if (String(password).length < 8) {
        throw new HttpError(400, 'Password must be at least 8 characters.');
      }
      const normalizedEmail = String(email).trim().toLowerCase();
      const normalizedPhone = String(phone).trim();

      const result = await runTransaction((db) => {
        const duplicateEmail = db.ownerAccounts.find((o) => o.email.toLowerCase() === normalizedEmail);
        if (duplicateEmail) {
          throw new HttpError(409, 'An owner account with this email already exists. Please sign in.');
        }
        const { hash, salt } = hashPassword(String(password));
        const now = new Date().toISOString();
        const owner: OwnerAccount = {
          id: `own_${Date.now()}_${crypto.randomInt(100, 999)}`,
          fullName: String(fullName).trim(),
          phone: normalizedPhone,
          email: normalizedEmail,
          passwordHash: hash,
          passwordSalt: salt,
          phoneVerified: false,
          emailVerified: false,
          termsAcceptedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        db.ownerAccounts.push(owner);
        appendAuditLog(db, {
          actorType: 'owner',
          actorId: owner.id,
          actorName: owner.fullName,
          actorRole: 'Owner',
          action: 'OWNER_ACCOUNT_CREATED',
          entityType: 'auth',
          entityId: owner.id,
          summary: `Owner account registered for ${owner.email}.`,
        });
        return owner;
      });

      const token = signAuthToken({ kind: 'owner', sub: result.id, email: result.email }, 24);
      setOwnerSessionCookie(req, res, token);
      res.status(201).json({
        token,
        owner: sanitizeOwnerAccount(result),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/login', async (req, res) => {
    try {
      const { identifier, password } = req.body ?? {};
      if (!identifier || !password) {
        throw new HttpError(400, 'Email or phone and password are required.');
      }
      const key = String(identifier).trim().toLowerCase();
      const phoneDigits = key.replace(/[\s()-]+/g, '');
      const db = readDb();
      const owner = db.ownerAccounts.find(
        (o) =>
          o.email.toLowerCase() === key ||
          o.phone.toLowerCase() === key ||
          (phoneDigits.length >= 6 && o.phone.replace(/[\s()-]+/g, '').toLowerCase() === phoneDigits)
      );
      if (!owner || !verifyPassword(String(password), owner.passwordHash, owner.passwordSalt)) {
        throw new HttpError(401, 'Invalid email/phone or password.');
      }

      const token = signAuthToken({ kind: 'owner', sub: owner.id, email: owner.email }, 24);
      const apps = db.applications.filter((a) => a.ownerId === owner.id);
      const businesses = db.businesses.filter((b) => b.ownerId === owner.id);
      const subscriptions = db.subscriptions.filter(
        (s) => businesses.some((b) => b.id === s.businessId) || apps.some((a) => a.id === s.applicationId)
      );
      const payments = db.payments.filter(
        (p) => apps.some((a) => a.id === p.applicationId) || businesses.some((b) => b.id === p.businessId)
      );
      const supportTickets = db.supportTickets.filter(
        (t) =>
          businesses.some((b) => b.id === t.businessId) ||
          t.requesterEmail.toLowerCase() === owner.email.toLowerCase()
      );

      setOwnerSessionCookie(req, res, token);
      res.json({
        token,
        owner: sanitizeOwnerAccount(owner),
        applications: apps,
        businesses,
        subscriptions,
        payments,
        supportTickets,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/auth/logout', (req, res) => {
    clearOwnerSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/auth/me', requireOwnerAuth, (req: AuthedRequest, res) => {
    const owner = req.owner!;
    const db = readDb();
    const applications = db.applications.filter((a) => a.ownerId === owner.id);
    const businesses = db.businesses.filter((b) => b.ownerId === owner.id);
    const subscriptions = db.subscriptions.filter(
      (s) => businesses.some((b) => b.id === s.businessId) || applications.some((a) => a.id === s.applicationId)
    );
    const payments = db.payments.filter(
      (p) => applications.some((a) => a.id === p.applicationId) || businesses.some((b) => b.id === p.businessId)
    );
    const supportTickets = db.supportTickets.filter(
      (t) =>
        businesses.some((b) => b.id === t.businessId) ||
        t.requesterEmail.toLowerCase() === owner.email.toLowerCase()
    );
    const notifications = db.notifications.filter(
      (n) => n.targetOwnerId === owner.id || n.audience === 'broadcast'
    );
    const refreshedToken = signAuthToken({ kind: 'owner', sub: owner.id, email: owner.email }, 24);
    res.json({
      token: refreshedToken,
      owner: sanitizeOwnerAccount(owner),
      applications,
      businesses,
      subscriptions,
      payments,
      supportTickets,
      notifications,
    });
  });

  // ============================================================================
  // 2B. BUSINESS <-> MOBILE WORKSPACE SYNC (ERP DATA IN SUPABASE)
  // ============================================================================
  router.get('/workspace', requireBusinessActorAuth, (req: AuthedRequest, res) => {
    const owner = req.owner!;
    const db = readDb();
    const biz = db.businesses.find((b) => b.ownerId === owner.id);
    const ws =
      db.workspaces.find(
        (w) => w.ownerId === owner.id || (biz && w.businessId === biz.id)
      ) || null;
    const status = getStorageStatus();
    res.json({
      workspace: ws,
      storage: status.mode,
      workspaceTableReady: status.workspaceTableReady,
      erpTablesReady: status.erpTablesReady,
    });
  });

  router.put('/workspace', requireBusinessActorAuth, async (req: AuthedRequest, res) => {
    try {
      const owner = req.owner!;
      const body = req.body ?? {};
      const hasAppState =
        body.appState !== undefined &&
        typeof body.appState === 'object' &&
        body.appState !== null &&
        !Array.isArray(body.appState);
      const hasBizData =
        body.bizData !== undefined &&
        typeof body.bizData === 'object' &&
        body.bizData !== null &&
        !Array.isArray(body.bizData);

      if (!hasAppState && !hasBizData) {
        throw new HttpError(400, 'Expected appState or bizData object.');
      }

      const workspace = await runTransaction((db) => {
        if (!Array.isArray(db.workspaces)) {
          db.workspaces = [];
        }
        const biz = db.businesses.find((b) => b.ownerId === owner.id);
        const targetId = biz ? `ws_${biz.id}` : `ws_${owner.id}`;
        const existingIdx = db.workspaces.findIndex(
          (w) => w.id === targetId || w.ownerId === owner.id
        );
        const now = new Date().toISOString();

        if (existingIdx >= 0) {
          const prev = db.workspaces[existingIdx];
          const updated = {
            ...prev,
            id: targetId,
            ownerId: owner.id,
            businessId: biz?.id ?? prev.businessId,
            updatedAt: now,
            appState: hasAppState ? (body.appState as Record<string, unknown>) : prev.appState,
            bizData: hasBizData ? (body.bizData as Record<string, unknown>) : prev.bizData,
          };
          db.workspaces[existingIdx] = updated;
          return updated;
        }

        const created = {
          id: targetId,
          ownerId: owner.id,
          businessId: biz?.id,
          updatedAt: now,
          appState: hasAppState ? (body.appState as Record<string, unknown>) : undefined,
          bizData: hasBizData ? (body.bizData as Record<string, unknown>) : undefined,
        };
        db.workspaces.unshift(created);
        return created;
      });

      const status = getStorageStatus();
      res.json({
        workspace,
        storage: status.mode,
        workspaceTableReady: status.workspaceTableReady,
        erpTablesReady: status.erpTablesReady,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 2C. STAFF RBAC AUTH, PER-TRANSACTION ERP APIS, Z-REPORTS & GEMINI AI
  // ============================================================================
  router.post('/staff/login', async (req, res) => {
    try {
      const { identifier, password } = req.body ?? {};
      if (!identifier || !password) {
        throw new HttpError(400, 'Email or phone and password are required.');
      }
      const key = String(identifier).trim().toLowerCase();
      const phoneDigits = key.replace(/[\s()-]+/g, '');

      const loginRes = await runTransaction((db) => {
        const list = Array.isArray(db.staffAccounts) ? db.staffAccounts : [];
        const staff = list.find(
          (s) =>
            (s.email && s.email.toLowerCase() === key) ||
            (s.phone && s.phone.toLowerCase() === key) ||
            (phoneDigits.length >= 6 && s.phone && s.phone.replace(/[\s()-]+/g, '').toLowerCase() === phoneDigits)
        );
        if (!staff || !verifyPassword(String(password), staff.passwordHash, staff.passwordSalt)) {
          throw new HttpError(401, 'Invalid staff email/phone or password.');
        }
        if (staff.status !== 'active') {
          throw new HttpError(403, 'This staff account has been disabled.');
        }
        const owner = db.ownerAccounts.find((o) => o.id === staff.ownerId);
        if (!owner) {
          throw new HttpError(404, 'Parent business owner account not found.');
        }
        staff.lastLoginAt = new Date().toISOString();
        staff.updatedAt = staff.lastLoginAt;
        appendAuditLog(db, {
          actorType: 'staff',
          actorId: staff.id,
          actorName: staff.name,
          actorRole: staff.role,
          action: 'STAFF_LOGIN',
          entityType: 'auth',
          entityId: staff.id,
          summary: `Staff ${staff.name} (${staff.role}) signed in.`,
          metadata: { ownerId: staff.ownerId, role: staff.role },
        });
        const businesses = db.businesses.filter((b) => b.ownerId === owner.id);
        const applications = db.applications.filter((a) => a.ownerId === owner.id);
        const subscriptions = db.subscriptions.filter(
          (s) => businesses.some((b) => b.id === s.businessId) || applications.some((a) => a.id === s.applicationId)
        );
        return { staff, owner, businesses, applications, subscriptions };
      });

      const token = signAuthToken(
        {
          kind: 'staff',
          sub: loginRes.staff.id,
          ownerId: loginRes.staff.ownerId,
          email: loginRes.staff.email || loginRes.staff.phone,
          roleName: loginRes.staff.role,
        },
        24
      );
      setOwnerSessionCookie(req, res, token);
      res.json({
        token,
        staff: sanitizeStaffAccount(loginRes.staff),
        owner: sanitizeOwnerAccount(loginRes.owner),
        businesses: loginRes.businesses,
        applications: loginRes.applications,
        subscriptions: loginRes.subscriptions,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/staff/me', requireBusinessActorAuth, (req: AuthedRequest, res) => {
    const db = readDb();
    const owner = req.owner!;
    const businesses = db.businesses.filter((b) => b.ownerId === owner.id);
    const applications = db.applications.filter((a) => a.ownerId === owner.id);
    const subscriptions = db.subscriptions.filter(
      (s) => businesses.some((b) => b.id === s.businessId) || applications.some((a) => a.id === s.applicationId)
    );
    const token = signAuthToken(
      req.staff
        ? {
            kind: 'staff',
            sub: req.staff.id,
            ownerId: req.staff.ownerId,
            email: req.staff.email || req.staff.phone,
            roleName: req.staff.role,
          }
        : { kind: 'owner', sub: owner.id, email: owner.email },
      24
    );
    res.json({
      token,
      actorType: req.actorType,
      role: req.actorRole,
      staff: req.staff ? sanitizeStaffAccount(req.staff) : null,
      owner: sanitizeOwnerAccount(owner),
      businesses,
      applications,
      subscriptions,
    });
  });

  router.get(
    '/staff/members',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'accountant']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const ownerId = req.actorOwnerId!;
      const members = (db.staffAccounts || [])
        .filter((s) => s.ownerId === ownerId)
        .map(sanitizeStaffAccount);
      res.json({ members });
    }
  );

  router.post(
    '/staff/members',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const { id, name, email, phone, password, role, branchId, status } = req.body ?? {};
        const cleanName = String(name || '').trim();
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPhone = String(phone || '').trim();
        const allowedRoles: StaffRole[] = ['owner', 'admin', 'manager', 'cashier', 'accountant', 'inventory', 'sales'];
        const cleanRole: StaffRole = allowedRoles.includes(role) ? role : 'cashier';

        if (!cleanName) throw new HttpError(400, 'Staff full name is required.');
        if (!cleanEmail && !cleanPhone) throw new HttpError(400, 'Email or phone is required.');

        const saved = await runTransaction((db) => {
          if (!Array.isArray(db.staffAccounts)) db.staffAccounts = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const now = new Date().toISOString();

          const existing = id
            ? db.staffAccounts.find((s) => s.id === id && s.ownerId === ownerId)
            : db.staffAccounts.find(
                (s) =>
                  s.ownerId === ownerId &&
                  ((cleanEmail && s.email.toLowerCase() === cleanEmail) ||
                    (cleanPhone && s.phone && s.phone.toLowerCase() === cleanPhone.toLowerCase()))
              );

          const conflict = db.staffAccounts.find(
            (s) =>
              s.ownerId === ownerId &&
              s.id !== existing?.id &&
              ((cleanEmail && s.email.toLowerCase() === cleanEmail) ||
                (cleanPhone && s.phone && s.phone.toLowerCase() === cleanPhone.toLowerCase()))
          );
          if (conflict) {
            throw new HttpError(409, 'Another staff member already uses this email or phone.');
          }

          if (existing) {
            existing.name = cleanName;
            existing.email = cleanEmail;
            existing.phone = cleanPhone;
            existing.role = cleanRole;
            existing.branchId = branchId ? String(branchId) : existing.branchId;
            existing.status = status === 'inactive' ? 'inactive' : 'active';
            existing.updatedAt = now;
            if (password && String(password).length >= 4) {
              const { hash, salt } = hashPassword(String(password));
              existing.passwordHash = hash;
              existing.passwordSalt = salt;
            }
            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'STAFF_UPDATED',
              entityType: 'staff',
              entityId: existing.id,
              summary: `Updated staff account ${existing.name} (${existing.role}, ${existing.status}).`,
              metadata: { ownerId },
            });
            return sanitizeStaffAccount(existing);
          }

          if (!password || String(password).length < 4) {
            throw new HttpError(400, 'Staff password must be at least 4 characters.');
          }
          const { hash, salt } = hashPassword(String(password));
          const created: StaffAccount = {
            id: id ? String(id) : `stf_${Date.now()}_${crypto.randomInt(100, 999)}`,
            ownerId,
            businessId: biz?.id,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            role: cleanRole,
            branchId: branchId ? String(branchId) : undefined,
            status: status === 'inactive' ? 'inactive' : 'active',
            passwordHash: hash,
            passwordSalt: salt,
            createdAt: now,
            updatedAt: now,
          };
          db.staffAccounts.unshift(created);
          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'STAFF_CREATED',
            entityType: 'staff',
            entityId: created.id,
            summary: `Created staff login for ${created.name} with role ${created.role}.`,
            metadata: { ownerId },
          });
          return sanitizeStaffAccount(created);
        });

        res.status(201).json({ member: saved });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.delete(
    '/staff/members/:id',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        if (req.staff && req.staff.id === req.params.id) {
          throw new HttpError(400, 'Cannot delete your own active staff session.');
        }
        await runTransaction((db) => {
          const idx = (db.staffAccounts || []).findIndex(
            (s) => s.id === req.params.id && s.ownerId === ownerId
          );
          if (idx < 0) throw new HttpError(404, 'Staff member not found.');
          const [removed] = db.staffAccounts.splice(idx, 1);
          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'STAFF_DELETED',
            entityType: 'staff',
            entityId: removed.id,
            summary: `Removed staff access for ${removed.name}.`,
            metadata: { ownerId },
          });
        });
        res.json({ ok: true });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // Per-transaction ERP endpoints (incremental mutations + Supabase sync + Audit Log)
  router.post(
    '/erp/sales',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'cashier', 'sales']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const sale = req.body?.sale;
        if (!sale || typeof sale !== 'object' || !sale.id || !sale.number) {
          throw new HttpError(400, 'Valid sale payload is required.');
        }
        const saved = await runTransaction((db) => {
          if (!Array.isArray(db.workspaces)) db.workspaces = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          let ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          if (!ws) {
            ws = { id: targetId, ownerId, businessId: biz?.id, updatedAt: now, appState: {} };
            db.workspaces.unshift(ws);
          }
          const appState = (ws.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
          const existingSales = Array.isArray(appState.sales) ? (appState.sales as Array<Record<string, unknown>>) : [];
          const alreadyExists = existingSales.some((s) => s.id === sale.id || s.number === sale.number);
          if (!alreadyExists) {
            appState.sales = [sale, ...existingSales];
            const shouldAffectStock = sale.orderStatus !== 'draft' && sale.orderStatus !== 'cancelled';
            const allowNegStock = Boolean(
              (appState.business as Record<string, unknown> | undefined)?.allowNegativeStock
            );
            if (shouldAffectStock && Array.isArray(appState.products) && Array.isArray(sale.items)) {
              appState.products = (appState.products as Array<Record<string, unknown>>).map((p) => {
                if (p.trackInventory === false) return p;
                const usedBaseQty = (sale.items as Array<Record<string, unknown>>)
                  .filter((it) => it.productId === p.id)
                  .reduce((sum, it) => sum + Number(it.baseQty ?? Number(it.qty || 0) * Number(it.unitFactor || 1)), 0);
                if (usedBaseQty <= 0) return p;
                const rawNext = +(Number(p.stock || 0) - usedBaseQty).toFixed(4);
                return { ...p, stock: allowNegStock ? rawNext : Math.max(0, rawNext) };
              });
            }
            if (sale.orderStatus !== 'cancelled' && Array.isArray(appState.accounts) && Array.isArray(sale.payments)) {
              appState.accounts = (appState.accounts as Array<Record<string, unknown>>).map((acc) => {
                const added = (sale.payments as Array<Record<string, unknown>>)
                  .filter((pm) => pm.accountId === acc.id && pm.method !== 'credit')
                  .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
                return added > 0
                  ? { ...acc, openingBalance: Number(acc.openingBalance || 0) + added }
                  : acc;
              });
            }
            if (
              sale.orderStatus !== 'cancelled' &&
              sale.orderStatus !== 'draft' &&
              Number(sale.total || 0) - Number(sale.paid || 0) > 0.01 &&
              Array.isArray(appState.debts)
            ) {
              const debts = appState.debts as Array<Record<string, unknown>>;
              if (!debts.some((d) => d.reference === sale.number && d.type === 'receivable')) {
                debts.unshift({
                  id: `debt_${Date.now()}`,
                  type: 'receivable',
                  partyId: sale.customerId || 'walk-in',
                  partyName: sale.customerName || 'Walk-in customer',
                  reference: sale.number,
                  original: Number(sale.total || 0),
                  paid: Number(sale.paid || 0),
                  dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                  branchId: sale.branchId || 'br-main',
                  notes: sale.notes || 'Auto-created from sale balance',
                  payments: [],
                });
              }
            }
          }
          ws.appState = appState;
          ws.updatedAt = now;

          if (!alreadyExists) {
            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'SALE_RECORDED',
              entityType: 'sale',
              entityId: String(sale.id),
              summary: `${req.actorName} recorded sale ${sale.number} ($${Number(sale.total || 0).toFixed(2)}) for ${sale.customerName || 'Walk-in'}.`,
              metadata: { ownerId, saleNumber: String(sale.number), total: Number(sale.total || 0) },
            });
          }
          return { sale, deduplicated: alreadyExists, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/purchases',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'inventory']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const purchase = req.body?.purchase;
        if (!purchase || typeof purchase !== 'object' || Array.isArray(purchase) || !purchase.id || !purchase.number) {
          throw new HttpError(400, 'Valid purchase payload is required.');
        }
        const totalNum = Number(purchase.total ?? 0);
        const paidNum = Number(purchase.paid ?? 0);
        if (!Number.isFinite(totalNum) || !Number.isFinite(paidNum) || totalNum < 0 || paidNum < 0) {
          throw new HttpError(400, 'Purchase total and paid amounts must be non-negative finite numbers.');
        }
        const saved = await runTransaction((db) => {
          if (!Array.isArray(db.workspaces)) db.workspaces = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          let ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          if (!ws) {
            ws = { id: targetId, ownerId, businessId: biz?.id, updatedAt: now, appState: {} };
            db.workspaces.unshift(ws);
          }
          const appState = (ws.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
          const existingPurchases = Array.isArray(appState.purchases)
            ? (appState.purchases as Array<Record<string, unknown>>)
            : [];
          const alreadyExists = existingPurchases.some((p) => p.id === purchase.id || p.number === purchase.number);
          if (!alreadyExists) {
            appState.purchases = [purchase, ...existingPurchases];
            // Never increase inventory on PO creation/approval — only when stock_posted and inspection passed
            const poStatus = String(purchase.poStatus || '');
            const recStatus = String(purchase.receivingStatus || '');
            const inspStatus = String(purchase.inspectionStatus || '');
            const shouldPostStock =
              poStatus !== 'draft' &&
              poStatus !== 'cancelled' &&
              recStatus === 'stock_posted' &&
              inspStatus !== 'failed';

            if (shouldPostStock && Array.isArray(appState.products) && Array.isArray(purchase.items)) {
              appState.products = (appState.products as Array<Record<string, unknown>>).map((p) => {
                const addBase = (purchase.items as Array<Record<string, unknown>>)
                  .filter((it) => it.productId === p.id)
                  .reduce((sum, it) => {
                    const factor = Math.max(0.0001, Number(it.conversionFactor ?? it.unitFactor ?? 1));
                    const rec = Number(it.receivedQty ?? it.qty ?? 0);
                    const dmg = Number(it.damagedQty ?? 0);
                    const bonus = Number(it.bonusQty ?? 0);
                    return sum + Math.max(0, (Math.max(0, rec - dmg) + bonus) * factor);
                  }, 0);
                return addBase > 0 ? { ...p, stock: +(Number(p.stock || 0) + addBase).toFixed(4) } : p;
              });
            }
          }
          ws.appState = appState;
          ws.updatedAt = now;

          if (!alreadyExists) {
            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'PURCHASE_RECORDED',
              entityType: 'purchase',
              entityId: String(purchase.id),
              summary: `${req.actorName} recorded purchase ${purchase.number} ($${totalNum.toFixed(2)}) from ${purchase.supplierName || 'Supplier'}.`,
              metadata: { ownerId, poNumber: String(purchase.number), total: totalNum },
            });
          }
          return { purchase, deduplicated: alreadyExists, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/purchases/receive',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'inventory']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const { purchaseId, grn, postStockToInventory } = req.body ?? {};
        if (!purchaseId || !grn || typeof grn !== 'object' || Array.isArray(grn) || !grn.id) {
          throw new HttpError(400, 'Valid purchaseId and Goods Received Note (GRN) payload are required.');
        }
        const saved = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          const ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          if (!ws) {
            return { ok: true, deduplicated: false, updatedAt: now };
          }
          const appState = (ws.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
          const grns = Array.isArray(appState.goodsReceivedNotes)
            ? (appState.goodsReceivedNotes as Array<Record<string, unknown>>)
            : [];
          const deduplicated = grns.some((g) => g.id === grn.id);
          if (!deduplicated) {
            appState.goodsReceivedNotes = [grn, ...grns];
            const grnItems = Array.isArray(grn.items) ? (grn.items as Array<Record<string, unknown>>) : [];
            const canPost = postStockToInventory !== false && String(grn.inspectionStatus || '') !== 'failed';

            if (canPost && Array.isArray(appState.products)) {
              appState.products = (appState.products as Array<Record<string, unknown>>).map((prod) => {
                const addBase = grnItems
                  .filter((it) => it.productId === prod.id)
                  .reduce((sum, it) => sum + Math.max(0, Number(it.postedBaseQty ?? 0)), 0);
                return addBase > 0 ? { ...prod, stock: +(Number(prod.stock || 0) + addBase).toFixed(4) } : prod;
              });
            }

            if (Array.isArray(appState.purchases)) {
              appState.purchases = (appState.purchases as Array<Record<string, unknown>>).map((po) => {
                if (po.id !== purchaseId) return po;
                const poItems = Array.isArray(po.items) ? (po.items as Array<Record<string, unknown>>) : [];
                const updatedItems = poItems.map((it) => {
                  const matched = grnItems.find((g) => g.productId === it.productId);
                  if (!matched) return it;
                  const factor = Math.max(0.0001, Number(it.conversionFactor ?? it.unitFactor ?? 1));
                  const orderedQty = Number(it.orderedQty ?? it.qty ?? 0);
                  const nextRec = Math.min(orderedQty, Number(it.receivedQty ?? 0) + Number(matched.receivedQty ?? 0));
                  const nextRem = Math.max(0, +(orderedQty - nextRec).toFixed(4));
                  return {
                    ...it,
                    receivedQty: nextRec,
                    remainingQty: nextRem,
                    bonusQty: Number(it.bonusQty ?? 0) + Number(matched.bonusQty ?? 0),
                    damagedQty: Number(it.damagedQty ?? 0) + Number(matched.damagedQty ?? 0),
                    shortageQty: nextRem,
                    receivedBaseQty: +(nextRec * factor).toFixed(4),
                  };
                });
                const allRec = updatedItems.every((it) => Number(it.remainingQty ?? 0) <= 0.0001);
                return {
                  ...po,
                  items: updatedItems,
                  receivingStatus: grn.receivingStatus || (canPost ? (allRec ? 'stock_posted' : 'partially_received') : 'inspected'),
                  poStatus: allRec ? 'fully_received' : 'partially_received',
                  stockPosted: Boolean(po.stockPosted) || canPost,
                  receivedBy: grn.receivedBy || po.receivedBy,
                  receivedDate: grn.receivedDate || po.receivedDate,
                };
              });
            }

            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'PURCHASE_STOCK_RECEIVED',
              entityType: 'goods_received',
              entityId: String(grn.id),
              summary: `${req.actorName} recorded GRN ${grn.grnNumber || grn.id} for PO ${grn.poNumber || purchaseId}.`,
              metadata: { ownerId, purchaseId: String(purchaseId), stockPosted: canPost },
            });
          }
          ws.appState = appState;
          ws.updatedAt = now;
          return { ok: true, deduplicated, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/purchases/payment',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'accountant']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const { purchaseId, payment } = req.body ?? {};
        const amt = Number(payment?.amount ?? 0);
        if (!purchaseId || !payment || typeof payment !== 'object' || !Number.isFinite(amt) || amt <= 0) {
          throw new HttpError(400, 'Valid purchaseId and positive payment amount are required.');
        }
        const saved = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          const ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          let deduplicated = false;
          if (ws?.appState && Array.isArray(ws.appState.purchases)) {
            const payId = String(payment.id || `popay_${Date.now()}`);
            ws.appState.purchases = (ws.appState.purchases as Array<Record<string, unknown>>).map((po) => {
              if (po.id !== purchaseId) return po;
              const existingPayments = Array.isArray(po.payments) ? (po.payments as Array<Record<string, unknown>>) : [];
              if (existingPayments.some((pm) => pm.id === payId)) {
                deduplicated = true;
                return po;
              }
              const total = Number(po.total || 0);
              const nextPaid = Math.min(total, +(Number(po.paid || 0) + amt).toFixed(2));
              const payStatus = nextPaid >= total - 0.01 ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
              return {
                ...po,
                paid: nextPaid,
                paymentStatus: payStatus,
                paymentMethod: payment.method || po.paymentMethod,
                payments: [...existingPayments, { ...payment, id: payId, amount: amt }],
              };
            });
            ws.updatedAt = now;
          }
          if (!deduplicated) {
            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'SUPPLIER_PAYMENT_RECORDED',
              entityType: 'purchase',
              entityId: String(purchaseId),
              summary: `${req.actorName} recorded supplier payment of $${amt.toFixed(2)} via ${String(payment.method || 'cash')}.`,
              metadata: { ownerId, purchaseId: String(purchaseId), amount: amt },
            });
          }
          return { ok: true, deduplicated, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/purchases/return',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'inventory', 'accountant']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const purchaseReturn = req.body?.purchaseReturn;
        if (!purchaseReturn || typeof purchaseReturn !== 'object' || !purchaseReturn.id || !purchaseReturn.number) {
          throw new HttpError(400, 'Valid purchaseReturn payload is required.');
        }
        const qtyNum = Number(purchaseReturn.qty ?? 0);
        const amtNum = Number(purchaseReturn.amount ?? 0);
        if (!Number.isFinite(qtyNum) || !Number.isFinite(amtNum) || qtyNum <= 0 || amtNum < 0) {
          throw new HttpError(400, 'Purchase return quantity must be positive and amount non-negative.');
        }
        const saved = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          const ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          let deduplicated = false;
          if (ws?.appState && typeof ws.appState === 'object') {
            const appState = ws.appState as Record<string, unknown>;
            const ledger = Array.isArray(appState.supplierLedger)
              ? (appState.supplierLedger as Array<Record<string, unknown>>)
              : [];
            deduplicated = ledger.some(
              (l) => l.type === 'purchase_return' && l.reference === purchaseReturn.number
            );
            if (!deduplicated && Array.isArray(appState.products)) {
              const baseQty = Number(purchaseReturn.baseQty ?? qtyNum * Number(purchaseReturn.unitFactor ?? 1));
              const allowNeg = Boolean((appState.business as Record<string, unknown> | undefined)?.allowNegativeStock);
              appState.products = (appState.products as Array<Record<string, unknown>>).map((prod) => {
                const match =
                  (purchaseReturn.productId && prod.id === purchaseReturn.productId) ||
                  String(prod.name || '').toLowerCase() === String(purchaseReturn.product || '').toLowerCase();
                if (!match) return prod;
                const nextStock = +(Number(prod.stock || 0) - baseQty).toFixed(4);
                return { ...prod, stock: allowNeg ? nextStock : Math.max(0, nextStock) };
              });
              ws.updatedAt = now;
            }
          }
          if (!deduplicated) {
            appendAuditLog(db, {
              actorType: req.actorType || 'owner',
              actorId: req.actorId!,
              actorName: req.actorName!,
              actorRole: req.actorRole!,
              action: 'PURCHASE_RETURN_RECORDED',
              entityType: 'purchase_return',
              entityId: String(purchaseReturn.id),
              summary: `${req.actorName} completed purchase return ${purchaseReturn.number} ($${amtNum.toFixed(2)}) for ${purchaseReturn.supplier || 'Supplier'}.`,
              metadata: { ownerId, returnNumber: String(purchaseReturn.number), amount: amtNum },
            });
          }
          return { ok: true, deduplicated, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/debts/payment',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'accountant', 'sales', 'cashier']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const { debtId, amount, accountId, method, date, note, paymentId } = req.body ?? {};
        const numAmt = Number(amount);
        if (!debtId || !Number.isFinite(numAmt) || numAmt <= 0) {
          throw new HttpError(400, 'Valid debtId and positive payment amount are required.');
        }
        const saved = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          const ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          if (ws?.appState && Array.isArray(ws.appState.debts)) {
            const debts = ws.appState.debts as Array<Record<string, unknown>>;
            const target = debts.find((d) => d.id === debtId);
            if (target) {
              const payments = Array.isArray(target.payments) ? (target.payments as Array<Record<string, unknown>>) : [];
              const dedupKey = paymentId ? String(paymentId) : '';
              if (!dedupKey || !payments.some((pm) => pm.id === dedupKey)) {
                target.paid = Math.min(Number(target.original || 0), Number(target.paid || 0) + numAmt);
                payments.push({
                  id: dedupKey || `dp_${Date.now()}`,
                  date: String(date || now.slice(0, 10)),
                  amount: numAmt,
                  method: String(method || 'cash'),
                  accountId: String(accountId || 'acc-cash'),
                  note: note ? String(note) : undefined,
                });
                target.payments = payments;
              }
            }
            ws.updatedAt = now;
          }
          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'DEBT_PAYMENT_RECORDED',
            entityType: 'debt',
            entityId: String(debtId),
            summary: `${req.actorName} recorded debt payment of $${numAmt.toFixed(2)} (${String(method || 'cash')}).`,
            metadata: { ownerId, amount: numAmt },
          });
          return { ok: true, updatedAt: now };
        });
        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/products',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'inventory']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const body = req.body ?? {};
        const product = body.product;
        const openingMovement = body.openingMovement;
        const initialBatch = body.initialBatch;

        if (!product || typeof product !== 'object' || Array.isArray(product)) {
          throw new HttpError(400, 'Valid product payload is required.');
        }
        const prodId = String(product.id || '').trim();
        const prodName = String(product.name || '').trim();
        const prodSku = String(product.sku || '').trim();
        const prodBarcode = String(product.barcode || '').trim();
        if (!prodId || !prodName || !prodSku) {
          throw new HttpError(400, 'Product id, name, and SKU are required.');
        }

        const numericChecks = [
          Number(product.price ?? 0),
          Number(product.purchasePrice ?? 0),
          Number(product.wholesalePrice ?? 0),
          Number(product.stock ?? 0),
        ];
        if (numericChecks.some((v) => !Number.isFinite(v))) {
          throw new HttpError(400, 'Product prices and stock must be finite numbers.');
        }

        const saved = await runTransaction((db) => {
          if (!Array.isArray(db.workspaces)) db.workspaces = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const targetId = biz ? `ws_${biz.id}` : `ws_${ownerId}`;
          let ws = db.workspaces.find((w) => w.id === targetId || w.ownerId === ownerId);
          const now = new Date().toISOString();
          if (!ws) {
            ws = { id: targetId, ownerId, businessId: biz?.id, updatedAt: now, appState: {} };
            db.workspaces.unshift(ws);
          }

          const appState = (ws.appState && typeof ws.appState === 'object' ? ws.appState : {}) as Record<string, unknown>;
          const existingProducts = Array.isArray(appState.products)
            ? (appState.products as Array<Record<string, unknown>>)
            : [];

          const dupSku = existingProducts.some(
            (p) => String(p.id || '') !== prodId && String(p.sku || '').trim().toLowerCase() === prodSku.toLowerCase()
          );
          if (dupSku) {
            throw new HttpError(409, `SKU "${prodSku}" already exists. Use a unique SKU.`);
          }
          if (prodBarcode) {
            const dupBarcode = existingProducts.some(
              (p) =>
                String(p.id || '') !== prodId &&
                String(p.barcode || '').trim().toLowerCase() === prodBarcode.toLowerCase()
            );
            if (dupBarcode) {
              throw new HttpError(409, `Barcode "${prodBarcode}" is already assigned to another product.`);
            }
          }

          const exists = existingProducts.some((p) => String(p.id || '') === prodId);
          appState.products = exists
            ? existingProducts.map((p) => (String(p.id || '') === prodId ? (product as Record<string, unknown>) : p))
            : [product as Record<string, unknown>, ...existingProducts];

          if (
            openingMovement &&
            typeof openingMovement === 'object' &&
            !Array.isArray(openingMovement) &&
            String((openingMovement as Record<string, unknown>).productId || '') === prodId &&
            String((openingMovement as Record<string, unknown>).id || '').trim()
          ) {
            const mvId = String((openingMovement as Record<string, unknown>).id);
            const existingMovements = Array.isArray(appState.stockMovements)
              ? (appState.stockMovements as Array<Record<string, unknown>>)
              : [];
            if (!existingMovements.some((m) => String(m.id || '') === mvId)) {
              appState.stockMovements = [openingMovement as Record<string, unknown>, ...existingMovements];
            }
          }

          if (
            initialBatch &&
            typeof initialBatch === 'object' &&
            !Array.isArray(initialBatch) &&
            String((initialBatch as Record<string, unknown>).productId || '') === prodId &&
            String((initialBatch as Record<string, unknown>).id || '').trim()
          ) {
            const batId = String((initialBatch as Record<string, unknown>).id);
            const existingBatches = Array.isArray(appState.batches)
              ? (appState.batches as Array<Record<string, unknown>>)
              : [];
            if (!existingBatches.some((b) => String(b.id || '') === batId)) {
              appState.batches = [initialBatch as Record<string, unknown>, ...existingBatches];
            }
          }

          ws.appState = appState;
          ws.updatedAt = now;

          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: exists ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED',
            entityType: 'product',
            entityId: prodId,
            summary: `${req.actorName} ${exists ? 'updated' : 'created'} product ${prodName} (${prodSku}).`,
            metadata: { ownerId, sku: prodSku, stock: Number(product.stock ?? 0) },
          });

          return { product: product as Record<string, unknown>, updatedAt: now };
        });

        res.status(201).json(saved);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.get(
    '/erp/audit-logs',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'accountant']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const ownerId = req.actorOwnerId!;
      const staffIds = new Set(
        (db.staffAccounts || []).filter((s) => s.ownerId === ownerId).map((s) => s.id)
      );
      const logs = db.auditLogs.filter(
        (l) =>
          l.metadata?.ownerId === ownerId ||
          l.actorId === ownerId ||
          staffIds.has(l.actorId)
      );
      res.json({ auditLogs: logs.slice(0, 250) });
    }
  );

  // End-of-Day Z-Report & Drawer Reconciliation
  router.get('/erp/z-reports', requireBusinessActorAuth, (req: AuthedRequest, res) => {
    const db = readDb();
    const ownerId = req.actorOwnerId!;
    const shifts = (db.cashRegisterShifts || [])
      .filter((s) => s.ownerId === ownerId)
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
    res.json({ shifts });
  });

  router.post(
    '/erp/z-reports/open',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'cashier', 'sales']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const { openingFloat, branchId, branchName } = req.body ?? {};
        const floatAmt = Math.max(0, Number(openingFloat) || 0);
        const shift = await runTransaction((db) => {
          if (!Array.isArray(db.cashRegisterShifts)) db.cashRegisterShifts = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const count = db.cashRegisterShifts.filter((s) => s.ownerId === ownerId).length;
          const now = new Date().toISOString();
          const created: CashRegisterShift = {
            id: `zshift_${Date.now()}_${crypto.randomInt(100, 999)}`,
            ownerId,
            businessId: biz?.id,
            code: `Z-${String(count + 101)}`,
            branchId: String(branchId || 'br-main'),
            branchName: String(branchName || 'Main Branch'),
            cashierId: req.actorId!,
            cashierName: req.actorName!,
            openedAt: now,
            openingFloat: floatAmt,
            expectedByMethod: { cash: floatAmt, zaad: 0, edahab: 0, bank: 0 },
            countedByMethod: { cash: 0, zaad: 0, edahab: 0, bank: 0 },
            expectedTotal: floatAmt,
            countedTotal: 0,
            variance: 0,
            salesCount: 0,
            totalSales: 0,
            totalExpenses: 0,
            status: 'open',
          };
          db.cashRegisterShifts.unshift(created);
          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'Z_REPORT_SHIFT_OPENED',
            entityType: 'z_report',
            entityId: created.id,
            summary: `${req.actorName} opened drawer ${created.code} with float $${floatAmt.toFixed(2)}.`,
            metadata: { ownerId, code: created.code },
          });
          return created;
        });
        res.status(201).json({ shift });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/erp/z-reports/close',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'cashier', 'accountant', 'sales']),
    async (req: AuthedRequest, res) => {
      try {
        const ownerId = req.actorOwnerId!;
        const body = req.body ?? {};
        const normTotals = (raw: unknown): MethodTotals => {
          const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
          return {
            cash: Math.max(0, Number(r.cash) || 0),
            zaad: Math.max(0, Number(r.zaad) || 0),
            edahab: Math.max(0, Number(r.edahab) || 0),
            bank: Math.max(0, Number(r.bank) || 0),
          };
        };
        const expectedByMethod = normTotals(body.expectedByMethod);
        const countedByMethod = normTotals(body.countedByMethod);
        const expectedTotal = +(
          expectedByMethod.cash +
          expectedByMethod.zaad +
          expectedByMethod.edahab +
          expectedByMethod.bank
        ).toFixed(2);
        const countedTotal = +(
          countedByMethod.cash +
          countedByMethod.zaad +
          countedByMethod.edahab +
          countedByMethod.bank
        ).toFixed(2);
        const variance = +(countedTotal - expectedTotal).toFixed(2);

        const closedShift = await runTransaction((db) => {
          if (!Array.isArray(db.cashRegisterShifts)) db.cashRegisterShifts = [];
          const biz = db.businesses.find((b) => b.ownerId === ownerId);
          const now = new Date().toISOString();
          let existing = body.shiftId
            ? db.cashRegisterShifts.find((s) => s.id === body.shiftId && s.ownerId === ownerId)
            : db.cashRegisterShifts.find((s) => s.ownerId === ownerId && s.status === 'open');

          if (existing) {
            existing.closedAt = now;
            existing.openingFloat = Number(body.openingFloat ?? existing.openingFloat) || 0;
            existing.expectedByMethod = expectedByMethod;
            existing.countedByMethod = countedByMethod;
            existing.expectedTotal = expectedTotal;
            existing.countedTotal = countedTotal;
            existing.variance = variance;
            existing.salesCount = Math.max(0, Number(body.salesCount) || 0);
            existing.totalSales = Math.max(0, Number(body.totalSales) || 0);
            existing.totalExpenses = Math.max(0, Number(body.totalExpenses) || 0);
            existing.notes = body.notes ? String(body.notes).trim() : existing.notes;
            existing.status = 'closed';
          } else {
            const count = db.cashRegisterShifts.filter((s) => s.ownerId === ownerId).length;
            existing = {
              id: `zshift_${Date.now()}_${crypto.randomInt(100, 999)}`,
              ownerId,
              businessId: biz?.id,
              code: `Z-${String(count + 101)}`,
              branchId: String(body.branchId || 'br-main'),
              branchName: String(body.branchName || 'Main Branch'),
              cashierId: req.actorId!,
              cashierName: req.actorName!,
              openedAt: String(body.openedAt || now),
              closedAt: now,
              openingFloat: Math.max(0, Number(body.openingFloat) || 0),
              expectedByMethod,
              countedByMethod,
              expectedTotal,
              countedTotal,
              variance,
              salesCount: Math.max(0, Number(body.salesCount) || 0),
              totalSales: Math.max(0, Number(body.totalSales) || 0),
              totalExpenses: Math.max(0, Number(body.totalExpenses) || 0),
              notes: body.notes ? String(body.notes).trim() : undefined,
              status: 'closed',
            };
            db.cashRegisterShifts.unshift(existing);
          }

          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'Z_REPORT_CLOSED',
            entityType: 'z_report',
            entityId: existing.id,
            summary: `${req.actorName} closed Z-Report ${existing.code}: Expected $${expectedTotal.toFixed(2)}, Counted $${countedTotal.toFixed(2)}, Variance $${variance.toFixed(2)}.`,
            metadata: { ownerId, code: existing.code, variance },
          });
          return existing;
        });
        res.status(201).json({ shift: closedShift });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // Server-Side Gemini AI Supplier Invoice / Receipt Scanner & Insights
  router.post(
    '/ai/scan-receipt',
    requireBusinessActorAuth,
    requireBusinessRoles(['owner', 'admin', 'manager', 'inventory']),
    async (req: AuthedRequest, res) => {
      try {
        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
          throw new HttpError(
            503,
            'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets.'
          );
        }
        const { imageBase64, mimeType, catalogNames } = req.body ?? {};
        if (!imageBase64 || typeof imageBase64 !== 'string') {
          throw new HttpError(400, 'Receipt image payload (imageBase64) is required.');
        }
        const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
        if (cleanBase64.length > 7_000_000) {
          throw new HttpError(413, 'Image file is too large. Please upload an image under 5MB.');
        }
        const allowedMime = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
        const safeMime = typeof mimeType === 'string' && allowedMime.has(mimeType.toLowerCase())
          ? (mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase())
          : 'image/jpeg';

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        const catalogHint = Array.isArray(catalogNames) && catalogNames.length > 0
          ? `Match item names closely to this existing store catalog when possible: ${catalogNames.slice(0, 80).join(', ')}.`
          : '';

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: safeMime,
              },
            },
            {
              text:
                'Extract structured supplier purchase invoice / receipt data from this image. ' +
                'Return supplier name, supplier invoice/reference number, ISO date (YYYY-MM-DD), discount, tax, shipping, total, and every line item with item name, optional SKU/barcode, numeric quantity, unit (e.g. pcs, ctn, bag, kg), unit cost, and line total. ' +
                catalogHint,
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                supplierName: { type: Type.STRING },
                invoiceNumber: { type: Type.STRING },
                date: { type: Type.STRING },
                currency: { type: Type.STRING },
                discount: { type: Type.NUMBER },
                tax: { type: Type.NUMBER },
                shipping: { type: Type.NUMBER },
                total: { type: Type.NUMBER },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      sku: { type: Type.STRING },
                      qty: { type: Type.NUMBER },
                      unit: { type: Type.STRING },
                      unitCost: { type: Type.NUMBER },
                      lineTotal: { type: Type.NUMBER },
                    },
                    required: ['name', 'qty', 'unitCost'],
                  },
                },
              },
              required: ['items'],
            },
          },
        });

        const rawText = response.text?.trim() || '{}';
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          throw new HttpError(502, 'Gemini AI returned an unparseable response.');
        }

        const ownerId = req.actorOwnerId!;
        await runTransaction((db) => {
          appendAuditLog(db, {
            actorType: req.actorType || 'owner',
            actorId: req.actorId!,
            actorName: req.actorName!,
            actorRole: req.actorRole!,
            action: 'AI_RECEIPT_SCANNED',
            entityType: 'ai',
            entityId: `scan_${Date.now()}`,
            summary: `${req.actorName} scanned a supplier invoice with Gemini AI (${Array.isArray(parsed.items) ? parsed.items.length : 0} items).`,
            metadata: { ownerId },
          });
        });

        res.json({ extracted: parsed });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post('/ai/insights', requireBusinessActorAuth, async (req: AuthedRequest, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        throw new HttpError(
          503,
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets.'
        );
      }
      const { prompt, summaryContext } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        throw new HttpError(400, 'Question prompt is required.');
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            text:
              'You are a concise, practical financial and retail operations advisor for GanacsiPro merchants. ' +
              'Reply in the same language as the user question (Somali if asked in Somali, English if asked in English). ' +
              'Use ONLY the verified store summary numbers provided below — do not invent figures.\n\n' +
              `Store Context:\n${JSON.stringify(summaryContext || {}, null, 2)}\n\n` +
              `User Question: ${prompt.trim()}`,
          },
        ],
      });

      const answer = response.text?.trim();
      if (!answer) {
        throw new HttpError(502, 'Gemini AI returned an empty response.');
      }
      res.json({ answer });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 3. BUSINESS REGISTRATION APPLICATIONS (10-STEP WIZARD)
  // ============================================================================
  router.get('/applications/my', requireOwnerAuth, (req: AuthedRequest, res) => {
    const db = readDb();
    const apps = db.applications
      .filter((a) => a.ownerId === req.owner!.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const payments = db.payments.filter((p) => apps.some((a) => a.id === p.applicationId));
    res.json({ applications: apps, payments });
  });

  router.get('/applications/:id', requireOwnerAuth, (req: AuthedRequest, res) => {
    const db = readDb();
    const app = db.applications.find((a) => a.id === req.params.id && a.ownerId === req.owner!.id);
    if (!app) return res.status(404).json({ error: 'Application not found.' });
    const payment = app.paymentId ? db.payments.find((p) => p.id === app.paymentId) || null : null;
    const business = app.businessId ? db.businesses.find((b) => b.id === app.businessId) || null : null;
    const subscription = business
      ? db.subscriptions.find((s) => s.id === business.subscriptionId) || null
      : null;
    return res.json({ application: app, payment, business, subscription });
  });

  router.post('/applications/draft', requireOwnerAuth, async (req: AuthedRequest, res) => {
    try {
      const ownerId = req.owner!.id;
      const body = req.body ?? {};

      const saved = await runTransaction((db) => {
        const owner = db.ownerAccounts.find((o) => o.id === ownerId);
        if (!owner) throw new HttpError(404, 'Owner not found.');

        let app: BusinessApplication | undefined;
        if (body.applicationId) {
          app = db.applications.find((a) => a.id === body.applicationId && a.ownerId === ownerId);
          if (!app) throw new HttpError(404, 'Application draft not found.');
          if (app.status !== 'Draft' && app.status !== 'Needs Changes' && app.status !== 'Pending Payment') {
            throw new HttpError(409, `Application is currently ${app.status} and locked from draft edits.`);
          }
        }

        // Resolve plan dynamically from DB (never trust client-submitted price!)
        const requestedPlanId = body.subscriptionSelection?.planId || app?.subscriptionSelection.planId || db.plans[0]?.id;
        const plan = db.plans.find((p) => p.id === requestedPlanId && p.active) || db.plans[0];
        if (!plan) throw new HttpError(400, 'No active subscription plans configured.');

        const billingCycle: BillingCycle =
          body.subscriptionSelection?.billingCycle === 'annual' ? 'annual' : 'monthly';
        const computedPrice = computePlanPrice(plan, billingCycle);

        // Enforce branch count against plan's maxBranches limit
        const incomingBranches = Array.isArray(body.branches) ? body.branches : app?.branches || [];
        if (incomingBranches.length > plan.limits.maxBranches) {
          throw new HttpError(
            400,
            `The ${plan.name} plan allows up to ${plan.limits.maxBranches} branch(es). Upgrade your plan to add more.`
          );
        }

        const now = new Date().toISOString();
        if (!app) {
          app = {
            id: `APP-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`,
            ownerId: owner.id,
            ownerSnapshot: {
              fullName: owner.fullName,
              phone: owner.phone,
              email: owner.email,
              phoneVerified: owner.phoneVerified,
              emailVerified: owner.emailVerified,
            },
            currentStep: Number(body.currentStep) || 2,
            status: 'Draft',
            businessInfo: {
              businessName: '',
              legalName: '',
              logo: '',
              category: 'Retail',
              description: '',
              phone: owner.phone,
              email: owner.email,
              website: '',
              registrationNumber: '',
              taxNumber: '',
              country: db.settings.localization.defaultCountry,
              city: 'Mogadishu',
              address: '',
            },
            organizationType: 'Registered Company',
            branches: [
              {
                id: `br_${Date.now()}`,
                name: 'Main Branch',
                country: db.settings.localization.defaultCountry,
                city: 'Mogadishu',
                address: '',
                phone: owner.phone,
                manager: owner.fullName,
              },
            ],
            operationalSetup: {
              businessModel: 'Retail & Counter POS',
              defaultCurrency: db.settings.currencies.defaultCurrency,
              secondaryCurrency: 'SOS',
              timezone: db.settings.localization.defaultTimezone,
              language: db.settings.languages.defaultLanguage,
              taxEnabled: true,
              taxName: 'VAT',
              taxRate: 5,
              taxInclusive: false,
              inventoryTracking: 'standard',
              allowNegativeStock: false,
              posReceiptSize: '80mm',
              posOfflineSync: true,
              fiscalYearStart: 'January',
              accountingBasis: 'accrual',
            },
            subscriptionSelection: {
              planId: plan.id,
              planName: plan.name,
              billingCycle,
              currency: plan.currency,
              unitPrice: computedPrice,
              totalPayable: computedPrice,
              trialDays: plan.trialDays,
            },
            paymentStatus: 'Pending',
            documents: [],
            reviewHistory: [],
            requestedChanges: null,
            createdAt: now,
            updatedAt: now,
          };
          db.applications.unshift(app);
        }

        if (typeof body.currentStep === 'number') {
          app.currentStep = Math.min(10, Math.max(1, body.currentStep));
        }
        if (body.businessInfo && typeof body.businessInfo === 'object') {
          app.businessInfo = { ...app.businessInfo, ...body.businessInfo };
        }
        if (body.organizationType) {
          app.organizationType = body.organizationType;
        }
        if (Array.isArray(body.branches) && body.branches.length > 0) {
          app.branches = body.branches;
        }
        if (body.operationalSetup && typeof body.operationalSetup === 'object') {
          app.operationalSetup = { ...app.operationalSetup, ...body.operationalSetup };
        }
        if (Array.isArray(body.documents)) {
          app.documents = body.documents;
        }
        app.subscriptionSelection = {
          planId: plan.id,
          planName: plan.name,
          billingCycle,
          currency: plan.currency,
          unitPrice: computedPrice,
          totalPayable: computedPrice,
          trialDays: plan.trialDays,
        };
        app.ownerSnapshot = {
          fullName: owner.fullName,
          phone: owner.phone,
          email: owner.email,
          phoneVerified: owner.phoneVerified,
          emailVerified: owner.emailVerified,
        };
        app.updatedAt = now;
        return app;
      });

      res.json({ application: saved });
    } catch (err) {
      sendError(res, err);
    }
  });

  // Step 8: Record real payment invoice + manual payment reference/proof (NO auto-verification!)
  router.post('/applications/:id/payment', requireOwnerAuth, async (req: AuthedRequest, res) => {
    try {
      const ownerId = req.owner!.id;
      const { provider, referenceNumber, payerAccount, proofFileName, proofDataUrl } = req.body ?? {};
      const validProviders: PaymentProvider[] = ['Zaad', 'eDahab', 'Bank Transfer'];
      if (!validProviders.includes(provider)) {
        throw new HttpError(400, 'Please choose a valid payment method (Zaad, eDahab, or Bank Transfer).');
      }
      if (!referenceNumber || !String(referenceNumber).trim()) {
        throw new HttpError(400, 'Payment transaction reference number is required.');
      }

      const result = await runTransaction((db) => {
        const app = db.applications.find((a) => a.id === req.params.id && a.ownerId === ownerId);
        if (!app) throw new HttpError(404, 'Application not found.');
        if (!app.businessInfo.businessName.trim()) {
          throw new HttpError(400, 'Complete Business Information before submitting payment.');
        }

        const plan = db.plans.find((p) => p.id === app.subscriptionSelection.planId);
        if (!plan) throw new HttpError(400, 'Selected plan no longer exists.');
        const amount = computePlanPrice(plan, app.subscriptionSelection.billingCycle);
        const now = new Date().toISOString();

        const paymentId = app.paymentId || `PAY-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
        let payment = db.payments.find((p) => p.id === paymentId);
        if (!payment) {
          payment = {
            id: paymentId,
            invoiceNumber: `INV-GP-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`,
            applicationId: app.id,
            businessName: app.businessInfo.businessName,
            ownerName: app.ownerSnapshot.fullName,
            ownerEmail: app.ownerSnapshot.email,
            ownerPhone: app.ownerSnapshot.phone,
            planId: plan.id,
            planName: plan.name,
            billingCycle: app.subscriptionSelection.billingCycle,
            amount,
            currency: plan.currency,
            provider,
            referenceNumber: String(referenceNumber).trim(),
            payerAccount: String(payerAccount || app.ownerSnapshot.phone).trim(),
            proofFileName: proofFileName ? String(proofFileName) : undefined,
            proofDataUrl: proofDataUrl ? String(proofDataUrl) : undefined,
            status: 'Submitted',
            verificationMethod: 'Unverified',
            adminNotes: 'Awaiting Finance Admin manual verification.',
            createdAt: now,
            updatedAt: now,
          };
          db.payments.unshift(payment);
        } else {
          payment.provider = provider;
          payment.referenceNumber = String(referenceNumber).trim();
          payment.payerAccount = String(payerAccount || app.ownerSnapshot.phone).trim();
          payment.proofFileName = proofFileName ? String(proofFileName) : payment.proofFileName;
          payment.proofDataUrl = proofDataUrl ? String(proofDataUrl) : payment.proofDataUrl;
          payment.amount = amount;
          payment.status = 'Submitted';
          payment.verificationMethod = 'Unverified';
          payment.updatedAt = now;
        }

        app.paymentId = payment.id;
        app.paymentStatus = 'Submitted';
        app.updatedAt = now;

        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'admin',
          channel: 'in_app',
          title: `Payment Proof Submitted (${provider})`,
          message: `${app.businessInfo.businessName} submitted ${provider} ref ${payment.referenceNumber} ($${amount}).`,
          read: false,
          link: `/admin/payments/${payment.id}`,
          createdBy: app.ownerSnapshot.fullName,
          createdAt: now,
        });

        appendAuditLog(db, {
          actorType: 'owner',
          actorId: ownerId,
          actorName: app.ownerSnapshot.fullName,
          actorRole: 'Owner',
          action: 'PAYMENT_PROOF_SUBMITTED',
          entityType: 'payment',
          entityId: payment.id,
          summary: `Submitted ${provider} ref ${payment.referenceNumber} for ${app.businessInfo.businessName}.`,
        });

        return { application: app, payment };
      });

      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // Step 10: Submit application (preserving full history; blocks if required verification not done)
  router.post('/applications/:id/submit', requireOwnerAuth, async (req: AuthedRequest, res) => {
    try {
      const ownerId = req.owner!.id;
      const result = await runTransaction((db) => {
        const owner = db.ownerAccounts.find((o) => o.id === ownerId);
        if (!owner) throw new HttpError(404, 'Owner not found.');

        const app = db.applications.find((a) => a.id === req.params.id && a.ownerId === ownerId);
        if (!app) throw new HttpError(404, 'Application not found.');

        if (!app.businessInfo.businessName.trim() || !app.businessInfo.city.trim()) {
          throw new HttpError(400, 'Business name and city are required.');
        }
        if (app.branches.length === 0 || !app.branches[0].name.trim()) {
          throw new HttpError(400, 'At least one branch is required.');
        }

        const prevStatus = app.status;
        const nextStatus: ApplicationStatus =
          app.paymentStatus === 'Submitted' ? 'Payment Submitted' : 'Pending Payment';

        const now = new Date().toISOString();
        app.status = nextStatus;
        app.submittedAt = app.submittedAt || now;
        app.currentStep = 10;
        app.updatedAt = now;
        app.reviewHistory.unshift({
          id: `rev_${Date.now()}`,
          timestamp: now,
          actorId: owner.id,
          actorName: owner.fullName,
          actorRole: 'Owner',
          action: 'Application Submitted',
          fromStatus: prevStatus,
          toStatus: nextStatus,
          notes:
            nextStatus === 'Payment Submitted'
              ? 'Application and manual payment proof submitted for Finance and Compliance review.'
              : 'Application submitted. Payment verification pending.',
        });

        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'admin',
          channel: 'in_app',
          title: 'New Business Application Submitted',
          message: `${app.businessInfo.businessName} (${app.subscriptionSelection.planName}) submitted by ${owner.fullName}.`,
          read: false,
          link: `/admin/applications/${app.id}`,
          createdBy: owner.fullName,
          createdAt: now,
        });

        appendAuditLog(db, {
          actorType: 'owner',
          actorId: owner.id,
          actorName: owner.fullName,
          actorRole: 'Owner',
          action: 'APPLICATION_SUBMITTED',
          entityType: 'application',
          entityId: app.id,
          summary: `Submitted business application ${app.id} (${app.businessInfo.businessName}).`,
        });

        return app;
      });

      res.json({ application: result });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/applications/:id/resubmit', requireOwnerAuth, async (req: AuthedRequest, res) => {
    try {
      const ownerId = req.owner!.id;
      const { responseNotes } = req.body ?? {};
      const updated = await runTransaction((db) => {
        const app = db.applications.find((a) => a.id === req.params.id && a.ownerId === ownerId);
        if (!app) throw new HttpError(404, 'Application not found.');
        if (app.status !== 'Needs Changes') {
          throw new HttpError(400, 'Only applications with Needs Changes status can be resubmitted.');
        }

        const now = new Date().toISOString();
        app.status = 'Under Review';
        app.updatedAt = now;
        app.reviewHistory.unshift({
          id: `rev_${Date.now()}`,
          timestamp: now,
          actorId: ownerId,
          actorName: app.ownerSnapshot.fullName,
          actorRole: 'Owner',
          action: 'Corrections Resubmitted',
          fromStatus: 'Needs Changes',
          toStatus: 'Under Review',
          notes: String(responseNotes || 'Owner updated requested details and resubmitted for review.'),
        });

        db.notifications.unshift({
          id: `notif_${Date.now()}`,
          audience: 'admin',
          channel: 'in_app',
          title: 'Application Resubmitted After Changes',
          message: `${app.businessInfo.businessName} resubmitted corrections for ${app.id}.`,
          read: false,
          link: `/admin/applications/${app.id}`,
          createdBy: app.ownerSnapshot.fullName,
          createdAt: now,
        });

        appendAuditLog(db, {
          actorType: 'owner',
          actorId: ownerId,
          actorName: app.ownerSnapshot.fullName,
          actorRole: 'Owner',
          action: 'APPLICATION_RESUBMITTED',
          entityType: 'application',
          entityId: app.id,
          summary: `Resubmitted application ${app.id} for review.`,
        });
        return app;
      });

      res.json({ application: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 4. SUPER ADMIN AUTH & ONE-TIME FIRST-RUN CLAIM
  // ============================================================================
  router.get('/admin/bootstrap-status', (_req, res) => {
    const db = readDb();
    res.json({
      needsBootstrap: db.adminUsers.length === 0,
    });
  });

  router.post('/admin/bootstrap', async (req, res) => {
    try {
      const { name, email, phone, password } = req.body ?? {};
      if (!name || !email || !password) {
        throw new HttpError(400, 'Name, email, and password are required.');
      }
      if (String(password).length < 8) {
        throw new HttpError(400, 'Admin password must be at least 8 characters.');
      }

      const created = await runTransaction((db) => {
        if (db.adminUsers.length > 0) {
          throw new HttpError(403, 'Super Admin already initialized. Sign in with existing credentials.');
        }
        const { hash, salt } = hashPassword(String(password));
        const now = new Date().toISOString();
        const admin: AdminUser = {
          id: `adm_${Date.now()}`,
          name: String(name).trim(),
          email: String(email).trim().toLowerCase(),
          phone: String(phone || '+252 63 4000100').trim(),
          roleId: 'role_super_admin',
          roleName: 'Super Admin',
          status: 'Active',
          passwordHash: hash,
          passwordSalt: salt,
          lastLoginAt: now,
          createdAt: now,
        };
        db.adminUsers.push(admin);
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: admin.id,
          actorName: admin.name,
          actorRole: 'Super Admin',
          action: 'SUPER_ADMIN_BOOTSTRAPPED',
          entityType: 'admin_user',
          entityId: admin.id,
          summary: `Initial Super Admin account claimed for ${admin.email}.`,
        });
        return { admin, roles: db.roles };
      });

      const token = signAuthToken(
        {
          kind: 'admin',
          sub: created.admin.id,
          email: created.admin.email,
          roleId: created.admin.roleId,
          roleName: created.admin.roleName,
        },
        24
      );
      res.status(201).json({
        token,
        admin: sanitizeAdminUser(created.admin, created.roles),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/admin/login', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (!email || !password) {
        throw new HttpError(400, 'Email and password are required.');
      }
      const key = String(email).trim().toLowerCase();
      const loginRes = await runTransaction((db) => {
        const admin = db.adminUsers.find((a) => a.email.toLowerCase() === key);
        if (!admin || !verifyPassword(String(password), admin.passwordHash, admin.passwordSalt)) {
          throw new HttpError(401, 'Invalid admin email or password.');
        }
        if (admin.status !== 'Active') {
          throw new HttpError(403, 'This admin account is currently suspended.');
        }
        admin.lastLoginAt = new Date().toISOString();
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: admin.id,
          actorName: admin.name,
          actorRole: admin.roleName,
          action: 'ADMIN_LOGIN',
          entityType: 'auth',
          entityId: admin.id,
          summary: `${admin.name} (${admin.roleName}) signed in to Super Admin Console.`,
        });
        return { admin, roles: db.roles };
      });

      const token = signAuthToken(
        {
          kind: 'admin',
          sub: loginRes.admin.id,
          email: loginRes.admin.email,
          roleId: loginRes.admin.roleId,
          roleName: loginRes.admin.roleName,
        },
        24
      );

      res.json({
        token,
        admin: sanitizeAdminUser(loginRes.admin, loginRes.roles),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/me', requireAdminAuth, (req: AuthedRequest, res) => {
    const db = readDb();
    res.json({
      admin: sanitizeAdminUser(req.admin!, db.roles),
      permissions: getAdminPermissions(req.admin!, db.roles),
    });
  });

  // ============================================================================
  // 5. SUPER ADMIN DASHBOARD (100% Dynamic Aggregations)
  // ============================================================================
  router.get('/admin/dashboard', requireAdminAuth, (_req, res) => {
    const db = readDb();
    const totalBusinesses = db.businesses.length;
    const activeBusinesses = db.businesses.filter((b) => b.status === 'Active').length;
    const suspendedBusinesses = db.businesses.filter((b) => b.status === 'Suspended').length;
    const pendingApplications = db.applications.filter((a) =>
      ['Submitted', 'Pending Payment', 'Payment Submitted', 'Payment Verified', 'Under Review', 'Needs Changes'].includes(
        a.status
      )
    ).length;
    const pendingPayments = db.payments.filter((p) =>
      ['Pending', 'Submitted', 'Processing'].includes(p.status)
    ).length;
    const activeSubscriptions = db.subscriptions.filter((s) =>
      ['Active', 'Trialing'].includes(s.status)
    ).length;

    const monthlyRevenue = db.payments
      .filter((p) => p.status === 'Verified')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 86400000;
    const expiringSubscriptions = db.subscriptions.filter((s) => {
      const endMs = new Date(s.endDate).getTime();
      return ['Active', 'Trialing'].includes(s.status) && endMs >= nowMs && endMs - nowMs <= sevenDaysMs;
    }).length;

    // Build dynamic chart series grouped by plan & recent days
    const planDistribution = db.plans.map((plan) => {
      const count = db.subscriptions.filter((s) => s.planId === plan.id && s.status !== 'Cancelled').length;
      const rev = db.payments
        .filter((p) => p.planId === plan.id && p.status === 'Verified')
        .reduce((acc, p) => acc + p.amount, 0);
      return {
        planName: plan.name,
        subscriptions: count,
        revenue: rev,
      };
    });

    // Dynamic 6-bucket registration & revenue timeline from real records
    const buckets: { label: string; registrations: number; revenue: number; activeBusinesses: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const end = new Date(Date.now() - i * 5 * 86400000);
      const start = new Date(Date.now() - (i + 1) * 5 * 86400000);
      const label = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const regs = db.applications.filter((a) => {
        const ts = new Date(a.createdAt).getTime();
        return ts >= start.getTime() && ts <= end.getTime();
      }).length;
      const rev = db.payments
        .filter((p) => {
          const ts = new Date(p.createdAt).getTime();
          return p.status === 'Verified' && ts >= start.getTime() && ts <= end.getTime();
        })
        .reduce((sum, p) => sum + p.amount, 0);
      const bizCount = db.businesses.filter((b) => new Date(b.createdAt).getTime() <= end.getTime()).length;
      buckets.push({ label, registrations: regs, revenue: rev, activeBusinesses: bizCount });
    }

    res.json({
      kpis: {
        totalBusinesses,
        activeBusinesses,
        pendingApplications,
        pendingPayments,
        activeSubscriptions,
        monthlyRevenue,
        expiringSubscriptions,
        suspendedBusinesses,
      },
      charts: {
        timeline: buckets,
        planDistribution,
      },
      recentApplications: [...db.applications]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
      recentPayments: [...db.payments]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
      activityFeed: db.auditLogs.slice(0, 10),
    });
  });

  // ============================================================================
  // 6. SUPER ADMIN APPLICATIONS & TRANSACTIONAL APPROVAL / CHANGES / REJECT
  // ============================================================================
  router.get(
    '/admin/applications',
    requireAdminAuth,
    requirePermission('view_applications'),
    (req, res) => {
      const db = readDb();
      const { status, paymentStatus, planId, category, country, city, search } = req.query;
      let items = [...db.applications];
      if (status && status !== 'all') items = items.filter((a) => a.status === status);
      if (paymentStatus && paymentStatus !== 'all') items = items.filter((a) => a.paymentStatus === paymentStatus);
      if (planId && planId !== 'all') items = items.filter((a) => a.subscriptionSelection.planId === planId);
      if (category && category !== 'all') items = items.filter((a) => a.businessInfo.category === category);
      if (country && country !== 'all') items = items.filter((a) => a.businessInfo.country === country);
      if (city && city !== 'all') items = items.filter((a) => a.businessInfo.city === city);
      if (search && typeof search === 'string') {
        const q = search.toLowerCase();
        items = items.filter(
          (a) =>
            a.id.toLowerCase().includes(q) ||
            a.businessInfo.businessName.toLowerCase().includes(q) ||
            a.ownerSnapshot.fullName.toLowerCase().includes(q) ||
            a.ownerSnapshot.phone.toLowerCase().includes(q)
        );
      }
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.json({ applications: items, plans: db.plans });
    }
  );

  router.get(
    '/admin/applications/:id',
    requireAdminAuth,
    requirePermission('view_applications'),
    (req, res) => {
      const db = readDb();
      const app = db.applications.find((a) => a.id === req.params.id);
      if (!app) return res.status(404).json({ error: 'Application not found.' });
      const payment = app.paymentId ? db.payments.find((p) => p.id === app.paymentId) || null : null;
      const business = app.businessId ? db.businesses.find((b) => b.id === app.businessId) || null : null;
      const subscription = business
        ? db.subscriptions.find((s) => s.id === business.subscriptionId) || null
        : null;
      const auditHistory = db.auditLogs.filter(
        (l) => l.entityId === app.id || (payment && l.entityId === payment.id) || (business && l.entityId === business.id)
      );
      return res.json({ application: app, payment, business, subscription, auditHistory, plans: db.plans });
    }
  );

  // Transactional Approval Form (Approval separate from Subscription Activation)
  router.post(
    '/admin/applications/:id/approve',
    requireAdminAuth,
    requirePermission('approve_applications'),
    async (req: AuthedRequest, res) => {
      try {
        const {
          reviewerNotes,
          selectedPlanId,
          billingCycle,
          subscriptionStart,
          subscriptionEnd,
          activateSubscriptionNow,
          confirmChecklist,
        } = req.body ?? {};

        if (!confirmChecklist) {
          throw new HttpError(400, 'Reviewer must confirm the compliance approval checklist.');
        }

        const admin = req.admin!;
        const result = await runTransaction((db) => {
          const app = db.applications.find((a) => a.id === req.params.id);
          if (!app) throw new HttpError(404, 'Application not found.');
          if (['Rejected', 'Approved', 'Active'].includes(app.status)) {
            throw new HttpError(409, `Application is already ${app.status}.`);
          }

          const plan =
            db.plans.find((p) => p.id === (selectedPlanId || app.subscriptionSelection.planId)) || db.plans[0];
          if (!plan) throw new HttpError(400, 'Selected subscription plan not found.');
          const cycle: BillingCycle =
            billingCycle === 'annual' || billingCycle === 'monthly'
              ? billingCycle
              : app.subscriptionSelection.billingCycle;

          const payment = app.paymentId ? db.payments.find((p) => p.id === app.paymentId) : undefined;
          const paymentIsVerified = payment?.status === 'Verified' || app.paymentStatus === 'Verified';
          const mustHaveVerifiedPayment = db.settings.payments.requireVerifiedPaymentBeforeActivation;

          if (activateSubscriptionNow && mustHaveVerifiedPayment && !paymentIsVerified && plan.trialDays <= 0) {
            throw new HttpError(
              400,
              'Cannot activate paid subscription until payment is verified by a Finance Admin.'
            );
          }

          const now = new Date().toISOString();
          const prevStatus = app.status;

          // Step A: Business Approval & Organization/Membership Provisioning
          const businessId = app.businessId || `BIZ-${crypto.randomInt(1000, 9999)}`;
          const orgId = `org_${businessId.toLowerCase()}`;
          const subscriptionId = `SUB-${crypto.randomInt(1000, 9999)}`;

          const canActivateSub = Boolean(activateSubscriptionNow) && (paymentIsVerified || plan.trialDays > 0);
          const subStatus = paymentIsVerified
            ? 'Active'
            : canActivateSub && plan.trialDays > 0
              ? 'Trialing'
              : 'Pending Payment';

          const startIso = subscriptionStart ? new Date(subscriptionStart).toISOString() : now;
          const defaultDays = cycle === 'annual' ? 365 : 30;
          const endIso = subscriptionEnd
            ? new Date(subscriptionEnd).toISOString()
            : addDaysIso(paymentIsVerified ? defaultDays : Math.max(plan.trialDays, 7), new Date(startIso).getTime());

          const subRecord: SubscriptionRecord = {
            id: subscriptionId,
            businessId,
            businessName: app.businessInfo.businessName,
            applicationId: app.id,
            planId: plan.id,
            planName: plan.name,
            billingCycle: cycle,
            currency: plan.currency,
            amount: computePlanPrice(plan, cycle),
            status: subStatus,
            trialEndsAt: plan.trialDays > 0 ? addDaysIso(plan.trialDays, new Date(startIso).getTime()) : undefined,
            startDate: startIso,
            endDate: endIso,
            autoRenew: true,
            lastPaymentId: payment?.id,
            createdAt: now,
            updatedAt: now,
          };

          const existingBiz = db.businesses.find((b) => b.id === businessId);
          if (!existingBiz) {
            db.businesses.unshift({
              id: businessId,
              organizationId: orgId,
              applicationId: app.id,
              ownerId: app.ownerId,
              ownerName: app.ownerSnapshot.fullName,
              ownerEmail: app.ownerSnapshot.email,
              ownerPhone: app.ownerSnapshot.phone,
              name: app.businessInfo.businessName,
              legalName: app.businessInfo.legalName || app.businessInfo.businessName,
              logo: app.businessInfo.logo || '',
              category: app.businessInfo.category,
              organizationType: app.organizationType,
              country: app.businessInfo.country,
              city: app.businessInfo.city,
              address: app.businessInfo.address,
              phone: app.businessInfo.phone,
              email: app.businessInfo.email,
              currency: app.operationalSetup.defaultCurrency,
              timezone: app.operationalSetup.timezone,
              language: app.operationalSetup.language,
              branches: app.branches,
              usersCount: 1,
              status: subStatus === 'Active' || subStatus === 'Trialing' ? 'Active' : 'Pending Activation',
              subscriptionId,
              createdAt: now,
              updatedAt: now,
            });
          }

          db.subscriptions.unshift(subRecord);
          if (payment) {
            payment.businessId = businessId;
          }

          const owner = db.ownerAccounts.find((o) => o.id === app.ownerId);
          if (owner) {
            owner.organizationId = orgId;
          }

          const finalAppStatus: ApplicationStatus =
            subStatus === 'Active' || subStatus === 'Trialing' ? 'Active' : 'Approved';
          app.status = finalAppStatus;
          app.businessId = businessId;
          app.approvedAt = now;
          if (finalAppStatus === 'Active') app.activatedAt = now;
          app.updatedAt = now;
          app.subscriptionSelection = {
            planId: plan.id,
            planName: plan.name,
            billingCycle: cycle,
            currency: plan.currency,
            unitPrice: computePlanPrice(plan, cycle),
            totalPayable: computePlanPrice(plan, cycle),
            trialDays: plan.trialDays,
          };

          app.reviewHistory.unshift({
            id: `rev_${Date.now()}`,
            timestamp: now,
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: finalAppStatus === 'Active' ? 'Approved & Activated' : 'Approved (Awaiting Activation)',
            fromStatus: prevStatus,
            toStatus: finalAppStatus,
            notes: String(reviewerNotes || 'Business compliance approved and organization provisioned.'),
          });

          db.notifications.unshift({
            id: `notif_${Date.now()}`,
            audience: 'owner',
            targetOwnerId: app.ownerId,
            channel: 'in_app',
            title:
              finalAppStatus === 'Active'
                ? 'Business Approved & Workspace Active!'
                : 'Business Application Approved',
            message:
              finalAppStatus === 'Active'
                ? `${app.businessInfo.businessName} is approved and your ${plan.name} subscription is active.`
                : `${app.businessInfo.businessName} is approved. Subscription will activate once payment is verified.`,
            read: false,
            link: '/login',
            createdBy: admin.name,
            createdAt: now,
          });

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: 'APPLICATION_APPROVED',
            entityType: 'application',
            entityId: app.id,
            summary: `Approved ${app.businessInfo.businessName}; provisioned ${businessId}; subscription ${subscriptionId} (${subStatus}).`,
          });

          return { application: app, subscription: subRecord };
        });

        res.json(result);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/admin/applications/:id/request-changes',
    requireAdminAuth,
    requirePermission('request_changes'),
    async (req: AuthedRequest, res) => {
      try {
        const { requiredCorrections, description, documentsRequested, reviewerNotes } = req.body ?? {};
        if (!description || !String(description).trim()) {
          throw new HttpError(400, 'Please describe the requested corrections.');
        }
        const admin = req.admin!;
        const updated = await runTransaction((db) => {
          const app = db.applications.find((a) => a.id === req.params.id);
          if (!app) throw new HttpError(404, 'Application not found.');
          if (['Rejected', 'Active'].includes(app.status)) {
            throw new HttpError(409, `Cannot request changes for an application in ${app.status} state.`);
          }
          const now = new Date().toISOString();
          const prevStatus = app.status;
          const corrections = Array.isArray(requiredCorrections)
            ? requiredCorrections.map(String).filter(Boolean)
            : [];
          const docs = Array.isArray(documentsRequested)
            ? documentsRequested.map(String).filter(Boolean)
            : [];

          app.status = 'Needs Changes';
          app.updatedAt = now;
          app.requestedChanges = {
            requiredCorrections: corrections,
            description: String(description).trim(),
            documentsRequested: docs,
            requestedAt: now,
            requestedBy: admin.name,
          };
          app.reviewHistory.unshift({
            id: `rev_${Date.now()}`,
            timestamp: now,
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: 'Requested Changes',
            fromStatus: prevStatus,
            toStatus: 'Needs Changes',
            notes: String(reviewerNotes || description).trim(),
            requiredCorrections: corrections,
            requestedDocuments: docs,
          });

          db.notifications.unshift({
            id: `notif_${Date.now()}`,
            audience: 'owner',
            targetOwnerId: app.ownerId,
            channel: 'in_app',
            title: 'Action Required: Changes Requested on Application',
            message: `${app.businessInfo.businessName}: ${String(description).trim()}`,
            read: false,
            link: '/register',
            createdBy: admin.name,
            createdAt: now,
          });

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: 'APPLICATION_CHANGES_REQUESTED',
            entityType: 'application',
            entityId: app.id,
            summary: `Requested changes for ${app.id}: ${String(description).slice(0, 80)}`,
          });
          return app;
        });
        res.json({ application: updated });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.post(
    '/admin/applications/:id/reject',
    requireAdminAuth,
    requirePermission('reject_applications'),
    async (req: AuthedRequest, res) => {
      try {
        const { reason, reviewerNotes } = req.body ?? {};
        if (!reason || !String(reason).trim()) {
          throw new HttpError(400, 'A rejection reason is required.');
        }
        const admin = req.admin!;
        const updated = await runTransaction((db) => {
          const app = db.applications.find((a) => a.id === req.params.id);
          if (!app) throw new HttpError(404, 'Application not found.');
          if (app.status === 'Active') {
            throw new HttpError(409, 'Active businesses should be suspended from All Businesses instead of rejected.');
          }
          const now = new Date().toISOString();
          const prevStatus = app.status;
          app.status = 'Rejected';
          app.rejectionReason = String(reason).trim();
          app.updatedAt = now;
          app.reviewHistory.unshift({
            id: `rev_${Date.now()}`,
            timestamp: now,
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: 'Rejected Application',
            fromStatus: prevStatus,
            toStatus: 'Rejected',
            notes: `${String(reason).trim()}${reviewerNotes ? ` — ${String(reviewerNotes).trim()}` : ''}`,
          });

          db.notifications.unshift({
            id: `notif_${Date.now()}`,
            audience: 'owner',
            targetOwnerId: app.ownerId,
            channel: 'in_app',
            title: 'Application Rejected',
            message: `${app.businessInfo.businessName}: ${String(reason).trim()}`,
            read: false,
            link: '/register',
            createdBy: admin.name,
            createdAt: now,
          });

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: 'APPLICATION_REJECTED',
            entityType: 'application',
            entityId: app.id,
            summary: `Rejected application ${app.id}: ${String(reason).trim()}`,
          });
          return app;
        });
        res.json({ application: updated });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // ============================================================================
  // 7. PAYMENTS VERIFICATION WORKFLOW (Finance Admin / Super Admin)
  // ============================================================================
  router.get('/admin/payments', requireAdminAuth, requirePermission('view_payments'), (req, res) => {
    const db = readDb();
    const { status, provider, search } = req.query;
    let items = [...db.payments];
    if (status && status !== 'all') items = items.filter((p) => p.status === status);
    if (provider && provider !== 'all') items = items.filter((p) => p.provider === provider);
    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      items = items.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.invoiceNumber.toLowerCase().includes(q) ||
          p.businessName.toLowerCase().includes(q) ||
          p.referenceNumber.toLowerCase().includes(q)
      );
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ payments: items });
  });

  router.get('/admin/payments/:id', requireAdminAuth, requirePermission('view_payments'), (req, res) => {
    const db = readDb();
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment record not found.' });
    const application = db.applications.find((a) => a.id === payment.applicationId) || null;
    const auditHistory = db.auditLogs.filter((l) => l.entityId === payment.id);
    return res.json({ payment, application, auditHistory });
  });

  router.post(
    '/admin/payments/:id/verify',
    requireAdminAuth,
    requirePermission('verify_payments'),
    async (req: AuthedRequest, res) => {
      try {
        const { decision, adminNotes } = req.body ?? {};
        const validDecisions: PaymentStatus[] = ['Verified', 'Rejected', 'Refunded', 'Failed'];
        if (!validDecisions.includes(decision)) {
          throw new HttpError(400, 'Invalid verification decision.');
        }
        const admin = req.admin!;
        const result = await runTransaction((db) => {
          const payment = db.payments.find((p) => p.id === req.params.id);
          if (!payment) throw new HttpError(404, 'Payment record not found.');

          const now = new Date().toISOString();
          payment.status = decision;
          payment.verificationMethod = 'Manual Review';
          payment.verifiedBy = admin.name;
          payment.verifiedById = admin.id;
          payment.verifiedAt = now;
          payment.adminNotes = String(adminNotes || payment.adminNotes || '').trim();
          payment.updatedAt = now;

          const app = db.applications.find((a) => a.id === payment.applicationId);
          if (app) {
            app.paymentStatus = decision;
            app.updatedAt = now;
            if (decision === 'Verified') {
              const prevStatus = app.status;
              if (app.status === 'Pending Payment' || app.status === 'Payment Submitted') {
                app.status = 'Under Review';
              } else if (app.status === 'Approved') {
                // If business was already approved waiting for payment, activate its subscription transactionally
                app.status = 'Active';
                app.activatedAt = now;
                const biz = db.businesses.find((b) => b.id === app.businessId);
                if (biz) {
                  biz.status = 'Active';
                  biz.updatedAt = now;
                  const sub = db.subscriptions.find((s) => s.id === biz.subscriptionId);
                  if (sub) {
                    sub.status = 'Active';
                    sub.lastPaymentId = payment.id;
                    sub.updatedAt = now;
                  }
                }
              }
              app.reviewHistory.unshift({
                id: `rev_${Date.now()}`,
                timestamp: now,
                actorId: admin.id,
                actorName: admin.name,
                actorRole: admin.roleName,
                action: 'Payment Verified',
                fromStatus: prevStatus,
                toStatus: app.status,
                notes: payment.adminNotes || `${payment.provider} reference ${payment.referenceNumber} verified.`,
              });
            }
          }

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: `PAYMENT_${decision.toUpperCase()}`,
            entityType: 'payment',
            entityId: payment.id,
            summary: `Marked payment ${payment.id} ($${payment.amount} ${payment.provider}) as ${decision}.`,
          });

          return { payment, application: app || null };
        });

        res.json(result);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // ============================================================================
  // 8. BUSINESSES & SUBSCRIPTIONS MANAGEMENT
  // ============================================================================
  router.get('/admin/businesses', requireAdminAuth, requirePermission('manage_businesses'), (_req, res) => {
    const db = readDb();
    const businesses = db.businesses.map((b) => ({
      ...b,
      subscription: db.subscriptions.find((s) => s.id === b.subscriptionId) || null,
    }));
    res.json({ businesses });
  });

  router.get('/admin/businesses/:id', requireAdminAuth, requirePermission('manage_businesses'), (req, res) => {
    const db = readDb();
    const business = db.businesses.find((b) => b.id === req.params.id);
    if (!business) return res.status(404).json({ error: 'Business not found.' });
    const subscription = db.subscriptions.find((s) => s.id === business.subscriptionId) || null;
    const payments = db.payments.filter((p) => p.businessId === business.id || p.applicationId === business.applicationId);
    const tickets = db.supportTickets.filter((t) => t.businessId === business.id);
    const logs = db.auditLogs.filter((l) => l.entityId === business.id || l.entityId === business.applicationId);
    return res.json({ business, subscription, payments, tickets, logs, plans: db.plans });
  });

  router.patch(
    '/admin/businesses/:id',
    requireAdminAuth,
    requirePermission('manage_businesses'),
    async (req: AuthedRequest, res) => {
      try {
        const { status, name, city, phone } = req.body ?? {};
        const admin = req.admin!;
        const updated = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.id === req.params.id);
          if (!biz) throw new HttpError(404, 'Business not found.');
          const now = new Date().toISOString();
          if (status === 'Active' || status === 'Suspended' || status === 'Pending Activation') {
            biz.status = status;
          }
          if (name) biz.name = String(name).trim();
          if (city) biz.city = String(city).trim();
          if (phone) biz.phone = String(phone).trim();
          biz.updatedAt = now;

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: status === 'Suspended' ? 'BUSINESS_SUSPENDED' : 'BUSINESS_UPDATED',
            entityType: 'business',
            entityId: biz.id,
            summary: `Updated business ${biz.name} (status: ${biz.status}).`,
          });
          return biz;
        });
        res.json({ business: updated });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.get('/admin/subscriptions', requireAdminAuth, requirePermission('manage_subscriptions'), (_req, res) => {
    const db = readDb();
    res.json({ subscriptions: db.subscriptions, plans: db.plans });
  });

  router.post(
    '/admin/businesses/:id/subscription',
    requireAdminAuth,
    requirePermission('manage_subscriptions'),
    async (req: AuthedRequest, res) => {
      try {
        const { action, planId, extendDays, billingCycle } = req.body ?? {};
        const admin = req.admin!;
        const updated = await runTransaction((db) => {
          const biz = db.businesses.find((b) => b.id === req.params.id);
          if (!biz) throw new HttpError(404, 'Business not found.');
          const sub = db.subscriptions.find((s) => s.id === biz.subscriptionId);
          if (!sub) throw new HttpError(404, 'Subscription not found.');

          const now = new Date().toISOString();
          if (action === 'change_plan' && planId) {
            const plan = db.plans.find((p) => p.id === planId);
            if (!plan) throw new HttpError(404, 'Target plan not found.');
            const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : sub.billingCycle;
            sub.planId = plan.id;
            sub.planName = plan.name;
            sub.billingCycle = cycle;
            sub.amount = computePlanPrice(plan, cycle);
          } else if (action === 'extend') {
            const days = Math.max(1, Number(extendDays) || 30);
            const baseMs = Math.max(Date.now(), new Date(sub.endDate).getTime());
            sub.endDate = addDaysIso(days, baseMs);
            if (sub.status === 'Expired' || sub.status === 'Past Due' || sub.status === 'Grace Period') {
              sub.status = 'Active';
            }
          } else if (action === 'renew') {
            const days = sub.billingCycle === 'annual' ? 365 : 30;
            const baseMs = Math.max(Date.now(), new Date(sub.endDate).getTime());
            sub.endDate = addDaysIso(days, baseMs);
            sub.status = 'Active';
            biz.status = 'Active';
          } else if (action === 'suspend') {
            sub.status = 'Suspended';
            biz.status = 'Suspended';
          } else if (action === 'cancel') {
            sub.status = 'Cancelled';
            sub.autoRenew = false;
          } else if (action === 'activate') {
            sub.status = 'Active';
            biz.status = 'Active';
          } else {
            throw new HttpError(400, 'Unsupported subscription action.');
          }
          sub.updatedAt = now;
          biz.updatedAt = now;

          appendAuditLog(db, {
            actorType: 'admin',
            actorId: admin.id,
            actorName: admin.name,
            actorRole: admin.roleName,
            action: `SUBSCRIPTION_${String(action).toUpperCase()}`,
            entityType: 'subscription',
            entityId: sub.id,
            summary: `Executed ${action} on ${biz.name} subscription (${sub.planName}, status: ${sub.status}).`,
          });
          return { business: biz, subscription: sub };
        });

        res.json(updated);
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // ============================================================================
  // 9. DYNAMIC PLANS & PRICING CRUD
  // ============================================================================
  router.get('/admin/plans', requireAdminAuth, (_req, res) => {
    const db = readDb();
    const plans = [...db.plans].sort((a, b) => a.displayOrder - b.displayOrder);
    res.json({ plans });
  });

  router.get('/admin/plans/:id', requireAdminAuth, (req, res) => {
    const db = readDb();
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    return res.json({ plan });
  });

  router.post('/admin/plans', requireAdminAuth, requirePermission('manage_plans'), async (req: AuthedRequest, res) => {
    try {
      const body = req.body ?? {};
      if (!body.name || body.monthlyPrice === undefined || body.annualPrice === undefined) {
        throw new HttpError(400, 'Plan name, monthly price, and annual price are required.');
      }
      const admin = req.admin!;
      const created = await runTransaction((db) => {
        const now = new Date().toISOString();
        const plan: PlanRecord = {
          id: `plan_${String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${crypto.randomInt(10, 99)}`,
          slug: String(body.slug || body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          name: String(body.name).trim(),
          tagline: String(body.tagline || '').trim(),
          currency: String(body.currency || 'USD').trim(),
          monthlyPrice: Math.max(0, Number(body.monthlyPrice)),
          annualPrice: Math.max(0, Number(body.annualPrice)),
          trialDays: Math.max(0, Number(body.trialDays ?? 14)),
          limits: {
            maxUsers: Math.max(1, Number(body.limits?.maxUsers ?? 5)),
            maxBranches: Math.max(1, Number(body.limits?.maxBranches ?? 1)),
            maxProducts: Math.max(10, Number(body.limits?.maxProducts ?? 500)),
            maxWarehouses: Math.max(1, Number(body.limits?.maxWarehouses ?? 1)),
            storageLimitMb: Math.max(100, Number(body.limits?.storageLimitMb ?? 500)),
          },
          features: Array.isArray(body.features) ? body.features.map(String).filter(Boolean) : [],
          moduleKeys: Array.isArray(body.moduleKeys) ? body.moduleKeys.map(String) : ['pos', 'sales', 'inventory'],
          supportLevel: String(body.supportLevel || 'Standard Support').trim(),
          highlighted: Boolean(body.highlighted),
          active: body.active !== false,
          displayOrder: Number(body.displayOrder) || db.plans.length + 1,
          updatedAt: now,
        };
        db.plans.push(plan);
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: admin.id,
          actorName: admin.name,
          actorRole: admin.roleName,
          action: 'PLAN_CREATED',
          entityType: 'plan',
          entityId: plan.id,
          summary: `Created plan ${plan.name} ($${plan.monthlyPrice}/mo, $${plan.annualPrice}/yr).`,
        });
        return plan;
      });
      res.status(201).json({ plan: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/plans/:id', requireAdminAuth, requirePermission('manage_plans'), async (req: AuthedRequest, res) => {
    try {
      const body = req.body ?? {};
      const admin = req.admin!;
      const updated = await runTransaction((db) => {
        const plan = db.plans.find((p) => p.id === req.params.id);
        if (!plan) throw new HttpError(404, 'Plan not found.');
        if (body.name !== undefined) plan.name = String(body.name).trim();
        if (body.tagline !== undefined) plan.tagline = String(body.tagline).trim();
        if (body.currency !== undefined) plan.currency = String(body.currency).trim();
        if (body.monthlyPrice !== undefined) plan.monthlyPrice = Math.max(0, Number(body.monthlyPrice));
        if (body.annualPrice !== undefined) plan.annualPrice = Math.max(0, Number(body.annualPrice));
        if (body.trialDays !== undefined) plan.trialDays = Math.max(0, Number(body.trialDays));
        if (body.limits && typeof body.limits === 'object') {
          plan.limits = {
            maxUsers: Math.max(1, Number(body.limits.maxUsers ?? plan.limits.maxUsers)),
            maxBranches: Math.max(1, Number(body.limits.maxBranches ?? plan.limits.maxBranches)),
            maxProducts: Math.max(1, Number(body.limits.maxProducts ?? plan.limits.maxProducts)),
            maxWarehouses: Math.max(1, Number(body.limits.maxWarehouses ?? plan.limits.maxWarehouses)),
            storageLimitMb: Math.max(50, Number(body.limits.storageLimitMb ?? plan.limits.storageLimitMb)),
          };
        }
        if (Array.isArray(body.features)) plan.features = body.features.map(String).filter(Boolean);
        if (Array.isArray(body.moduleKeys)) plan.moduleKeys = body.moduleKeys.map(String);
        if (body.supportLevel !== undefined) plan.supportLevel = String(body.supportLevel).trim();
        if (body.highlighted !== undefined) plan.highlighted = Boolean(body.highlighted);
        if (body.active !== undefined) plan.active = Boolean(body.active);
        if (body.displayOrder !== undefined) plan.displayOrder = Number(body.displayOrder);
        plan.updatedAt = new Date().toISOString();

        appendAuditLog(db, {
          actorType: 'admin',
          actorId: admin.id,
          actorName: admin.name,
          actorRole: admin.roleName,
          action: 'PLAN_UPDATED',
          entityType: 'plan',
          entityId: plan.id,
          summary: `Updated plan ${plan.name} ($${plan.monthlyPrice}/mo, $${plan.annualPrice}/yr, active: ${plan.active}).`,
        });
        return plan;
      });
      res.json({ plan: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 10. ADMIN USERS & ROLES RBAC
  // ============================================================================
  router.get('/admin/users', requireAdminAuth, requirePermission('manage_users_roles'), (_req, res) => {
    const db = readDb();
    res.json({
      users: db.adminUsers.map((u) => sanitizeAdminUser(u, db.roles)),
      roles: db.roles,
    });
  });

  router.post('/admin/users', requireAdminAuth, requirePermission('manage_users_roles'), async (req: AuthedRequest, res) => {
    try {
      const { name, email, phone, roleId, password } = req.body ?? {};
      if (!name || !email || !roleId || !password) {
        throw new HttpError(400, 'Name, email, role, and temporary password are required.');
      }
      if (String(password).length < 8) {
        throw new HttpError(400, 'Password must be at least 8 characters.');
      }
      const actor = req.admin!;
      const created = await runTransaction((db) => {
        const normalizedEmail = String(email).trim().toLowerCase();
        if (db.adminUsers.some((u) => u.email.toLowerCase() === normalizedEmail)) {
          throw new HttpError(409, 'An admin user with this email already exists.');
        }
        const role = db.roles.find((r) => r.id === roleId);
        if (!role) throw new HttpError(404, 'Selected role not found.');
        const { hash, salt } = hashPassword(String(password));
        const user: AdminUser = {
          id: `adm_${Date.now()}`,
          name: String(name).trim(),
          email: normalizedEmail,
          phone: String(phone || '').trim(),
          roleId: role.id,
          roleName: role.name,
          status: 'Active',
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: new Date().toISOString(),
        };
        db.adminUsers.push(user);
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'ADMIN_USER_CREATED',
          entityType: 'admin_user',
          entityId: user.id,
          summary: `Created admin user ${user.name} with role ${role.name}.`,
        });
        return sanitizeAdminUser(user, db.roles);
      });
      res.status(201).json({ user: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/users/:id', requireAdminAuth, requirePermission('manage_users_roles'), async (req: AuthedRequest, res) => {
    try {
      const { roleId, status } = req.body ?? {};
      const actor = req.admin!;
      const updated = await runTransaction((db) => {
        const user = db.adminUsers.find((u) => u.id === req.params.id);
        if (!user) throw new HttpError(404, 'Admin user not found.');
        if (roleId) {
          const role = db.roles.find((r) => r.id === roleId);
          if (!role) throw new HttpError(404, 'Role not found.');
          user.roleId = role.id;
          user.roleName = role.name;
        }
        if (status === 'Active' || status === 'Suspended') {
          if (user.id === actor.id && status === 'Suspended') {
            throw new HttpError(400, 'You cannot suspend your own active Super Admin session.');
          }
          user.status = status;
        }
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'ADMIN_USER_UPDATED',
          entityType: 'admin_user',
          entityId: user.id,
          summary: `Updated admin user ${user.name} (role: ${user.roleName}, status: ${user.status}).`,
        });
        return sanitizeAdminUser(user, db.roles);
      });
      res.json({ user: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/roles', requireAdminAuth, requirePermission('manage_users_roles'), (_req, res) => {
    const db = readDb();
    res.json({ roles: db.roles, allPermissions: ALL_PERMISSIONS });
  });

  router.post('/admin/roles', requireAdminAuth, requirePermission('manage_users_roles'), async (req: AuthedRequest, res) => {
    try {
      const { name, description, permissions } = req.body ?? {};
      if (!name || !Array.isArray(permissions)) {
        throw new HttpError(400, 'Role name and permissions list are required.');
      }
      const actor = req.admin!;
      const created = await runTransaction((db) => {
        const validPerms = permissions.filter((p: string) =>
          ALL_PERMISSIONS.includes(p as AdminPermission)
        ) as AdminPermission[];
        const role = {
          id: `role_${Date.now()}`,
          name: String(name).trim(),
          description: String(description || '').trim(),
          permissions: validPerms,
          isSystem: false,
          createdAt: new Date().toISOString(),
        };
        db.roles.push(role);
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'ROLE_CREATED',
          entityType: 'role',
          entityId: role.id,
          summary: `Created custom role ${role.name} with ${validPerms.length} permissions.`,
        });
        return role;
      });
      res.status(201).json({ role: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/roles/:id', requireAdminAuth, requirePermission('manage_users_roles'), async (req: AuthedRequest, res) => {
    try {
      const { permissions, description } = req.body ?? {};
      const actor = req.admin!;
      const updated = await runTransaction((db) => {
        const role = db.roles.find((r) => r.id === req.params.id);
        if (!role) throw new HttpError(404, 'Role not found.');
        if (role.id === 'role_super_admin') {
          throw new HttpError(403, 'Super Admin permissions are immutable to prevent platform lockout.');
        }
        if (Array.isArray(permissions)) {
          role.permissions = permissions.filter((p: string) =>
            ALL_PERMISSIONS.includes(p as AdminPermission)
          ) as AdminPermission[];
        }
        if (description !== undefined) role.description = String(description).trim();
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'ROLE_PERMISSIONS_UPDATED',
          entityType: 'role',
          entityId: role.id,
          summary: `Updated permissions for role ${role.name}.`,
        });
        return role;
      });
      res.json({ role: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ============================================================================
  // 11. SUPPORT, NOTIFICATIONS, REPORTS, IMMUTABLE AUDIT LOGS, SETTINGS
  // ============================================================================
  router.get('/admin/support', requireAdminAuth, requirePermission('manage_support'), (_req, res) => {
    const db = readDb();
    res.json({
      tickets: db.supportTickets,
      inquiries: db.contactInquiries,
      admins: db.adminUsers.map((u) => ({ id: u.id, name: u.name, roleName: u.roleName })),
    });
  });

  router.post('/admin/support/:id/reply', requireAdminAuth, requirePermission('manage_support'), async (req: AuthedRequest, res) => {
    try {
      const { message, status } = req.body ?? {};
      if (!message || !String(message).trim()) {
        throw new HttpError(400, 'Reply message is required.');
      }
      const actor = req.admin!;
      const ticket = await runTransaction((db) => {
        const t = db.supportTickets.find((item) => item.id === req.params.id);
        if (!t) throw new HttpError(404, 'Ticket not found.');
        const now = new Date().toISOString();
        t.replies.push({
          id: `rep_${Date.now()}`,
          senderType: 'admin',
          senderName: actor.name,
          message: String(message).trim(),
          createdAt: now,
        });
        if (status) t.status = status;
        else if (t.status === 'Open') t.status = 'In Progress';
        t.updatedAt = now;
        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'SUPPORT_TICKET_REPLIED',
          entityType: 'support',
          entityId: t.id,
          summary: `Replied to support ticket ${t.id} (status: ${t.status}).`,
        });
        return t;
      });
      res.json({ ticket });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.patch('/admin/support/:id', requireAdminAuth, requirePermission('manage_support'), async (req: AuthedRequest, res) => {
    try {
      const { status, assignedToId } = req.body ?? {};
      const actor = req.admin!;
      const ticket = await runTransaction((db) => {
        const t = db.supportTickets.find((item) => item.id === req.params.id);
        if (!t) throw new HttpError(404, 'Ticket not found.');
        if (status) t.status = status;
        if (assignedToId) {
          const assignee = db.adminUsers.find((a) => a.id === assignedToId);
          if (assignee) {
            t.assignedToId = assignee.id;
            t.assignedToName = assignee.name;
          }
        }
        t.updatedAt = new Date().toISOString();
        return t;
      });
      res.json({ ticket });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/admin/notifications', requireAdminAuth, (_req, res) => {
    const db = readDb();
    res.json({ notifications: db.notifications });
  });

  router.post(
    '/admin/notifications',
    requireAdminAuth,
    requirePermission('manage_notifications'),
    async (req: AuthedRequest, res) => {
      try {
        const { title, message, channel, audience } = req.body ?? {};
        if (!title || !message) {
          throw new HttpError(400, 'Notification title and message are required.');
        }
        const actor = req.admin!;
        const notif = await runTransaction((db) => {
          const item = {
            id: `notif_${Date.now()}`,
            audience: (audience === 'owner' || audience === 'broadcast' ? audience : 'broadcast') as
              | 'admin'
              | 'owner'
              | 'broadcast',
            channel: (channel === 'email' || channel === 'sms' ? channel : 'in_app') as 'in_app' | 'email' | 'sms',
            title: String(title).trim(),
            message: String(message).trim(),
            read: false,
            createdBy: actor.name,
            createdAt: new Date().toISOString(),
          };
          db.notifications.unshift(item);
          appendAuditLog(db, {
            actorType: 'admin',
            actorId: actor.id,
            actorName: actor.name,
            actorRole: actor.roleName,
            action: 'NOTIFICATION_DISPATCHED',
            entityType: 'settings',
            entityId: item.id,
            summary: `Sent ${item.channel} broadcast notification "${item.title}".`,
          });
          return item;
        });
        res.status(201).json({ notification: notif });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  router.get('/admin/reports', requireAdminAuth, requirePermission('view_reports'), (_req, res) => {
    const db = readDb();
    const byCountry: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    const byCity: Record<string, number> = {};
    for (const app of db.applications) {
      byCountry[app.businessInfo.country] = (byCountry[app.businessInfo.country] || 0) + 1;
      byCategory[app.businessInfo.category] = (byCategory[app.businessInfo.category] || 0) + 1;
      byCity[app.businessInfo.city] = (byCity[app.businessInfo.city] || 0) + 1;
    }

    const verifiedRevenue = db.payments
      .filter((p) => p.status === 'Verified')
      .reduce((acc, p) => acc + p.amount, 0);
    const failedPayments = db.payments.filter((p) => ['Failed', 'Rejected'].includes(p.status)).length;
    const cancelledSubs = db.subscriptions.filter((s) => ['Cancelled', 'Expired'].includes(s.status)).length;

    const expiringSoon = db.subscriptions.filter((s) => {
      const diff = new Date(s.endDate).getTime() - Date.now();
      return ['Active', 'Trialing'].includes(s.status) && diff <= 14 * 86400000;
    });

    res.json({
      summary: {
        totalApplications: db.applications.length,
        activatedBusinesses: db.businesses.filter((b) => b.status === 'Active').length,
        verifiedRevenue,
        failedOrRejectedPayments: failedPayments,
        cancelledOrExpiredSubscriptions: cancelledSubs,
        activeSubscriptions: db.subscriptions.filter((s) => ['Active', 'Trialing'].includes(s.status)).length,
      },
      planBreakdown: db.plans.map((p) => ({
        planName: p.name,
        subscribers: db.subscriptions.filter((s) => s.planId === p.id).length,
        revenue: db.payments
          .filter((pay) => pay.planId === p.id && pay.status === 'Verified')
          .reduce((s, pay) => s + pay.amount, 0),
      })),
      byCountry: Object.entries(byCountry).map(([name, count]) => ({ name, count })),
      byCategory: Object.entries(byCategory).map(([name, count]) => ({ name, count })),
      byCity: Object.entries(byCity).map(([name, count]) => ({ name, count })),
      expiringSoon,
    });
  });

  // Audit logs are strictly read-only — no mutation/delete routes exist
  router.get('/admin/audit-logs', requireAdminAuth, requirePermission('view_audit_logs'), (req, res) => {
    const db = readDb();
    const { entityType, search } = req.query;
    let logs = [...db.auditLogs];
    if (entityType && entityType !== 'all') {
      logs = logs.filter((l) => l.entityType === entityType);
    }
    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      logs = logs.filter(
        (l) =>
          l.summary.toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.entityId.toLowerCase().includes(q)
      );
    }
    res.json({ auditLogs: logs });
  });

  router.get('/admin/settings', requireAdminAuth, requirePermission('manage_settings'), (_req, res) => {
    const db = readDb();
    res.json({ settings: db.settings });
  });

  router.patch('/admin/settings', requireAdminAuth, requirePermission('manage_settings'), async (req: AuthedRequest, res) => {
    try {
      const patch = req.body ?? {};
      const actor = req.admin!;
      const updated = await runTransaction((db) => {
        const s = db.settings;
        if (patch.platform) s.platform = { ...s.platform, ...patch.platform };
        if (patch.registration) s.registration = { ...s.registration, ...patch.registration };
        if (patch.payments) s.payments = { ...s.payments, ...patch.payments };
        if (patch.subscriptions) s.subscriptions = { ...s.subscriptions, ...patch.subscriptions };
        if (patch.notifications) s.notifications = { ...s.notifications, ...patch.notifications };
        if (patch.emailTemplates) s.emailTemplates = { ...s.emailTemplates, ...patch.emailTemplates };
        if (patch.smsSettings) s.smsSettings = { ...s.smsSettings, ...patch.smsSettings };
        if (patch.securitySettings) s.securitySettings = { ...s.securitySettings, ...patch.securitySettings };
        if (patch.languages) s.languages = { ...s.languages, ...patch.languages };
        if (patch.currencies) s.currencies = { ...s.currencies, ...patch.currencies };
        if (patch.localization) s.localization = { ...s.localization, ...patch.localization };
        if (patch.systemConfig) s.systemConfig = { ...s.systemConfig, ...patch.systemConfig };

        appendAuditLog(db, {
          actorType: 'admin',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleName,
          action: 'PLATFORM_SETTINGS_UPDATED',
          entityType: 'settings',
          entityId: 'platform_settings',
          summary: `Updated platform settings sections (${Object.keys(patch).join(', ')}).`,
        });
        return s;
      });
      res.json({ settings: updated });
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}
