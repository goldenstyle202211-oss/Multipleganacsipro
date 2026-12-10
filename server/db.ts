import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AdminPermission,
  AdminRole,
  AdminUser,
  AuditLogEntry,
  BusinessApplication,
  BusinessRecord,
  BusinessWorkspaceRecord,
  CashRegisterShift,
  ContactInquiry,
  OtpChallenge,
  OwnerAccount,
  PaymentRecord,
  PlanRecord,
  PlatformDatabase,
  PlatformNotification,
  PlatformSettings,
  StaffAccount,
  SubscriptionRecord,
  SupportTicketRecord,
} from './types';
import { hashPassword } from './auth';
import { checkErpTablesReady, syncWorkspaceEntitiesToSupabase } from './erpSync';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'ganacsipro-data')
  : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'platform.db.json');

export const ALL_PERMISSIONS: AdminPermission[] = [
  'view_applications',
  'manage_applications',
  'approve_applications',
  'request_changes',
  'reject_applications',
  'view_payments',
  'verify_payments',
  'manage_businesses',
  'manage_subscriptions',
  'manage_plans',
  'manage_users_roles',
  'manage_support',
  'manage_notifications',
  'view_reports',
  'view_audit_logs',
  'manage_settings',
];

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function buildDefaultSettings(): PlatformSettings {
  return {
    platform: {
      brandName: 'GanacsiPro',
      supportEmail: 'support@ganacsipro.com',
      supportPhone: '+252 63 4000100',
      defaultTimezone: 'Africa/Mogadishu',
      maintenanceMode: false,
    },
    registration: {
      requirePhoneVerification: false,
      requireEmailVerification: false,
      allowDraftSave: true,
      autoAssignReviewer: true,
    },
    payments: {
      requireVerifiedPaymentBeforeActivation: true,
      zaad: {
        enabled: true,
        merchantNumber: '*880*412900*AMOUNT#',
        accountName: 'GanacsiPro Commerce Ltd',
        instructions: 'Dial *880*412900*AMOUNT# from your registered ZAAD line and enter the transaction reference below.',
      },
      edahab: {
        enabled: true,
        merchantNumber: '*712*650112*AMOUNT#',
        accountName: 'GanacsiPro Commerce Ltd',
        instructions: 'Send payment via eDahab Merchant 650112 and submit your eDahab confirmation code.',
      },
      bankTransfer: {
        enabled: true,
        bankName: 'Dahabshiil Bank International',
        accountNumber: 'DBI-0049-8821-01',
        accountName: 'GanacsiPro Platform Services',
        swiftCode: 'DAHBDJDJ',
        instructions: 'Transfer the invoice total in USD, include your Application ID in the narrative, and upload the receipt.',
      },
    },
    subscriptions: {
      gracePeriodDays: 5,
      expiryReminderDaysBefore: 7,
      allowSelfServiceTrial: true,
    },
    notifications: {
      notifyOnNewApplication: true,
      notifyOnPaymentSubmitted: true,
      notifyOnApproval: true,
    },
    emailTemplates: {
      verificationSubject: 'Verify your GanacsiPro Owner Account',
      approvalSubject: 'Your GanacsiPro Business Application Is Approved',
      changesRequestedSubject: 'Action Required: Updates Requested for Your Application',
      rejectionSubject: 'Update Regarding Your GanacsiPro Application',
    },
    smsSettings: {
      senderId: 'GanacsiPro',
      providerLabel: 'Somtel / Telesom HTTP SMS Gateway',
      otpTemplate: 'Your GanacsiPro verification code is {{CODE}}. Valid for 10 minutes.',
    },
    securitySettings: {
      otpExpiryMinutes: 10,
      otpMaxAttempts: 5,
      sessionTtlHours: 24,
      enforceStrongPasswords: true,
    },
    rolesAndPermissionsNote: 'Least-privilege RBAC enforced server-side on every administrative route.',
    languages: {
      defaultLanguage: 'so',
      supported: [
        { code: 'so', name: 'Somali', nativeName: 'Af-Soomaali', enabled: true },
        { code: 'en', name: 'English', nativeName: 'English', enabled: true },
      ],
    },
    currencies: {
      defaultCurrency: 'USD',
      items: [
        { code: 'USD', name: 'US Dollar', symbol: '$', rateToUsd: 1, enabled: true },
        { code: 'SOS', name: 'Somali Shilling', symbol: 'SOS', rateToUsd: 570, enabled: true },
        { code: 'SLS', name: 'Somaliland Shilling', symbol: 'SLS', rateToUsd: 8500, enabled: true },
      ],
    },
    localization: {
      defaultCountry: 'Somalia',
      supportedCountries: ['Somalia', 'Somaliland', 'Djibouti', 'Ethiopia', 'Kenya'],
      defaultTimezone: 'Africa/Mogadishu',
      dateFormat: 'DD MMM YYYY',
    },
    systemConfig: {
      maxUploadSizeMb: 5,
      apiVersion: '2026.1',
      auditRetentionDays: 365,
    },
  };
}

function buildDefaultPlans(): PlanRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'plan_starter',
      slug: 'starter',
      name: 'Starter',
      tagline: 'Single-branch POS, inventory, and daily cash control.',
      currency: 'USD',
      monthlyPrice: 19,
      annualPrice: 180,
      trialDays: 14,
      limits: {
        maxUsers: 3,
        maxBranches: 1,
        maxProducts: 500,
        maxWarehouses: 1,
        storageLimitMb: 500,
      },
      features: [
        'Fast POS counter & 58mm/80mm receipts',
        'Inventory tracking up to 500 SKUs',
        'Sales, purchases & supplier directory',
        'Customer credit notes & daily summaries',
        'Offline Mobile app sync',
      ],
      moduleKeys: ['pos', 'sales', 'inventory', 'customers', 'suppliers', 'reports', 'offline-mobile'],
      supportLevel: 'Standard Email Support',
      highlighted: false,
      active: true,
      displayOrder: 1,
      updatedAt: now,
    },
    {
      id: 'plan_growth',
      slug: 'growth',
      name: 'Growth',
      tagline: 'Multi-branch trade with customer debts, CRM, and accounting.',
      currency: 'USD',
      monthlyPrice: 39,
      annualPrice: 374,
      trialDays: 14,
      limits: {
        maxUsers: 10,
        maxBranches: 3,
        maxProducts: 3000,
        maxWarehouses: 3,
        storageLimitMb: 2048,
      },
      features: [
        'Up to 3 branches & 3 linked warehouses',
        'Customer debt ledger & ZAAD/eDahab tracking',
        'Double-entry Finance & Accounting reports',
        'CRM loyalty & supplier purchase orders',
        'AI Assistant business summaries',
      ],
      moduleKeys: [
        'pos',
        'sales',
        'inventory',
        'purchases',
        'finance',
        'accounting',
        'crm',
        'customers',
        'suppliers',
        'reports',
        'ai-assistant',
        'offline-mobile',
      ],
      supportLevel: 'Priority WhatsApp & Ticket Support',
      highlighted: true,
      active: true,
      displayOrder: 2,
      updatedAt: now,
    },
    {
      id: 'plan_professional',
      slug: 'professional',
      name: 'Professional',
      tagline: 'Complete enterprise operations with payroll, roles, and multi-warehouse transfers.',
      currency: 'USD',
      monthlyPrice: 79,
      annualPrice: 758,
      trialDays: 14,
      limits: {
        maxUsers: 25,
        maxBranches: 10,
        maxProducts: 15000,
        maxWarehouses: 10,
        storageLimitMb: 10240,
      },
      features: [
        'Up to 10 branches & inter-warehouse transfers',
        'Employees, attendance & full payroll runs',
        'Role-based staff permissions & audit trail',
        'Full P&L, Balance Sheet & Cash Flow statements',
        'AI forecasting & restock alerts',
      ],
      moduleKeys: [
        'pos',
        'sales',
        'inventory',
        'purchases',
        'finance',
        'accounting',
        'crm',
        'customers',
        'suppliers',
        'employees',
        'payroll',
        'reports',
        'ai-assistant',
        'offline-mobile',
      ],
      supportLevel: 'Dedicated Account Onboarding',
      highlighted: false,
      active: true,
      displayOrder: 3,
      updatedAt: now,
    },
    {
      id: 'plan_enterprise',
      slug: 'enterprise',
      name: 'Enterprise',
      tagline: 'High-volume distribution networks with custom limits and SLA.',
      currency: 'USD',
      monthlyPrice: 149,
      annualPrice: 1430,
      trialDays: 30,
      limits: {
        maxUsers: 999,
        maxBranches: 50,
        maxProducts: 100000,
        maxWarehouses: 50,
        storageLimitMb: 51200,
      },
      features: [
        'Up to 50 branches & 999 team accounts',
        'Unlimited catalog & batch/serial tracking',
        'Custom tax, USD/SOS/SLS multi-currency rules',
        'Full RBAC security & compliance exports',
        '24/7 SLA & dedicated migration engineer',
      ],
      moduleKeys: [
        'pos',
        'sales',
        'inventory',
        'purchases',
        'finance',
        'accounting',
        'crm',
        'customers',
        'suppliers',
        'employees',
        'payroll',
        'reports',
        'ai-assistant',
        'offline-mobile',
      ],
      supportLevel: '24/7 Dedicated Enterprise SLA',
      highlighted: false,
      active: true,
      displayOrder: 4,
      updatedAt: now,
    },
  ];
}

function buildDefaultRoles(): AdminRole[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'role_super_admin',
      name: 'Super Admin',
      description: 'Full unrestricted control across plans, security, approvals, payments, and settings.',
      permissions: [...ALL_PERMISSIONS],
      isSystem: true,
      createdAt: now,
    },
    {
      id: 'role_platform_admin',
      name: 'Platform Admin',
      description: 'Manages businesses, subscriptions, plans, support, and platform reports.',
      permissions: [
        'view_applications',
        'manage_applications',
        'manage_businesses',
        'manage_subscriptions',
        'manage_plans',
        'view_payments',
        'manage_support',
        'manage_notifications',
        'view_reports',
        'view_audit_logs',
      ],
      isSystem: true,
      createdAt: now,
    },
    {
      id: 'role_finance_admin',
      name: 'Finance Admin',
      description: 'Verifies Zaad, eDahab, and bank transfer payments and oversees subscriptions & revenue.',
      permissions: [
        'view_applications',
        'view_payments',
        'verify_payments',
        'manage_subscriptions',
        'manage_plans',
        'view_reports',
        'view_audit_logs',
      ],
      isSystem: true,
      createdAt: now,
    },
    {
      id: 'role_reviewer',
      name: 'Application Reviewer',
      description: 'Reviews business registration dossiers, requests corrections, approves or rejects applications.',
      permissions: [
        'view_applications',
        'manage_applications',
        'approve_applications',
        'request_changes',
        'reject_applications',
        'view_payments',
        'view_reports',
      ],
      isSystem: true,
      createdAt: now,
    },
    {
      id: 'role_support_admin',
      name: 'Support Admin',
      description: 'Handles merchant tickets, notifications, and workspace support without altering pricing or audit logs.',
      permissions: [
        'view_applications',
        'manage_businesses',
        'view_payments',
        'manage_support',
        'manage_notifications',
        'view_reports',
      ],
      isSystem: true,
      createdAt: now,
    },
  ];
}

function maybeBuildEnvRootAdmin(): AdminUser | null {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (!envPasscode || envPasscode.length < 6) return null;
  const { hash, salt } = hashPassword(envPasscode);
  return {
    id: 'adm_root',
    name: 'Platform Super Admin',
    email: 'admin@ganacsipro.com',
    phone: '+252 63 4000100',
    roleId: 'role_super_admin',
    roleName: 'Super Admin',
    status: 'Active',
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: daysAgoIso(30),
  };
}

function buildInitialSeedData(): PlatformDatabase {
  const roles = buildDefaultRoles();
  const plans = buildDefaultPlans();
  const settings = buildDefaultSettings();
  const rootAdmin = maybeBuildEnvRootAdmin();

  return {
    plans,
    roles,
    adminUsers: rootAdmin ? [rootAdmin] : [],
    ownerAccounts: [],
    staffAccounts: [],
    cashRegisterShifts: [],
    otpChallenges: [],
    applications: [],
    payments: [],
    businesses: [],
    subscriptions: [],
    supportTickets: [],
    notifications: [],
    auditLogs: [],
    contactInquiries: [],
    workspaces: [],
    settings,
  };
}

let cachedDb: PlatformDatabase | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();
let supabaseClient: SupabaseClient | null = null;
let storageMode: 'local' | 'supabase' = 'local';
let supabaseConfigured = false;
let schemaReady = false;
let workspaceTableReady = false;
let erpTablesReady = false;
let storageDiagnostic = 'not_initialized';
let keyRoleHint = 'none';

export interface StorageStatus {
  mode: 'local' | 'supabase';
  configured: boolean;
  schemaReady: boolean;
  workspaceTableReady: boolean;
  erpTablesReady: boolean;
  keyRole: string;
  diagnostic: string;
}

export function getStorageStatus(): StorageStatus {
  return {
    mode: storageMode,
    configured: supabaseConfigured,
    schemaReady,
    workspaceTableReady,
    erpTablesReady,
    keyRole: keyRoleHint,
    diagnostic: storageDiagnostic,
  };
}

function normalizeSupabaseUrl(raw: string): string | null {
  let cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    // Convert copied Supabase Dashboard or Management API URLs into the Project API origin
    if (host === 'supabase.com' || host === 'www.supabase.com' || host === 'app.supabase.com') {
      const match = parsed.pathname.match(/\/project\/([a-z0-9]{15,32})/i);
      if (match?.[1]) {
        return `https://${match[1].toLowerCase()}.supabase.co`;
      }
      return null;
    }
    if (host === 'api.supabase.com') {
      const match = parsed.pathname.match(/\/projects\/([a-z0-9]{15,32})/i);
      if (match?.[1]) {
        return `https://${match[1].toLowerCase()}.supabase.co`;
      }
      return null;
    }
    // Strip any accidental /rest/v1, trailing slash, or extra path segments from Project URL
    return parsed.origin;
  } catch {
    return null;
  }
}

function normalizeSecretKey(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim();
}

function sanitizeErrorForStatus(message: string): string {
  return message
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]')
    .replace(/sb_[a-z]+_[A-Za-z0-9_-]+/g, '[key]')
    .slice(0, 160);
}

function classifySupabaseKeyRole(key: string): string {
  if (key.startsWith('sb_publishable_')) return 'publishable_anon';
  if (key.startsWith('sb_secret_')) return 'secret_service_role';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: string };
      if (typeof payload.role === 'string') return `jwt_${payload.role}`;
    } catch {
      return 'jwt_unparsed';
    }
  }
  return 'unknown_format';
}

function createSupabaseClientFromEnv(): SupabaseClient | null {
  const rawUrl = process.env.SUPABASE_URL ?? '';
  const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const serviceRoleKey = normalizeSecretKey(rawKey);
  if (!rawUrl.trim() || !serviceRoleKey) {
    supabaseConfigured = false;
    keyRoleHint = 'none';
    storageDiagnostic = 'missing_env';
    return null;
  }

  keyRoleHint = classifySupabaseKeyRole(serviceRoleKey);

  const normalizedUrl = normalizeSupabaseUrl(rawUrl);
  if (!normalizedUrl) {
    supabaseConfigured = false;
    storageDiagnostic = 'invalid_supabase_url_format';
    return null;
  }

  supabaseConfigured = true;
  return createClient(normalizedUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function loadLocalDbOrSeed(): PlatformDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PlatformDatabase;
      if (!Array.isArray(parsed.workspaces)) {
        parsed.workspaces = [];
      }
      if (!Array.isArray(parsed.staffAccounts)) {
        parsed.staffAccounts = [];
      }
      if (!Array.isArray(parsed.cashRegisterShifts)) {
        parsed.cashRegisterShifts = [];
      }
      if (parsed.adminUsers.length === 0) {
        const rootAdmin = maybeBuildEnvRootAdmin();
        if (rootAdmin) parsed.adminUsers.push(rootAdmin);
      }
      return parsed;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  const initial = buildInitialSeedData();
  persistAtomically(initial);
  return initial;
}

async function fetchAllTableRows<T>(
  client: SupabaseClient,
  table: string,
  orderBy?: { column: string; ascending: boolean }
): Promise<T[]> {
  const pageSize = 1000;
  const results: T[] = [];
  let from = 0;

  while (true) {
    let query = client.from(table).select('data').range(from, from + pageSize - 1);
    if (orderBy) {
      query = query.order(orderBy.column, { ascending: orderBy.ascending });
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(`Supabase read failed (${table}): ${error.message}`);
    }
    const rows = (data ?? []) as Array<{ data: T }>;
    for (const row of rows) {
      if (row && row.data !== undefined && row.data !== null) {
        results.push(row.data);
      }
    }
    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return results;
}

async function upsertInBatches(
  client: SupabaseClient,
  table: string,
  rows: Record<string, unknown>[]
): Promise<void> {
  const batchSize = 200;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const { error } = await client.from(table).upsert(chunk, { onConflict: 'id' });
    if (error) {
      throw new Error(`Supabase upsert failed (${table}): ${error.message}`);
    }
  }
}

async function deleteByIdsInBatches(
  client: SupabaseClient,
  table: string,
  ids: string[]
): Promise<void> {
  const batchSize = 200;
  for (let i = 0; i < ids.length; i += batchSize) {
    const chunk = ids.slice(i, i + batchSize);
    const { error } = await client.from(table).delete().in('id', chunk);
    if (error) {
      throw new Error(`Supabase delete failed (${table}): ${error.message}`);
    }
  }
}

type RowBuilder<T> = (item: T) => Record<string, unknown>;

async function syncCollectionDiff<T extends { id: string }>(
  client: SupabaseClient,
  table: string,
  prevItems: T[],
  nextItems: T[],
  buildRow: RowBuilder<T>
): Promise<void> {
  const prevSerialized = new Map<string, string>();
  for (const item of prevItems) {
    prevSerialized.set(item.id, JSON.stringify(item));
  }

  const nextIds = new Set<string>();
  const rowsToUpsert: Record<string, unknown>[] = [];
  for (const item of nextItems) {
    nextIds.add(item.id);
    if (prevSerialized.get(item.id) !== JSON.stringify(item)) {
      rowsToUpsert.push(buildRow(item));
    }
  }

  const idsToDelete: string[] = [];
  for (const item of prevItems) {
    if (!nextIds.has(item.id)) {
      idsToDelete.push(item.id);
    }
  }

  if (rowsToUpsert.length > 0) {
    await upsertInBatches(client, table, rowsToUpsert);
  }
  if (idsToDelete.length > 0) {
    await deleteByIdsInBatches(client, table, idsToDelete);
  }
}

const ROW_BUILDERS = {
  plans: (p: PlanRecord) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    active: p.active,
    display_order: p.displayOrder,
    updated_at: p.updatedAt,
    data: p,
  }),
  admin_roles: (r: AdminRole) => ({
    id: r.id,
    name: r.name,
    is_system: r.isSystem,
    created_at: r.createdAt,
    data: r,
  }),
  admin_users: (u: AdminUser) => ({
    id: u.id,
    email: u.email,
    role_id: u.roleId,
    status: u.status,
    created_at: u.createdAt,
    data: u,
  }),
  owner_accounts: (o: OwnerAccount) => ({
    id: o.id,
    email: o.email,
    phone: o.phone,
    created_at: o.createdAt,
    updated_at: o.updatedAt,
    data: o,
  }),
  otp_challenges: (c: OtpChallenge) => ({
    id: c.id,
    owner_id: c.ownerId,
    channel: c.channel,
    target: c.target,
    expires_at: c.expiresAt,
    created_at: c.createdAt,
    data: c,
  }),
  applications: (a: BusinessApplication) => ({
    id: a.id,
    owner_id: a.ownerId,
    status: a.status,
    payment_status: a.paymentStatus,
    business_id: a.businessId ?? null,
    created_at: a.createdAt,
    updated_at: a.updatedAt,
    data: a,
  }),
  payments: (p: PaymentRecord) => ({
    id: p.id,
    invoice_number: p.invoiceNumber,
    application_id: p.applicationId,
    business_id: p.businessId ?? null,
    status: p.status,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    data: p,
  }),
  businesses: (b: BusinessRecord) => ({
    id: b.id,
    organization_id: b.organizationId,
    application_id: b.applicationId,
    owner_id: b.ownerId,
    status: b.status,
    subscription_id: b.subscriptionId,
    created_at: b.createdAt,
    updated_at: b.updatedAt,
    data: b,
  }),
  subscriptions: (s: SubscriptionRecord) => ({
    id: s.id,
    business_id: s.businessId,
    application_id: s.applicationId,
    plan_id: s.planId,
    status: s.status,
    end_date: s.endDate,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    data: s,
  }),
  support_tickets: (t: SupportTicketRecord) => ({
    id: t.id,
    business_id: t.businessId ?? null,
    status: t.status,
    priority: t.priority,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
    data: t,
  }),
  notifications: (n: PlatformNotification) => ({
    id: n.id,
    audience: n.audience,
    target_owner_id: n.targetOwnerId ?? null,
    read: n.read,
    created_at: n.createdAt,
    data: n,
  }),
  audit_logs: (l: AuditLogEntry) => ({
    id: l.id,
    actor_type: l.actorType,
    entity_type: l.entityType,
    entity_id: l.entityId,
    timestamp: l.timestamp,
    data: l,
  }),
  contact_inquiries: (c: ContactInquiry) => ({
    id: c.id,
    email: c.email,
    created_at: c.createdAt,
    data: c,
  }),
  business_workspaces: (w: BusinessWorkspaceRecord) => ({
    id: w.id,
    owner_id: w.ownerId,
    business_id: w.businessId ?? null,
    updated_at: w.updatedAt,
    app_state: w.appState ?? {},
    biz_data: w.bizData ?? {},
    data: w,
  }),
  staff_accounts: (s: StaffAccount) => ({
    id: s.id,
    owner_id: s.ownerId,
    business_id: s.businessId ?? null,
    email: s.email,
    phone: s.phone,
    role: s.role,
    status: s.status,
    updated_at: s.updatedAt,
    data: s,
  }),
  cash_register_shifts: (z: CashRegisterShift) => ({
    id: z.id,
    owner_id: z.ownerId,
    business_id: z.businessId ?? null,
    code: z.code,
    status: z.status,
    opened_at: z.openedAt,
    closed_at: z.closedAt ?? null,
    data: z,
  }),
};

async function persistSupabaseDiff(
  client: SupabaseClient,
  prev: PlatformDatabase,
  next: PlatformDatabase
): Promise<void> {
  await Promise.all([
    syncCollectionDiff(client, 'plans', prev.plans, next.plans, ROW_BUILDERS.plans),
    syncCollectionDiff(client, 'admin_roles', prev.roles, next.roles, ROW_BUILDERS.admin_roles),
    syncCollectionDiff(client, 'admin_users', prev.adminUsers, next.adminUsers, ROW_BUILDERS.admin_users),
    syncCollectionDiff(client, 'owner_accounts', prev.ownerAccounts, next.ownerAccounts, ROW_BUILDERS.owner_accounts),
    syncCollectionDiff(client, 'otp_challenges', prev.otpChallenges, next.otpChallenges, ROW_BUILDERS.otp_challenges),
    syncCollectionDiff(client, 'applications', prev.applications, next.applications, ROW_BUILDERS.applications),
    syncCollectionDiff(client, 'payments', prev.payments, next.payments, ROW_BUILDERS.payments),
    syncCollectionDiff(client, 'businesses', prev.businesses, next.businesses, ROW_BUILDERS.businesses),
    syncCollectionDiff(client, 'subscriptions', prev.subscriptions, next.subscriptions, ROW_BUILDERS.subscriptions),
    syncCollectionDiff(client, 'support_tickets', prev.supportTickets, next.supportTickets, ROW_BUILDERS.support_tickets),
    syncCollectionDiff(client, 'notifications', prev.notifications, next.notifications, ROW_BUILDERS.notifications),
    syncCollectionDiff(client, 'audit_logs', prev.auditLogs, next.auditLogs, ROW_BUILDERS.audit_logs),
    syncCollectionDiff(client, 'contact_inquiries', prev.contactInquiries, next.contactInquiries, ROW_BUILDERS.contact_inquiries),
    (async () => {
      try {
        await syncCollectionDiff(
          client,
          'business_workspaces',
          prev.workspaces,
          next.workspaces,
          ROW_BUILDERS.business_workspaces
        );
        workspaceTableReady = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('business_workspaces') || msg.includes('schema cache')) {
          workspaceTableReady = false;
        } else {
          throw err;
        }
      }
      if (JSON.stringify(prev.workspaces) !== JSON.stringify(next.workspaces)) {
        try {
          erpTablesReady = await syncWorkspaceEntitiesToSupabase(client, prev.workspaces, next.workspaces);
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          console.info(`ERP entity tables sync skipped (${sanitizeErrorForStatus(msg)})`);
        }
      }
    })(),
    (async () => {
      try {
        await syncCollectionDiff(
          client,
          'staff_accounts',
          prev.staffAccounts || [],
          next.staffAccounts || [],
          ROW_BUILDERS.staff_accounts
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('staff_accounts') && !msg.includes('schema cache') && !msg.includes('does not exist')) {
          console.info(`Staff accounts table sync skipped (${sanitizeErrorForStatus(msg)})`);
        }
      }
    })(),
    (async () => {
      try {
        await syncCollectionDiff(
          client,
          'cash_register_shifts',
          prev.cashRegisterShifts || [],
          next.cashRegisterShifts || [],
          ROW_BUILDERS.cash_register_shifts
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('cash_register_shifts') && !msg.includes('schema cache') && !msg.includes('does not exist')) {
          console.info(`Z-report shifts table sync skipped (${sanitizeErrorForStatus(msg)})`);
        }
      }
    })(),
    JSON.stringify(prev.settings) !== JSON.stringify(next.settings)
      ? upsertInBatches(client, 'platform_settings', [
          { id: 'default', updated_at: new Date().toISOString(), data: next.settings },
        ])
      : Promise.resolve(),
  ]);
}

async function seedFullDatabaseToSupabase(client: SupabaseClient, db: PlatformDatabase): Promise<void> {
  const emptyDb: PlatformDatabase = {
    plans: [],
    roles: [],
    adminUsers: [],
    ownerAccounts: [],
    staffAccounts: [],
    cashRegisterShifts: [],
    otpChallenges: [],
    applications: [],
    payments: [],
    businesses: [],
    subscriptions: [],
    supportTickets: [],
    notifications: [],
    auditLogs: [],
    contactInquiries: [],
    workspaces: [],
    settings: {} as PlatformSettings,
  };
  await persistSupabaseDiff(client, emptyDb, db);
}

async function hydrateFromSupabase(client: SupabaseClient): Promise<PlatformDatabase> {
  const [
    plans,
    roles,
    adminUsers,
    ownerAccounts,
    otpChallenges,
    applications,
    payments,
    businesses,
    subscriptions,
    supportTickets,
    notifications,
    auditLogs,
    contactInquiries,
    settingsRes,
  ] = await Promise.all([
    fetchAllTableRows<PlanRecord>(client, 'plans', { column: 'display_order', ascending: true }),
    fetchAllTableRows<AdminRole>(client, 'admin_roles', { column: 'created_at', ascending: true }),
    fetchAllTableRows<AdminUser>(client, 'admin_users', { column: 'created_at', ascending: true }),
    fetchAllTableRows<OwnerAccount>(client, 'owner_accounts', { column: 'created_at', ascending: false }),
    fetchAllTableRows<OtpChallenge>(client, 'otp_challenges', { column: 'created_at', ascending: false }),
    fetchAllTableRows<BusinessApplication>(client, 'applications', { column: 'created_at', ascending: false }),
    fetchAllTableRows<PaymentRecord>(client, 'payments', { column: 'created_at', ascending: false }),
    fetchAllTableRows<BusinessRecord>(client, 'businesses', { column: 'created_at', ascending: false }),
    fetchAllTableRows<SubscriptionRecord>(client, 'subscriptions', { column: 'created_at', ascending: false }),
    fetchAllTableRows<SupportTicketRecord>(client, 'support_tickets', { column: 'created_at', ascending: false }),
    fetchAllTableRows<PlatformNotification>(client, 'notifications', { column: 'created_at', ascending: false }),
    fetchAllTableRows<AuditLogEntry>(client, 'audit_logs', { column: 'timestamp', ascending: false }),
    fetchAllTableRows<ContactInquiry>(client, 'contact_inquiries', { column: 'created_at', ascending: false }),
    client.from('platform_settings').select('data').eq('id', 'default').maybeSingle(),
  ]);

  if (settingsRes.error) {
    throw new Error(`Supabase read failed (platform_settings): ${settingsRes.error.message}`);
  }

  let workspaces: BusinessWorkspaceRecord[] = [];
  try {
    workspaces = await fetchAllTableRows<BusinessWorkspaceRecord>(client, 'business_workspaces', {
      column: 'updated_at',
      ascending: false,
    });
    workspaceTableReady = true;
  } catch {
    workspaceTableReady = false;
  }

  let staffAccounts: StaffAccount[] = [];
  try {
    staffAccounts = await fetchAllTableRows<StaffAccount>(client, 'staff_accounts', {
      column: 'updated_at',
      ascending: false,
    });
  } catch {
    staffAccounts = [];
  }

  let cashRegisterShifts: CashRegisterShift[] = [];
  try {
    cashRegisterShifts = await fetchAllTableRows<CashRegisterShift>(client, 'cash_register_shifts', {
      column: 'opened_at',
      ascending: false,
    });
  } catch {
    cashRegisterShifts = [];
  }

  try {
    erpTablesReady = await checkErpTablesReady(client);
    if (erpTablesReady && workspaces.length > 0) {
      void syncWorkspaceEntitiesToSupabase(client, [], workspaces).catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        console.info(`Initial ERP sync skipped (${sanitizeErrorForStatus(msg)})`);
      });
    }
  } catch {
    erpTablesReady = false;
  }

  const isBrandNewSupabase = plans.length === 0 && roles.length === 0 && !settingsRes.data?.data;
  if (isBrandNewSupabase) {
    const initial = fs.existsSync(DB_FILE) ? loadLocalDbOrSeed() : buildInitialSeedData();
    await seedFullDatabaseToSupabase(client, initial);
    return initial;
  }

  const hydrated: PlatformDatabase = {
    plans: plans.length > 0 ? plans : buildDefaultPlans(),
    roles: roles.length > 0 ? roles : buildDefaultRoles(),
    adminUsers,
    ownerAccounts,
    staffAccounts,
    cashRegisterShifts,
    otpChallenges,
    applications,
    payments,
    businesses,
    subscriptions,
    supportTickets,
    notifications,
    auditLogs: auditLogs.slice(0, 2000),
    contactInquiries,
    workspaces,
    settings: (settingsRes.data?.data as PlatformSettings | undefined) ?? buildDefaultSettings(),
  };

  if (hydrated.adminUsers.length === 0) {
    const rootAdmin = maybeBuildEnvRootAdmin();
    if (rootAdmin) {
      hydrated.adminUsers.push(rootAdmin);
      await upsertInBatches(client, 'admin_users', [ROW_BUILDERS.admin_users(rootAdmin)]);
    }
  }

  return hydrated;
}

export async function initDb(): Promise<void> {
  const client = createSupabaseClientFromEnv();
  if (!client) {
    supabaseClient = null;
    storageMode = 'local';
    schemaReady = false;
    cachedDb = loadLocalDbOrSeed();
    console.info(`GanacsiPro storage mode: local (${storageDiagnostic}).`);
    return;
  }

  try {
    const hydrated = await hydrateFromSupabase(client);
    supabaseClient = client;
    storageMode = 'supabase';
    schemaReady = true;
    storageDiagnostic = 'connected';
    cachedDb = hydrated;
    console.info('GanacsiPro storage mode: Supabase PostgreSQL connected.');
  } catch (err) {
    supabaseClient = null;
    storageMode = 'local';
    schemaReady = false;
    cachedDb = loadLocalDbOrSeed();
    const message = err instanceof Error ? err.message : 'Unknown Supabase error';
    storageDiagnostic = sanitizeErrorForStatus(message);
    console.info(`GanacsiPro storage mode: local fallback (${storageDiagnostic}).`);
  }
}

function ensureDbLoaded(): PlatformDatabase {
  if (cachedDb) return cachedDb;
  cachedDb = loadLocalDbOrSeed();
  return cachedDb;
}

function persistAtomically(data: PlatformDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function readDb(): PlatformDatabase {
  return ensureDbLoaded();
}

export function runTransaction<T>(mutator: (db: PlatformDatabase) => T): Promise<T> {
  const exec = writeQueue.then(async () => {
    const current = ensureDbLoaded();
    // Deep clone snapshot so any thrown error rolls back completely without corrupting cached state
    const snapshot = structuredClone(current) as PlatformDatabase;
    const result = mutator(snapshot);
    if (storageMode === 'supabase' && supabaseClient) {
      await persistSupabaseDiff(supabaseClient, current, snapshot);
    } else {
      persistAtomically(snapshot);
    }
    cachedDb = snapshot;
    return result;
  });
  // Keep queue healthy even if an operation rejects
  writeQueue = exec.catch(() => undefined);
  return exec;
}

export function appendAuditLog(
  db: PlatformDatabase,
  entry: Omit<PlatformDatabase['auditLogs'][number], 'id' | 'timestamp'>
): void {
  db.auditLogs.unshift({
    id: `AUD-${Date.now()}-${crypto.randomInt(100, 999)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (db.auditLogs.length > 2000) {
    db.auditLogs.length = 2000;
  }
}
