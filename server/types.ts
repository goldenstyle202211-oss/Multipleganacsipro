export type BillingCycle = 'monthly' | 'annual';

export type OrganizationType =
  | 'Registered Company'
  | 'Sole Proprietorship'
  | 'Partnership'
  | 'Association'
  | 'Other';

export type ApplicationStatus =
  | 'Draft'
  | 'Submitted'
  | 'Pending Payment'
  | 'Payment Submitted'
  | 'Payment Verified'
  | 'Under Review'
  | 'Needs Changes'
  | 'Approved'
  | 'Rejected'
  | 'Active';

export type PaymentStatus =
  | 'Pending'
  | 'Submitted'
  | 'Processing'
  | 'Verified'
  | 'Failed'
  | 'Rejected'
  | 'Refunded'
  | 'Cancelled';

export type PaymentProvider = 'Zaad' | 'eDahab' | 'Bank Transfer';

export type SubscriptionStatus =
  | 'Pending'
  | 'Pending Payment'
  | 'Trialing'
  | 'Active'
  | 'Past Due'
  | 'Grace Period'
  | 'Expired'
  | 'Cancelled'
  | 'Suspended';

export type BusinessStatus = 'Active' | 'Suspended' | 'Pending Activation';

export type AdminPermission =
  | 'view_applications'
  | 'manage_applications'
  | 'approve_applications'
  | 'request_changes'
  | 'reject_applications'
  | 'view_payments'
  | 'verify_payments'
  | 'manage_businesses'
  | 'manage_subscriptions'
  | 'manage_plans'
  | 'manage_users_roles'
  | 'manage_support'
  | 'manage_notifications'
  | 'view_reports'
  | 'view_audit_logs'
  | 'manage_settings';

export type AdminRoleName =
  | 'Super Admin'
  | 'Platform Admin'
  | 'Finance Admin'
  | 'Application Reviewer'
  | 'Support Admin';

export interface AdminRole {
  id: string;
  name: AdminRoleName | string;
  description: string;
  permissions: AdminPermission[];
  isSystem: boolean;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId: string;
  roleName: string;
  status: 'Active' | 'Suspended';
  passwordHash: string;
  passwordSalt: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface PlanLimits {
  maxUsers: number;
  maxBranches: number;
  maxProducts: number;
  maxWarehouses: number;
  storageLimitMb: number;
}

export interface PlanRecord {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: string;
  monthlyPrice: number;
  annualPrice: number;
  trialDays: number;
  limits: PlanLimits;
  features: string[];
  moduleKeys: string[];
  supportLevel: string;
  highlighted: boolean;
  active: boolean;
  displayOrder: number;
  updatedAt: string;
}

export interface OwnerAccount {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  phoneVerifiedAt?: string;
  emailVerifiedAt?: string;
  termsAcceptedAt: string;
  organizationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OtpChallenge {
  id: string;
  channel: 'phone' | 'email';
  target: string;
  ownerId: string;
  codeHash: string;
  expiresAt: string;
  createdAt: string;
  attempts: number;
  maxAttempts: number;
  verifiedAt?: string;
  deliveryMode: 'provider' | 'local_mailbox';
}

export interface ApplicationBranch {
  id: string;
  name: string;
  country: string;
  city: string;
  address: string;
  phone: string;
  manager: string;
}

export interface ApplicationDocument {
  id: string;
  label: string;
  fileName: string;
  dataUrl?: string;
  uploadedAt: string;
}

export interface ApplicationReviewEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus: ApplicationStatus;
  toStatus: ApplicationStatus;
  notes: string;
  requiredCorrections?: string[];
  requestedDocuments?: string[];
}

export interface BusinessApplication {
  id: string;
  ownerId: string;
  ownerSnapshot: {
    fullName: string;
    phone: string;
    email: string;
    phoneVerified: boolean;
    emailVerified: boolean;
  };
  currentStep: number;
  status: ApplicationStatus;
  businessInfo: {
    businessName: string;
    legalName: string;
    logo: string;
    category: string;
    description: string;
    phone: string;
    email: string;
    website: string;
    registrationNumber: string;
    taxNumber: string;
    country: string;
    city: string;
    address: string;
  };
  organizationType: OrganizationType;
  branches: ApplicationBranch[];
  operationalSetup: {
    businessModel: string;
    defaultCurrency: 'USD' | 'SOS' | 'SLS';
    secondaryCurrency: 'USD' | 'SOS' | 'SLS';
    timezone: string;
    language: 'so' | 'en';
    taxEnabled: boolean;
    taxName: string;
    taxRate: number;
    taxInclusive: boolean;
    inventoryTracking: 'standard' | 'batch_expiry' | 'serial';
    allowNegativeStock: boolean;
    posReceiptSize: '58mm' | '80mm' | 'A4';
    posOfflineSync: boolean;
    fiscalYearStart: string;
    accountingBasis: 'accrual' | 'cash';
  };
  subscriptionSelection: {
    planId: string;
    planName: string;
    billingCycle: BillingCycle;
    currency: string;
    unitPrice: number;
    totalPayable: number;
    trialDays: number;
  };
  paymentId?: string;
  paymentStatus: PaymentStatus;
  documents: ApplicationDocument[];
  reviewHistory: ApplicationReviewEvent[];
  requestedChanges: {
    requiredCorrections: string[];
    description: string;
    documentsRequested: string[];
    requestedAt: string;
    requestedBy: string;
  } | null;
  rejectionReason?: string;
  businessId?: string;
  submittedAt?: string;
  approvedAt?: string;
  activatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  invoiceNumber: string;
  applicationId: string;
  businessId?: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  referenceNumber: string;
  payerAccount: string;
  proofFileName?: string;
  proofDataUrl?: string;
  status: PaymentStatus;
  verificationMethod: 'Manual Review' | 'Provider Webhook' | 'Unverified';
  verifiedBy?: string;
  verifiedById?: string;
  verifiedAt?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessRecord {
  id: string;
  organizationId: string;
  applicationId: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  name: string;
  legalName: string;
  logo: string;
  category: string;
  organizationType: OrganizationType;
  country: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  currency: 'USD' | 'SOS' | 'SLS';
  timezone: string;
  language: 'so' | 'en';
  branches: ApplicationBranch[];
  usersCount: number;
  status: BusinessStatus;
  subscriptionId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id: string;
  businessId: string;
  businessName: string;
  applicationId: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  currency: string;
  amount: number;
  status: SubscriptionStatus;
  trialEndsAt?: string;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  lastPaymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketReply {
  id: string;
  senderType: 'owner' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  businessId?: string;
  businessName: string;
  requesterName: string;
  requesterEmail: string;
  subject: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Waiting' | 'Resolved' | 'Closed';
  assignedToId?: string;
  assignedToName?: string;
  replies: SupportTicketReply[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformNotification {
  id: string;
  audience: 'admin' | 'owner' | 'broadcast';
  targetOwnerId?: string;
  channel: 'in_app' | 'email' | 'sms';
  title: string;
  message: string;
  read: boolean;
  link?: string;
  createdBy: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorType: 'admin' | 'owner' | 'staff' | 'system';
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType:
    | 'application'
    | 'payment'
    | 'business'
    | 'subscription'
    | 'plan'
    | 'admin_user'
    | 'role'
    | 'support'
    | 'settings'
    | 'auth'
    | 'sale'
    | 'purchase'
    | 'goods_received'
    | 'purchase_return'
    | 'product'
    | 'debt'
    | 'z_report'
    | 'staff'
    | 'ai';
  entityId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export type StaffRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'cashier'
  | 'accountant'
  | 'inventory'
  | 'sales';

export interface StaffAccount {
  id: string;
  ownerId: string;
  businessId?: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  branchId?: string;
  status: 'active' | 'inactive';
  passwordHash: string;
  passwordSalt: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MethodTotals {
  cash: number;
  zaad: number;
  edahab: number;
  bank: number;
}

export interface CashRegisterShift {
  id: string;
  ownerId: string;
  businessId?: string;
  code: string;
  branchId: string;
  branchName: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingFloat: number;
  expectedByMethod: MethodTotals;
  countedByMethod: MethodTotals;
  expectedTotal: number;
  countedTotal: number;
  variance: number;
  salesCount: number;
  totalSales: number;
  totalExpenses: number;
  notes?: string;
  status: 'open' | 'closed';
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  businessName: string;
  topic: string;
  message: string;
  createdAt: string;
}

export interface CurrencyConfig {
  code: 'USD' | 'SOS' | 'SLS';
  name: string;
  symbol: string;
  rateToUsd: number;
  enabled: boolean;
}

export interface PlatformSettings {
  platform: {
    brandName: string;
    supportEmail: string;
    supportPhone: string;
    defaultTimezone: string;
    maintenanceMode: boolean;
  };
  registration: {
    requirePhoneVerification: boolean;
    requireEmailVerification: boolean;
    allowDraftSave: boolean;
    autoAssignReviewer: boolean;
  };
  payments: {
    requireVerifiedPaymentBeforeActivation: boolean;
    zaad: {
      enabled: boolean;
      merchantNumber: string;
      accountName: string;
      instructions: string;
    };
    edahab: {
      enabled: boolean;
      merchantNumber: string;
      accountName: string;
      instructions: string;
    };
    bankTransfer: {
      enabled: boolean;
      bankName: string;
      accountNumber: string;
      accountName: string;
      swiftCode: string;
      instructions: string;
    };
  };
  subscriptions: {
    gracePeriodDays: number;
    expiryReminderDaysBefore: number;
    allowSelfServiceTrial: boolean;
  };
  notifications: {
    notifyOnNewApplication: boolean;
    notifyOnPaymentSubmitted: boolean;
    notifyOnApproval: boolean;
  };
  emailTemplates: {
    verificationSubject: string;
    approvalSubject: string;
    changesRequestedSubject: string;
    rejectionSubject: string;
  };
  smsSettings: {
    senderId: string;
    providerLabel: string;
    otpTemplate: string;
  };
  securitySettings: {
    otpExpiryMinutes: number;
    otpMaxAttempts: number;
    sessionTtlHours: number;
    enforceStrongPasswords: boolean;
  };
  rolesAndPermissionsNote: string;
  languages: {
    defaultLanguage: 'so' | 'en';
    supported: { code: 'so' | 'en'; name: string; nativeName: string; enabled: boolean }[];
  };
  currencies: {
    defaultCurrency: 'USD' | 'SOS' | 'SLS';
    items: CurrencyConfig[];
  };
  localization: {
    defaultCountry: string;
    supportedCountries: string[];
    defaultTimezone: string;
    dateFormat: string;
  };
  systemConfig: {
    maxUploadSizeMb: number;
    apiVersion: string;
    auditRetentionDays: number;
  };
}

export interface BusinessWorkspaceRecord {
  id: string;
  ownerId: string;
  businessId?: string;
  updatedAt: string;
  appState?: Record<string, unknown>;
  bizData?: Record<string, unknown>;
}

export interface PlatformDatabase {
  plans: PlanRecord[];
  roles: AdminRole[];
  adminUsers: AdminUser[];
  ownerAccounts: OwnerAccount[];
  staffAccounts: StaffAccount[];
  cashRegisterShifts: CashRegisterShift[];
  otpChallenges: OtpChallenge[];
  applications: BusinessApplication[];
  payments: PaymentRecord[];
  businesses: BusinessRecord[];
  subscriptions: SubscriptionRecord[];
  supportTickets: SupportTicketRecord[];
  notifications: PlatformNotification[];
  auditLogs: AuditLogEntry[];
  contactInquiries: ContactInquiry[];
  workspaces: BusinessWorkspaceRecord[];
  settings: PlatformSettings;
}
