import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Ban, CheckCircle2, Copy, Download, Edit3, FileText, HandCoins, Minus, Plus, Printer,
  ReceiptText, RotateCcw, Search, Share2, SlidersHorizontal, Trash2, User,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/src/components/layout/AppShell';
import { DetailButton, DetailHero, SpecListCard } from '@/src/components/DetailKit';
import { DocumentTemplatePreview } from '@/src/components/DocumentTemplatePreview';
import {
  Card, Chips, ConfirmDialog, EmptyState, Field, IconBubble, PageHeader,
  Pill, ProgressBar, Select, Sheet, StickyFooter, TabBar, TextArea, TextInput,
} from '@/src/components/ui-kit';
import { isProductInChannel, isSaleInChannel, useAppStore } from '@/src/store/AppStore';
import { useSharedBiz } from '@/src/store/SharedBizContext';
import { resolveTargetBranchId, scopeStateToBranch } from '@/src/lib/branchFilter';
import { resolveDocumentTemplate } from '@/src/lib/documentTemplate';
import { exportCsv, exportInvoicePdf, exportSalesReportPdf, formatDate, formatShortDate, formatTime } from '@/src/lib/format';
import { resolveWholesaleBasePrice } from '@/src/lib/productPricing';
import { PaymentMethod, Product, Sale, SaleLineItem } from '@/src/types/store';

export function SalesListScreen() {
  const navigate = useNavigate();
  const { state, money, workspaceChannel } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [showDateChips, setShowDateChips] = useState(false);

  const channelSales = useMemo(
    () => scopedState.sales.filter((s) => isSaleInChannel(s, workspaceChannel)),
    [scopedState.sales, workspaceChannel]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const thisMonthIso = todayIso.slice(0, 7);
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthIso = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
    return channelSales.filter((s) => {
      if (status !== 'all' && s.status !== status) return false;
      if (dateFilter === 'today' && !s.date.startsWith(todayIso)) return false;
      if (dateFilter === 'this-month' && !s.date.startsWith(thisMonthIso)) return false;
      if (dateFilter === 'last-month' && !s.date.startsWith(lastMonthIso)) return false;
      if (
        q &&
        !s.number.toLowerCase().includes(q) &&
        !s.customerName.toLowerCase().includes(q) &&
        !(s.customerPhone || '').toLowerCase().includes(q) &&
        !s.items.some(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            (it.sku || '').toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [channelSales, query, status, dateFilter]);

  const totalRevenue = channelSales.filter((s) => s.status !== 'cancelled').reduce((sum, s) => sum + s.total, 0);
  const collected = filtered.filter((s) => s.status !== 'cancelled').reduce((sum, s) => sum + s.paid, 0);
  const outstanding = filtered
    .filter((s) => s.status !== 'cancelled')
    .reduce((sum, s) => sum + Math.max(0, s.total - s.paid), 0);

  const handleExportPdf = async () => {
    await exportSalesReportPdf({
      businessName: state.business.name,
      businessCity: state.business.city,
      businessPhone: state.business.phone,
      generatedBy: state.session.name,
      sales: filtered,
      dateRangeLabel: dateFilter === 'all' ? 'All dates' : dateFilter.toUpperCase(),
      formatMoney: money,
      formatDate,
      filterSummary: `${filtered.length} invoices${status !== 'all' ? ` · ${status}` : ''}`,
      filename: 'ganacsipro-sales-report.pdf',
    });
    toast.success('Sales report PDF downloaded');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('No sales records to export');
      return;
    }
    const branchMap = new Map(state.branches.map((b) => [b.id, b.name]));
    const rows = filtered.map((s) => ({
      'Invoice #': s.number,
      Date: formatDate(s.date),
      Customer: s.customerName,
      Phone: s.customerPhone || '',
      Channel: s.saleMode === 'wholesale' ? 'Wholesale' : 'Retail',
      Branch: branchMap.get(s.branchId) || 'Main Branch',
      Items: s.items.map((it) => `${it.name} (${it.qty} ${it.unitShort || 'pc'})`).join('; '),
      Subtotal: money(s.subtotal),
      Discount: money(s.discount),
      Tax: money(s.tax),
      Total: money(s.total),
      Paid: money(s.paid),
      'Balance Due': money(Math.max(0, s.total - s.paid)),
      Method: (s.payments?.[0]?.method || 'cash').toUpperCase(),
      Status: s.status,
      Cashier: s.employee || '',
    }));
    const activeFiltered = filtered.filter((x) => x.status !== 'cancelled');
    const sumDisc = activeFiltered.reduce((a, b) => a + b.discount, 0);
    const sumTax = activeFiltered.reduce((a, b) => a + b.tax, 0);
    const sumTot = activeFiltered.reduce((a, b) => a + b.total, 0);
    exportCsv(`ganacsipro-sales-${workspaceChannel}.csv`, rows, {
      businessName: state.business.name,
      businessCity: state.business.city,
      businessPhone: state.business.phone,
      reportTitle: 'SALES & FINANCIAL SUMMARY REPORT',
      generatedBy: state.session.name,
      periodLabel: `${dateFilter === 'all' ? 'All dates' : dateFilter.toUpperCase()} · ${filtered.length} Invoices`,
      summaryLines: [
        { label: 'Active Invoices', value: String(activeFiltered.length), hint: `${filtered.length - activeFiltered.length} cancelled` },
        { label: 'Gross Sales', value: money(sumTot), hint: `Tax: ${money(sumTax)} · Disc: ${money(sumDisc)}` },
        { label: 'Collected Cash', value: money(collected), hint: `${sumTot ? Math.round((collected / sumTot) * 100) : 0}% settlement` },
        { label: 'Outstanding Due', value: money(outstanding), hint: 'open receivables' },
      ],
      totalsRow: {
        'Invoice #': 'TOTALS',
        Date: '',
        Customer: `${activeFiltered.length} active`,
        Phone: '',
        Channel: '',
        Branch: '',
        Items: '',
        Subtotal: money(activeFiltered.reduce((a, b) => a + b.subtotal, 0)),
        Discount: money(sumDisc),
        Tax: money(sumTax),
        Total: money(sumTot),
        Paid: money(collected),
        'Balance Due': money(outstanding),
        Method: '',
        Status: '',
        Cashier: '',
      },
    });
    toast.success(`Exported ${rows.length} sales records to CSV`);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-[21px] font-extrabold tracking-tight text-foreground">Sales</h1>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                  workspaceChannel === 'wholesale'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-accent text-accent-foreground'
                }`}
              >
                {workspaceChannel === 'wholesale' ? 'Wholesale' : 'Retail'}
              </span>
            </div>
            <p className="text-[12px] text-muted-foreground tnum">
              {channelSales.length} invoices · {money(totalRevenue)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-2 rounded-full border border-border bg-card text-foreground text-[11.5px] font-bold flex items-center gap-1 press"
              aria-label="Export to CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Export to CSV
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-2.5 py-2 rounded-full border border-border bg-card text-foreground text-[11.5px] font-bold flex items-center gap-1 press"
              aria-label="Export Sales PDF"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => navigate('/mobile/app/quotations')}
              className="px-2.5 py-2 rounded-full border border-border bg-card text-foreground text-[11.5px] font-bold flex items-center gap-1 press"
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              Quotes
            </button>
            <button
              type="button"
              onClick={() => navigate('/mobile/app/sales/new')}
              className="px-3.5 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1 shadow-float press"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sale
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1">
            <TextInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
              placeholder="Search invoice, customer or phone"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowDateChips(!showDateChips)}
            aria-label="Filter by date"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center press ${
              showDateChips ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        <Chips
          value={status}
          onChange={setStatus}
          items={[
            { id: 'all', label: 'All' },
            { id: 'paid', label: 'Paid' },
            { id: 'partial', label: 'Partial' },
            { id: 'unpaid', label: 'Unpaid' },
            { id: 'cancelled', label: 'Cancelled' },
          ]}
        />

        {showDateChips && (
          <Chips
            value={dateFilter}
            onChange={setDateFilter}
            items={[
              { id: 'all', label: 'All dates' },
              { id: 'today', label: 'Today' },
              { id: 'this-month', label: 'This Month' },
              { id: 'last-month', label: 'Last Month' },
            ]}
          />
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <Card className="p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">COLLECTED</div>
            <div className="tnum font-heading text-[18px] font-extrabold text-foreground mt-1">{money(collected)}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">OUTSTANDING</div>
            <div className="tnum font-heading text-[18px] font-extrabold text-warning mt-1">{money(outstanding)}</div>
          </Card>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="w-5 h-5" />}
            title="No matching sales"
            description="Try clearing your search or switching invoice filters."
            actionLabel="Create New Sale"
            onAction={() => navigate('/mobile/app/sales/new')}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((s) => {
              const due = Math.max(0, s.total - s.paid);
              return (
                <Card
                  key={s.id}
                  onClick={() => navigate(`/mobile/app/sales/detail/${s.id}`)}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IconBubble icon={<ReceiptText className="w-4 h-4" />} tone="primary" size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-heading text-[13px] font-extrabold text-foreground">{s.number}</span>
                        <Pill status={s.status} />
                      </div>
                      <div className="text-[11.5px] text-muted-foreground truncate mt-0.5">
                        {s.customerName} · {formatShortDate(s.date)} · {s.items.length} items · {(s.payments?.[0]?.method || 'cash').toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="tnum font-heading text-[13.5px] font-extrabold text-foreground">
                      {money(s.total)}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5 tnum">
                      {due > 0.01 ? `Paid ${money(s.paid)} · ${money(due)} due` : 'Paid in full'}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function SaleDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state, money, recordSalePayment, cancelSale } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [tab, setTab] = useState('overview');
  const [paySheet, setPaySheet] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const sale = state.sales.find((s) => s.id === id) || scopedState.sales[0];
  const balance = sale ? Math.max(0, sale.total - sale.paid) : 0;
  const [payAmount, setPayAmount] = useState(balance.toFixed(2));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');

  if (!sale) {
    return (
      <AppShell>
        <div className="p-4">
          <EmptyState
            icon={<ReceiptText className="w-5 h-5" />}
            title="Invoice not found"
            description="No sale record matches this link yet."
            actionLabel="Back to Sales"
            onAction={() => navigate('/mobile/app/sales')}
          />
        </div>
      </AppShell>
    );
  }

  const branchName = state.branches.find((b) => b.id === sale.branchId)?.name || 'Main Branch';
  const totalQty = sale.items.reduce((sum, it) => sum + it.qty, 0);

  const tpl = resolveDocumentTemplate(state.business);

  const enrichedSale = {
    ...sale,
    items: sale.items.map((it) => ({
      ...it,
      unitShort: it.unitShort || state.products.find((p) => p.id === it.productId)?.unit || 'pc',
    })),
  };

  const runInvoicePdf = async (share = false) => {
    const mode = await exportInvoicePdf({
      businessName: state.business.name,
      businessLogo: state.business.logo,
      businessCity: state.business.city,
      businessCountry: state.business.country,
      businessPhone: state.business.phone,
      businessEmail: state.business.email,
      businessAddress: state.business.address,
      businessRegNo: state.business.regNo,
      branchName,
      receiptFooter: state.business.receiptFooter,
      template: tpl,
      sale: enrichedSale,
      formatMoney: money,
      formatDate,
      filename: `${sale.number}.pdf`,
      share,
    });
    toast.success(mode === 'shared' ? `Shared ${sale.number}.pdf` : `${sale.number}.pdf downloaded`);
  };

  return (
    <AppShell>
      {/* Clean Printable A4 Invoice Sheet powered by saved template */}
      <div className="hidden print:block bg-white text-slate-900 p-4">
        <DocumentTemplatePreview
          mode="invoice"
          business={state.business}
          template={tpl}
          sale={enrichedSale}
          branchName={branchName}
          formatMoney={money}
          formatDate={formatDate}
          className="border-0 shadow-none"
        />
      </div>

      <div className="px-4 pt-3 space-y-4 print:hidden">
        <PageHeader
          title={sale.number}
          subtitle={`${formatShortDate(sale.date)} · ${formatTime(sale.date)}`}
          backTo="/mobile/app/sales"
          right={<Pill status={sale.status} />}
        />

        {/* Hero invoice gradient card */}
        <div id="invoice-pdf-area">
          <DetailHero
            tone="brand"
            kicker="INVOICE TOTAL"
            value={money(sale.total)}
            subLabel={balance > 0 ? 'BALANCE DUE' : 'STATUS'}
            subValue={balance > 0 ? money(balance) : 'Settled'}
            meta={
              <>
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>{sale.customerName}</span>
                {sale.customerPhone && (
                  <>
                    <span>·</span>
                    <span>{sale.customerPhone}</span>
                  </>
                )}
                {sale.saleMode && (
                  <>
                    <span>·</span>
                    <span className="uppercase font-semibold">{sale.saleMode}</span>
                  </>
                )}
              </>
            }
            footer={
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-white/80 font-semibold">
                  <span>Payment collected</span>
                  <span className="tnum">
                    {money(sale.paid)} / {money(sale.total)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, (sale.paid / Math.max(1, sale.total)) * 100))}%` }}
                  />
                </div>
              </div>
            }
          />
        </div>

        <TabBar
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'items', label: `Items (${sale.items.length})` },
            { id: 'payments', label: `Payments (${sale.payments.length})` },
            { id: 'activity', label: 'Activity' },
          ]}
        />

        {tab === 'overview' && (
          <div className="space-y-3.5">
            <SpecListCard
              title="Invoice Specification"
              rows={[
                { label: 'Invoice Number', value: sale.number, mono: true },
                { label: 'Date', value: formatDate(sale.date) },
                { label: 'Branch', value: branchName },
                { label: 'Created by', value: sale.employee },
                { label: 'Channel', value: (sale.saleMode || 'retail').toUpperCase() },
                { label: 'Line Items', value: `${sale.items.length} lines · ${totalQty} qty` },
              ]}
              note={sale.notes ? `Note: ${sale.notes}` : undefined}
            />

            {balance > 0 && sale.status !== 'cancelled' && (
              <DetailButton
                variant="primary"
                fullWidth
                icon={<HandCoins className="w-4 h-4" />}
                label="Record Payment"
                onClick={() => {
                  setPayAmount(balance.toFixed(2));
                  setPaySheet(true);
                }}
              />
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <DetailButton
                icon={<Download className="w-4 h-4" />}
                label="Download PDF"
                onClick={() => runInvoicePdf(false)}
              />
              <DetailButton
                icon={<Share2 className="w-4 h-4" />}
                label="Share Invoice"
                onClick={() => runInvoicePdf(true)}
              />
              <DetailButton
                icon={<Printer className="w-4 h-4" />}
                label="Print Invoice"
                onClick={() => window.print()}
              />
              <DetailButton
                icon={<Edit3 className="w-4 h-4" />}
                label="Edit Sale"
                onClick={() => navigate(`/mobile/app/sales/edit/${sale.id}`)}
              />
              <DetailButton
                icon={<RotateCcw className="w-4 h-4" />}
                label="Return Items"
                onClick={() => navigate('/mobile/app/sales/returns')}
              />
              {sale.status !== 'cancelled' && (
                <DetailButton
                  variant="danger"
                  icon={<Ban className="w-4 h-4" />}
                  label="Cancel Sale"
                  onClick={() => setCancelOpen(true)}
                />
              )}
            </div>
          </div>
        )}

        {tab === 'items' && (
          <Card className="p-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between">
              <h3 className="font-heading text-[14px] font-bold text-foreground">Line Items</h3>
              <span className="text-[11.5px] font-semibold text-muted-foreground">{sale.items.length} lines</span>
            </div>
            <div className="divide-y divide-border/70 px-4">
              {enrichedSale.items.map((it, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-foreground truncate">{it.name}</div>
                    <div className="text-[11.5px] text-muted-foreground tnum mt-0.5 flex flex-wrap items-center gap-x-1.5">
                      <span>Qty: <strong className="text-foreground">{it.qty}</strong></span>
                      <span>·</span>
                      <span>Unit: <strong className="uppercase text-foreground">{it.unitShort || 'pc'}</strong></span>
                      <span>× {money(it.price)}</span>
                      {it.discount > 0 ? <span>· Disc -{money(it.discount)}</span> : null}
                    </div>
                  </div>
                  <div className="tnum text-[13.5px] font-extrabold text-foreground shrink-0">{money(it.total)}</div>
                </div>
              ))}
            </div>
            <div className="px-4 py-3.5 border-t border-border/70 bg-muted/25 space-y-2 text-[12.5px]">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="tnum font-semibold text-foreground">{money(sale.subtotal)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between text-destructive">
                  <span>Discount</span>
                  <span className="tnum font-semibold">-{money(sale.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>VAT / Tax</span>
                <span className="tnum font-semibold text-foreground">{money(sale.tax)}</span>
              </div>
              <div className="flex justify-between font-bold text-[14px] text-foreground pt-2 border-t border-border/70">
                <span>Total</span>
                <span className="tnum font-extrabold">{money(sale.total)}</span>
              </div>
              <div className="flex justify-between text-success font-semibold">
                <span>Paid</span>
                <span className="tnum">{money(sale.paid)}</span>
              </div>
              {balance > 0.01 && (
                <div className="flex justify-between text-warning font-bold">
                  <span>Balance Due</span>
                  <span className="tnum">{money(balance)}</span>
                </div>
              )}
            </div>
          </Card>
        )}

        {tab === 'payments' && (
          <Card className="p-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between">
              <h3 className="font-heading text-[14px] font-bold text-foreground">Payments</h3>
              <span className="text-[11.5px] font-semibold text-success tnum">{money(sale.paid)} received</span>
            </div>
            <div className="divide-y divide-border/70 px-4">
              {sale.payments.length === 0 ? (
                <div className="py-5 text-[12px] text-muted-foreground">No payments recorded yet.</div>
              ) : (
                sale.payments.map((p, i) => (
                  <div key={i} className="min-h-[48px] py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-bold text-foreground uppercase">{p.method}</div>
                      <div className="text-[11px] text-muted-foreground">{formatDate(p.date)}</div>
                    </div>
                    <div className="tnum text-[13.5px] font-extrabold text-success">{money(p.amount)}</div>
                  </div>
                ))
              )}
            </div>
            {balance > 0.01 && (
              <div className="px-4 py-3 bg-warning/12 border-t border-warning/20 flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-warning">Outstanding balance</span>
                <span className="tnum text-[13.5px] font-extrabold text-warning">{money(balance)}</span>
              </div>
            )}
          </Card>
        )}

        {tab === 'activity' && (
          <Card className="space-y-3.5">
            <h3 className="font-heading text-[14px] font-bold text-foreground">Activity History</h3>
            <div className="space-y-3.5">
              <div className="flex items-start gap-3">
                <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                <div>
                  <div className="text-[12.5px] font-bold text-foreground">Sale created · {sale.employee}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {formatShortDate(sale.date)} · {formatTime(sale.date)}
                  </div>
                </div>
              </div>
              {sale.payments.map((p, idx) => (
                <div key={idx} className="flex items-start gap-3">
                  <span className="w-2 h-2 rounded-full bg-success mt-1.5 shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-bold text-foreground capitalize">
                      {p.method} payment recorded ({money(p.amount)})
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatShortDate(p.date)} · {formatTime(p.date)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <Sheet
        open={paySheet}
        onOpenChange={setPaySheet}
        title="Record payment"
        description={`Remaining balance: ${money(balance)}`}
        footer={
          <button
            type="button"
            onClick={() => {
              const amt = Number(payAmount);
              if (!amt || amt <= 0) {
                toast.error('Enter a valid amount');
                return;
              }
              const accId =
                payMethod === 'zaad'
                  ? 'acc-zaad'
                  : payMethod === 'edahab'
                  ? 'acc-edahab'
                  : payMethod === 'bank' || payMethod === 'card'
                  ? 'acc-bank'
                  : 'acc-cash';
              recordSalePayment(sale.id, {
                method: payMethod,
                amount: amt,
                accountId: accId,
                date: new Date().toISOString(),
              });
              setPaySheet(false);
              toast.success('Payment recorded');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold press"
          >
            Save Payment
          </button>
        }
      >
        <Field label="Amount">
          <TextInput type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
        </Field>
        <Field label="Payment method">
          <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
            <option value="cash">Cash</option>
            <option value="zaad">Zaad</option>
            <option value="edahab">eDahab</option>
            <option value="bank">Bank transfer</option>
          </Select>
        </Field>
      </Sheet>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this sale?"
        description={`Invoice ${sale.number} will be marked as cancelled.`}
        confirmLabel="Cancel sale"
        onConfirm={() => {
          cancelSale(sale.id);
          toast.success(`${sale.number} cancelled`);
        }}
      />
    </AppShell>
  );
}

interface MobileSaleRow {
  rowKey: string;
  productId: string;
  saleMode: 'retail' | 'wholesale';
  unitCategory: string;
  unitShort: string;
  customFactorInput: string;
  qty: number;
  customPurchaseCostInput?: string;
  customSellingPriceInput?: string;
  discountMode: 'amount' | 'percent';
  discountValue: string;
}

export function SaleFormScreen() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, money, createSale, updateSale, upsertCustomer, workspaceChannel } = useAppStore();
  const { quotations, updateQuotationStatus, activeUser } = useSharedBiz();
  const { scopedState } = scopeStateToBranch(state);

  const editing = id ? state.sales.find((s) => s.id === id) : undefined;
  const fromQuoteId = useMemo(() => new URLSearchParams(location.search).get('fromQuote') || '', [location.search]);
  const sourceQuote = useMemo(
    () => (!editing && fromQuoteId ? quotations.find((q) => q.id === fromQuoteId) : undefined),
    [editing, fromQuoteId, quotations]
  );

  const nextInvoiceNumber = useMemo(() => {
    const maxNum = state.sales.reduce((max, s) => {
      const m = parseInt(s.number.replace(/\D/g, ''), 10);
      return Number.isFinite(m) && m > max ? m : max;
    }, 1000);
    return `${state.business.invoicePrefix || 'INV'}-${maxNum + 1}`;
  }, [state.sales, state.business.invoicePrefix]);

  const [channel, setChannel] = useState<'retail' | 'wholesale'>(() =>
    editing?.saleMode === 'wholesale' || editing?.saleMode === 'retail'
      ? editing.saleMode
      : sourceQuote?.saleMode === 'wholesale' || sourceQuote?.saleMode === 'retail'
      ? sourceQuote.saleMode
      : workspaceChannel
  );
  const [branchId, setBranchId] = useState<string>(() =>
    resolveTargetBranchId(state, editing?.branchId || sourceQuote?.branchId)
  );
  const [customerId, setCustomerId] = useState(editing?.customerId || sourceQuote?.customerId || '');
  const [supplierId, setSupplierId] = useState(editing?.supplierId || sourceQuote?.supplierId || '');
  const [orderNumber, setOrderNumber] = useState(editing?.number || nextInvoiceNumber);
  const [orderDate, setOrderDate] = useState(() =>
    editing ? editing.date.slice(0, 10) : new Date().toISOString().slice(0, 10)
  );
  const [salesman, setSalesman] = useState(
    editing?.employee || sourceQuote?.salesman || activeUser.name || state.session.name || 'Owner'
  );
  const [orderStatus, setOrderStatus] = useState<'completed' | 'confirmed' | 'pending' | 'draft'>(() =>
    editing?.orderStatus && editing.orderStatus !== 'cancelled' ? editing.orderStatus : 'completed'
  );
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>(() =>
    editing?.status === 'partial' ? 'partial' : editing?.status === 'unpaid' ? 'unpaid' : 'paid'
  );
  const [payMethod, setPayMethod] = useState<PaymentMethod>(
    editing?.payments?.[0]?.method || (editing?.status === 'unpaid' ? 'credit' : 'cash')
  );
  const [paidAmt, setPaidAmt] = useState(editing ? String(editing.paid || '') : '');

  const [orderDiscountMode, setOrderDiscountMode] = useState<'amount' | 'percent'>('amount');
  const [orderDiscountInput, setOrderDiscountInput] = useState(
    editing ? String(editing.discount || 0) : sourceQuote ? String(sourceQuote.discount || 0) : '0'
  );
  const [taxMode, setTaxMode] = useState<'amount' | 'percent'>(() =>
    editing || sourceQuote?.tax !== undefined ? 'amount' : 'percent'
  );
  const [taxInput, setTaxInput] = useState(() =>
    editing
      ? String(editing.tax || 0)
      : sourceQuote?.tax !== undefined
      ? String(sourceQuote.tax || 0)
      : String(state.business.taxRate || 0)
  );
  const [shippingInput, setShippingInput] = useState(
    editing ? String(editing.shipping || 0) : sourceQuote ? String(sourceQuote.shipping || 0) : '0'
  );
  const [notes, setNotes] = useState(
    editing?.notes || (sourceQuote ? sourceQuote.notes || `Converted from ${sourceQuote.number}` : '')
  );
  const [search, setSearch] = useState('');

  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custCredit, setCustCredit] = useState('0');

  const getUnitsForProduct = (prod: Product | undefined, mode: 'retail' | 'wholesale') => {
    const opts: Array<{ short: string; label: string; factor: number; unitCategory: string }> = [];
    const push = (o: { short: string; label: string; factor: number; unitCategory: string }) => {
      if (!o.short || opts.some((x) => x.short.toLowerCase() === o.short.toLowerCase())) return;
      opts.push(o);
    };
    if (prod) {
      push({ short: prod.unit || 'pc', label: `${(prod.unit || 'pc').toUpperCase()} (Base 1×)`, factor: 1, unitCategory: prod.unitCategory || 'Count' });
      if (mode === 'wholesale' && prod.wholesaleUnit) {
        const f = Math.max(1, Number(prod.unitsPerPack) || 1);
        push({ short: prod.wholesaleUnit, label: `${prod.wholesaleUnit.toUpperCase()} (Pack ×${f})`, factor: f, unitCategory: 'Wholesale Packaging' });
      }
      (prod.unitConversions || []).forEach((c) => {
        push({ short: c.unitShort, label: `${c.unitShort.toUpperCase()} (×${c.conversionRate})`, factor: Math.max(0.01, c.conversionRate), unitCategory: prod.unitCategory || 'Count' });
      });
    }
    state.units.filter((u) => u.status !== 'inactive' && (mode === 'wholesale' || (u.factor || 1) === 1)).forEach((u) => {
      push({ short: u.short, label: `${u.name} (${u.short.toUpperCase()})`, factor: Math.max(1, u.factor || 1), unitCategory: u.unitCategory || 'Count' });
    });
    if (mode === 'wholesale') {
      state.wholesalePackUnits.filter((w) => w.status !== 'inactive').forEach((w) => {
        push({ short: w.short, label: `${w.name} (${w.short.toUpperCase()} ×${w.factor})`, factor: Math.max(1, w.factor || 1), unitCategory: w.unitCategory || 'Wholesale Packaging' });
      });
    }
    return opts.length > 0 ? opts : [{ short: 'pc', label: 'PC (1×)', factor: 1, unitCategory: 'Count' }];
  };

  const makeRowFromProduct = (prod: Product, mode: 'retail' | 'wholesale'): MobileSaleRow => {
    const opts = getUnitsForProduct(prod, mode);
    const preferred =
      mode === 'wholesale' && prod.wholesaleUnit
        ? opts.find((u) => u.short.toLowerCase() === prod.wholesaleUnit?.toLowerCase()) || opts[0]
        : opts[0];
    return {
      rowKey: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: prod.id,
      saleMode: mode,
      unitCategory: preferred?.unitCategory || prod.unitCategory || 'Count',
      unitShort: preferred?.short || prod.unit || 'pc',
      customFactorInput: String(preferred?.factor || 1),
      qty: 1,
      discountMode: 'amount',
      discountValue: '0',
    };
  };

  const [rows, setRows] = useState<MobileSaleRow[]>(() => {
    const prefill = editing?.items?.length ? editing.items : sourceQuote?.items?.length ? sourceQuote.items : null;
    if (prefill) {
      return prefill.map((it, idx) => ({
        rowKey: `ms-init-${idx}`,
        productId: it.productId,
        saleMode: it.saleMode || channel,
        unitCategory: it.unitCategory || 'Count',
        unitShort: it.unitShort || 'pc',
        customFactorInput: String(it.unitFactor || 1),
        qty: Math.max(1, it.qty),
        customPurchaseCostInput: it.purchaseCost !== undefined ? String(it.purchaseCost) : undefined,
        customSellingPriceInput: it.retailCost !== undefined ? String(it.retailCost) : it.price !== undefined ? String(it.price) : undefined,
        discountMode: it.discountType || 'amount',
        discountValue: String(it.discountValue ?? it.unitDiscount ?? it.discount ?? 0),
      }));
    }
    return [];
  });

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const prod = state.products.find((p) => p.id === row.productId);
      const unitOptions = getUnitsForProduct(prod, channel);
      const factor = Math.max(0.01, Number(row.customFactorInput) || 1);
      const qty = Math.max(0.01, Number(row.qty) || 1);
      const baseQty = +(qty * factor).toFixed(4);
      const defaultPurchase = prod ? +(prod.purchasePrice * factor).toFixed(2) : 0;
      const baseSelling = prod
        ? channel === 'wholesale'
          ? resolveWholesaleBasePrice(prod, baseQty)
          : Number(prod.price) || 0
        : 0;
      const defaultSelling = +(baseSelling * factor).toFixed(2);
      const purchaseCost =
        row.customPurchaseCostInput !== undefined && row.customPurchaseCostInput !== ''
          ? Math.max(0, Number(row.customPurchaseCostInput) || 0)
          : defaultPurchase;
      const retailCost =
        row.customSellingPriceInput !== undefined && row.customSellingPriceInput !== ''
          ? Math.max(0, Number(row.customSellingPriceInput) || 0)
          : defaultSelling;
      const rawDisc = Math.max(0, Number(row.discountValue) || 0);
      const unitDiscount =
        row.discountMode === 'percent' ? Math.min(retailCost, +(retailCost * (Math.min(100, rawDisc) / 100)).toFixed(2)) : Math.min(retailCost, +rawDisc.toFixed(2));
      const unitCost = +Math.max(0, retailCost - unitDiscount).toFixed(2);
      const rowTotalDiscount = +(unitDiscount * qty).toFixed(2);
      const rowTotalCost = +(unitCost * qty).toFixed(2);
      const rowPurchaseTotal = +(purchaseCost * qty).toFixed(2);
      const rowRetailTotal = +(retailCost * qty).toFixed(2);
      const exceedsStock = Boolean(prod && prod.trackInventory !== false && baseQty > prod.stock);
      return {
        ...row,
        product: prod,
        unitOptions,
        factor,
        qty,
        baseQty,
        purchaseCost,
        retailCost,
        unitDiscount,
        unitCost,
        rowTotalDiscount,
        rowTotalCost,
        rowPurchaseTotal,
        rowRetailTotal,
        exceedsStock,
      };
    });
  }, [rows, state.products, state.units, state.wholesalePackUnits, channel]);

  const summary = useMemo(() => {
    const valid = computedRows.filter((r) => Boolean(r.product));
    const subtotal = +valid.reduce((s, r) => s + r.rowRetailTotal, 0).toFixed(2);
    const totalPurchaseCost = +valid.reduce((s, r) => s + r.rowPurchaseTotal, 0).toFixed(2);
    const totalItemDiscount = +valid.reduce((s, r) => s + r.rowTotalDiscount, 0).toFixed(2);
    const netAfterItems = +Math.max(0, subtotal - totalItemDiscount).toFixed(2);
    const rawOrderDisc = Math.max(0, Number(orderDiscountInput) || 0);
    const additionalOrderDiscount =
      orderDiscountMode === 'percent'
        ? +(netAfterItems * (Math.min(100, rawOrderDisc) / 100)).toFixed(2)
        : +Math.min(netAfterItems, rawOrderDisc).toFixed(2);
    const taxableBase = +Math.max(0, netAfterItems - additionalOrderDiscount).toFixed(2);
    const rawTax = Math.max(0, Number(taxInput) || 0);
    const taxAmount = taxMode === 'percent' ? +(taxableBase * (rawTax / 100)).toFixed(2) : +rawTax.toFixed(2);
    const shippingAmount = +Math.max(0, Number(shippingInput) || 0).toFixed(2);
    const grandTotal = +Math.max(0, taxableBase + taxAmount + shippingAmount).toFixed(2);
    const revenueExcl = +Math.max(0, grandTotal - taxAmount - shippingAmount).toFixed(2);
    const totalProfit = +(revenueExcl - totalPurchaseCost).toFixed(2);
    return {
      subtotal,
      totalPurchaseCost,
      totalItemDiscount,
      additionalOrderDiscount,
      taxAmount,
      shippingAmount,
      grandTotal,
      totalProfit,
    };
  }, [computedRows, orderDiscountInput, orderDiscountMode, taxInput, taxMode, shippingInput]);

  const allowNegativeStock = Boolean(state.business.allowNegativeStock);

  const addProductLine = (productId: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    if (prod.status !== 'active' || (!allowNegativeStock && prod.trackInventory !== false && prod.stock <= 0)) {
      toast.error(`${prod.name} is unavailable`);
      return;
    }
    setRows((prev) => {
      const idx = prev.findIndex((r) => r.productId === prod.id);
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? { ...r, qty: r.qty + 1 } : r));
      }
      return [...prev, makeRowFromProduct(prod, channel)];
    });
    setSearch('');
  };

  const handleSave = () => {
    const activeItems = computedRows.filter((r) => Boolean(r.product));
    if (!activeItems.length) {
      toast.error('Add at least one product line');
      return;
    }
    if (!allowNegativeStock && !editing) {
      const over = activeItems.find((r) => r.product && r.product.trackInventory !== false && r.exceedsStock);
      if (over?.product) {
        toast.error(`Insufficient stock for ${over.product.name} (${over.product.stock} ${over.product.unit} available)`);
        return;
      }
    }
    const isCreditSale = paymentStatus === 'unpaid' || paymentStatus === 'partial' || payMethod === 'credit';
    if (isCreditSale && (!customerId || customerId === 'walk-in')) {
      toast.error('Partial, unpaid, or credit sales require selecting or registering a customer.');
      setQuickCustOpen(true);
      return;
    }

    let payNow = 0;
    if (paymentStatus === 'paid' && payMethod !== 'credit') {
      payNow = summary.grandTotal;
    } else if (paymentStatus === 'partial' && payMethod !== 'credit') {
      payNow = Math.min(summary.grandTotal, Math.max(0, Number(paidAmt) || 0));
      if (payNow <= 0) {
        toast.error('Enter the partial payment amount received');
        return;
      }
    }

    const saleItems: SaleLineItem[] = activeItems.map((r) => ({
      productId: r.product!.id,
      name: r.product!.name,
      sku: r.product!.sku,
      qty: r.qty,
      saleMode: channel,
      unitCategory: r.unitCategory,
      unitShort: r.unitShort,
      unitFactor: r.factor,
      baseQty: r.baseQty,
      price: r.retailCost,
      purchaseCost: r.purchaseCost,
      retailCost: r.retailCost,
      discountType: r.discountMode,
      discountValue: Number(r.discountValue) || 0,
      unitDiscount: r.unitDiscount,
      unitCost: r.unitCost,
      discount: r.rowTotalDiscount,
      total: r.rowTotalCost,
    }));

    const accountId =
      payMethod === 'zaad' ? 'acc-zaad' : payMethod === 'edahab' ? 'acc-edahab' : payMethod === 'bank' || payMethod === 'card' ? 'acc-bank' : 'acc-cash';
    const selectedCustomer = state.customers.find((c) => c.id === customerId);
    const selectedSupplier = supplierId ? state.suppliers.find((sp) => sp.id === supplierId) : undefined;

    if (editing) {
      const netSubtotal = +(saleItems.reduce((sum, it) => sum + (it.qty * it.price - it.discount), 0)).toFixed(2);
      const nextStatus: Sale['status'] =
        payNow >= summary.grandTotal - 0.005 ? 'paid' : payNow > 0 ? 'partial' : 'unpaid';
      updateSale(editing.id, {
        number: orderNumber.trim() || editing.number,
        date: orderDate ? new Date(`${orderDate}T12:00:00`).toISOString() : editing.date,
        customerId: customerId || 'walk-in',
        customerName: selectedCustomer?.name || 'Walk-in customer',
        customerPhone: selectedCustomer?.phone,
        supplierId: selectedSupplier?.id,
        supplierName: selectedSupplier ? selectedSupplier.company || selectedSupplier.name : undefined,
        branchId: resolveTargetBranchId(state, branchId),
        employee: salesman,
        saleMode: channel,
        items: saleItems,
        grossSubtotal: summary.subtotal,
        itemDiscountTotal: summary.totalItemDiscount,
        subtotal: netSubtotal,
        discount: summary.additionalOrderDiscount,
        tax: summary.taxAmount,
        shipping: summary.shippingAmount > 0 ? summary.shippingAmount : undefined,
        total: summary.grandTotal,
        totalPurchaseCost: summary.totalPurchaseCost,
        expectedProfit: summary.totalProfit,
        paid: payNow,
        payments: payNow > 0 && payMethod !== 'credit' ? [{ method: payMethod, amount: payNow, accountId, date: orderDate }] : [],
        status: nextStatus,
        orderStatus,
        notes: notes.trim(),
      });
      toast.success(`${orderNumber || editing.number} updated`);
      navigate(`/mobile/app/sales/detail/${editing.id}`);
    } else {
      const created = createSale({
        number: orderNumber.trim() || undefined,
        date: orderDate,
        customerId: customerId || 'walk-in',
        supplierId: selectedSupplier?.id,
        supplierName: selectedSupplier ? selectedSupplier.company || selectedSupplier.name : undefined,
        branchId: resolveTargetBranchId(state, branchId),
        employee: salesman,
        createdBy: activeUser.name || state.session.name || 'Owner',
        saleMode: channel,
        items: saleItems,
        grossSubtotal: summary.subtotal,
        itemDiscountTotal: summary.totalItemDiscount,
        discount: summary.additionalOrderDiscount,
        tax: summary.taxAmount,
        shipping: summary.shippingAmount,
        totalPurchaseCost: summary.totalPurchaseCost,
        expectedProfit: summary.totalProfit,
        orderStatus,
        payments: payNow > 0 && payMethod !== 'credit' ? [{ method: payMethod, amount: payNow, accountId, date: orderDate }] : [],
        notes: notes.trim(),
      });
      if (sourceQuote && sourceQuote.status !== 'accepted') {
        updateQuotationStatus(sourceQuote.id, 'accepted');
      }
      toast.success(`${created.number} created`);
      navigate(`/mobile/app/sales/detail/${created.id}`);
    }
  };

  return (
    <AppShell hideBottomNav>
      <div className="px-4 pt-3 pb-28 space-y-4">
        <PageHeader
          title={editing ? `Edit ${editing.number}` : channel === 'wholesale' ? 'New Wholesale Sale' : 'New Retail Sale'}
          subtitle={sourceQuote ? `From Quote ${sourceQuote.number}` : 'Aligned with Business Sales'}
          backTo={-1}
        />

        {/* 1. Order Details & Channel */}
        <Card className="space-y-3">
          {!editing && (
            <div className="grid grid-cols-2 gap-2">
              {(['retail', 'wholesale'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChannel(m)}
                  className={`py-2 rounded-xl border text-[12px] font-bold uppercase ${
                    channel === m ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  {m} Mode
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Invoice #">
              <TextInput value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
            </Field>
            <Field label="Order Date">
              <TextInput type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            </Field>
          </div>

          <Field label="Customer">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Walk-in customer</option>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                  ))}
                </Select>
              </div>
              <button
                type="button"
                onClick={() => setQuickCustOpen(true)}
                className="px-3 py-2.5 rounded-xl border border-primary/40 bg-primary/10 text-primary text-[12px] font-bold shrink-0"
              >
                + Add
              </button>
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Branch">
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Order Status">
              <Select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value as 'completed' | 'confirmed' | 'pending' | 'draft')}>
                <option value="completed">Completed</option>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="draft">Draft</option>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Salesman / Cashier">
              <TextInput value={salesman} onChange={(e) => setSalesman(e.target.value)} />
            </Field>
            <Field label="Supplier Ref (Optional)">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">None</option>
                {state.suppliers.map((sp) => (
                  <option key={sp.id} value={sp.id}>{sp.company || sp.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Add Product">
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
              placeholder="Search products by name, SKU, or barcode..."
            />
            {search.trim() && (
              <div className="mt-1.5 rounded-xl border border-border bg-card divide-y divide-border/70 max-h-48 overflow-y-auto">
                {scopedState.products
                  .filter(
                    (p) =>
                      isProductInChannel(p, channel) &&
                      `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(search.toLowerCase())
                  )
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductLine(p.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-muted/50"
                    >
                      <span className="text-[12.5px] font-semibold">
                        {p.emoji} {p.name} ({p.stock} {p.unit})
                      </span>
                      <span className="tnum text-[12px] font-bold text-primary">
                        {money(channel === 'wholesale' && p.wholesalePrice > 0 ? p.wholesalePrice : p.price)}
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </Field>
        </Card>

        {/* 2. Open Editable Line Items */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">Line items ({rows.length})</h3>
          </div>
          <div className="space-y-2.5">
            {computedRows.map((row) => (
              <div key={row.rowKey} className="rounded-xl border border-border bg-muted/25 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-foreground truncate">{row.product?.name || 'Product'}</div>
                    <div className="text-[11px] text-muted-foreground tnum">
                      Avail: {row.product?.stock ?? 0} {row.product?.unit || 'pc'} · Base deduct: {row.baseQty}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRows((prev) => [...prev, { ...row, rowKey: `ms-dup-${Date.now()}` }])}
                      className="p-1 text-muted-foreground hover:text-foreground"
                      aria-label="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((x) => x.rowKey !== row.rowKey))}
                      className="p-1 text-destructive"
                      aria-label="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Field label="Unit">
                    <Select
                      value={row.unitShort}
                      onChange={(e) => {
                        const hit = row.unitOptions.find((u) => u.short.toLowerCase() === e.target.value.toLowerCase());
                        setRows((prev) =>
                          prev.map((x) =>
                            x.rowKey === row.rowKey
                              ? {
                                  ...x,
                                  unitShort: e.target.value,
                                  unitCategory: hit?.unitCategory || x.unitCategory,
                                  customFactorInput: String(hit?.factor || 1),
                                  customPurchaseCostInput: undefined,
                                  customSellingPriceInput: undefined,
                                }
                              : x
                          )
                        );
                      }}
                    >
                      {row.unitOptions.map((u) => (
                        <option key={u.short} value={u.short}>{u.short.toUpperCase()}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Factor">
                    <TextInput
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={row.customFactorInput}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x) =>
                            x.rowKey === row.rowKey
                              ? { ...x, customFactorInput: e.target.value, customPurchaseCostInput: undefined, customSellingPriceInput: undefined }
                              : x
                          )
                        )
                      }
                    />
                  </Field>
                  <Field label="Qty">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))
                        }
                        className="w-7 h-10 rounded-lg border border-border bg-card flex items-center justify-center shrink-0"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <TextInput
                        type="number"
                        min="0.01"
                        step="any"
                        value={row.qty}
                        onChange={(e) =>
                          setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, qty: Math.max(0.01, Number(e.target.value) || 1) } : x)))
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, qty: x.qty + 1 } : x)))
                        }
                        className="w-7 h-10 rounded-lg border border-border bg-card flex items-center justify-center shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </Field>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Field label="Cost ($)">
                    <TextInput
                      type="number"
                      step="0.01"
                      value={row.customPurchaseCostInput ?? row.purchaseCost}
                      onChange={(e) =>
                        setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, customPurchaseCostInput: e.target.value } : x)))
                      }
                    />
                  </Field>
                  <Field label={channel === 'wholesale' ? 'Wholesale ($)' : 'Retail ($)'}>
                    <TextInput
                      type="number"
                      step="0.01"
                      value={row.customSellingPriceInput ?? row.retailCost}
                      onChange={(e) =>
                        setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, customSellingPriceInput: e.target.value } : x)))
                      }
                    />
                  </Field>
                  <Field label={`Disc (${row.discountMode === 'percent' ? '%' : '$'})`}>
                    <div className="flex gap-1">
                      <TextInput
                        type="number"
                        step="0.01"
                        value={row.discountValue}
                        onChange={(e) =>
                          setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, discountValue: e.target.value } : x)))
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) =>
                            prev.map((x) =>
                              x.rowKey === row.rowKey ? { ...x, discountMode: x.discountMode === 'amount' ? 'percent' : 'amount' } : x
                            )
                          )
                        }
                        className="px-2 rounded-xl border border-border bg-card text-[11px] font-bold"
                      >
                        {row.discountMode === 'percent' ? '%' : '$'}
                      </button>
                    </div>
                  </Field>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-border/50 text-[11.5px] tnum">
                  <span className="text-muted-foreground">
                    Net: {money(row.unitCost)}/{row.unitShort} · Disc -{money(row.rowTotalDiscount)}
                  </span>
                  <span className="font-extrabold text-primary">{money(row.rowTotalCost)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* 3. Summary & Payment */}
        <Card className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Field label={`Disc (${orderDiscountMode === 'percent' ? '%' : '$'})`}>
              <div className="flex gap-1">
                <TextInput type="number" step="0.01" value={orderDiscountInput} onChange={(e) => setOrderDiscountInput(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setOrderDiscountMode((m) => (m === 'amount' ? 'percent' : 'amount'))}
                  className="px-2 rounded-xl border border-border bg-card text-[11px] font-bold"
                >
                  {orderDiscountMode === 'percent' ? '%' : '$'}
                </button>
              </div>
            </Field>
            <Field label={`Tax (${taxMode === 'percent' ? '%' : '$'})`}>
              <div className="flex gap-1">
                <TextInput type="number" step="0.01" value={taxInput} onChange={(e) => setTaxInput(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setTaxMode((m) => (m === 'percent' ? 'amount' : 'percent'))}
                  className="px-2 rounded-xl border border-border bg-card text-[11px] font-bold"
                >
                  {taxMode === 'percent' ? '%' : '$'}
                </button>
              </div>
            </Field>
            <Field label="Shipping ($)">
              <TextInput type="number" step="0.01" value={shippingInput} onChange={(e) => setShippingInput(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Payment Status">
              <Select
                value={paymentStatus}
                onChange={(e) => {
                  const next = e.target.value as 'paid' | 'partial' | 'unpaid';
                  setPaymentStatus(next);
                  if (next === 'unpaid') setPayMethod('credit');
                  else if (payMethod === 'credit') setPayMethod('cash');
                }}
              >
                <option value="paid">Paid in Full</option>
                <option value="partial">Partial Payment</option>
                <option value="unpaid">Unpaid (Credit)</option>
              </Select>
            </Field>
            <Field label="Payment Method">
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="zaad">Zaad</option>
                <option value="edahab">eDahab</option>
                <option value="bank">Bank</option>
                <option value="card">Card</option>
                <option value="credit">Credit</option>
              </Select>
            </Field>
          </div>

          {paymentStatus === 'partial' && (
            <Field label="Amount Paid Now ($)">
              <TextInput type="number" step="0.01" value={paidAmt} onChange={(e) => setPaidAmt(e.target.value)} placeholder="0.00" />
            </Field>
          )}

          <div className="space-y-1 pt-2 border-t border-border/70 text-[12px] tnum">
            <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{money(summary.subtotal)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Discounts</span><span>-{money(summary.totalItemDiscount + summary.additionalOrderDiscount)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Tax &amp; Shipping</span><span>{money(summary.taxAmount + summary.shippingAmount)}</span></div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[13px] font-bold text-foreground">Grand Total</span>
              <span className="font-heading text-[18px] font-extrabold text-primary">{money(summary.grandTotal)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-success font-semibold">
              <span>Estimated Profit</span>
              <span>{money(summary.totalProfit)}</span>
            </div>
          </div>

          <Field label="Notes">
            <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes..." />
          </Field>
        </Card>
      </div>

      <Sheet
        open={quickCustOpen}
        onOpenChange={setQuickCustOpen}
        title="Register Customer"
        description="Save a customer for Credit or Wholesale sales."
        footer={
          <button
            type="button"
            onClick={() => {
              if (!custName.trim() || !custPhone.trim()) {
                toast.error('Name and phone are required');
                return;
              }
              const created = upsertCustomer({
                name: custName.trim(),
                phone: custPhone.trim(),
                email: '',
                address: '',
                groupId: state.customerGroups[0]?.id || '',
                openingBalance: 0,
                creditLimit: Number(custCredit) || 0,
                notes: 'Registered from Mobile New Sale',
                loyaltyPoints: 0,
              });
              setCustomerId(created.id);
              setCustName('');
              setCustPhone('');
              setCustCredit('0');
              setQuickCustOpen(false);
              toast.success(`${created.name} selected`);
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold"
          >
            Save &amp; Select Customer
          </button>
        }
      >
        <Field label="Customer Name" required>
          <TextInput value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="e.g. Hassan Jama" />
        </Field>
        <Field label="Phone" required>
          <TextInput value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="+252 63..." />
        </Field>
        <Field label="Credit Limit ($)">
          <TextInput type="number" value={custCredit} onChange={(e) => setCustCredit(e.target.value)} />
        </Field>
      </Sheet>

      <StickyFooter>
        <button
          type="button"
          onClick={handleSave}
          className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-heading text-[14px] font-bold shadow-float press"
        >
          {editing ? 'Save Changes' : `Save & Record Sale · ${money(summary.grandTotal)}`}
        </button>
      </StickyFooter>
    </AppShell>
  );
}

export function InvoicesScreen() {
  return <SalesListScreen />;
}

export function ReturnsScreen() {
  const { state, money, createSaleReturn } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [open, setOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState(scopedState.sales[0]?.number || '');
  const [productId, setProductId] = useState(scopedState.products[0]?.id || '');
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('Damaged packaging');

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Sales Returns"
          subtitle={`${scopedState.saleReturns.length} returns recorded`}
          backTo={-1}
          right={
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold press"
            >
              + Return
            </button>
          }
        />

        {scopedState.saleReturns.length === 0 ? (
          <EmptyState
            icon={<RotateCcw className="w-5 h-5" />}
            title="No sales returns"
            description="Process customer item returns and stock restocks here."
          />
        ) : (
          <div className="space-y-2.5">
            {scopedState.saleReturns.map((r) => (
              <Card key={r.id} className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-bold text-foreground">
                    {r.productName} ({r.qty})
                  </div>
                  <div className="text-[11.5px] text-muted-foreground">
                    {r.invoiceNumber} · {r.reason}
                  </div>
                </div>
                <div className="text-right">
                  <div className="tnum text-[13px] font-extrabold text-destructive">-{money(r.amount)}</div>
                  <div className="text-[10.5px] text-muted-foreground capitalize">{r.refundMethod}</div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Create Sale Return"
        footer={
          <button
            type="button"
            onClick={() => {
              const prod = scopedState.products.find((p) => p.id === productId) || state.products.find((p) => p.id === productId);
              const sale = scopedState.sales.find((s) => s.number === invoiceNumber) || scopedState.sales[0] || state.sales[0];
              if (!sale || !prod) {
                toast.error('Create a product and sale invoice first');
                return;
              }
              const q = Number(qty) || 1;
              createSaleReturn({
                saleId: sale.id,
                invoiceNumber: sale.number,
                branchId: sale.branchId || resolveTargetBranchId(state),
                productId: prod.id,
                productName: prod.name,
                qty: q,
                amount: prod.price * q,
                reason,
                refundMethod: 'cash',
              });
              setOpen(false);
              toast.success('Return processed & stock updated');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold press"
          >
            Process Return
          </button>
        }
      >
        <Field label="Invoice number">
          <Select value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)}>
            {scopedState.sales.map((s) => (
              <option key={s.id} value={s.number}>
                {s.number} · {s.customerName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Product">
          <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
            {scopedState.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Quantity">
          <TextInput type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Reason">
          <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Sheet>
    </AppShell>
  );
}

export function QuotationsScreen() {
  const { state, money } = useAppStore();
  const { quotations, deleteQuotation, updateQuotationStatus } = useSharedBiz();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return quotations.filter((qt) => {
      if (statusFilter !== 'all' && qt.status !== statusFilter) return false;
      if (q && !`${qt.number} ${qt.customer} ${qt.branch} ${qt.salesman || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [quotations, query, statusFilter]);

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-3.5 pb-10">
        <PageHeader
          title="Quotations"
          subtitle={`${quotations.length} customer quotes`}
          backTo="/mobile/app/sales"
          right={
            <button
              type="button"
              onClick={() => navigate('/mobile/app/quotations/new')}
              className="px-3.5 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1 shadow-float press"
            >
              <Plus className="w-3.5 h-3.5" />
              New Quote
            </button>
          }
        />

        <TextInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          leftIcon={<Search className="w-4 h-4" />}
          placeholder="Search quote #, customer or salesman"
        />

        <Chips
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'all', label: 'All' },
            { id: 'draft', label: 'Draft' },
            { id: 'sent', label: 'Sent' },
            { id: 'accepted', label: 'Accepted' },
            { id: 'expired', label: 'Expired' },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-5 h-5" />}
            title="No quotations found"
            description="Create a pro-forma estimate and convert accepted quotes directly into sales invoices."
            actionLabel="New Quotation"
            onAction={() => navigate('/mobile/app/quotations/new')}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((q) => (
              <Card key={q.id} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2" onClick={() => navigate(`/mobile/app/quotations/edit/${q.id}`)}>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13.5px] font-bold text-foreground">{q.number}</span>
                      <span className="rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase bg-muted text-muted-foreground">
                        {q.saleMode === 'wholesale' ? 'Wholesale' : 'Retail'}
                      </span>
                    </div>
                    <div className="text-[12px] text-muted-foreground">
                      {q.customer} · Valid {formatDate(q.validUntil)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tnum font-heading text-[14.5px] font-extrabold text-foreground">{money(q.total)}</div>
                    <div className="mt-0.5"><Pill status={q.status} /></div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/mobile/app/sales/new?fromQuote=${q.id}`)}
                      className="px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary text-[11px] font-bold press"
                    >
                      Convert to Sale
                    </button>
                    {q.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => {
                          updateQuotationStatus(q.id, 'sent');
                          toast.success(`${q.number} marked sent`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-border text-[11px] font-semibold press"
                      >
                        Mark Sent
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/mobile/app/quotations/edit/${q.id}`)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary"
                      aria-label="Edit quotation"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteQuotation(q.id);
                        toast.success(`${q.number} deleted`);
                      }}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive"
                      aria-label="Delete quotation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function QuotationFormScreen() {
  const { id } = useParams();
  const { state, money, workspaceChannel } = useAppStore();
  const { quotations, addQuotation, updateQuotation, activeUser } = useSharedBiz();
  const { scopedState } = scopeStateToBranch(state);
  const navigate = useNavigate();

  const editing = id ? quotations.find((q) => q.id === id) : undefined;
  const defaultValid = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const [saleMode, setSaleMode] = useState<'retail' | 'wholesale'>(() => editing?.saleMode || workspaceChannel);
  const [branchId, setBranchId] = useState<string>(() => resolveTargetBranchId(state, editing?.branchId));
  const [customerId, setCustomerId] = useState<string>(() => editing?.customerId || 'walk-in');
  const [supplierId, setSupplierId] = useState<string>(() => editing?.supplierId || '');
  const [salesman, setSalesman] = useState<string>(() => editing?.salesman || activeUser.name || '');
  const [date, setDate] = useState<string>(() => editing?.date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState<string>(() => editing?.validUntil?.slice(0, 10) || defaultValid);
  const [status, setStatus] = useState<'draft' | 'sent' | 'accepted' | 'expired'>(() => editing?.status || 'draft');
  const [taxRateInput, setTaxRateInput] = useState<string>(() => String(state.business.taxRate || 0));
  const [orderDiscountInput, setOrderDiscountInput] = useState<string>(() => String(editing?.discount || 0));
  const [shippingInput, setShippingInput] = useState<string>(() => String(editing?.shipping || 0));
  const [notes, setNotes] = useState<string>(() => editing?.notes || '');

  interface QRow {
    rowKey: string;
    productId: string;
    unitCategory: string;
    unitShort: string;
    unitFactor: number;
    qty: number;
    purchaseCost: number;
    price: number;
    discount: number;
  }

  const [rows, setRows] = useState<QRow[]>(() => {
    if (editing?.items?.length) {
      return editing.items.map((it, idx) => ({
        rowKey: `q-${idx}-${it.productId}`,
        productId: it.productId,
        unitCategory: it.unitCategory || 'Count',
        unitShort: it.unitShort || 'pc',
        unitFactor: it.unitFactor || 1,
        qty: it.qty || 1,
        purchaseCost: it.purchaseCost ?? 0,
        price: it.price || 0,
        discount: it.discount || 0,
      }));
    }
    const first = scopedState.products[0];
    if (!first) return [];
    const factor = workspaceChannel === 'wholesale' && first.wholesaleUnit ? Math.max(1, Number(first.unitsPerPack) || 1) : 1;
    const baseP = workspaceChannel === 'wholesale' ? resolveWholesaleBasePrice(first, factor) : first.price;
    return [{
      rowKey: `q-0-${first.id}`,
      productId: first.id,
      unitCategory: first.unitCategory || 'Count',
      unitShort: workspaceChannel === 'wholesale' && first.wholesaleUnit ? first.wholesaleUnit : first.unit,
      unitFactor: factor,
      qty: 1,
      purchaseCost: +(first.purchasePrice * factor).toFixed(2),
      price: +(baseP * factor).toFixed(2),
      discount: 0,
    }];
  });

  const summary = useMemo(() => {
    const itemDiscountTotal = rows.reduce((s, r) => s + Math.max(0, r.discount), 0);
    const grossSubtotal = rows.reduce((s, r) => s + r.price * r.qty, 0);
    const subtotal = Math.max(0, grossSubtotal - itemDiscountTotal);
    const orderDisc = Math.max(0, Number(orderDiscountInput) || 0);
    const net = Math.max(0, subtotal - orderDisc);
    const taxRate = Math.max(0, Number(taxRateInput) || 0);
    const tax = +(net * (taxRate / 100)).toFixed(2);
    const shipping = Math.max(0, Number(shippingInput) || 0);
    const total = +(net + tax + shipping).toFixed(2);
    const totalPurchaseCost = rows.reduce((s, r) => s + r.purchaseCost * r.qty, 0);
    return {
      grossSubtotal,
      itemDiscountTotal,
      subtotal,
      orderDisc,
      tax,
      shipping,
      total,
      totalPurchaseCost,
      expectedProfit: +(net - totalPurchaseCost).toFixed(2),
    };
  }, [rows, orderDiscountInput, taxRateInput, shippingInput]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rows.length) {
      toast.error('Add at least one product line');
      return;
    }
    const cust = state.customers.find((c) => c.id === customerId);
    const sup = state.suppliers.find((s) => s.id === supplierId);
    const brName = state.branches.find((b) => b.id === branchId)?.name || 'Main Branch';
    const items: SaleLineItem[] = rows.map((r) => {
      const p = state.products.find((x) => x.id === r.productId);
      const discTotal = Math.max(0, r.discount);
      return {
        productId: r.productId,
        name: p?.name || 'Product',
        sku: p?.sku,
        qty: Math.max(0.01, r.qty),
        saleMode,
        unitCategory: r.unitCategory,
        unitShort: r.unitShort,
        unitFactor: Math.max(0.01, r.unitFactor),
        baseQty: +(Math.max(0.01, r.qty) * Math.max(0.01, r.unitFactor)).toFixed(4),
        price: r.price,
        purchaseCost: r.purchaseCost,
        retailCost: r.price,
        unitCost: r.price,
        discount: discTotal,
        total: +Math.max(0, r.price * r.qty - discTotal).toFixed(2),
      };
    });
    const nextNum = editing?.number || `QT-${quotations.reduce((m, q) => Math.max(m, parseInt(q.number.replace(/\D/g, ''), 10) || 401), 401) + 1}`;
    const payload = {
      number: nextNum,
      customer: cust?.name || 'Walk-in Customer',
      customerId: cust?.id || 'walk-in',
      customerPhone: cust?.phone || '',
      supplierId: sup?.id || undefined,
      supplierName: sup?.name || undefined,
      salesman: salesman.trim() || activeUser.name,
      saleMode,
      date,
      validUntil,
      items,
      grossSubtotal: +summary.grossSubtotal.toFixed(2),
      itemDiscountTotal: +summary.itemDiscountTotal.toFixed(2),
      subtotal: +summary.subtotal.toFixed(2),
      discount: +summary.orderDisc.toFixed(2),
      tax: summary.tax,
      shipping: summary.shipping,
      total: summary.total,
      totalPurchaseCost: +summary.totalPurchaseCost.toFixed(2),
      expectedProfit: summary.expectedProfit,
      status,
      branch: brName,
      branchId,
      notes: notes.trim(),
    };
    if (editing) {
      updateQuotation(editing.id, payload);
      toast.success(`${editing.number} updated`);
    } else {
      addQuotation(payload);
      toast.success(`${nextNum} created`);
    }
    navigate('/mobile/app/quotations');
  };

  return (
    <AppShell hideBottomNav>
      <form onSubmit={handleSave} className="px-4 pt-3 pb-28 space-y-4">
        <PageHeader
          title={editing ? `Edit ${editing.number}` : 'New Quotation'}
          subtitle="Open fields synced with Business Portal"
          backTo="/mobile/app/quotations"
        />

        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(['retail', 'wholesale'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSaleMode(m)}
                className={`py-2.5 rounded-xl border text-[12px] font-bold uppercase ${
                  saleMode === m ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground'
                }`}
              >
                {m} Quote
              </button>
            ))}
          </div>

          <Field label="Customer">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="walk-in">Walk-in Customer</option>
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Branch">
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'sent' | 'accepted' | 'expired')}>
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="accepted">Accepted</option>
                <option value="expired">Expired</option>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Quote Date"><TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Valid Until"><TextInput type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Salesman"><TextInput value={salesman} onChange={(e) => setSalesman(e.target.value)} /></Field>
            <Field label="Supplier (Optional)">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">None</option>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-[13px] font-bold">Line Items</div>
            <button
              type="button"
              onClick={() => {
                const p = state.products[0];
                if (!p) return;
                const factor = saleMode === 'wholesale' && p.wholesaleUnit ? Math.max(1, Number(p.unitsPerPack) || 1) : 1;
                const baseP = saleMode === 'wholesale' ? resolveWholesaleBasePrice(p, factor) : p.price;
                setRows((prev) => [
                  ...prev,
                  {
                    rowKey: `q-${Date.now()}-${prev.length}`,
                    productId: p.id,
                    unitCategory: p.unitCategory || 'Count',
                    unitShort: saleMode === 'wholesale' && p.wholesaleUnit ? p.wholesaleUnit : p.unit,
                    unitFactor: factor,
                    qty: 1,
                    purchaseCost: +(p.purchasePrice * factor).toFixed(2),
                    price: +(baseP * factor).toFixed(2),
                    discount: 0,
                  },
                ]);
              }}
              className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[11.5px] font-bold press"
            >
              + Add Line
            </button>
          </div>

          <div className="space-y-2.5">
            {rows.map((r) => (
              <div key={r.rowKey} className="rounded-xl border border-border p-3 space-y-2.5 bg-muted/20">
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <Select
                      value={r.productId}
                      onChange={(e) => {
                        const p = state.products.find((x) => x.id === e.target.value);
                        if (!p) return;
                        const factor = saleMode === 'wholesale' && p.wholesaleUnit ? Math.max(1, Number(p.unitsPerPack) || 1) : 1;
                        const baseP = saleMode === 'wholesale' ? resolveWholesaleBasePrice(p, factor) : p.price;
                        setRows((prev) =>
                          prev.map((row) =>
                            row.rowKey === r.rowKey
                              ? {
                                  ...row,
                                  productId: p.id,
                                  unitCategory: p.unitCategory || 'Count',
                                  unitShort: saleMode === 'wholesale' && p.wholesaleUnit ? p.wholesaleUnit : p.unit,
                                  unitFactor: factor,
                                  purchaseCost: +(p.purchasePrice * factor).toFixed(2),
                                  price: +(baseP * factor).toFixed(2),
                                }
                              : row
                          )
                        );
                      }}
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </Select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((x) => x.rowKey !== r.rowKey))}
                    className="p-2 rounded-lg text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Field label="Unit"><TextInput value={r.unitShort} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, unitShort: e.target.value } : x)))} /></Field>
                  <Field label="Factor"><TextInput type="number" step="0.01" value={r.unitFactor} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, unitFactor: Number(e.target.value) || 1 } : x)))} /></Field>
                  <Field label="Qty"><TextInput type="number" step="0.01" value={r.qty} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, qty: Number(e.target.value) || 0 } : x)))} /></Field>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Field label="Cost ($)"><TextInput type="number" step="0.01" value={r.purchaseCost} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, purchaseCost: Number(e.target.value) || 0 } : x)))} /></Field>
                  <Field label="Price ($)"><TextInput type="number" step="0.01" value={r.price} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, price: Number(e.target.value) || 0 } : x)))} /></Field>
                  <Field label="Disc ($)"><TextInput type="number" step="0.01" value={r.discount} onChange={(e) => setRows((prev) => prev.map((x) => (x.rowKey === r.rowKey ? { ...x, discount: Number(e.target.value) || 0 } : x)))} /></Field>
                </div>

                <div className="flex justify-between text-[11.5px] font-bold pt-1 border-t border-border/50">
                  <span className="text-muted-foreground">Line Total</span>
                  <span className="tnum text-primary">{money(Math.max(0, r.price * r.qty - r.discount))}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Field label="Order Disc ($)"><TextInput type="number" step="0.01" value={orderDiscountInput} onChange={(e) => setOrderDiscountInput(e.target.value)} /></Field>
            <Field label="Tax (%)"><TextInput type="number" step="0.01" value={taxRateInput} onChange={(e) => setTaxRateInput(e.target.value)} /></Field>
            <Field label="Shipping ($)"><TextInput type="number" step="0.01" value={shippingInput} onChange={(e) => setShippingInput(e.target.value)} /></Field>
          </div>
          <Field label="Notes"><TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="pt-2 border-t border-border space-y-1 text-[12.5px]">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="tnum font-semibold">{money(summary.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span className="tnum font-semibold">{money(summary.tax)}</span></div>
            <div className="flex justify-between text-[15px] font-extrabold text-primary pt-1"><span>Grand Total</span><span className="tnum">{money(summary.total)}</span></div>
          </div>
        </Card>

        <StickyFooter>
          <button type="submit" className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground text-[14px] font-bold shadow-float press">
            {editing ? 'Update Quotation' : 'Save Quotation'}
          </button>
        </StickyFooter>
      </form>
    </AppShell>
  );
}
