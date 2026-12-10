import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, BarChart3, Boxes, Building2, Check, CheckSquare, ChevronRight,
  CreditCard, DollarSign, Download, Landmark, LayoutGrid, MessageCircle, Package, Plus, Receipt, Search,
  Settings, ShoppingBag, ShoppingCart, Sparkles, Store, TrendingUp, Truck, UserCheck, Users, Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { getWorkspaceById, NAV_GROUPS, WorkspaceId } from '@/src/Business/lib/nav';
import { useBusiness } from '@/src/Business/lib/businessContext';
import { scopeStateToBranch } from '@/src/lib/branchFilter';
import { isProductInChannel, isSaleInChannel } from '@/src/store/AppStore';
import { getStockState } from '@/src/lib/format';
import {
  bizDate, exportInventoryReportPdf, exportSalesReportPdf,
} from '@/src/Business/lib/format';
import {
  BizButton, BizInput, BizSelect, ChartCard, EmptyState, KPICard, ModalDialog, PageHeader, StatusBadge,
} from '@/src/Business/components/ui/Primitives';
import { PaymentMethod } from '@/src/types/store';

const DONUT_COLORS = ['#FF5A00', '#0891B2', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];

export function WorkspaceDashboardPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const {
    app, fm, tr, setActiveWorkspace, activeOrg, users,
    quotations, cashSessions, openCashRegister, expenseApprovals, openWhatsAppModal,
  } = useBusiness();

  const workspace = getWorkspaceById(workspaceId);
  const { scopedState: s, branchLabel } = useMemo(() => scopeStateToBranch(app.state), [app.state]);
  const channel = app.workspaceChannel;

  // Workspace controls & filter state
  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState('all');
  const [subTab, setSubTab] = useState<'primary' | 'secondary' | 'tertiary'>('primary');
  const [modalOpen, setModalOpen] = useState(false);

  // Modal form states
  const [saleCustomerId, setSaleCustomerId] = useState('');
  const [saleProductId, setSaleProductId] = useState('');
  const [saleQty, setSaleQty] = useState('1');
  const [saleMethod, setSaleMethod] = useState<PaymentMethod>('cash');

  const [regFloat, setRegFloat] = useState('100');

  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodPrice, setProdPrice] = useState('10');
  const [prodWholesalePrice, setProdWholesalePrice] = useState('8');
  const [prodCost, setProdCost] = useState('6');
  const [prodStock, setProdStock] = useState('25');

  const [adjProdId, setAdjProdId] = useState('');
  const [adjType, setAdjType] = useState<'count' | 'damage' | 'correction'>('count');
  const [adjQty, setAdjQty] = useState('5');
  const [adjReason, setAdjReason] = useState('Cycle count adjustment');

  const [purSupplierId, setPurSupplierId] = useState('');
  const [purProdId, setPurProdId] = useState('');
  const [purQty, setPurQty] = useState('10');
  const [purCost, setPurCost] = useState('5');

  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyEmail, setPartyEmail] = useState('');
  const [partyCompany, setPartyCompany] = useState('');

  const [debtId, setDebtId] = useState('');
  const [debtPayAmt, setDebtPayAmt] = useState('');
  const [debtPayMethod, setDebtPayMethod] = useState<PaymentMethod>('cash');

  const [txFromAcc, setTxFromAcc] = useState('');
  const [txToAcc, setTxToAcc] = useState('');
  const [txAmt, setTxAmt] = useState('');
  const [txNote, setTxNote] = useState('Internal treasury transfer');

  const [expPayee, setExpPayee] = useState('');
  const [expCatId, setExpCatId] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expAccId, setExpAccId] = useState('');
  const [expNote, setExpNote] = useState('');

  const [empName, setEmpName] = useState('');
  const [empJob, setEmpJob] = useState('Sales Associate');
  const [empPhone, setEmpPhone] = useState('');
  const [empSalary, setEmpSalary] = useState('350');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));

  // Settings inline form state
  const b = app.state.business;
  const [cfgName, setCfgName] = useState(b.name);
  const [cfgCity, setCfgCity] = useState(b.city);
  const [cfgPhone, setCfgPhone] = useState(b.phone);
  const [cfgPrefix, setCfgPrefix] = useState(b.invoicePrefix);
  const [cfgTaxRate, setCfgTaxRate] = useState(String(b.taxRate));
  const [cfgReceiptSize, setCfgReceiptSize] = useState<'58mm' | '80mm' | 'A4'>(b.receiptSize || '80mm');
  const [cfgMethods, setCfgMethods] = useState(b.enabledPaymentMethods);

  useEffect(() => {
    if (workspace) {
      setActiveWorkspace(workspace.id as WorkspaceId);
      setSearch('');
      setFilterChip('all');
      setSubTab('primary');
      setModalOpen(false);
    }
  }, [workspace?.id]);

  useEffect(() => {
    setCfgName(b.name);
    setCfgCity(b.city);
    setCfgPhone(b.phone);
    setCfgPrefix(b.invoicePrefix);
    setCfgTaxRate(String(b.taxRate));
    setCfgReceiptSize(b.receiptSize || '80mm');
    setCfgMethods(b.enabledPaymentMethods);
  }, [b]);

  if (!workspace) {
    return (
      <EmptyState
        title="Module workspace not found"
        description="Return to the Portal Hub to choose an active business module."
        action={
          <BizButton onClick={() => navigate('/business/hub')}>
            <ArrowLeft className="h-4 w-4" /> Portal Hub
          </BizButton>
        }
      />
    );
  }

  // Scoped datasets
  const activeSales = useMemo(
    () => s.sales.filter((x) => x.status !== 'cancelled' && isSaleInChannel(x, channel)),
    [s.sales, channel]
  );
  const channelProducts = useMemo(
    () => s.products.filter((p) => isProductInChannel(p, channel)),
    [s.products, channel]
  );
  const totalSales = useMemo(() => activeSales.reduce((a, x) => a + x.total, 0), [activeSales]);
  const paidSales = useMemo(() => activeSales.reduce((a, x) => a + x.paid, 0), [activeSales]);
  const totalPurchases = useMemo(() => s.purchases.reduce((a, x) => a + x.total, 0), [s.purchases]);
  const totalExpenses = useMemo(() => s.expenses.reduce((a, x) => a + x.amount, 0), [s.expenses]);
  const cashTotal = useMemo(() => s.accounts.reduce((a, x) => a + x.openingBalance, 0), [s.accounts]);
  const receivables = useMemo(
    () => s.debts.filter((d) => d.type === 'receivable').reduce((a, d) => a + Math.max(0, d.original - d.paid), 0),
    [s.debts]
  );
  const payables = useMemo(
    () => s.debts.filter((d) => d.type === 'payable').reduce((a, d) => a + Math.max(0, d.original - d.paid), 0),
    [s.debts]
  );
  const invCostVal = useMemo(() => channelProducts.reduce((a, p) => a + p.stock * p.purchasePrice, 0), [channelProducts]);
  const lowStockCount = useMemo(() => channelProducts.filter((p) => getStockState(p) === 'low').length, [channelProducts]);
  const outStockCount = useMemo(() => channelProducts.filter((p) => getStockState(p) === 'out').length, [channelProducts]);
  const openSessions = useMemo(() => cashSessions.filter((c) => c.status === 'open').length, [cashSessions]);
  const payrollTotal = useMemo(() => s.payrollRuns.reduce((a, r) => a + r.net, 0), [s.payrollRuns]);

  // 4 Module-Specific KPIs
  const kpis = useMemo(() => {
    switch (workspace.id) {
      case 'sales':
        return [
          { title: 'Total Sales', value: fm(totalSales), subtitle: `${activeSales.length} invoices`, icon: <ShoppingCart className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Collected Revenue', value: fm(paidSales), subtitle: 'Paid invoices', icon: <DollarSign className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Open Quotations', value: quotations.length, subtitle: 'Active quotes', icon: <CreditCard className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Sale Returns', value: s.saleReturns.length, subtitle: 'Processed returns', icon: <AlertTriangle className="h-4 w-4" />, tone: 'warning' as const },
        ];
      case 'pos':
        return [
          { title: 'Counter Sales', value: fm(totalSales), subtitle: `${activeSales.length} orders`, icon: <Store className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Open Shifts', value: openSessions, subtitle: `${cashSessions.length} total shifts`, icon: <Landmark className="h-4 w-4" />, tone: 'success' as const },
          { title: 'POS Catalog', value: channelProducts.length, subtitle: `${channel === 'wholesale' ? 'Wholesale' : 'Retail'} items`, icon: <Boxes className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Cash & Wallets', value: fm(cashTotal), subtitle: 'Active drawer liquidity', icon: <Wallet className="h-4 w-4" />, tone: 'warning' as const },
        ];
      case 'products':
        return [
          { title: 'Total Products', value: channelProducts.length, subtitle: `${channelProducts.filter((p) => p.status === 'active').length} active`, icon: <Package className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Categories', value: s.categories.length, subtitle: `${s.brands.length} brands`, icon: <LayoutGrid className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Catalog Value', value: fm(invCostVal), subtitle: 'At purchase cost', icon: <DollarSign className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Pack & Units', value: s.units.length + s.wholesalePackUnits.length, subtitle: 'Configured conversions', icon: <Boxes className="h-4 w-4" />, tone: 'warning' as const },
        ];
      case 'inventory':
        return [
          { title: 'Stock Cost Value', value: fm(invCostVal), subtitle: `${channelProducts.length} tracked SKUs`, icon: <DollarSign className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Low Stock Alerts', value: lowStockCount, subtitle: 'At or below reorder level', icon: <AlertTriangle className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'Out of Stock', value: outStockCount, subtitle: 'Needs immediate restock', icon: <Boxes className="h-4 w-4" />, tone: 'danger' as const },
          { title: 'Warehouses & Batches', value: `${s.warehouses.length} / ${s.batches.length}`, subtitle: `${s.stockMovements.length} movements`, icon: <Building2 className="h-4 w-4" />, tone: 'info' as const },
        ];
      case 'purchases':
        return [
          { title: 'Total Purchases', value: fm(totalPurchases), subtitle: `${s.purchases.length} orders`, icon: <ShoppingBag className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Pending / Ordered', value: s.purchases.filter((p) => p.status === 'ordered' || p.status === 'partial').length, subtitle: 'Awaiting delivery', icon: <Truck className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Supplier Payables', value: fm(payables), subtitle: 'Unpaid supplier dues', icon: <Wallet className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'Received Orders', value: s.purchases.filter((p) => p.status === 'received').length, subtitle: 'Posted to inventory', icon: <Check className="h-4 w-4" />, tone: 'success' as const },
        ];
      case 'customers-suppliers':
        return [
          { title: 'Total Customers', value: s.customers.length, subtitle: `${s.customerGroups.length} groups`, icon: <Users className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Total Suppliers', value: s.suppliers.length, subtitle: 'Active vendors', icon: <Truck className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Customer Receivables', value: fm(receivables), subtitle: 'Outstanding buyer credit', icon: <Wallet className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'Supplier Payables', value: fm(payables), subtitle: 'Vendor dues', icon: <CreditCard className="h-4 w-4" />, tone: 'danger' as const },
        ];
      case 'debts':
        return [
          { title: 'Customer Receivables', value: fm(receivables), subtitle: `${s.debts.filter((d) => d.type === 'receivable').length} accounts`, icon: <Wallet className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'Supplier Payables', value: fm(payables), subtitle: `${s.debts.filter((d) => d.type === 'payable').length} accounts`, icon: <CreditCard className="h-4 w-4" />, tone: 'danger' as const },
          { title: 'Collected to Date', value: fm(s.debts.reduce((a, d) => a + d.paid, 0)), subtitle: 'Settled balances', icon: <Check className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Open Ledger Items', value: s.debts.filter((d) => d.original > d.paid).length, subtitle: 'Pending settlement', icon: <DollarSign className="h-4 w-4" />, tone: 'primary' as const },
        ];
      case 'finance':
        return [
          { title: 'Total Cash & Wallets', value: fm(cashTotal), subtitle: `${s.accounts.length} active wallets`, icon: <Landmark className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Net Margin (Est.)', value: fm(totalSales - totalExpenses), subtitle: 'Sales minus expenses', icon: <TrendingUp className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Transactions', value: s.transactions.length, subtitle: 'Ledger movements', icon: <CreditCard className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Journal Entries', value: s.journalEntries.length, subtitle: 'Double-entry vouchers', icon: <BarChart3 className="h-4 w-4" />, tone: 'warning' as const },
        ];
      case 'expenses':
        return [
          { title: 'Total Expenses', value: fm(totalExpenses), subtitle: `${s.expenses.length} vouchers`, icon: <Receipt className="h-4 w-4" />, tone: 'danger' as const },
          { title: 'Expense Categories', value: s.expenseCategories.length, subtitle: 'Budget buckets', icon: <LayoutGrid className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Pending Approvals', value: expenseApprovals.filter((e) => e.status === 'pending').length, subtitle: 'Waiting sign-off', icon: <AlertTriangle className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'Available Cash', value: fm(cashTotal), subtitle: 'Across wallets', icon: <Landmark className="h-4 w-4" />, tone: 'success' as const },
        ];
      case 'employees-payroll':
        return [
          { title: 'Active Staff', value: s.employees.length, subtitle: `${users.length} portal accounts`, icon: <UserCheck className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Attendance Logs', value: s.attendance.length, subtitle: `${s.shifts.length} shifts configured`, icon: <CheckSquare className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Monthly Payroll Total', value: fm(payrollTotal), subtitle: `${s.payrollRuns.length} payroll runs`, icon: <CreditCard className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Staff Advances', value: fm(s.advances.reduce((a, x) => a + x.amount, 0)), subtitle: `${s.commissions.length} commissions`, icon: <Wallet className="h-4 w-4" />, tone: 'warning' as const },
        ];
      case 'reports-ai':
        return [
          { title: 'Sales Revenue', value: fm(totalSales), subtitle: `${activeSales.length} invoices`, icon: <BarChart3 className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Net Profit (Est.)', value: fm(totalSales - totalExpenses), subtitle: 'Tracked period', icon: <TrendingUp className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Open Tasks', value: s.tasks.filter((t) => t.status !== 'done').length, subtitle: `${s.tasks.length} total tasks`, icon: <CheckSquare className="h-4 w-4" />, tone: 'warning' as const },
          { title: 'AI Conversations', value: s.aiMessages.length, subtitle: '15 exportable reports', icon: <Sparkles className="h-4 w-4" />, tone: 'info' as const },
        ];
      default:
        return [
          { title: 'Active Store', value: activeOrg.name, subtitle: `${b.city || 'Main Location'}`, icon: <Building2 className="h-4 w-4" />, tone: 'primary' as const },
          { title: 'Branches', value: app.state.branches.length, subtitle: branchLabel, icon: <Store className="h-4 w-4" />, tone: 'info' as const },
          { title: 'Tax Rate', value: `${b.taxRate}%`, subtitle: b.taxName || 'Sales Tax', icon: <Receipt className="h-4 w-4" />, tone: 'success' as const },
          { title: 'Active Plan', value: activeOrg.plan, subtitle: b.receiptSize || '80mm', icon: <Settings className="h-4 w-4" />, tone: 'warning' as const },
        ];
    }
  }, [
    workspace.id, fm, totalSales, activeSales.length, paidSales, quotations.length, s,
    openSessions, cashSessions.length, channelProducts.length, channel, cashTotal, invCostVal,
    lowStockCount, outStockCount, totalPurchases, payables, receivables, totalExpenses,
    expenseApprovals, users.length, payrollTotal, activeOrg, b, app.state.branches.length, branchLabel,
  ]);

  // 7-day / real trend chart data per module
  const trendData = useMemo(() => {
    const days = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 86400000);
      return {
        iso: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      };
    });

    return days.map(({ iso, label }, idx) => {
      let value = 0;
      if (workspace.id === 'sales' || workspace.id === 'pos' || workspace.id === 'reports-ai') {
        value = activeSales.filter((x) => x.date.slice(0, 10) === iso).reduce((a, x) => a + x.total, 0);
      } else if (workspace.id === 'purchases') {
        value = s.purchases.filter((x) => x.date.slice(0, 10) === iso).reduce((a, x) => a + x.total, 0);
      } else if (workspace.id === 'expenses') {
        value = s.expenses.filter((x) => x.date.slice(0, 10) === iso).reduce((a, x) => a + x.amount, 0);
      } else if (workspace.id === 'finance') {
        value = s.transactions.filter((x) => x.date.slice(0, 10) === iso).reduce((a, x) => a + x.amount, 0);
      } else if (workspace.id === 'inventory' || workspace.id === 'products') {
        value = s.stockMovements.filter((x) => x.date.slice(0, 10) === iso).reduce((a, x) => a + Math.abs(x.qty), 0);
      } else if (workspace.id === 'debts' || workspace.id === 'customers-suppliers') {
        value = s.debts.reduce((a, d) => a + (d.payments || []).filter((p) => p.date.slice(0, 10) === iso).reduce((x, p) => x + p.amount, 0), 0);
      } else if (workspace.id === 'employees-payroll') {
        value = s.attendance.filter((a) => a.date.slice(0, 10) === iso).length;
      } else {
        value = s.activity.filter((a) => a.date.slice(0, 10) === iso).length + (idx === 6 ? app.state.branches.length : 0);
      }
      return { name: label, value: +value.toFixed(2) };
    });
  }, [workspace.id, activeSales, s, app.state.branches.length]);

  // Breakdown Donut chart data per module
  const breakdownData = useMemo(() => {
    const map = new Map<string, number>();
    if (workspace.id === 'sales' || workspace.id === 'pos') {
      activeSales.forEach((sale) => {
        sale.payments.forEach((p) => {
          const k = p.method.toUpperCase();
          map.set(k, (map.get(k) || 0) + p.amount);
        });
        if (sale.payments.length === 0) {
          map.set('CREDIT', (map.get('CREDIT') || 0) + sale.total);
        }
      });
    } else if (workspace.id === 'products' || workspace.id === 'inventory') {
      channelProducts.forEach((p) => {
        const cat = s.categories.find((c) => c.id === p.categoryId)?.name || 'General';
        map.set(cat, (map.get(cat) || 0) + Math.max(1, p.stock));
      });
    } else if (workspace.id === 'purchases') {
      s.purchases.forEach((p) => {
        const k = p.status.toUpperCase();
        map.set(k, (map.get(k) || 0) + p.total);
      });
    } else if (workspace.id === 'customers-suppliers') {
      map.set('Customers', s.customers.length);
      map.set('Suppliers', s.suppliers.length);
    } else if (workspace.id === 'debts') {
      map.set('Receivables', +receivables.toFixed(2));
      map.set('Payables', +payables.toFixed(2));
    } else if (workspace.id === 'finance') {
      s.accounts.forEach((a) => {
        map.set(a.name, Math.max(0, a.openingBalance));
      });
    } else if (workspace.id === 'expenses') {
      s.expenses.forEach((e) => {
        const cat = s.expenseCategories.find((c) => c.id === e.categoryId)?.name || 'Other';
        map.set(cat, (map.get(cat) || 0) + e.amount);
      });
    } else if (workspace.id === 'employees-payroll') {
      s.employees.forEach((e) => {
        const k = e.employmentType || 'Full time';
        map.set(k, (map.get(k) || 0) + 1);
      });
    } else if (workspace.id === 'reports-ai') {
      s.tasks.forEach((t) => {
        map.set(t.priority.toUpperCase(), (map.get(t.priority.toUpperCase()) || 0) + 1);
      });
    } else {
      Object.entries(b.enabledPaymentMethods).forEach(([k, v]) => {
        map.set(k.toUpperCase(), v ? 1 : 0);
      });
    }
    const list = [...map.entries()]
      .filter(([, value]) => value > 0)
      .slice(0, 5)
      .map(([name, value]) => ({ name, value: +value.toFixed(2) }));
    return list.length ? list : [{ name: 'Active', value: 1 }];
  }, [workspace.id, activeSales, channelProducts, s, receivables, payables, b.enabledPaymentMethods]);

  const relatedNavItems = useMemo(() => {
    return NAV_GROUPS.filter((g) => workspace.modules.includes(g.module)).flatMap((g) =>
      g.items.filter((it) => (channel === 'retail' ? it.to !== '/business/products/pack-units' : true))
    );
  }, [workspace.modules, channel]);

  // Modal submission handlers
  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const todayIso = new Date().toISOString();
    if (workspace.id === 'sales') {
      const prod = channelProducts.find((p) => p.id === (saleProductId || channelProducts[0]?.id));
      if (!prod) {
        toast.error('Add a product first');
        return;
      }
      const qty = Math.max(1, Number(saleQty) || 1);
      const unitPrice = channel === 'wholesale' ? prod.wholesalePrice : prod.price;
      const total = +(qty * unitPrice).toFixed(2);
      const accId = saleMethod === 'zaad' ? 'acc-zaad' : saleMethod === 'edahab' ? 'acc-edahab' : saleMethod === 'bank' || saleMethod === 'card' ? 'acc-bank' : 'acc-cash';
      app.createSale({
        customerId: saleCustomerId || 'walk-in',
        items: [{ productId: prod.id, name: prod.name, sku: prod.sku, qty, price: unitPrice, discount: 0, total }],
        saleMode: channel,
        discount: 0,
        tax: 0,
        shipping: 0,
        payments: saleMethod === 'credit' ? [] : [{ method: saleMethod, amount: total, accountId: accId, date: todayIso }],
        notes: 'Quick invoice from Sales Dashboard',
      });
      toast.success('Invoice created');
    } else if (workspace.id === 'pos') {
      openCashRegister(Math.max(0, Number(regFloat) || 0), branchLabel);
      toast.success('Cash register session opened');
    } else if (workspace.id === 'products') {
      if (!prodName.trim()) {
        toast.error('Product name is required');
        return;
      }
      app.upsertProduct({
        name: prodName.trim(),
        sku: prodSku.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: `${Math.floor(100000000000 + Math.random() * 899999999999)}`,
        categoryId: prodCatId || s.categories[0]?.id || 'cat-1',
        brand: s.brands[0]?.name || 'Generic',
        sellingType: 'both',
        purchasePrice: Math.max(0, Number(prodCost) || 0),
        price: Math.max(0, Number(prodPrice) || 0),
        wholesalePrice: Math.max(0, Number(prodWholesalePrice) || 0),
        minPrice: Math.max(0, Number(prodCost) || 0),
        taxRate: 0,
        unit: 'pc',
        stock: Math.max(0, Number(prodStock) || 0),
        reserved: 0,
        reorderLevel: 5,
        supplierId: s.suppliers[0]?.id || '',
        warehouseId: s.warehouses[0]?.id || '',
        status: 'active',
        emoji: '📦',
        expiry: false,
        batch: false,
        variants: [],
      });
      setProdName('');
      setProdSku('');
      toast.success('Product added to catalog');
    } else if (workspace.id === 'inventory') {
      const targetProd = adjProdId || channelProducts[0]?.id;
      if (!targetProd) {
        toast.error('Select a product to adjust');
        return;
      }
      app.adjustStock({
        productId: targetProd,
        type: adjType,
        qty: Number(adjQty) || 0,
        reason: adjReason.trim() || 'Stock adjustment',
      });
      toast.success('Inventory stock adjusted');
    } else if (workspace.id === 'purchases') {
      const sup = s.suppliers.find((x) => x.id === (purSupplierId || s.suppliers[0]?.id));
      const prod = channelProducts.find((p) => p.id === (purProdId || channelProducts[0]?.id));
      if (!sup || !prod) {
        toast.error('Select a supplier and product');
        return;
      }
      const qty = Math.max(1, Number(purQty) || 1);
      const cost = Math.max(0, Number(purCost) || prod.purchasePrice);
      const total = +(qty * cost).toFixed(2);
      app.createPurchase({
        supplierId: sup.id,
        supplierName: sup.name,
        warehouseId: s.warehouses[0]?.id || 'wh-1',
        date: todayIso,
        items: [{ productId: prod.id, name: prod.name, qty, cost }],
        subtotal: total,
        discount: 0,
        tax: 0,
        total,
        paid: total,
        status: 'received',
      });
      toast.success('Purchase order recorded');
    } else if (workspace.id === 'customers-suppliers') {
      if (!partyName.trim()) {
        toast.error('Name is required');
        return;
      }
      if (subTab === 'secondary') {
        app.upsertSupplier({
          name: partyName.trim(),
          company: partyCompany.trim() || partyName.trim(),
          phone: partyPhone.trim(),
          email: partyEmail.trim(),
          address: '',
          taxNo: '',
          openingBalance: 0,
          notes: '',
        });
        toast.success('Supplier added');
      } else {
        app.upsertCustomer({
          name: partyName.trim(),
          phone: partyPhone.trim(),
          email: partyEmail.trim(),
          address: '',
          groupId: s.customerGroups[0]?.id || '',
          openingBalance: 0,
          creditLimit: 500,
          notes: '',
          loyaltyPoints: 0,
        });
        toast.success('Customer added');
      }
      setPartyName('');
      setPartyPhone('');
      setPartyEmail('');
      setPartyCompany('');
    } else if (workspace.id === 'debts') {
      const targetDebt = s.debts.find((d) => d.id === (debtId || s.debts.find((x) => x.original > x.paid)?.id));
      if (!targetDebt) {
        toast.error('No open debt selected');
        return;
      }
      const amount = Math.max(0.01, Number(debtPayAmt) || Math.max(0, targetDebt.original - targetDebt.paid));
      app.recordDebtPayment({
        debtId: targetDebt.id,
        amount,
        accountId: s.accounts[0]?.id || 'acc-cash',
        method: debtPayMethod,
        date: todayIso,
        note: 'Settled from Debts Dashboard',
      });
      setDebtPayAmt('');
      toast.success('Debt payment recorded');
    } else if (workspace.id === 'finance') {
      const from = txFromAcc || s.accounts[0]?.id;
      const to = txToAcc || s.accounts[1]?.id || s.accounts[0]?.id;
      const amt = Math.max(0.01, Number(txAmt) || 0);
      if (!from || !to || from === to || amt <= 0) {
        toast.error('Select two different wallets and a valid amount');
        return;
      }
      app.transferFunds({ fromAccountId: from, toAccountId: to, amount: amt, note: txNote });
      setTxAmt('');
      toast.success('Funds transferred between wallets');
    } else if (workspace.id === 'expenses') {
      const amt = Math.max(0.01, Number(expAmt) || 0);
      if (!expPayee.trim() || amt <= 0) {
        toast.error('Enter payee and valid amount');
        return;
      }
      app.addExpense({
        payee: expPayee.trim(),
        categoryId: expCatId || s.expenseCategories[0]?.id || 'ec-1',
        accountId: expAccId || s.accounts[0]?.id || 'acc-cash',
        amount: amt,
        date: todayIso,
        note: expNote.trim() || 'Operating expense',
      });
      setExpPayee('');
      setExpAmt('');
      setExpNote('');
      toast.success('Expense voucher saved');
    } else if (workspace.id === 'employees-payroll') {
      if (!empName.trim()) {
        toast.error('Employee name is required');
        return;
      }
      app.upsertEmployee({
        name: empName.trim(),
        jobTitle: empJob.trim() || 'Staff',
        branchId: app.state.branches[0]?.id || 'br-1',
        phone: empPhone.trim(),
        email: '',
        address: '',
        startDate: todayIso.slice(0, 10),
        salary: Math.max(0, Number(empSalary) || 0),
        allowances: 0,
        employmentType: 'Full time',
        status: 'active',
        emergencyContact: '',
        role: 'cashier',
      });
      setEmpName('');
      setEmpPhone('');
      toast.success('Employee added');
    } else if (workspace.id === 'reports-ai') {
      if (!taskTitle.trim()) {
        toast.error('Task title is required');
        return;
      }
      app.upsertTask({
        title: taskTitle.trim(),
        assignee: taskAssignee.trim() || users[0]?.name || 'Owner',
        priority: taskPriority,
        dueDate: taskDue,
        description: 'Created from Reports & AI Dashboard',
        status: 'todo',
      });
      setTaskTitle('');
      toast.success('Task added');
    }
    setModalOpen(false);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    app.updateBusiness({
      name: cfgName.trim() || b.name,
      city: cfgCity.trim(),
      phone: cfgPhone.trim(),
      invoicePrefix: cfgPrefix.trim() || 'INV',
      taxRate: Math.max(0, Number(cfgTaxRate) || 0),
      receiptSize: cfgReceiptSize,
      enabledPaymentMethods: cfgMethods,
    });
    toast.success('Store & payment gateway settings saved');
  };

  const primaryCtaLabel = useMemo(() => {
    switch (workspace.id) {
      case 'sales': return '+ New Sale';
      case 'pos': return '+ Open Shift';
      case 'products': return '+ New Product';
      case 'inventory': return '+ Adjust Stock';
      case 'purchases': return '+ New Purchase';
      case 'customers-suppliers': return subTab === 'secondary' ? '+ New Supplier' : '+ New Customer';
      case 'debts': return '+ Record Payment';
      case 'finance': return '+ Transfer Funds';
      case 'expenses': return '+ Record Expense';
      case 'employees-payroll': return '+ New Employee';
      case 'reports-ai': return '+ New Task';
      default: return 'Open Full Settings';
    }
  }, [workspace.id, subTab]);

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Header with "← Portal Hub" */}
      <PageHeader
        kicker={`${workspace.category.toUpperCase()} · ${branchLabel}`}
        title={`${workspace.title} Dashboard`}
        subtitle={workspace.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <BizButton variant="outline" onClick={() => navigate('/business/hub')}>
              <ArrowLeft className="h-4 w-4" />
              Portal Hub
            </BizButton>
            {workspace.id === 'pos' && (
              <BizButton variant="outline" onClick={() => navigate('/business/pos/terminal')}>
                <Store className="h-4 w-4" />
                Open POS Terminal
              </BizButton>
            )}
            {workspace.id === 'employees-payroll' && (
              <BizButton
                variant="outline"
                onClick={() => {
                  const period = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                  app.createPayrollRun(period);
                  toast.success(`Payroll run generated for ${period}`);
                }}
              >
                <CreditCard className="h-4 w-4" />
                Run Payroll
              </BizButton>
            )}
            {workspace.id === 'settings-account' ? (
              <BizButton onClick={() => navigate('/business/settings/business-profile')}>
                <Settings className="h-4 w-4" />
                All 15 Settings Tabs
              </BizButton>
            ) : (
              <BizButton onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" />
                {primaryCtaLabel.replace(/^\+\s*/, '')}
              </BizButton>
            )}
          </div>
        }
      />

      {/* MINI-DASHBOARD TOP: 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <KPICard
            key={k.title}
            title={k.title}
            value={k.value}
            subtitle={k.subtitle}
            icon={k.icon}
            tone={k.tone}
          />
        ))}
      </div>

      {/* MINI-DASHBOARD CHARTS: Trend Chart + Breakdown Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <ChartCard
            title={`${workspace.title} 7-Day Trend`}
            subtitle={`Live daily activity across ${branchLabel}`}
            action={
              <div className="flex flex-wrap gap-1.5">
                {relatedNavItems.slice(0, 3).map((navItem) => (
                  <button
                    key={navItem.to}
                    type="button"
                    onClick={() => navigate(navItem.to)}
                    className="px-2.5 py-1 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                  >
                    {navItem.label}
                  </button>
                ))}
              </div>
            }
          >
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="wsTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF5A00" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#FF5A00" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#FF5A00" strokeWidth={2.5} fill="url(#wsTrendFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>

        <ChartCard title="Breakdown Mix" subtitle="Distribution across current records">
          <div className="h-[165px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={breakdownData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={3}
                >
                  {breakdownData.map((entry, idx) => (
                    <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-border">
            {breakdownData.map((entry, idx) => (
              <div key={entry.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-muted-foreground truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                  />
                  <span className="truncate">{entry.name}</span>
                </span>
                <span className="font-semibold text-foreground tabular-nums">{entry.value}</span>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>

      {/* OPERATIONAL WORKSPACE BELOW */}
      {workspace.id === 'settings-account' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveSettings} className="gp-card p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-foreground">Store Profile &amp; Payment Gateways</h3>
              <p className="text-xs text-muted-foreground">Update store settings and active checkout channels.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <BizInput label="Business Name" value={cfgName} onChange={(e) => setCfgName(e.target.value)} />
              <BizInput label="City / Location" value={cfgCity} onChange={(e) => setCfgCity(e.target.value)} />
              <BizInput label="Phone" value={cfgPhone} onChange={(e) => setCfgPhone(e.target.value)} />
              <BizInput label="Invoice Prefix" value={cfgPrefix} onChange={(e) => setCfgPrefix(e.target.value)} />
              <BizInput label="Tax Rate (%)" type="number" value={cfgTaxRate} onChange={(e) => setCfgTaxRate(e.target.value)} />
              <BizSelect
                label="Thermal Receipt Size"
                value={cfgReceiptSize}
                onChange={(e) => setCfgReceiptSize(e.target.value as '58mm' | '80mm' | 'A4')}
              >
                <option value="58mm">58mm Thermal</option>
                <option value="80mm">80mm Thermal</option>
                <option value="A4">A4 Document</option>
              </BizSelect>
            </div>

            <div className="space-y-2 pt-1">
              <div className="gp-label">Enabled Payment Gateways</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(['cash', 'zaad', 'edahab', 'bank', 'card', 'credit'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCfgMethods((prev) => ({ ...prev, [m]: !prev[m] }))}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                      cfgMethods[m]
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-muted/30 text-muted-foreground'
                    }`}
                  >
                    <span className="uppercase">{m}</span>
                    {cfgMethods[m] && <Check className="h-3.5 w-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <BizButton type="submit">Save Store Settings</BizButton>
            </div>
          </form>

          <div className="gp-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">Branches &amp; Subscription</h3>
                <p className="text-xs text-muted-foreground">Active locations and account links</p>
              </div>
              <BizButton size="sm" variant="outline" onClick={() => navigate('/business/branches/add')}>
                + Branch
              </BizButton>
            </div>
            <div className="divide-y divide-border">
              {app.state.branches.map((br) => (
                <div key={br.id} className="px-5 py-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{br.name}</div>
                    <div className="text-xs text-muted-foreground">{br.location || 'Main Location'} · {br.manager || 'Owner'}</div>
                  </div>
                  <BizButton size="sm" variant="ghost" onClick={() => navigate(`/business/branches/detail/${br.id}`)}>
                    Open
                  </BizButton>
                </div>
              ))}
              <div className="px-5 py-3 bg-muted/25 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-foreground">Subscription Plan: {activeOrg.plan}</div>
                  <div className="text-xs text-muted-foreground">Manage billing, invoices, and limits</div>
                </div>
                <BizButton size="sm" variant="outline" onClick={() => navigate('/business/subscription/overview')}>
                  Manage
                </BizButton>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="gp-card overflow-hidden">
          {/* Operational Toolbar */}
          <div className="px-5 py-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {workspace.id === 'customers-suppliers' && (
                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSubTab('primary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'primary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Customers ({s.customers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('secondary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'secondary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Suppliers ({s.suppliers.length})
                  </button>
                </div>
              )}
              {workspace.id === 'finance' && (
                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSubTab('primary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'primary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Wallets &amp; Accounts ({s.accounts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('secondary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'secondary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Transactions ({s.transactions.length})
                  </button>
                </div>
              )}
              {workspace.id === 'employees-payroll' && (
                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSubTab('primary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'primary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Employees ({s.employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('secondary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'secondary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Payroll Runs ({s.payrollRuns.length})
                  </button>
                </div>
              )}
              {workspace.id === 'reports-ai' && (
                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSubTab('primary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'primary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Tasks ({s.tasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('secondary')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${subTab === 'secondary' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Executive Reports
                  </button>
                </div>
              )}

              {/* Contextual Status Filter Pills */}
              {workspace.id === 'sales' &&
                ['all', 'paid', 'partial', 'unpaid'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterChip(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      filterChip === st ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              {workspace.id === 'inventory' &&
                ['all', 'in', 'low', 'out'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterChip(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold uppercase cursor-pointer ${
                      filterChip === st ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {st === 'all' ? 'All Stock' : st === 'in' ? 'In Stock' : st === 'low' ? 'Low Stock' : 'Out'}
                  </button>
                ))}
              {workspace.id === 'debts' &&
                ['all', 'receivable', 'payable'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterChip(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      filterChip === st ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {st}
                  </button>
                ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search records..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <BizButton size="sm" variant="outline" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </BizButton>
            </div>
          </div>

          {/* Interactive Data Table */}
          <div className="overflow-x-auto">
            {workspace.id === 'sales' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Invoice</th>
                    <th className="text-left px-4 py-3 font-semibold">Customer</th>
                    <th className="text-left px-4 py-3 font-semibold">Date</th>
                    <th className="text-right px-4 py-3 font-semibold">Total</th>
                    <th className="text-right px-4 py-3 font-semibold">Paid</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-5 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeSales
                    .filter((x) => filterChip === 'all' || x.status === filterChip)
                    .filter((x) => !q || x.number.toLowerCase().includes(q) || x.customerName.toLowerCase().includes(q))
                    .slice(0, 12)
                    .map((sale) => (
                      <tr
                        key={sale.id}
                        onClick={() => navigate(`/business/sales/detail/${sale.id}`)}
                        className="hover:bg-muted/30 cursor-pointer"
                      >
                        <td className="px-5 py-3 font-semibold text-foreground">{sale.number}</td>
                        <td className="px-4 py-3 text-foreground">{sale.customerName}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs">{bizDate(sale.date)}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(sale.total)}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">{fm(sale.paid)}</td>
                        <td className="px-4 py-3"><StatusBadge status={sale.status} /></td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="Send via WhatsApp"
                              aria-label={`Send ${sale.number} via WhatsApp`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const custPhone =
                                  sale.customerPhone ||
                                  s.customers.find((c) => c.id === sale.customerId)?.phone ||
                                  '';
                                openWhatsAppModal({
                                  entityType: 'invoice',
                                  entityId: sale.id,
                                  recordCode: sale.number,
                                  customerName: sale.customerName,
                                  customerPhone: custPhone,
                                  amount: sale.total,
                                  statusLabel: sale.status.toUpperCase(),
                                  dueDateLabel: bizDate(sale.date),
                                });
                              }}
                              className="h-7 w-7 rounded-md border border-emerald-200 bg-emerald-50 inline-flex items-center justify-center text-emerald-700 hover:bg-emerald-600 hover:text-white dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 transition-colors cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </button>
                            <BizButton
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/business/sales/detail/${sale.id}`);
                              }}
                            >
                              Open
                            </BizButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {workspace.id === 'pos' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Session Code</th>
                    <th className="text-left px-4 py-3 font-semibold">Branch &amp; Cashier</th>
                    <th className="text-left px-4 py-3 font-semibold">Opened</th>
                    <th className="text-right px-4 py-3 font-semibold">Float</th>
                    <th className="text-right px-4 py-3 font-semibold">Cash Sales</th>
                    <th className="text-left px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {cashSessions
                    .filter((cs) => !q || cs.code.toLowerCase().includes(q) || cs.cashier.toLowerCase().includes(q))
                    .map((cs) => (
                      <tr
                        key={cs.id}
                        onClick={() => navigate(`/business/record/cash-session/${cs.id}`)}
                        className="hover:bg-muted/30 cursor-pointer"
                      >
                        <td className="px-5 py-3 font-semibold">{cs.code}</td>
                        <td className="px-4 py-3">{cs.branch} · {cs.cashier}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{cs.openedAt}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{fm(cs.openingFloat)}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(cs.cashSales)}</td>
                        <td className="px-5 py-3"><StatusBadge status={cs.status === 'open' ? 'active' : 'completed'} label={cs.status} /></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {(workspace.id === 'products' || workspace.id === 'inventory') && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Product</th>
                    <th className="text-left px-4 py-3 font-semibold">SKU / Barcode</th>
                    <th className="text-right px-4 py-3 font-semibold">Cost</th>
                    <th className="text-right px-4 py-3 font-semibold">Retail Price</th>
                    <th className="text-right px-4 py-3 font-semibold">Stock</th>
                    <th className="text-left px-4 py-3 font-semibold">State</th>
                    <th className="text-right px-5 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {channelProducts
                    .filter((p) => workspace.id !== 'inventory' || filterChip === 'all' || getStockState(p) === filterChip)
                    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q))
                    .slice(0, 15)
                    .map((p) => {
                      const st = getStockState(p);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => navigate(`/business/products/detail/${p.id}`)}
                          className="hover:bg-muted/30 cursor-pointer"
                        >
                          <td className="px-5 py-3 font-semibold text-foreground">{p.name}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{p.sku} · {p.barcode || '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{fm(p.purchasePrice)}</td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(p.price)}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">{p.stock} {p.unit}</td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              status={st === 'in' ? 'active' : st === 'low' ? 'pending' : 'inactive'}
                              label={st === 'in' ? 'In Stock' : st === 'low' ? 'Low' : 'Out'}
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <BizButton
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/business/products/detail/${p.id}`);
                              }}
                            >
                              View
                            </BizButton>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}

            {workspace.id === 'purchases' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">PO Number</th>
                    <th className="text-left px-4 py-3 font-semibold">Supplier</th>
                    <th className="text-left px-4 py-3 font-semibold">Date</th>
                    <th className="text-right px-4 py-3 font-semibold">Total</th>
                    <th className="text-right px-4 py-3 font-semibold">Paid</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-5 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {s.purchases
                    .filter((p) => !q || p.number.toLowerCase().includes(q) || p.supplierName.toLowerCase().includes(q))
                    .slice(0, 12)
                    .map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => navigate(`/business/purchases/detail/${p.id}`)}
                        className="hover:bg-muted/30 cursor-pointer"
                      >
                        <td className="px-5 py-3 font-semibold">{p.number}</td>
                        <td className="px-4 py-3">{p.supplierName}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(p.date)}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(p.total)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{fm(p.paid)}</td>
                        <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                        <td className="px-5 py-3 text-right">
                          <BizButton
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/business/purchases/detail/${p.id}`);
                            }}
                          >
                            Open
                          </BizButton>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {workspace.id === 'customers-suppliers' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Name</th>
                    <th className="text-left px-4 py-3 font-semibold">Phone</th>
                    <th className="text-left px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Company' : 'Email'}</th>
                    <th className="text-right px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Balance' : 'Loyalty Points'}</th>
                    <th className="text-right px-5 py-3 font-semibold">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {subTab === 'secondary'
                    ? s.suppliers
                        .filter((sup) => !q || sup.name.toLowerCase().includes(q) || sup.phone.includes(q))
                        .map((sup) => (
                          <tr
                            key={sup.id}
                            onClick={() => navigate(`/business/suppliers/detail/${sup.id}`)}
                            className="hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-5 py-3 font-semibold">{sup.name}</td>
                            <td className="px-4 py-3 text-muted-foreground">{sup.phone || '—'}</td>
                            <td className="px-4 py-3">{sup.company || '—'}</td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(sup.openingBalance)}</td>
                            <td className="px-5 py-3 text-right">
                              <BizButton
                                size="sm"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/business/suppliers/detail/${sup.id}`);
                                }}
                              >
                                Open
                              </BizButton>
                            </td>
                          </tr>
                        ))
                    : s.customers
                        .filter((cust) => !q || cust.name.toLowerCase().includes(q) || cust.phone.includes(q))
                        .map((cust) => (
                          <tr
                            key={cust.id}
                            onClick={() => navigate(`/business/customers/detail/${cust.id}`)}
                            className="hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-5 py-3 font-semibold">{cust.name}</td>
                            <td className="px-4 py-3 text-muted-foreground">{cust.phone || '—'}</td>
                            <td className="px-4 py-3">{cust.email || '—'}</td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums">{cust.loyaltyPoints} pts</td>
                            <td className="px-5 py-3 text-right">
                              <BizButton
                                size="sm"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/business/customers/detail/${cust.id}`);
                                }}
                              >
                                Open
                              </BizButton>
                            </td>
                          </tr>
                        ))}
                </tbody>
              </table>
            )}

            {workspace.id === 'debts' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Party</th>
                    <th className="text-left px-4 py-3 font-semibold">Type</th>
                    <th className="text-left px-4 py-3 font-semibold">Due Date</th>
                    <th className="text-right px-4 py-3 font-semibold">Original</th>
                    <th className="text-right px-4 py-3 font-semibold">Balance</th>
                    <th className="text-right px-5 py-3 font-semibold">Settle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {s.debts
                    .filter((d) => filterChip === 'all' || d.type === filterChip)
                    .filter((d) => !q || d.partyName.toLowerCase().includes(q))
                    .map((d) => {
                      const rem = Math.max(0, d.original - d.paid);
                      return (
                        <tr
                          key={d.id}
                          onClick={() => navigate(`/business/record/debt/${d.id}`)}
                          className="hover:bg-muted/30 cursor-pointer"
                        >
                          <td className="px-5 py-3 font-semibold">{d.partyName}</td>
                          <td className="px-4 py-3 capitalize text-muted-foreground">{d.type}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(d.dueDate)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{fm(d.original)}</td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(rem)}</td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Send via WhatsApp"
                                aria-label={`Send ${d.partyName} WhatsApp reminder`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const phone =
                                    d.type === 'receivable'
                                      ? s.customers.find((c) => c.id === d.partyId || c.name === d.partyName)?.phone || ''
                                      : s.suppliers.find((sup) => sup.id === d.partyId || sup.name === d.partyName)?.phone || '';
                                  openWhatsAppModal({
                                    entityType: 'debt',
                                    entityId: d.id,
                                    recordCode: d.reference || d.id.toUpperCase(),
                                    customerName: d.partyName,
                                    customerPhone: phone,
                                    amount: rem,
                                    statusLabel: rem <= 0 ? 'PAID' : 'PARTIAL',
                                    dueDateLabel: bizDate(d.dueDate),
                                  });
                                }}
                                className="h-7 w-7 rounded-md border border-emerald-200 bg-emerald-50 inline-flex items-center justify-center text-emerald-700 hover:bg-emerald-600 hover:text-white dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 transition-colors cursor-pointer"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </button>
                              {rem > 0 ? (
                                <BizButton
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDebtId(d.id);
                                    setDebtPayAmt(String(rem));
                                    setModalOpen(true);
                                  }}
                                >
                                  Pay
                                </BizButton>
                              ) : (
                                <StatusBadge status="paid" label="Settled" />
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}

            {workspace.id === 'finance' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">{subTab === 'secondary' ? 'Description' : 'Wallet / Account'}</th>
                    <th className="text-left px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Category' : 'Channel Type'}</th>
                    <th className="text-left px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Date' : 'Currency'}</th>
                    <th className="text-right px-5 py-3 font-semibold">Amount / Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {subTab === 'secondary'
                    ? s.transactions
                        .filter((t) => !q || t.description.toLowerCase().includes(q))
                        .slice(0, 15)
                        .map((t) => (
                          <tr
                            key={t.id}
                            onClick={() => navigate(`/business/record/transaction/${t.id}`)}
                            className="hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-5 py-3 font-semibold">{t.description}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground capitalize">{t.type} · {t.category}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(t.date)}</td>
                            <td className="px-5 py-3 text-right font-bold tabular-nums">{fm(t.amount)}</td>
                          </tr>
                        ))
                    : s.accounts
                        .filter((a) => !q || a.name.toLowerCase().includes(q))
                        .map((a) => (
                          <tr
                            key={a.id}
                            onClick={() => navigate(`/business/record/account/${a.id}`)}
                            className="hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-5 py-3 font-semibold">{a.name}</td>
                            <td className="px-4 py-3 uppercase text-xs text-muted-foreground">{a.type}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{a.currency}</td>
                            <td className="px-5 py-3 text-right font-bold tabular-nums">{fm(a.openingBalance)}</td>
                          </tr>
                        ))}
                </tbody>
              </table>
            )}

            {workspace.id === 'expenses' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Payee</th>
                    <th className="text-left px-4 py-3 font-semibold">Category</th>
                    <th className="text-left px-4 py-3 font-semibold">Note</th>
                    <th className="text-left px-4 py-3 font-semibold">Date</th>
                    <th className="text-right px-5 py-3 font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {s.expenses
                    .filter((exp) => !q || exp.payee.toLowerCase().includes(q) || exp.note.toLowerCase().includes(q))
                    .slice(0, 15)
                    .map((exp) => {
                      const catName = s.expenseCategories.find((c) => c.id === exp.categoryId)?.name || 'General';
                      return (
                        <tr
                          key={exp.id}
                          onClick={() => navigate(`/business/record/expense/${exp.id}`)}
                          className="hover:bg-muted/30 cursor-pointer"
                        >
                          <td className="px-5 py-3 font-semibold">{exp.payee}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{catName}</td>
                          <td className="px-4 py-3 text-muted-foreground">{exp.note || '—'}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(exp.date)}</td>
                          <td className="px-5 py-3 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums">{fm(exp.amount)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}

            {workspace.id === 'employees-payroll' && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">{subTab === 'secondary' ? 'Payroll Period' : 'Employee'}</th>
                    <th className="text-left px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Headcount' : 'Role / Title'}</th>
                    <th className="text-left px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Date' : 'Phone'}</th>
                    <th className="text-right px-4 py-3 font-semibold">{subTab === 'secondary' ? 'Net Total' : 'Base Salary'}</th>
                    <th className="text-right px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {subTab === 'secondary'
                    ? s.payrollRuns.map((run) => (
                        <tr
                          key={run.id}
                          onClick={() => navigate(`/business/record/payroll/${run.id}`)}
                          className="hover:bg-muted/30 cursor-pointer"
                        >
                          <td className="px-5 py-3 font-semibold">{run.period}</td>
                          <td className="px-4 py-3 text-muted-foreground">{run.employees} staff</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(run.date)}</td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(run.net)}</td>
                          <td className="px-5 py-3 text-right"><StatusBadge status={run.status} /></td>
                        </tr>
                      ))
                    : s.employees
                        .filter((emp) => !q || emp.name.toLowerCase().includes(q) || emp.jobTitle.toLowerCase().includes(q))
                        .map((emp) => (
                          <tr
                            key={emp.id}
                            onClick={() => navigate(`/business/employees/detail/${emp.id}`)}
                            className="hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-5 py-3 font-semibold">{emp.name}</td>
                            <td className="px-4 py-3 text-muted-foreground">{emp.jobTitle} · {emp.role}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{emp.phone || '—'}</td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums">{fm(emp.salary)}</td>
                            <td className="px-5 py-3 text-right"><StatusBadge status={emp.status} /></td>
                          </tr>
                        ))}
                </tbody>
              </table>
            )}

            {workspace.id === 'reports-ai' && (
              subTab === 'secondary' ? (
                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div
                    onClick={() => navigate('/business/record/report/sales')}
                    className="p-4 rounded-xl border border-border hover:border-primary/40 text-left space-y-2.5 cursor-pointer flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-foreground">Sales Report</span>
                        <ChevronRight className="h-4 w-4 text-primary" />
                      </div>
                      <p className="text-xs text-muted-foreground">Preview all {activeSales.length} sales invoices with totals.</p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <BizButton
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          exportSalesReportPdf({
                            businessName: activeOrg.name,
                            sales: activeSales,
                            formatMoney: fm,
                            formatDate: bizDate,
                          });
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </BizButton>
                      <BizButton
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate('/business/record/report/sales');
                        }}
                      >
                        View Sheet
                      </BizButton>
                    </div>
                  </div>
                  <div
                    onClick={() => navigate('/business/record/report/inventory')}
                    className="p-4 rounded-xl border border-border hover:border-primary/40 text-left space-y-2.5 cursor-pointer flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-foreground">Inventory Report</span>
                        <ChevronRight className="h-4 w-4 text-primary" />
                      </div>
                      <p className="text-xs text-muted-foreground">Preview {channelProducts.length} SKUs and stock valuation.</p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <BizButton
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          exportInventoryReportPdf({
                            businessName: activeOrg.name,
                            products: channelProducts,
                            categories: s.categories,
                            warehouses: s.warehouses,
                            formatMoney: fm,
                          });
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </BizButton>
                      <BizButton
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate('/business/record/report/inventory');
                        }}
                      >
                        View Sheet
                      </BizButton>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/business/ai-assistant/chat')}
                    className="p-4 rounded-xl border border-border hover:border-primary/40 text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-foreground">Ask AI Assistant</span>
                      <ChevronRight className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-xs text-muted-foreground">Chat with live business insights &amp; profit copilot.</p>
                  </button>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground border-b border-border">
                    <tr>
                      <th className="text-left px-5 py-3 font-semibold">Task</th>
                      <th className="text-left px-4 py-3 font-semibold">Assignee</th>
                      <th className="text-left px-4 py-3 font-semibold">Priority</th>
                      <th className="text-left px-4 py-3 font-semibold">Due</th>
                      <th className="text-right px-5 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {s.tasks
                      .filter((t) => !q || t.title.toLowerCase().includes(q))
                      .map((t) => (
                        <tr
                          key={t.id}
                          onClick={() => navigate(`/business/record/task/${t.id}`)}
                          className="hover:bg-muted/30 cursor-pointer"
                        >
                          <td className="px-5 py-3 font-semibold">{t.title}</td>
                          <td className="px-4 py-3 text-muted-foreground">{t.assignee}</td>
                          <td className="px-4 py-3 uppercase text-xs font-semibold">{t.priority}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{bizDate(t.dueDate)}</td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                app.upsertTask({ ...t, status: t.status === 'done' ? 'todo' : 'done' });
                                toast.success('Task status updated');
                              }}
                              className="cursor-pointer"
                            >
                              <StatusBadge status={t.status === 'done' ? 'completed' : 'pending'} label={t.status} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )
            )}
          </div>
        </div>
      )}

      {/* Working + New Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={primaryCtaLabel.replace(/^\+\s*/, 'Create ')}
        subtitle={`Workspace: ${workspace.title} · ${branchLabel}`}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {workspace.id === 'sales' && (
            <>
              <BizSelect label="Customer" value={saleCustomerId} onChange={(e) => setSaleCustomerId(e.target.value)}>
                <option value="walk-in">Walk-in Customer</option>
                {s.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </BizSelect>
              <BizSelect label="Product" value={saleProductId} onChange={(e) => setSaleProductId(e.target.value)}>
                {channelProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({fm(channel === 'wholesale' ? p.wholesalePrice : p.price)})</option>
                ))}
              </BizSelect>
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Quantity" type="number" min="1" value={saleQty} onChange={(e) => setSaleQty(e.target.value)} />
                <BizSelect label="Payment Method" value={saleMethod} onChange={(e) => setSaleMethod(e.target.value as PaymentMethod)}>
                  <option value="cash">Cash</option>
                  <option value="zaad">ZAAD</option>
                  <option value="edahab">eDahab</option>
                  <option value="bank">Bank</option>
                  <option value="credit">Credit</option>
                </BizSelect>
              </div>
            </>
          )}

          {workspace.id === 'pos' && (
            <BizInput label="Opening Cash Float ($)" type="number" min="0" value={regFloat} onChange={(e) => setRegFloat(e.target.value)} required />
          )}

          {workspace.id === 'products' && (
            <>
              <BizInput label="Product Name" value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="e.g. Basmati Rice 5kg" required />
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="SKU" value={prodSku} onChange={(e) => setProdSku(e.target.value)} placeholder="Auto if blank" />
                <BizSelect label="Category" value={prodCatId} onChange={(e) => setProdCatId(e.target.value)}>
                  {s.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </BizSelect>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <BizInput label="Cost" type="number" step="0.01" value={prodCost} onChange={(e) => setProdCost(e.target.value)} />
                <BizInput label="Retail Price" type="number" step="0.01" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} />
                <BizInput label="Opening Stock" type="number" value={prodStock} onChange={(e) => setProdStock(e.target.value)} />
              </div>
              <BizInput label="Wholesale Price" type="number" step="0.01" value={prodWholesalePrice} onChange={(e) => setProdWholesalePrice(e.target.value)} />
            </>
          )}

          {workspace.id === 'inventory' && (
            <>
              <BizSelect label="Product" value={adjProdId} onChange={(e) => setAdjProdId(e.target.value)}>
                {channelProducts.map((p) => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
              </BizSelect>
              <div className="grid grid-cols-2 gap-3">
                <BizSelect label="Adjustment Type" value={adjType} onChange={(e) => setAdjType(e.target.value as 'count' | 'damage' | 'correction')}>
                  <option value="count">Physical Count</option>
                  <option value="correction">Stock Correction</option>
                  <option value="damage">Damaged / Shrinkage</option>
                </BizSelect>
                <BizInput label="Quantity (+/-)" type="number" value={adjQty} onChange={(e) => setAdjQty(e.target.value)} required />
              </div>
              <BizInput label="Reason" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} />
            </>
          )}

          {workspace.id === 'purchases' && (
            <>
              <BizSelect label="Supplier" value={purSupplierId} onChange={(e) => setPurSupplierId(e.target.value)}>
                {s.suppliers.map((sup) => <option key={sup.id} value={sup.id}>{sup.name}</option>)}
              </BizSelect>
              <BizSelect label="Product" value={purProdId} onChange={(e) => setPurProdId(e.target.value)}>
                {channelProducts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </BizSelect>
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Quantity" type="number" min="1" value={purQty} onChange={(e) => setPurQty(e.target.value)} />
                <BizInput label="Unit Cost" type="number" step="0.01" value={purCost} onChange={(e) => setPurCost(e.target.value)} />
              </div>
            </>
          )}

          {workspace.id === 'customers-suppliers' && (
            <>
              <BizInput label="Full Name" value={partyName} onChange={(e) => setPartyName(e.target.value)} required />
              {subTab === 'secondary' && (
                <BizInput label="Company Name" value={partyCompany} onChange={(e) => setPartyCompany(e.target.value)} />
              )}
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Phone" value={partyPhone} onChange={(e) => setPartyPhone(e.target.value)} />
                <BizInput label="Email" type="email" value={partyEmail} onChange={(e) => setPartyEmail(e.target.value)} />
              </div>
            </>
          )}

          {workspace.id === 'debts' && (
            <>
              <BizSelect label="Debt Record" value={debtId} onChange={(e) => setDebtId(e.target.value)}>
                {s.debts.filter((d) => d.original > d.paid).map((d) => (
                  <option key={d.id} value={d.id}>{d.partyName} — Rem {fm(d.original - d.paid)}</option>
                ))}
              </BizSelect>
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Payment Amount" type="number" step="0.01" value={debtPayAmt} onChange={(e) => setDebtPayAmt(e.target.value)} required />
                <BizSelect label="Method" value={debtPayMethod} onChange={(e) => setDebtPayMethod(e.target.value as PaymentMethod)}>
                  <option value="cash">Cash</option>
                  <option value="zaad">ZAAD</option>
                  <option value="edahab">eDahab</option>
                  <option value="bank">Bank</option>
                </BizSelect>
              </div>
            </>
          )}

          {workspace.id === 'finance' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <BizSelect label="From Wallet" value={txFromAcc} onChange={(e) => setTxFromAcc(e.target.value)}>
                  {s.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({fm(a.openingBalance)})</option>)}
                </BizSelect>
                <BizSelect label="To Wallet" value={txToAcc} onChange={(e) => setTxToAcc(e.target.value)}>
                  {s.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({fm(a.openingBalance)})</option>)}
                </BizSelect>
              </div>
              <BizInput label="Transfer Amount" type="number" step="0.01" value={txAmt} onChange={(e) => setTxAmt(e.target.value)} required />
              <BizInput label="Note" value={txNote} onChange={(e) => setTxNote(e.target.value)} />
            </>
          )}

          {workspace.id === 'expenses' && (
            <>
              <BizInput label="Payee / Vendor" value={expPayee} onChange={(e) => setExpPayee(e.target.value)} placeholder="e.g. Electric Co." required />
              <div className="grid grid-cols-2 gap-3">
                <BizSelect label="Category" value={expCatId} onChange={(e) => setExpCatId(e.target.value)}>
                  {s.expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </BizSelect>
                <BizSelect label="Paid From" value={expAccId} onChange={(e) => setExpAccId(e.target.value)}>
                  {s.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </BizSelect>
              </div>
              <BizInput label="Amount" type="number" step="0.01" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} required />
              <BizInput label="Note" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
            </>
          )}

          {workspace.id === 'employees-payroll' && (
            <>
              <BizInput label="Employee Name" value={empName} onChange={(e) => setEmpName(e.target.value)} required />
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Job Title" value={empJob} onChange={(e) => setEmpJob(e.target.value)} />
                <BizInput label="Phone" value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} />
              </div>
              <BizInput label="Monthly Salary ($)" type="number" value={empSalary} onChange={(e) => setEmpSalary(e.target.value)} />
            </>
          )}

          {workspace.id === 'reports-ai' && (
            <>
              <BizInput label="Task Title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
              <div className="grid grid-cols-2 gap-3">
                <BizInput label="Assignee" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} />
                <BizSelect label="Priority" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as 'high' | 'medium' | 'low')}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </BizSelect>
              </div>
              <BizInput label="Due Date" type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setModalOpen(false)}>Cancel</BizButton>
            <BizButton type="submit">Save</BizButton>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
