import type {
  AdminPermission,
  AdminRole,
  AuditLogEntry,
  BillingCycle,
  BusinessApplication,
  BusinessRecord,
  BusinessWorkspaceRecord,
  CashRegisterShift,
  ContactInquiry,
  MethodTotals,
  OrganizationType,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
  PlanRecord,
  PlatformNotification,
  PlatformSettings,
  StaffRole,
  SubscriptionRecord,
  SupportTicketRecord,
} from '@/server/types';

export type {
  AdminPermission,
  AdminRole,
  AuditLogEntry,
  BillingCycle,
  BusinessApplication,
  BusinessRecord,
  BusinessWorkspaceRecord,
  CashRegisterShift,
  ContactInquiry,
  MethodTotals,
  OrganizationType,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
  PlanRecord,
  PlatformNotification,
  PlatformSettings,
  StaffRole,
  SubscriptionRecord,
  SupportTicketRecord,
};

export interface PublicStaffDto {
  id: string;
  ownerId: string;
  businessId?: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  branchId?: string;
  status: 'active' | 'inactive';
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScannedReceiptItem {
  name: string;
  sku?: string;
  qty: number;
  unit?: string;
  unitCost: number;
  lineTotal?: number;
}

export interface ScannedReceiptDto {
  supplierName?: string;
  invoiceNumber?: string;
  date?: string;
  currency?: string;
  discount?: number;
  tax?: number;
  shipping?: number;
  total?: number;
  items: ScannedReceiptItem[];
}

export interface PublicOwnerDto {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  phoneVerifiedAt?: string;
  emailVerifiedAt?: string;
  organizationId?: string;
  createdAt: string;
}

export interface PublicAdminDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId: string;
  roleName: string;
  status: 'Active' | 'Suspended';
  permissions: AdminPermission[];
  lastLoginAt?: string;
  createdAt: string;
}

export interface PublicMerchantSummary {
  id: string;
  slug?: string;
  name: string;
  category: string;
  city: string;
  country: string;
  logo?: string;
  planName: string;
  tagline?: string;
  productCount?: number;
}

export interface StorefrontProductVariantDto {
  id: string;
  name: string;
  price: number;
  wholesalePrice?: number;
  stock?: number;
  sku?: string;
}

export interface StorefrontProductDto {
  id: string;
  name: string;
  slug?: string;
  sku: string;
  categoryId: string;
  subCategory?: string;
  brand: string;
  description?: string;
  image?: string;
  images?: string[];
  sellingType: 'retail' | 'wholesale' | 'both';
  productType: 'single' | 'variable';
  price: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  wholesaleTiers?: { id: string; minQty: number; maxQty: number | null; unitPrice: number }[];
  discountType: 'none' | 'fixed' | 'percent';
  discountValue: number;
  unit: string;
  wholesaleUnit?: string;
  unitsPerPack: number;
  stock: number;
  trackInventory: boolean;
  emoji: string;
  warranty?: string;
  manufacturer?: string;
  variants: StorefrontProductVariantDto[];
}

export interface StorefrontCategoryDto {
  id: string;
  name: string;
  emoji: string;
  image?: string;
}

export interface StorefrontBranchDto {
  id: string;
  name: string;
  location: string;
  phone: string;
  isMain?: boolean;
}

export interface StorefrontServiceDto {
  id: string;
  name: string;
  category: string;
  price: number;
  duration: number;
  description: string;
}

export interface StorefrontDataResponse {
  store: {
    id: string;
    slug: string;
    name: string;
    legalName: string;
    logo: string;
    category: string;
    tagline: string;
    description: string;
    phone: string;
    email: string;
    website: string;
    country: string;
    city: string;
    address: string;
    currency: 'USD' | 'SOS' | 'SLS';
    secondaryCurrency: string;
    planName: string;
    brandTheme: {
      primaryColor?: string;
      secondaryColor?: string;
      surfaceAccent?: string;
    } | null;
    enabledPaymentMethods: Record<string, boolean>;
  };
  branches: StorefrontBranchDto[];
  categories: StorefrontCategoryDto[];
  brands: { id: string; name: string; country: string }[];
  services?: StorefrontServiceDto[];
  products: StorefrontProductDto[];
}

export interface StorefrontOrderPayload {
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  paymentMethod: 'cash' | 'zaad' | 'edahab' | 'bank' | 'card';
  notes?: string;
  items: {
    productId: string;
    qty: number;
    saleMode: 'retail' | 'wholesale';
    variantId?: string;
  }[];
}

export interface StorefrontOrderResponse {
  ok: boolean;
  order: {
    orderNumber: string;
    total: number;
    currency: string;
    status: string;
    businessName: string;
  };
}

export interface PublicBootstrapResponse {
  plans: PlanRecord[];
  paymentInstructions: PlatformSettings['payments'];
  currencies: PlatformSettings['currencies'];
  languages: PlatformSettings['languages'];
  localization: PlatformSettings['localization'];
  registrationConfig: PlatformSettings['registration'];
  platform: {
    brandName: string;
    supportEmail: string;
    supportPhone: string;
    defaultTimezone: string;
  };
  stats?: {
    activeBusinesses: number;
    totalBranches: number;
    registeredBusinesses: number;
  };
  activeMerchants?: PublicMerchantSummary[];
}

// Keep authenticated session tokens strictly in JS memory (never in localStorage/sessionStorage)
let ownerMemoryToken: string | null = null;
let adminMemoryToken: string | null = null;

export function getOwnerToken(): string | null {
  return ownerMemoryToken;
}

export function setOwnerToken(token: string | null): void {
  ownerMemoryToken = token;
}

export function getAdminToken(): string | null {
  return adminMemoryToken;
}

export function setAdminToken(token: string | null): void {
  adminMemoryToken = token;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const publicApi = {
  bootstrap: () => apiFetch<PublicBootstrapResponse>('/api/public/bootstrap'),
  getStore: (storeId: string) =>
    apiFetch<StorefrontDataResponse>(`/api/public/stores/${encodeURIComponent(storeId)}`),
  submitStoreOrder: (storeId: string, payload: StorefrontOrderPayload) =>
    apiFetch<StorefrontOrderResponse>(`/api/public/stores/${encodeURIComponent(storeId)}/order`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  trackStoreOrder: (storeId: string, orderNumber: string) =>
    apiFetch<{
      order: {
        orderNumber: string;
        date: string;
        total: number;
        currency: string;
        paymentStatus: string;
        orderStatus: string;
        itemsCount: number;
      };
    }>(`/api/public/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderNumber)}`),
  submitContact: (payload: {
    name: string;
    email: string;
    phone?: string;
    businessName?: string;
    topic?: string;
    message: string;
  }) => apiFetch<{ ok: boolean; inquiryId: string }>('/api/contact', { method: 'POST', body: JSON.stringify(payload) }),
};

export const ownerApi = {
  registerOwner: async (payload: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
    acceptTerms: boolean;
  }) => {
    const res = await apiFetch<{ token: string; owner: PublicOwnerDto }>('/api/auth/register-owner', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setOwnerToken(res.token);
    return res;
  },
  login: async (payload: { identifier: string; password: string }) => {
    const res = await apiFetch<{
      token: string;
      owner: PublicOwnerDto;
      applications: BusinessApplication[];
      businesses: BusinessRecord[];
      subscriptions?: SubscriptionRecord[];
      payments?: PaymentRecord[];
      supportTickets?: SupportTicketRecord[];
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setOwnerToken(res.token);
    return res;
  },
  me: () =>
    apiFetch<{
      token?: string;
      owner: PublicOwnerDto;
      applications: BusinessApplication[];
      businesses: BusinessRecord[];
      subscriptions?: SubscriptionRecord[];
      payments?: PaymentRecord[];
      supportTickets?: SupportTicketRecord[];
      notifications: PlatformNotification[];
    }>('/api/auth/me', { token: ownerMemoryToken }),
  logout: async () => {
    setOwnerToken(null);
    return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  submitSupportTicket: (payload: {
    subject: string;
    category?: string;
    priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
    message: string;
  }) =>
    apiFetch<{ ticket: SupportTicketRecord }>('/api/support/tickets', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  myApplications: () =>
    apiFetch<{ applications: BusinessApplication[]; payments: PaymentRecord[] }>('/api/applications/my', {
      token: ownerMemoryToken,
    }),
  getWorkspace: () =>
    apiFetch<{
      workspace: BusinessWorkspaceRecord | null;
      storage: string;
      workspaceTableReady: boolean;
    }>('/api/workspace', {
      token: ownerMemoryToken,
    }),
  saveWorkspace: (payload: { appState?: Record<string, unknown>; bizData?: Record<string, unknown> }) =>
    apiFetch<{
      workspace: BusinessWorkspaceRecord;
      storage: string;
      workspaceTableReady: boolean;
    }>('/api/workspace', {
      method: 'PUT',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  getApplication: (id: string) =>
    apiFetch<{
      application: BusinessApplication;
      payment: PaymentRecord | null;
      business: BusinessRecord | null;
      subscription: SubscriptionRecord | null;
    }>(`/api/applications/${encodeURIComponent(id)}`, { token: ownerMemoryToken }),
  saveDraft: (payload: Record<string, unknown>) =>
    apiFetch<{ application: BusinessApplication }>('/api/applications/draft', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  submitPayment: (
    applicationId: string,
    payload: {
      provider: PaymentProvider;
      referenceNumber: string;
      payerAccount: string;
      proofFileName?: string;
      proofDataUrl?: string;
    }
  ) =>
    apiFetch<{ application: BusinessApplication; payment: PaymentRecord }>(
      `/api/applications/${encodeURIComponent(applicationId)}/payment`,
      { method: 'POST', token: ownerMemoryToken, body: JSON.stringify(payload) }
    ),
  submitApplication: (applicationId: string) =>
    apiFetch<{ application: BusinessApplication }>(
      `/api/applications/${encodeURIComponent(applicationId)}/submit`,
      { method: 'POST', token: ownerMemoryToken }
    ),
  resubmitApplication: (applicationId: string, responseNotes?: string) =>
    apiFetch<{ application: BusinessApplication }>(
      `/api/applications/${encodeURIComponent(applicationId)}/resubmit`,
      { method: 'POST', token: ownerMemoryToken, body: JSON.stringify({ responseNotes }) }
    ),
};

export const adminApi = {
  bootstrapStatus: () => apiFetch<{ needsBootstrap: boolean }>('/api/admin/bootstrap-status'),
  bootstrap: async (payload: { name: string; email: string; phone: string; password: string }) => {
    const res = await apiFetch<{ token: string; admin: PublicAdminDto }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAdminToken(res.token);
    return res;
  },
  login: async (payload: { email: string; password: string }) => {
    const res = await apiFetch<{ token: string; admin: PublicAdminDto }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAdminToken(res.token);
    return res;
  },
  me: () =>
    apiFetch<{ admin: PublicAdminDto; permissions: AdminPermission[] }>('/api/admin/me', {
      token: adminMemoryToken,
    }),
  dashboard: () =>
    apiFetch<{
      kpis: {
        totalBusinesses: number;
        activeBusinesses: number;
        pendingApplications: number;
        pendingPayments: number;
        activeSubscriptions: number;
        monthlyRevenue: number;
        expiringSubscriptions: number;
        suspendedBusinesses: number;
      };
      charts: {
        timeline: { label: string; registrations: number; revenue: number; activeBusinesses: number }[];
        planDistribution: { planName: string; subscriptions: number; revenue: number }[];
      };
      recentApplications: BusinessApplication[];
      recentPayments: PaymentRecord[];
      activityFeed: AuditLogEntry[];
    }>('/api/admin/dashboard', { token: adminMemoryToken }),
  listApplications: (query?: Record<string, string>) => {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    return apiFetch<{ applications: BusinessApplication[]; plans: PlanRecord[] }>(
      `/api/admin/applications${qs}`,
      { token: adminMemoryToken }
    );
  },
  getApplication: (id: string) =>
    apiFetch<{
      application: BusinessApplication;
      payment: PaymentRecord | null;
      business: BusinessRecord | null;
      subscription: SubscriptionRecord | null;
      auditHistory: AuditLogEntry[];
      plans: PlanRecord[];
    }>(`/api/admin/applications/${encodeURIComponent(id)}`, { token: adminMemoryToken }),
  approveApplication: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ application: BusinessApplication; subscription: SubscriptionRecord }>(
      `/api/admin/applications/${encodeURIComponent(id)}/approve`,
      { method: 'POST', token: adminMemoryToken, body: JSON.stringify(payload) }
    ),
  requestChanges: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ application: BusinessApplication }>(
      `/api/admin/applications/${encodeURIComponent(id)}/request-changes`,
      { method: 'POST', token: adminMemoryToken, body: JSON.stringify(payload) }
    ),
  rejectApplication: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ application: BusinessApplication }>(
      `/api/admin/applications/${encodeURIComponent(id)}/reject`,
      { method: 'POST', token: adminMemoryToken, body: JSON.stringify(payload) }
    ),
  listPayments: (query?: Record<string, string>) => {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    return apiFetch<{ payments: PaymentRecord[] }>(`/api/admin/payments${qs}`, { token: adminMemoryToken });
  },
  getPayment: (id: string) =>
    apiFetch<{ payment: PaymentRecord; application: BusinessApplication | null; auditHistory: AuditLogEntry[] }>(
      `/api/admin/payments/${encodeURIComponent(id)}`,
      { token: adminMemoryToken }
    ),
  verifyPayment: (id: string, payload: { decision: PaymentStatus; adminNotes?: string }) =>
    apiFetch<{ payment: PaymentRecord; application: BusinessApplication | null }>(
      `/api/admin/payments/${encodeURIComponent(id)}/verify`,
      { method: 'POST', token: adminMemoryToken, body: JSON.stringify(payload) }
    ),
  listBusinesses: () =>
    apiFetch<{ businesses: (BusinessRecord & { subscription: SubscriptionRecord | null })[] }>(
      '/api/admin/businesses',
      { token: adminMemoryToken }
    ),
  getBusiness: (id: string) =>
    apiFetch<{
      business: BusinessRecord;
      subscription: SubscriptionRecord | null;
      payments: PaymentRecord[];
      tickets: SupportTicketRecord[];
      logs: AuditLogEntry[];
      plans: PlanRecord[];
    }>(`/api/admin/businesses/${encodeURIComponent(id)}`, { token: adminMemoryToken }),
  updateBusiness: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ business: BusinessRecord }>(`/api/admin/businesses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  manageBusinessSubscription: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ business: BusinessRecord; subscription: SubscriptionRecord }>(
      `/api/admin/businesses/${encodeURIComponent(id)}/subscription`,
      { method: 'POST', token: adminMemoryToken, body: JSON.stringify(payload) }
    ),
  listSubscriptions: () =>
    apiFetch<{ subscriptions: SubscriptionRecord[]; plans: PlanRecord[] }>('/api/admin/subscriptions', {
      token: adminMemoryToken,
    }),
  listPlans: () => apiFetch<{ plans: PlanRecord[] }>('/api/admin/plans', { token: adminMemoryToken }),
  getPlan: (id: string) =>
    apiFetch<{ plan: PlanRecord }>(`/api/admin/plans/${encodeURIComponent(id)}`, { token: adminMemoryToken }),
  createPlan: (payload: Record<string, unknown>) =>
    apiFetch<{ plan: PlanRecord }>('/api/admin/plans', {
      method: 'POST',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  updatePlan: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ plan: PlanRecord }>(`/api/admin/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  listUsers: () =>
    apiFetch<{ users: PublicAdminDto[]; roles: AdminRole[] }>('/api/admin/users', { token: adminMemoryToken }),
  createUser: (payload: Record<string, unknown>) =>
    apiFetch<{ user: PublicAdminDto }>('/api/admin/users', {
      method: 'POST',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ user: PublicAdminDto }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  listRoles: () =>
    apiFetch<{ roles: AdminRole[]; allPermissions: AdminPermission[] }>('/api/admin/roles', {
      token: adminMemoryToken,
    }),
  createRole: (payload: Record<string, unknown>) =>
    apiFetch<{ role: AdminRole }>('/api/admin/roles', {
      method: 'POST',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  updateRole: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ role: AdminRole }>(`/api/admin/roles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  listSupport: () =>
    apiFetch<{
      tickets: SupportTicketRecord[];
      inquiries: ContactInquiry[];
      admins: { id: string; name: string; roleName: string }[];
    }>('/api/admin/support', { token: adminMemoryToken }),
  replyTicket: (id: string, payload: { message: string; status?: string }) =>
    apiFetch<{ ticket: SupportTicketRecord }>(`/api/admin/support/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  updateTicket: (id: string, payload: { status?: string; assignedToId?: string }) =>
    apiFetch<{ ticket: SupportTicketRecord }>(`/api/admin/support/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  listNotifications: () =>
    apiFetch<{ notifications: PlatformNotification[] }>('/api/admin/notifications', {
      token: adminMemoryToken,
    }),
  sendNotification: (payload: { title: string; message: string; channel: string; audience: string }) =>
    apiFetch<{ notification: PlatformNotification }>('/api/admin/notifications', {
      method: 'POST',
      token: adminMemoryToken,
      body: JSON.stringify(payload),
    }),
  getReports: () =>
    apiFetch<{
      summary: {
        totalApplications: number;
        activatedBusinesses: number;
        verifiedRevenue: number;
        failedOrRejectedPayments: number;
        cancelledOrExpiredSubscriptions: number;
        activeSubscriptions: number;
      };
      planBreakdown: { planName: string; subscribers: number; revenue: number }[];
      byCountry: { name: string; count: number }[];
      byCategory: { name: string; count: number }[];
      byCity: { name: string; count: number }[];
      expiringSoon: SubscriptionRecord[];
    }>('/api/admin/reports', { token: adminMemoryToken }),
  listAuditLogs: (query?: Record<string, string>) => {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    return apiFetch<{ auditLogs: AuditLogEntry[] }>(`/api/admin/audit-logs${qs}`, {
      token: adminMemoryToken,
    });
  },
  getSettings: () =>
    apiFetch<{ settings: PlatformSettings }>('/api/admin/settings', { token: adminMemoryToken }),
  updateSettings: (patch: Partial<PlatformSettings>) =>
    apiFetch<{ settings: PlatformSettings }>('/api/admin/settings', {
      method: 'PATCH',
      token: adminMemoryToken,
      body: JSON.stringify(patch),
    }),
};

export const staffApi = {
  login: async (payload: { identifier: string; password: string }) => {
    const res = await apiFetch<{
      token: string;
      staff: PublicStaffDto;
      owner: PublicOwnerDto;
      businesses: BusinessRecord[];
      applications: BusinessApplication[];
      subscriptions: SubscriptionRecord[];
    }>('/api/staff/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setOwnerToken(res.token);
    return res;
  },
  me: () =>
    apiFetch<{
      token: string;
      actorType: 'owner' | 'staff';
      role: StaffRole;
      staff: PublicStaffDto | null;
      owner: PublicOwnerDto;
      businesses: BusinessRecord[];
      applications: BusinessApplication[];
      subscriptions: SubscriptionRecord[];
    }>('/api/staff/me', { token: ownerMemoryToken }),
  listMembers: () =>
    apiFetch<{ members: PublicStaffDto[] }>('/api/staff/members', { token: ownerMemoryToken }),
  upsertMember: (payload: {
    id?: string;
    name: string;
    email?: string;
    phone?: string;
    password?: string;
    role: StaffRole;
    branchId?: string;
    status?: 'active' | 'inactive';
  }) =>
    apiFetch<{ member: PublicStaffDto }>('/api/staff/members', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  deleteMember: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/staff/members/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token: ownerMemoryToken,
    }),
};

export const erpApi = {
  recordSale: (sale: Record<string, unknown>) =>
    apiFetch<{ sale: Record<string, unknown>; deduplicated: boolean; updatedAt: string }>('/api/erp/sales', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify({ sale }),
    }),
  recordPurchase: (purchase: Record<string, unknown>) =>
    apiFetch<{ purchase: Record<string, unknown>; deduplicated: boolean; updatedAt: string }>('/api/erp/purchases', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify({ purchase }),
    }),
  receivePurchase: (payload: {
    purchaseId: string;
    grn: Record<string, unknown>;
    postStockToInventory?: boolean;
  }) =>
    apiFetch<{ ok: boolean; deduplicated?: boolean; updatedAt: string }>('/api/erp/purchases/receive', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  recordPurchasePayment: (payload: {
    purchaseId: string;
    payment: Record<string, unknown>;
  }) =>
    apiFetch<{ ok: boolean; deduplicated?: boolean; updatedAt: string }>('/api/erp/purchases/payment', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  recordPurchaseReturn: (payload: {
    purchaseReturn: Record<string, unknown>;
  }) =>
    apiFetch<{ ok: boolean; deduplicated?: boolean; updatedAt: string }>('/api/erp/purchases/return', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  recordDebtPayment: (payload: {
    debtId: string;
    amount: number;
    accountId: string;
    method: string;
    date: string;
    note?: string;
    paymentId?: string;
  }) =>
    apiFetch<{ ok: boolean; updatedAt: string }>('/api/erp/debts/payment', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  saveProduct: (payload: {
    product: Record<string, unknown>;
    openingMovement?: Record<string, unknown> | null;
    initialBatch?: Record<string, unknown> | null;
  }) =>
    apiFetch<{ product: Record<string, unknown>; deduplicated?: boolean; updatedAt: string }>('/api/erp/products', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  listAuditLogs: () =>
    apiFetch<{ auditLogs: AuditLogEntry[] }>('/api/erp/audit-logs', { token: ownerMemoryToken }),
  listZReports: () =>
    apiFetch<{ shifts: CashRegisterShift[] }>('/api/erp/z-reports', { token: ownerMemoryToken }),
  openZReport: (payload: { openingFloat: number; branchId: string; branchName: string }) =>
    apiFetch<{ shift: CashRegisterShift }>('/api/erp/z-reports/open', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  closeZReport: (payload: {
    shiftId?: string;
    branchId: string;
    branchName: string;
    openedAt?: string;
    openingFloat: number;
    expectedByMethod: MethodTotals;
    countedByMethod: MethodTotals;
    salesCount: number;
    totalSales: number;
    totalExpenses: number;
    notes?: string;
  }) =>
    apiFetch<{ shift: CashRegisterShift }>('/api/erp/z-reports/close', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
};

export const aiApi = {
  scanReceipt: (payload: { imageBase64: string; mimeType: string; catalogNames?: string[] }) =>
    apiFetch<{ extracted: ScannedReceiptDto }>('/api/ai/scan-receipt', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
  insights: (payload: { prompt: string; summaryContext: Record<string, unknown> }) =>
    apiFetch<{ answer: string }>('/api/ai/insights', {
      method: 'POST',
      token: ownerMemoryToken,
      body: JSON.stringify(payload),
    }),
};
