import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, Box, Boxes, ChevronRight, Landmark, LayoutGrid,
  Receipt, Search, Settings, ShoppingBag, ShoppingCart, Store, UserCheck, Users, Wallet, X,
} from 'lucide-react';
import {
  WORKSPACE_CARDS,
  WORKSPACE_CATEGORIES,
  WorkspaceCardDef,
  WorkspaceCategory,
} from '@/src/Business/lib/nav';
import { useBusiness } from '@/src/Business/lib/businessContext';
import { scopeStateToBranch } from '@/src/lib/branchFilter';
import { isProductInChannel, isSaleInChannel } from '@/src/store/AppStore';
import { getStockState } from '@/src/lib/format';

const CARD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutGrid,
  ShoppingCart,
  Store,
  Box,
  Boxes,
  ShoppingBag,
  Users,
  Wallet,
  Landmark,
  Receipt,
  UserCheck,
  BarChart3,
  Settings,
};

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function BusinessHubPage() {
  const navigate = useNavigate();
  const {
    app,
    activeOrg,
    activeUser,
    canMod,
    fm,
    setActiveWorkspace,
    cashSessions,
  } = useBusiness();
  const { scopedState: s, branchLabel } = useMemo(() => scopeStateToBranch(app.state), [app.state]);
  const [selectedCat, setSelectedCat] = useState<WorkspaceCategory>('All');
  const [query, setQuery] = useState('');

  const channel = app.workspaceChannel;
  const channelProducts = useMemo(
    () => s.products.filter((p) => isProductInChannel(p, channel)),
    [s.products, channel]
  );
  const activeSales = useMemo(
    () => s.sales.filter((x) => x.status !== 'cancelled' && isSaleInChannel(x, channel)),
    [s.sales, channel]
  );

  const liveMetrics = useMemo(() => {
    const totalSales = activeSales.reduce((sum, x) => sum + x.total, 0);
    const totalPurchases = s.purchases.reduce((sum, x) => sum + x.total, 0);
    const totalExpenses = s.expenses.reduce((sum, x) => sum + x.amount, 0);
    const cashTotal = s.accounts.reduce((sum, x) => sum + x.openingBalance, 0);
    const receivables = s.debts
      .filter((d) => d.type === 'receivable')
      .reduce((sum, d) => sum + Math.max(0, d.original - d.paid), 0);
    const invCostVal = channelProducts.reduce((sum, p) => sum + p.stock * p.purchasePrice, 0);
    const lowOutCount = channelProducts.filter((p) => getStockState(p) !== 'in').length;
    const openShifts = cashSessions.filter((c) => c.status === 'open').length;
    const monthlyPayroll = s.payrollRuns.reduce((sum, r) => sum + r.net, 0);
    const openTasks = s.tasks.filter((t) => t.status !== 'done').length;

    return {
      overview: `Net Profit: ${fm(totalSales - totalExpenses)}`,
      sales: `Total Sales: ${fm(totalSales)}`,
      pos: `${openShifts} open shifts · ${activeSales.length} orders`,
      products: `${channelProducts.length} products · ${s.categories.length} categories`,
      inventory: `Stock Value: ${fm(invCostVal)} · ${lowOutCount} alerts`,
      purchases: `Purchases: ${fm(totalPurchases)}`,
      'customers-suppliers': `${s.customers.length} customers · ${s.suppliers.length} suppliers`,
      debts: `Receivables: ${fm(receivables)}`,
      finance: `Wallet Balance: ${fm(cashTotal)}`,
      expenses: `Total Expenses: ${fm(totalExpenses)}`,
      'employees-payroll': `${s.employees.length} staff · Payroll ${fm(monthlyPayroll)}`,
      'reports-ai': `15 reports · ${openTasks} open tasks`,
      'settings-account': `${activeOrg.plan} · ${app.state.branches.length} branches`,
    } as Record<WorkspaceCardDef['id'], string>;
  }, [activeSales, s, channelProducts, cashSessions, activeOrg.plan, app.state.branches.length, fm]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORKSPACE_CARDS.filter((card) => {
      if (card.id === 'overview') return canMod('overview');
      return card.modules.some((m) => canMod(m));
    })
      .filter((card) => selectedCat === 'All' || card.category === selectedCat)
      .filter((card) => {
        if (!q) return true;
        return (
          card.title.toLowerCase().includes(q) ||
          card.description.toLowerCase().includes(q) ||
          card.category.toLowerCase().includes(q)
        );
      });
  }, [canMod, selectedCat, query]);

  const handleOpenCard = (card: WorkspaceCardDef) => {
    if (card.id === 'overview') {
      setActiveWorkspace('all');
      navigate('/business/dashboard');
      return;
    }
    setActiveWorkspace(card.id);
    navigate(card.route);
  };

  const firstName = (activeUser.name || 'Hassan').trim().split(/\s+/)[0];
  const channelText =
    channel === 'wholesale' ? 'Wholesale (Jumlo)' : 'Retail (Tafaariiq)';

  return (
    <div className="max-w-[1320px] mx-auto space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            {activeOrg.name} · {branchLabel}
          </div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-foreground">
            {getTimeGreeting()}, {firstName} · {channelText}
          </h1>
          <p className="text-sm text-muted-foreground">
            Select any workspace module below to open its focused mini-dashboard and operational tools.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveWorkspace('all');
              navigate('/business/dashboard');
            }}
            className="h-10 px-4 rounded-xl border border-border bg-card text-sm font-semibold text-foreground hover:bg-muted/70 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <LayoutGrid className="h-4 w-4 text-primary" />
            <span>Open Full Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveWorkspace('pos');
              navigate('/business/pos/terminal');
            }}
            className="h-10 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Store className="h-4 w-4" />
            <span>Open POS</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills & Module Filter Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap p-1 rounded-xl bg-white/80 dark:bg-card border border-border/70">
          {WORKSPACE_CATEGORIES.map((cat) => {
            const active = selectedCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter modules..."
            className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-8 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Module Card Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
          <div className="text-base font-bold text-foreground">No matching modules</div>
          <p className="text-sm text-muted-foreground">
            Try switching to the All category or clearing your search filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCat('All');
              setQuery('');
            }}
            className="px-4 py-2 rounded-xl border border-border text-sm font-semibold hover:bg-muted cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCards.map((card) => {
            const Icon = CARD_ICONS[card.iconName] || LayoutGrid;
            const kpiText = liveMetrics[card.id];
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleOpenCard(card)}
                className="group text-left bg-card rounded-2xl border border-border/75 p-5 sm:p-6 shadow-[0_6px_24px_-10px_rgba(15,23,42,0.08)] dark:shadow-none hover:shadow-[0_14px_34px_-10px_rgba(15,23,42,0.14)] hover:border-primary/35 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${card.gradient} text-white flex items-center justify-center shrink-0 shadow-sm`}
                  >
                    <Icon className="h-6 w-6 stroke-[1.9]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h2 className="text-[16.5px] font-bold text-foreground tracking-tight leading-snug">
                      {card.title}
                    </h2>
                    <p className="text-[13px] text-muted-foreground leading-relaxed mt-1 line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/60">
                  <span className="text-xs font-semibold text-foreground/85 tabular-nums truncate">
                    {kpiText}
                  </span>

                  <span
                    aria-hidden="true"
                    className="h-8 w-8 rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400 group-hover:bg-sky-500 group-hover:text-white flex items-center justify-center shrink-0 transition-colors duration-200"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
