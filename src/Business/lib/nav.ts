export type BizRole =
  | 'Business Owner'
  | 'Business Admin'
  | 'Manager'
  | 'Accountant'
  | 'Cashier'
  | 'Salesperson'
  | 'Inventory Manager'
  | 'HR Manager'
  | 'Custom Role';

export type ModuleKey =
  | 'overview'
  | 'sales'
  | 'pos'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'suppliers'
  | 'customers'
  | 'debts'
  | 'finance'
  | 'expenses'
  | 'employees'
  | 'attendance'
  | 'payroll'
  | 'assets'
  | 'services'
  | 'tasks'
  | 'reports'
  | 'ai'
  | 'operations'
  | 'subscription'
  | 'settings'
  | 'account';

export interface NavItem {
  label: string;
  soLabel?: string;
  to: string;
}

export interface NavGroup {
  id: string;
  label: string;
  soLabel: string;
  module: ModuleKey;
  iconName: string;
  items: NavItem[];
}

export const ROLE_MODULES: Record<BizRole, ModuleKey[] | ['*']> = {
  'Business Owner': ['*'],
  'Business Admin': ['*'],
  Manager: [
    'overview', 'sales', 'pos', 'products', 'inventory', 'purchases', 'suppliers',
    'customers', 'debts', 'expenses', 'employees', 'attendance', 'assets', 'services',
    'tasks', 'reports', 'ai', 'operations', 'account',
  ],
  Accountant: [
    'overview', 'sales', 'purchases', 'debts', 'finance', 'expenses',
    'payroll', 'reports', 'ai', 'account',
  ],
  Cashier: ['overview', 'sales', 'pos', 'customers', 'products', 'account'],
  Salesperson: ['overview', 'sales', 'pos', 'customers', 'products', 'debts', 'services', 'tasks', 'account'],
  'Inventory Manager': ['overview', 'products', 'inventory', 'purchases', 'suppliers', 'reports', 'account'],
  'HR Manager': ['overview', 'employees', 'attendance', 'payroll', 'tasks', 'reports', 'account'],
  'Custom Role': ['overview', 'sales', 'products', 'inventory', 'customers', 'tasks', 'reports', 'account'],
};

export function canAccessModule(role: BizRole, mod: ModuleKey): boolean {
  const allowed = ROLE_MODULES[role] || ['overview'];
  if ((allowed as string[]).includes('*')) return true;
  return (allowed as ModuleKey[]).includes(mod);
}

export const PERMISSION_CATALOG = [
  'sales.view', 'sales.create', 'sales.edit', 'sales.cancel', 'sales.return',
  'pos.use', 'pos.register',
  'products.view', 'products.create', 'products.edit', 'products.delete',
  'inventory.view', 'inventory.adjust', 'inventory.transfer', 'inventory.counts',
  'purchases.view', 'purchases.create', 'purchases.receive',
  'customers.view', 'customers.edit', 'suppliers.view', 'suppliers.edit',
  'debts.view', 'debts.collect',
  'finance.view', 'finance.journal', 'finance.approve', 'expenses.view', 'expenses.create', 'expenses.approve',
  'employees.view', 'employees.edit', 'attendance.manage', 'payroll.view', 'payroll.run',
  'assets.view', 'services.view', 'tasks.view', 'reports.view', 'ai.use',
  'branches.manage', 'team.manage', 'settings.manage', 'subscription.manage',
];

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    soLabel: 'Guudmar',
    module: 'overview',
    iconName: 'LayoutGrid',
    items: [{ label: 'Dashboard', soLabel: 'Miiska Guud', to: '/business/dashboard' }],
  },
  {
    id: 'sales',
    label: 'Sales',
    soLabel: 'Iibka',
    module: 'sales',
    iconName: 'ShoppingCart',
    items: [
      { label: 'All Sales', soLabel: 'Dhammaan Iibka', to: '/business/sales/all' },
      { label: 'New Sale', soLabel: 'Iib Cusub', to: '/business/sales/new' },
      { label: 'Invoices', soLabel: 'Qaansheegyada', to: '/business/sales/invoices' },
      { label: 'Quotations', soLabel: 'Qiime-sheeg', to: '/business/sales/quotations' },
      { label: 'Returns', soLabel: 'Celinta', to: '/business/sales/returns' },
      { label: 'Payments', soLabel: 'Lacag-bixinta', to: '/business/sales/payments' },
      { label: 'Cash Register', soLabel: 'Sanduuqa Lacagta', to: '/business/sales/cash-register' },
    ],
  },
  {
    id: 'pos',
    label: 'Point of Sale',
    soLabel: 'Miiska Iibka (POS)',
    module: 'pos',
    iconName: 'Store',
    items: [
      { label: 'Terminal', soLabel: 'POS Terminal', to: '/business/pos/terminal' },
      { label: 'Sessions', soLabel: 'Kalfadhiyada', to: '/business/pos/sessions' },
    ],
  },
  {
    id: 'products',
    label: 'Products',
    soLabel: 'Alaabta',
    module: 'products',
    iconName: 'Box',
    items: [
      { label: 'All Products', soLabel: 'Dhammaan Alaabta', to: '/business/products/all' },
      { label: 'Add Product', soLabel: 'Ku dar Alaab', to: '/business/products/add' },
      { label: 'Categories', soLabel: 'Qaybaha', to: '/business/products/categories' },
      { label: 'Brands', soLabel: 'Shirkadaha', to: '/business/products/brands' },
      { label: 'Variants', soLabel: 'Noocyada', to: '/business/products/variants' },
      { label: 'Units', soLabel: 'Halbeegyada', to: '/business/products/units' },
      { label: 'Wholesale Pack Units', soLabel: 'Xirmooyinka Jumlada', to: '/business/products/pack-units' },
      { label: 'Price Lists', soLabel: 'Liiska Qiimaha', to: '/business/products/price-lists' },
      { label: 'Barcode Generator', soLabel: 'Sameeye Barcode', to: '/business/products/barcode-generator' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    soLabel: 'Kaydka',
    module: 'inventory',
    iconName: 'Boxes',
    items: [
      { label: 'Overview', soLabel: 'Guudmar Kayd', to: '/business/inventory/overview' },
      { label: 'Stock', soLabel: 'Heerka Kaydka', to: '/business/inventory/stock' },
      { label: 'Movements', soLabel: 'Dhaqdhaqaaqa', to: '/business/inventory/movements' },
      { label: 'Adjustments', soLabel: 'Sixitaanka', to: '/business/inventory/adjustments' },
      { label: 'Transfers', soLabel: 'Wareejinta', to: '/business/inventory/transfers' },
      { label: 'Warehouses', soLabel: 'Bakhaarada', to: '/business/inventory/warehouses' },
      { label: 'Stock Counts', soLabel: 'Tirinta Kaydka', to: '/business/inventory/stock-counts' },
      { label: 'Low Stock', soLabel: 'Kayd Yar', to: '/business/inventory/low-stock' },
      { label: 'Out of Stock', soLabel: 'Dhamaaday', to: '/business/inventory/out-of-stock' },
      { label: 'Batches', soLabel: 'Dufcadaha', to: '/business/inventory/batches' },
      { label: 'Expiry', soLabel: 'Dhacaaya', to: '/business/inventory/expiry' },
      { label: 'Valuation', soLabel: 'Qiimeynta', to: '/business/inventory/valuation' },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchases',
    soLabel: 'Iibsiga',
    module: 'purchases',
    iconName: 'ShoppingBag',
    items: [
      { label: 'All Purchases', soLabel: 'Dhammaan Iibsiga', to: '/business/purchases/all' },
      { label: 'New Purchase', soLabel: 'Iibsi Cusub', to: '/business/purchases/new' },
      { label: 'Orders', soLabel: 'Dalabaadka', to: '/business/purchases/orders' },
      { label: 'Receiving', soLabel: 'Qaadashada', to: '/business/purchases/receiving' },
      { label: 'Returns', soLabel: 'Celinta', to: '/business/purchases/returns' },
      { label: 'Payments', soLabel: 'Lacag-bixinta', to: '/business/purchases/payments' },
    ],
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    soLabel: 'Alaab-qeybiyeyaasha',
    module: 'suppliers',
    iconName: 'Truck',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/suppliers/all' },
      { label: 'Add', soLabel: 'Ku dar', to: '/business/suppliers/add' },
      { label: 'Groups', soLabel: 'Kooxaha', to: '/business/suppliers/groups' },
      { label: 'Statements', soLabel: 'Bayaannada', to: '/business/suppliers/statements' },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    soLabel: 'Macaamiisha',
    module: 'customers',
    iconName: 'Users',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/customers/all' },
      { label: 'Add', soLabel: 'Ku dar', to: '/business/customers/add' },
      { label: 'Groups', soLabel: 'Kooxaha', to: '/business/customers/groups' },
      { label: 'Loyalty', soLabel: 'Dhibcaha', to: '/business/customers/loyalty' },
      { label: 'Statements', soLabel: 'Bayaannada', to: '/business/customers/statements' },
    ],
  },
  {
    id: 'debts',
    label: 'Debts',
    soLabel: 'Deymaha',
    module: 'debts',
    iconName: 'Wallet',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/debts/overview' },
      { label: 'Receivables', soLabel: 'Naga Maqan', to: '/business/debts/receivables' },
      { label: 'Payables', soLabel: 'Nagu Leh', to: '/business/debts/payables' },
      { label: 'Payments', soLabel: 'Bixinnada', to: '/business/debts/payments' },
      { label: 'Ledger', soLabel: 'Diiwaanka', to: '/business/debts/ledger' },
      { label: 'Overdue', soLabel: 'Dhaafay', to: '/business/debts/overdue' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    soLabel: 'Maaliyadda',
    module: 'finance',
    iconName: 'Landmark',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/finance/overview' },
      { label: 'Accounts', soLabel: 'Xisaabaadka', to: '/business/finance/accounts' },
      { label: 'Transactions', soLabel: 'Dhaqdhaqaaqyada', to: '/business/finance/transactions' },
      { label: 'Transfers', soLabel: 'Wareejinta', to: '/business/finance/transfers' },
      { label: 'Cashbook', soLabel: 'Buugga Lacagta', to: '/business/finance/cashbook' },
      { label: 'Journal Entries', soLabel: 'Joornaalka', to: '/business/finance/journal-entries' },
      { label: 'General Ledger', soLabel: 'Diiwaanka Guud', to: '/business/finance/general-ledger' },
      { label: 'Trial Balance', soLabel: 'Isku-dheelitirka', to: '/business/finance/trial-balance' },
      { label: 'Profit & Loss', soLabel: 'Faa’iido & Khasaare', to: '/business/finance/profit-loss' },
      { label: 'Balance Sheet', soLabel: 'Xaashida Xisaabta', to: '/business/finance/balance-sheet' },
      { label: 'Cash Flow', soLabel: 'Socodka Lacagta', to: '/business/finance/cash-flow' },
      { label: 'Financial Periods', soLabel: 'Xilliyada Maaliyadda', to: '/business/finance/financial-periods' },
    ],
  },
  {
    id: 'expenses',
    label: 'Expenses',
    soLabel: 'Kharashaadka',
    module: 'expenses',
    iconName: 'Receipt',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/expenses/all' },
      { label: 'Add', soLabel: 'Ku dar', to: '/business/expenses/add' },
      { label: 'Categories', soLabel: 'Qaybaha', to: '/business/expenses/categories' },
      { label: 'Approvals', soLabel: 'Ansixinta', to: '/business/expenses/approvals' },
    ],
  },
  {
    id: 'employees',
    label: 'Employees',
    soLabel: 'Shaqaalaha',
    module: 'employees',
    iconName: 'UserCheck',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/employees/all' },
      { label: 'Add', soLabel: 'Ku dar', to: '/business/employees/add' },
      { label: 'Departments', soLabel: 'Waaxaha', to: '/business/employees/departments' },
      { label: 'Roles', soLabel: 'Doorarka', to: '/business/employees/roles' },
      { label: 'Permissions', soLabel: 'Ogolaanshaha', to: '/business/employees/permissions' },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    soLabel: 'Imaanshaha',
    module: 'attendance',
    iconName: 'Clock',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/attendance/overview' },
      { label: 'Records', soLabel: 'Diiwaanka', to: '/business/attendance/records' },
      { label: 'Check In/Out', soLabel: 'Soo gal / Bax', to: '/business/attendance/check-in-out' },
      { label: 'Shifts', soLabel: 'Gadoodka', to: '/business/attendance/shifts' },
      { label: 'Leave Requests', soLabel: 'Codsiyada Fasaxa', to: '/business/attendance/leave-requests' },
      { label: 'Reports', soLabel: 'Warbixinnada', to: '/business/attendance/reports' },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    soLabel: 'Mushaharka',
    module: 'payroll',
    iconName: 'CreditCard',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/payroll/overview' },
      { label: 'Salary Structures', soLabel: 'Qaabka Mushaharka', to: '/business/payroll/salary-structures' },
      { label: 'Runs', soLabel: 'Bixinnada', to: '/business/payroll/runs' },
      { label: 'Payslips', soLabel: 'Rasiidyada', to: '/business/payroll/payslips' },
      { label: 'Advances', soLabel: 'Hordhaca', to: '/business/payroll/advances' },
      { label: 'Commissions', soLabel: 'Koomishanka', to: '/business/payroll/commissions' },
      { label: 'Payments', soLabel: 'Lacag-bixinta', to: '/business/payroll/payments' },
    ],
  },
  {
    id: 'assets',
    label: 'Assets',
    soLabel: 'Hantida',
    module: 'assets',
    iconName: 'Briefcase',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/assets/all' },
      { label: 'Add', soLabel: 'Ku dar', to: '/business/assets/add' },
      { label: 'Categories', soLabel: 'Qaybaha', to: '/business/assets/categories' },
      { label: 'Assignments', soLabel: 'U-xilsaarista', to: '/business/assets/assignments' },
      { label: 'Maintenance', soLabel: 'Dayactirka', to: '/business/assets/maintenance' },
      { label: 'Warranties', soLabel: 'Damaanadda', to: '/business/assets/warranties' },
      { label: 'Depreciation', soLabel: 'Qiimo-dhaca', to: '/business/assets/depreciation' },
    ],
  },
  {
    id: 'services',
    label: 'Services',
    soLabel: 'Adeegyada',
    module: 'services',
    iconName: 'Wrench',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/services/all' },
      { label: 'Categories', soLabel: 'Qaybaha', to: '/business/services/categories' },
      { label: 'Bookings', soLabel: 'Ballamaha', to: '/business/services/bookings' },
      { label: 'Orders', soLabel: 'Dalabaadka', to: '/business/services/orders' },
      { label: 'Assignments', soLabel: 'Xilsaarista', to: '/business/services/assignments' },
      { label: 'Reviews', soLabel: 'Qiimeynta', to: '/business/services/reviews' },
    ],
  },
  {
    id: 'tasks',
    label: 'Tasks',
    soLabel: 'Hawlaha',
    module: 'tasks',
    iconName: 'CheckSquare',
    items: [
      { label: 'All', soLabel: 'Dhammaan', to: '/business/tasks/all' },
      { label: 'My Tasks', soLabel: 'Hawlahaaga', to: '/business/tasks/my-tasks' },
      { label: 'Assigned', soLabel: 'La xilsaaray', to: '/business/tasks/assigned' },
      { label: 'Calendar', soLabel: 'Kalandarka', to: '/business/tasks/calendar' },
      { label: 'Reminders', soLabel: 'Xasuusinta', to: '/business/tasks/reminders' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    soLabel: 'Warbixinnada',
    module: 'reports',
    iconName: 'BarChart3',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/reports/overview' },
      { label: 'Generated Report', soLabel: 'Warbixin Dhammaystiran', to: '/business/reports/generated' },
      { label: 'Sales', soLabel: 'Iibka', to: '/business/reports/sales' },
      { label: 'Profitability', soLabel: 'Faa’iidada', to: '/business/reports/profitability' },
      { label: 'Inventory', soLabel: 'Kaydka', to: '/business/reports/inventory' },
      { label: 'Purchases', soLabel: 'Iibsiga', to: '/business/reports/purchases' },
      { label: 'Customers', soLabel: 'Macaamiisha', to: '/business/reports/customers' },
      { label: 'Suppliers', soLabel: 'Qeybiyeyaasha', to: '/business/reports/suppliers' },
      { label: 'Expenses', soLabel: 'Kharashaadka', to: '/business/reports/expenses' },
      { label: 'Finance', soLabel: 'Maaliyadda', to: '/business/reports/finance' },
      { label: 'Debts', soLabel: 'Deymaha', to: '/business/reports/debts' },
      { label: 'Employees', soLabel: 'Shaqaalaha', to: '/business/reports/employees' },
      { label: 'Payroll', soLabel: 'Mushaharka', to: '/business/reports/payroll' },
      { label: 'Branches', soLabel: 'Laamaha', to: '/business/reports/branches' },
      { label: 'Tax', soLabel: 'Canshuurta', to: '/business/reports/tax' },
    ],
  },
  {
    id: 'ai',
    label: 'AI Assistant',
    soLabel: 'Kaaliyaha AI',
    module: 'ai',
    iconName: 'Sparkles',
    items: [
      { label: 'Chat', soLabel: 'Sheekeysi', to: '/business/ai-assistant/chat' },
      { label: 'Insights', soLabel: 'Falanqeyn', to: '/business/ai-assistant/insights' },
      { label: 'Recommendations', soLabel: 'Talooyin', to: '/business/ai-assistant/recommendations' },
      { label: 'History', soLabel: 'Taariikhda', to: '/business/ai-assistant/history' },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    soLabel: 'Hawl-galinta',
    module: 'operations',
    iconName: 'Building2',
    items: [
      { label: 'Notifications', soLabel: 'Ogeysiisyada', to: '/business/notifications' },
      { label: 'Activity Log', soLabel: 'Dhaqdhaqaaqa', to: '/business/activity-log' },
      { label: 'Branches', soLabel: 'Laamaha', to: '/business/branches/all' },
      { label: 'Add Branch', soLabel: 'Ku dar Laan', to: '/business/branches/add' },
      { label: 'Team Members', soLabel: 'Xubnaha Kooxda', to: '/business/team/members' },
      { label: 'Invitations', soLabel: 'Martiqaadyada', to: '/business/team/invitations' },
      { label: 'Access Control', soLabel: 'Xakamaynta Gelitaanka', to: '/business/team/access-control' },
    ],
  },
  {
    id: 'subscription',
    label: 'Subscription',
    soLabel: 'Isdiiwaangelinta',
    module: 'subscription',
    iconName: 'CreditCard',
    items: [
      { label: 'Overview', soLabel: 'Guudmar', to: '/business/subscription/overview' },
      { label: 'Plans', soLabel: 'Qorshooyinka', to: '/business/subscription/plans' },
      { label: 'Invoices', soLabel: 'Qaansheegyada', to: '/business/subscription/invoices' },
      { label: 'Payments', soLabel: 'Lacag-bixinta', to: '/business/subscription/payments' },
      { label: 'Usage', soLabel: 'Isticmaalka', to: '/business/subscription/usage' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    soLabel: 'Dejinta',
    module: 'settings',
    iconName: 'Settings',
    items: [
      { label: 'Business Profile', soLabel: 'Xogta Ganacsiga', to: '/business/settings/business-profile' },
      { label: 'General', soLabel: 'Guud', to: '/business/settings/general' },
      { label: 'Branches', soLabel: 'Laamaha', to: '/business/settings/branches' },
      { label: 'Currency', soLabel: 'Lacagta', to: '/business/settings/currency' },
      { label: 'Exchange Rates', soLabel: 'Qiimaha Sarifka', to: '/business/settings/exchange-rates' },
      { label: 'Tax', soLabel: 'Canshuurta', to: '/business/settings/tax' },
      { label: 'Invoice', soLabel: 'Qaansheegta', to: '/business/settings/invoice' },
      { label: 'Receipt', soLabel: 'Rasiidka', to: '/business/settings/receipt' },
      { label: 'Templates', soLabel: 'Qaabka Rasiidka', to: '/business/settings/templates' },
      { label: 'Payment Methods', soLabel: 'Hababka Lacagta', to: '/business/settings/payment-methods' },
      { label: 'Notifications', soLabel: 'Ogeysiisyada', to: '/business/settings/notifications' },
      { label: 'Security', soLabel: 'Amniga', to: '/business/settings/security' },
      { label: 'Integrations', soLabel: 'Isku-xirka', to: '/business/settings/integrations' },
      { label: 'Backup', soLabel: 'Kaydinta', to: '/business/settings/backup' },
      { label: 'Preferences', soLabel: 'Doorbidyada', to: '/business/settings/preferences' },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    soLabel: 'Akoonka',
    module: 'account',
    iconName: 'User',
    items: [
      { label: 'Profile', soLabel: 'Xogtaada', to: '/business/profile' },
      { label: 'Support', soLabel: 'Taageero', to: '/business/support' },
    ],
  },
];

export type WorkspaceCategory =
  | 'All'
  | 'Core Operations'
  | 'Stock & Supply'
  | 'Finance & HR'
  | 'System & Tools';

export type WorkspaceId =
  | 'all'
  | 'overview'
  | 'sales'
  | 'pos'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'customers-suppliers'
  | 'debts'
  | 'finance'
  | 'expenses'
  | 'employees-payroll'
  | 'reports-ai'
  | 'settings-account';

export interface WorkspaceCardDef {
  id: Exclude<WorkspaceId, 'all'>;
  title: string;
  soTitle: string;
  category: Exclude<WorkspaceCategory, 'All'>;
  description: string;
  soDescription: string;
  iconName: string;
  gradient: string;
  primaryModule: ModuleKey;
  modules: ModuleKey[];
  route: string;
}

export const WORKSPACE_CATEGORIES: WorkspaceCategory[] = [
  'All',
  'Core Operations',
  'Stock & Supply',
  'Finance & HR',
  'System & Tools',
];

export const WORKSPACE_CARDS: WorkspaceCardDef[] = [
  {
    id: 'overview',
    title: 'Overview & Dashboard',
    soTitle: 'Guudmar & Dashboard',
    category: 'Core Operations',
    description: 'Executive KPIs, revenue vs expenses, payment mix, and live branch telemetry.',
    soDescription: 'Muuqaalka guud ee ganacsiga, jaantusyada dakhliga iyo digniinaha.',
    iconName: 'LayoutGrid',
    gradient: 'from-sky-400 to-blue-600',
    primaryModule: 'overview',
    modules: ['overview', 'sales', 'pos', 'products', 'inventory', 'purchases', 'suppliers', 'customers', 'debts', 'finance', 'expenses', 'employees', 'attendance', 'payroll', 'assets', 'services', 'tasks', 'reports', 'ai', 'operations', 'subscription', 'settings', 'account'],
    route: '/business/dashboard',
  },
  {
    id: 'sales',
    title: 'Sales',
    soTitle: 'Iibka',
    category: 'Core Operations',
    description: 'Invoices, customer orders, quotations, returns, and payment tracking.',
    soDescription: 'Qaansheegyada, dalabaadka macaamiisha, qiime-sheegga iyo celinta.',
    iconName: 'ShoppingCart',
    gradient: 'from-cyan-400 to-teal-500',
    primaryModule: 'sales',
    modules: ['sales'],
    route: '/business/workspace/sales',
  },
  {
    id: 'pos',
    title: 'Point of Sale',
    soTitle: 'Miiska Iibka (POS)',
    category: 'Core Operations',
    description: 'POS register, barcode scanner, ZAAD/eDahab/Cash checkout, and receipts.',
    soDescription: 'Miiska iibka degdegga ah, barcode, lacag-bixinta iyo daabacaadda rasiidka.',
    iconName: 'Store',
    gradient: 'from-orange-400 to-amber-500',
    primaryModule: 'pos',
    modules: ['pos', 'sales'],
    route: '/business/workspace/pos',
  },
  {
    id: 'products',
    title: 'Products',
    soTitle: 'Alaabta',
    category: 'Stock & Supply',
    description: 'Catalog items, SKUs, categories, brands, multi-unit pricing, and barcodes.',
    soDescription: 'Liiska alaabta, SKU, qaybaha, qiimaynta tafaariiqda iyo jumlada.',
    iconName: 'Box',
    gradient: 'from-violet-400 to-purple-500',
    primaryModule: 'products',
    modules: ['products'],
    route: '/business/workspace/products',
  },
  {
    id: 'inventory',
    title: 'Inventory',
    soTitle: 'Kaydka',
    category: 'Stock & Supply',
    description: 'Stock levels, low-stock alerts, warehouse transfers, and perishable batches.',
    soDescription: 'Heerka kaydka, digniinaha kaydka yar, bakhaarada iyo dhicitaanka.',
    iconName: 'Boxes',
    gradient: 'from-emerald-400 to-green-500',
    primaryModule: 'inventory',
    modules: ['inventory'],
    route: '/business/workspace/inventory',
  },
  {
    id: 'purchases',
    title: 'Purchases',
    soTitle: 'Iibsiga',
    category: 'Stock & Supply',
    description: 'Purchase orders, incoming stock receiving, returns, and supplier bills.',
    soDescription: 'Dalabaadka iibsiga, qaadashada bakhaarka iyo biilasha alaab-qeybiyeyaasha.',
    iconName: 'ShoppingBag',
    gradient: 'from-indigo-400 to-blue-600',
    primaryModule: 'purchases',
    modules: ['purchases'],
    route: '/business/workspace/purchases',
  },
  {
    id: 'customers-suppliers',
    title: 'Customers & Suppliers',
    soTitle: 'Macaamiisha & Qeybiyeyaasha',
    category: 'Stock & Supply',
    description: 'Directory of buyers and vendors, vendor dues, loyalty, and buyer history.',
    soDescription: 'Diiwaanka macaamiisha iyo alaab-qeybiyeyaasha, dhibcaha iyo taariikhda.',
    iconName: 'Users',
    gradient: 'from-teal-400 to-emerald-600',
    primaryModule: 'customers',
    modules: ['customers', 'suppliers'],
    route: '/business/workspace/customers-suppliers',
  },
  {
    id: 'debts',
    title: 'Debts & Receivables',
    soTitle: 'Deymaha',
    category: 'Finance & HR',
    description: 'Customer receivables, supplier payables, overdue balances, and settlements.',
    soDescription: 'Deymaha naga maqan, kuwa nagu leh, kuwa dhaafay iyo diiwaanka bixinta.',
    iconName: 'Wallet',
    gradient: 'from-amber-400 to-orange-500',
    primaryModule: 'debts',
    modules: ['debts'],
    route: '/business/workspace/debts',
  },
  {
    id: 'finance',
    title: 'Finance & Accounts',
    soTitle: 'Maaliyadda & Xisaabaadka',
    category: 'Finance & HR',
    description: 'Cash, ZAAD, eDahab wallets, bank accounts, journals, and trial balance.',
    soDescription: 'Sanduuqa, ZAAD, eDahab, bangiyada, joornaalka iyo xaashida xisaabta.',
    iconName: 'Landmark',
    gradient: 'from-sky-500 to-indigo-600',
    primaryModule: 'finance',
    modules: ['finance'],
    route: '/business/workspace/finance',
  },
  {
    id: 'expenses',
    title: 'Expenses',
    soTitle: 'Kharashaadka',
    category: 'Finance & HR',
    description: 'Operating vouchers, rent, utilities, categories, and manager approvals.',
    soDescription: 'Kharashaadka shaqada, kirada, korontada, qaybaha iyo ansixinta.',
    iconName: 'Receipt',
    gradient: 'from-rose-400 to-pink-500',
    primaryModule: 'expenses',
    modules: ['expenses'],
    route: '/business/workspace/expenses',
  },
  {
    id: 'employees-payroll',
    title: 'Employees & Payroll',
    soTitle: 'Shaqaalaha & Mushaharka',
    category: 'Finance & HR',
    description: 'Staff directory, attendance check-ins, shifts, roles, and monthly payroll.',
    soDescription: 'Shaqaalaha, imaanshaha, jadwalka shaqada, doorarka iyo mushaharka.',
    iconName: 'UserCheck',
    gradient: 'from-fuchsia-400 to-purple-600',
    primaryModule: 'employees',
    modules: ['employees', 'attendance', 'payroll'],
    route: '/business/workspace/employees-payroll',
  },
  {
    id: 'reports-ai',
    title: 'Reports & AI Assistant',
    soTitle: 'Warbixinnada & AI',
    category: 'System & Tools',
    description: 'PDF exports, P&L statements, branch tasks, and smart AI insights.',
    soDescription: 'Warbixinnada PDF, Faa’iido & Khasaare, hawlaha iyo talooyinka AI.',
    iconName: 'BarChart3',
    gradient: 'from-cyan-500 to-blue-600',
    primaryModule: 'reports',
    modules: ['reports', 'ai', 'tasks', 'assets', 'services'],
    route: '/business/workspace/reports-ai',
  },
  {
    id: 'settings-account',
    title: 'Settings & Account',
    soTitle: 'Dejinta & Akoonka',
    category: 'System & Tools',
    description: 'Store profile, payment gateways, branches, templates, and subscription.',
    soDescription: 'Xogta ganacsiga, hababka lacagta, laamaha, qaabka rasiidka iyo qorshaha.',
    iconName: 'Settings',
    gradient: 'from-slate-600 to-slate-800',
    primaryModule: 'settings',
    modules: ['settings', 'operations', 'subscription', 'account'],
    route: '/business/workspace/settings-account',
  },
];

export function getWorkspaceById(id?: string | null): WorkspaceCardDef | undefined {
  if (!id || id === 'all') return undefined;
  return WORKSPACE_CARDS.find((w) => w.id === id);
}

export function findRouteContext(pathname: string): {
  group: NavGroup;
  item?: NavItem;
  recordCode?: string;
} {
  if (pathname === '/business/hub' || pathname === '/business/home') {
    return {
      group: NAV_GROUPS[0],
      item: { label: 'Portal Hub', soLabel: 'Bogga Hore', to: '/business/hub' },
    };
  }
  if (pathname.startsWith('/business/workspace/')) {
    const wsId = pathname.replace('/business/workspace/', '').split('/')[0];
    const ws = getWorkspaceById(wsId);
    if (ws) {
      const targetGroup = NAV_GROUPS.find((g) => g.module === ws.primaryModule) || NAV_GROUPS[0];
      return {
        group: { ...targetGroup, label: ws.title, soLabel: ws.soTitle },
        item: { label: 'Dashboard', soLabel: 'Dashboard', to: pathname },
      };
    }
  }

  // Dedicated detail routes
  const detailMatchers: {
    prefix: string;
    module: ModuleKey;
    subLabel: string;
    soSubLabel: string;
    listTo: string;
  }[] = [
    { prefix: '/business/sales/quotations/detail/', module: 'sales', subLabel: 'Quotations', soSubLabel: 'Qiime-sheeg', listTo: '/business/sales/quotations' },
    { prefix: '/business/sales/detail/', module: 'sales', subLabel: 'Invoices', soSubLabel: 'Qaansheegyada', listTo: '/business/sales/invoices' },
    { prefix: '/business/products/detail/', module: 'products', subLabel: 'All Products', soSubLabel: 'Dhammaan Alaabta', listTo: '/business/products/all' },
    { prefix: '/business/purchases/detail/', module: 'purchases', subLabel: 'Purchase Orders', soSubLabel: 'Dalabaadka', listTo: '/business/purchases/all' },
    { prefix: '/business/customers/detail/', module: 'customers', subLabel: 'Customers', soSubLabel: 'Macaamiisha', listTo: '/business/customers/all' },
    { prefix: '/business/suppliers/detail/', module: 'suppliers', subLabel: 'Suppliers', soSubLabel: 'Alaab-qeybiyeyaasha', listTo: '/business/suppliers/all' },
    { prefix: '/business/employees/detail/', module: 'employees', subLabel: 'Employees', soSubLabel: 'Shaqaalaha', listTo: '/business/employees/all' },
    { prefix: '/business/branches/detail/', module: 'operations', subLabel: 'Branches', soSubLabel: 'Laamaha', listTo: '/business/branches/all' },
  ];

  for (const m of detailMatchers) {
    if (pathname.startsWith(m.prefix)) {
      const grp = NAV_GROUPS.find((g) => g.module === m.module) || NAV_GROUPS[0];
      const recId = pathname.slice(m.prefix.length).split('/')[0] || 'Detail';
      return {
        group: grp,
        item: { label: m.subLabel, soLabel: m.soSubLabel, to: m.listTo },
        recordCode: recId,
      };
    }
  }

  // Universal detail routes: /business/record/:entityType/:id
  if (pathname.startsWith('/business/record/')) {
    const parts = pathname.replace('/business/record/', '').split('/');
    const entityType = parts[0] || '';
    const recId = parts[1] || 'Detail';
    const recordMap: Record<string, { module: ModuleKey; subLabel: string; soSubLabel: string; to: string }> = {
      'pos-receipt': { module: 'pos', subLabel: 'POS Receipts', soSubLabel: 'Rasiidyada POS', to: '/business/pos/terminal' },
      'cash-session': { module: 'pos', subLabel: 'Register Sessions', soSubLabel: 'Kalfadhiyada', to: '/business/pos/sessions' },
      'sale-return': { module: 'sales', subLabel: 'Sale Returns', soSubLabel: 'Celinta Iibka', to: '/business/sales/returns' },
      'service': { module: 'services', subLabel: 'Services', soSubLabel: 'Adeegyada', to: '/business/services/all' },
      'service-order': { module: 'services', subLabel: 'Service Orders', soSubLabel: 'Dalabaadka Adeegga', to: '/business/services/orders' },
      'booking': { module: 'services', subLabel: 'Bookings', soSubLabel: 'Ballamaha', to: '/business/services/bookings' },
      'batch': { module: 'inventory', subLabel: 'Batches & Expiry', soSubLabel: 'Dufcadaha', to: '/business/inventory/batches' },
      'warehouse': { module: 'inventory', subLabel: 'Warehouses', soSubLabel: 'Bakhaarada', to: '/business/inventory/warehouses' },
      'stock-movement': { module: 'inventory', subLabel: 'Stock Movements', soSubLabel: 'Dhaqdhaqaaqa', to: '/business/inventory/movements' },
      'stock-transfer': { module: 'inventory', subLabel: 'Warehouse Transfers', soSubLabel: 'Wareejinta', to: '/business/inventory/transfers' },
      'stock-adjustment': { module: 'inventory', subLabel: 'Stock Adjustments', soSubLabel: 'Sixitaanka', to: '/business/inventory/adjustments' },
      'stock-count': { module: 'inventory', subLabel: 'Stock Counts', soSubLabel: 'Tirinta Kaydka', to: '/business/inventory/stock-counts' },
      'purchase-return': { module: 'purchases', subLabel: 'Purchase Returns', soSubLabel: 'Celinta Iibsiga', to: '/business/purchases/returns' },
      'debt': { module: 'debts', subLabel: 'Receivables & Payables', soSubLabel: 'Deymaha', to: '/business/debts/overview' },
      'account': { module: 'finance', subLabel: 'Accounts & Wallets', soSubLabel: 'Xisaabaadka', to: '/business/finance/accounts' },
      'transaction': { module: 'finance', subLabel: 'Transactions', soSubLabel: 'Dhaqdhaqaaqyada', to: '/business/finance/transactions' },
      'journal': { module: 'finance', subLabel: 'Journal Entries', soSubLabel: 'Joornaalka', to: '/business/finance/journal-entries' },
      'expense': { module: 'expenses', subLabel: 'Expense Vouchers', soSubLabel: 'Kharashaadka', to: '/business/expenses/all' },
      'expense-approval': { module: 'expenses', subLabel: 'Expense Approvals', soSubLabel: 'Ansixinta', to: '/business/expenses/approvals' },
      'payroll': { module: 'payroll', subLabel: 'Payroll Runs', soSubLabel: 'Mushaharka', to: '/business/payroll/runs' },
      'attendance': { module: 'attendance', subLabel: 'Attendance Records', soSubLabel: 'Imaanshaha', to: '/business/attendance/records' },
      'leave': { module: 'attendance', subLabel: 'Leave Requests', soSubLabel: 'Codsiyada Fasaxa', to: '/business/attendance/leave-requests' },
      'report': { module: 'reports', subLabel: 'Reports', soSubLabel: 'Warbixinnada', to: '/business/reports/overview' },
      'task': { module: 'tasks', subLabel: 'Tasks', soSubLabel: 'Hawlaha', to: '/business/tasks/all' },
      'asset': { module: 'assets', subLabel: 'Fixed Assets', soSubLabel: 'Hantida', to: '/business/assets/all' },
      'payment-gateway': { module: 'settings', subLabel: 'Payment Gateways', soSubLabel: 'Hababka Lacagta', to: '/business/settings/payment-methods' },
    };
    const meta = recordMap[entityType] || { module: 'overview' as ModuleKey, subLabel: 'Record', soSubLabel: 'Diiwaan', to: '/business/dashboard' };
    const grp = NAV_GROUPS.find((g) => g.module === meta.module) || NAV_GROUPS[0];
    return {
      group: grp,
      item: { label: meta.subLabel, soLabel: meta.soSubLabel, to: meta.to },
      recordCode: recId,
    };
  }

  for (const g of NAV_GROUPS) {
    const hit = g.items.find((it) => pathname === it.to || pathname.startsWith(it.to + '/'));
    if (hit) return { group: g, item: hit };
  }
  return { group: NAV_GROUPS[0], item: NAV_GROUPS[0].items[0] };
}
