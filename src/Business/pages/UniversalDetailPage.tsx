import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowLeftRight, CheckCircle2, Copy, CreditCard, DollarSign, Download,
  Edit3, FileText, Mail, MessageCircle, MessageSquare, Printer, RotateCcw, Share2, ShieldCheck,
  Trash2, XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  UnifiedDetailView, UnifiedQuickAction, UnifiedTableColumn, UnifiedTimelineEvent, UnifiedTotalRow,
} from '@/src/Business/components/ui/UnifiedDetailView';
import { BizButton, BizInput, BizSelect, EmptyState, ModalDialog, StatusBadge } from '@/src/Business/components/ui/Primitives';
import { useBusiness } from '@/src/Business/lib/businessContext';
import {
  bizDate, bizDateTime, exportCsv, exportInvoicePdf, exportTablePdf, getAgeingBucket,
} from '@/src/Business/lib/format';
import { resolveDocumentTemplate } from '@/src/lib/documentTemplate';
import { scopeStateToBranch } from '@/src/lib/branchFilter';
import { PaymentMethod } from '@/src/types/store';

export function UniversalDetailPage() {
  const { entityType = '', id = '' } = useParams<{ entityType: string; id: string }>();
  const navigate = useNavigate();
  const biz = useBusiness();
  const { app, fm, activeOrg } = biz;
  const s = app.state;
  const { scopedState } = useMemo(() => scopeStateToBranch(s), [s]);

  // Interactive modal states
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payAccountId, setPayAccountId] = useState(s.accounts[0]?.id || 'acc-cash');
  const [payNote, setPayNote] = useState('');

  const [closeRegOpen, setCloseRegOpen] = useState(false);
  const [countedCash, setCountedCash] = useState('');

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferToId, setTransferToId] = useState('');
  const [transferAmt, setTransferAmt] = useState('');
  const [transferNote, setTransferNote] = useState('Internal wallet transfer');

  const branchName = (bid?: string) => s.branches.find((b) => b.id === bid)?.name || 'Main Branch';
  const accountName = (aid?: string) => s.accounts.find((a) => a.id === aid)?.name || aid || 'Main Cash';

  const handlePrint = () => {
    window.print();
    toast.success('Print dialog opened');
  };

  const toCsvRecords = (cols: string[], rows: (string | number)[][]): Record<string, string | number>[] =>
    rows.map((row) => Object.fromEntries(cols.map((c, idx) => [c, row[idx] ?? ''])) as Record<string, string | number>);

  const handleDownloadPdf = async (opts: {
    title: string;
    subtitle: string;
    columns: string[];
    rows: (string | number)[][];
    alignments?: ('left' | 'right' | 'center')[];
    kpis?: { label: string; value: string; hint?: string }[];
    totalsRow?: (string | number)[];
    filename: string;
    share?: boolean;
  }) => {
    await exportTablePdf({
      title: opts.title,
      subtitle: opts.subtitle,
      businessName: activeOrg.name,
      businessCity: activeOrg.city || s.business.city,
      businessPhone: s.business.phone,
      generatedBy: biz.activeUser.name,
      columns: opts.columns,
      rows: opts.rows,
      alignments: opts.alignments,
      kpis: opts.kpis,
      totalsRow: opts.totalsRow,
      filename: opts.filename,
      share: opts.share,
    });
    toast.success(opts.share ? `${opts.title} ready to share` : `${opts.filename} downloaded`);
  };

  // 1. POS RECEIPT VIEW
  if (entityType === 'pos-receipt') {
    const sale = s.sales.find((x) => x.id === id);
    if (!sale) {
      return (
        <EmptyState
          title="POS receipt not found"
          description="This POS receipt could not be found."
          action={<BizButton onClick={() => navigate('/business/pos/terminal')}><ArrowLeft className="h-4 w-4" /> Back to POS</BizButton>}
        />
      );
    }
    const cust = s.customers.find((c) => c.id === sale.customerId);
    const receiptCode = sale.number.replace(/^INV/i, 'POS');
    const due = Math.max(0, +(sale.total - sale.paid).toFixed(2));
    const methodSummary =
      sale.payments.length > 0
        ? Array.from(new Set(sale.payments.map((p) => p.method.toUpperCase()))).join(' & ')
        : 'CREDIT';

    const timeline: UnifiedTimelineEvent[] = [
      ...sale.payments.map((p, idx) => ({
        id: `pay-${idx}`,
        timestamp: bizDateTime(p.date || sale.date),
        title: `Paid ${fm(p.amount)} via ${p.method.toUpperCase()}`,
        subtitle: `Wallet: ${accountName(p.accountId)}`,
        status: 'completed',
        dotTone: 'success' as const,
      })),
      {
        id: 'pos-issued',
        timestamp: bizDateTime(sale.date),
        title: `POS Receipt ${receiptCode} Issued`,
        subtitle: `Cashier: ${sale.employee || biz.activeUser.name} · ${branchName(sale.branchId)}`,
        status: sale.status,
        dotTone: 'primary',
      },
    ];

    const exportReceiptPdf = async (share = false) => {
      await exportInvoicePdf({
        businessName: activeOrg.name,
        businessLogo: s.business.logo,
        businessCity: activeOrg.city,
        businessCountry: s.business.country,
        businessPhone: s.business.phone,
        businessEmail: s.business.email,
        businessAddress: s.business.address,
        businessRegNo: s.business.regNo,
        branchName: branchName(sale.branchId),
        receiptFooter: s.business.receiptFooter,
        template: resolveDocumentTemplate(s.business),
        sale: { ...sale, number: receiptCode },
        formatMoney: fm,
        formatDate: bizDate,
        filename: `${receiptCode}.pdf`,
        share,
      });
      toast.success(`${receiptCode}.pdf ${share ? 'shared' : 'downloaded'}`);
    };

    const quickActions: UnifiedQuickAction[] = [
      {
        key: 'email',
        label: 'Email Customer Receipt',
        icon: <Mail className="h-4 w-4" />,
        onClick: () => toast.success(`Receipt ${receiptCode} sent to ${cust?.email || sale.customerName}`),
      },
      {
        key: 'sms',
        label: 'Send SMS Receipt',
        icon: <MessageSquare className="h-4 w-4" />,
        onClick: () => toast.success(`SMS receipt queued for ${cust?.phone || sale.customerPhone || sale.customerName}`),
      },
      {
        key: 'csv',
        label: 'Download CSV',
        icon: <Download className="h-4 w-4" />,
        onClick: () => {
          exportCsv(
            `${receiptCode}.csv`,
            sale.items.map((it) => ({
              'Item Name': it.name,
              Quantity: it.qty,
              'Unit Price': it.price,
              Discount: it.discount || 0,
              Total: it.total,
            }))
          );
          toast.success(`${receiptCode}.csv downloaded`);
        },
      },
      {
        key: 'inv',
        label: 'Open Full Invoice View',
        icon: <FileText className="h-4 w-4" />,
        onClick: () => navigate(`/business/sales/detail/${sale.id}`),
      },
      {
        key: 'void',
        label: 'Void POS Receipt',
        icon: <XCircle className="h-4 w-4" />,
        tone: 'danger',
        disabled: sale.status === 'cancelled',
        onClick: () => {
          app.cancelSale(sale.id);
          toast.success(`${receiptCode} voided`);
        },
      },
    ];

    return (
      <UnifiedDetailView
        backLabel="POS Terminal"
        backTo="/business/pos/terminal"
        title={`POS Receipt ${receiptCode}`}
        status={sale.status}
        statusLabel={sale.status === 'paid' ? 'PAID' : undefined}
        topSecondaryActions={
          <>
            <BizButton variant="outline" onClick={() => exportReceiptPdf(false)}>
              <Printer className="h-4 w-4" /> Print PDF
            </BizButton>
            <BizButton variant="outline" onClick={() => exportReceiptPdf(true)}>
              <Share2 className="h-4 w-4" /> Share Receipt
            </BizButton>
          </>
        }
        topPrimaryAction={{
          label: 'New POS Sale',
          icon: <CreditCard className="h-4 w-4" />,
          onClick: () => navigate('/business/pos/terminal'),
        }}
        documentLabel="POS RECEIPT"
        documentNumber={receiptCode}
        branchSubtitle={`${branchName(sale.branchId)} · Register Checkout`}
        documentMetaLines={[
          { label: 'Date', value: bizDateTime(sale.date) },
          { label: 'Cashier', value: sale.employee || biz.activeUser.name },
          { label: 'Invoice Ref', value: sale.number },
        ]}
        documentSecondaryMeta={`Payment Method: ${methodSummary}`}
        partyTitle="CUSTOMER DETAILS"
        partyName={sale.customerName}
        partyLines={[cust?.phone || sale.customerPhone || 'Walk-in buyer', cust?.address || activeOrg.city]}
        tableColumns={[
          { key: 'name', label: 'Item Name', render: (it) => <span className="font-medium">{it.name}</span> },
          { key: 'qty', label: 'Quantity', align: 'right', render: (it) => `${it.qty} ${it.unitShort || 'pc'}` },
          { key: 'price', label: 'Unit Price', align: 'right', render: (it) => fm(it.price) },
          { key: 'disc', label: 'Discount', align: 'right', render: (it) => fm(it.discount || 0) },
          { key: 'total', label: 'Total', align: 'right', render: (it) => <span className="font-semibold">{fm(it.total)}</span> },
        ]}
        tableRows={sale.items}
        totals={[
          { label: 'Subtotal', value: fm(sale.subtotal) },
          ...(sale.discount > 0 ? [{ label: 'Discount', value: `-${fm(sale.discount)}` }] : []),
          ...(sale.tax > 0 ? [{ label: 'Tax', value: fm(sale.tax) }] : []),
          { label: 'Total Amount', value: fm(sale.total), bold: true },
          { label: 'Amount Paid', value: fm(sale.paid), tone: 'success' },
          { label: 'Balance Due', value: fm(due), bold: true, topDivider: true, tone: due > 0 ? 'warning' : 'default' },
        ]}
        timelineTitle="Payment Timeline"
        timeline={timeline}
        quickActions={quickActions}
      />
    );
  }

  // 2. CASH REGISTER SHIFT SESSION VIEW
  if (entityType === 'cash-session') {
    const cs = biz.cashSessions.find((x) => x.id === id);
    if (!cs) {
      return (
        <EmptyState
          title="Shift session not found"
          description="No register session found with this ID."
          action={<BizButton onClick={() => navigate('/business/pos/sessions')}><ArrowLeft className="h-4 w-4" /> Back to Sessions</BizButton>}
        />
      );
    }
    const variance = +(cs.countedCash - cs.expectedCash).toFixed(2);
    const shiftColumns: UnifiedTableColumn<{ metric: string; detail: string; amount: string }>[] = [
      { key: 'm', label: 'Shift Summary Item', render: (r) => <span className="font-semibold">{r.metric}</span> },
      { key: 'd', label: 'Description', render: (r) => <span className="text-muted-foreground">{r.detail}</span> },
      { key: 'a', label: 'Amount', align: 'right', render: (r) => <span className="font-bold">{r.amount}</span> },
    ];
    const shiftRows = [
      { metric: 'Opening Cash Float', detail: `Opened at ${cs.openedAt}`, amount: fm(cs.openingFloat) },
      { metric: 'Recorded Cash Sales', detail: `Cashier: ${cs.cashier}`, amount: fm(cs.cashSales) },
      { metric: 'Expected Drawer Cash', detail: 'Opening Float + Cash Sales', amount: fm(cs.expectedCash) },
      { metric: 'Counted Physical Cash', detail: cs.closedAt !== '—' ? `Closed at ${cs.closedAt}` : 'Shift still active', amount: fm(cs.countedCash) },
      { metric: 'Cash Variance', detail: variance === 0 ? 'Balanced drawer' : variance > 0 ? 'Cash overage' : 'Cash shortage', amount: fm(variance) },
    ];

    return (
      <>
        <UnifiedDetailView
          backLabel="POS Sessions"
          backTo="/business/pos/sessions"
          title={`Shift Summary · ${cs.code}`}
          status={cs.status === 'open' ? 'active' : 'closed'}
          statusLabel={cs.status === 'open' ? 'OPEN SHIFT' : 'CLOSED'}
          topSecondaryActions={
            <>
              <BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Shift</BizButton>
              <BizButton
                variant="outline"
                onClick={() =>
                  handleDownloadPdf({
                    title: `Shift Closing Summary - ${cs.code}`,
                    subtitle: `${cs.branch} · Cashier: ${cs.cashier}`,
                    columns: ['Summary Item', 'Description', 'Amount'],
                    rows: shiftRows.map((r) => [r.metric, r.detail, r.amount]),
                    alignments: ['left', 'left', 'right'],
                    filename: `${cs.code}-shift.pdf`,
                  })
                }
              >
                <Download className="h-4 w-4" /> Export PDF
              </BizButton>
            </>
          }
          topPrimaryAction={
            cs.status === 'open'
              ? {
                  label: 'Close Register',
                  icon: <CheckCircle2 className="h-4 w-4" />,
                  onClick: () => {
                    setCountedCash(String(cs.expectedCash));
                    setCloseRegOpen(true);
                  },
                }
              : {
                  label: 'Open POS Terminal',
                  icon: <CreditCard className="h-4 w-4" />,
                  onClick: () => navigate('/business/pos/terminal'),
                }
          }
          documentLabel="SHIFT CLOSING SUMMARY"
          documentNumber={cs.code}
          branchSubtitle={`${cs.branch} · POS Register`}
          documentMetaLines={[
            { label: 'Opened At', value: cs.openedAt },
            { label: 'Closed At', value: cs.closedAt },
            { label: 'Cashier', value: cs.cashier },
          ]}
          partyTitle="BRANCH & CASHIER"
          partyName={cs.branch}
          partyLines={[`Assigned Cashier: ${cs.cashier}`, `Shift Status: ${cs.status.toUpperCase()}`]}
          tableColumns={shiftColumns}
          tableRows={shiftRows}
          totals={[
            { label: 'Opening Float', value: fm(cs.openingFloat) },
            { label: 'Cash Sales', value: fm(cs.cashSales), tone: 'success' },
            { label: 'Expected Drawer', value: fm(cs.expectedCash), bold: true },
            { label: 'Counted Cash', value: fm(cs.countedCash), bold: true },
            {
              label: 'Drawer Variance',
              value: fm(variance),
              bold: true,
              topDivider: true,
              tone: variance === 0 ? 'success' : variance > 0 ? 'primary' : 'danger',
            },
          ]}
          timelineTitle="Shift Timeline"
          timeline={[
            ...(cs.closedAt !== '—'
              ? [{
                  id: 'closed',
                  timestamp: cs.closedAt,
                  title: `Register closed with ${fm(cs.countedCash)} counted`,
                  subtitle: `Variance: ${fm(variance)}`,
                  status: 'closed',
                  dotTone: 'success' as const,
                }]
              : []),
            {
              id: 'opened',
              timestamp: cs.openedAt,
              title: `Register opened with ${fm(cs.openingFloat)} float`,
              subtitle: `By ${cs.cashier} at ${cs.branch}`,
              status: cs.status === 'open' ? 'active' : 'completed',
              dotTone: 'primary',
            },
          ]}
          quickActions={[
            {
              key: 'close',
              label: cs.status === 'open' ? 'Count & Close Register' : 'Shift Already Closed',
              icon: <CheckCircle2 className="h-4 w-4" />,
              disabled: cs.status !== 'open',
              onClick: () => {
                setCountedCash(String(cs.expectedCash));
                setCloseRegOpen(true);
              },
            },
            {
              key: 'csv',
              label: 'Download CSV',
              icon: <Download className="h-4 w-4" />,
              onClick: () => {
                exportCsv(
                  `${cs.code}.csv`,
                  shiftRows.map((r) => ({ Metric: r.metric, Detail: r.detail, Amount: r.amount }))
                );
                toast.success('Shift CSV downloaded');
              },
            },
            {
              key: 'del',
              label: 'Delete Shift Record',
              icon: <Trash2 className="h-4 w-4" />,
              tone: 'danger',
              onClick: () => {
                biz.deleteCashSession(cs.id);
                toast.success('Shift deleted');
                navigate('/business/pos/sessions');
              },
            },
          ]}
        />

        <ModalDialog open={closeRegOpen} onClose={() => setCloseRegOpen(false)} title={`Close Shift · ${cs.code}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              biz.closeCashRegister(cs.id, Number(countedCash) || 0);
              setCloseRegOpen(false);
              toast.success(`Register ${cs.code} closed`);
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-muted/40 p-3 text-xs flex justify-between">
              <span>Expected Drawer Cash</span>
              <strong className="tabular-nums">{fm(cs.expectedCash)}</strong>
            </div>
            <BizInput
              label="Counted Physical Cash ($)"
              type="number"
              step="any"
              required
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <BizButton variant="outline" onClick={() => setCloseRegOpen(false)}>Cancel</BizButton>
              <BizButton type="submit">Close Register</BizButton>
            </div>
          </form>
        </ModalDialog>
      </>
    );
  }

  // 3. SALE RETURN VIEW
  if (entityType === 'sale-return') {
    const ret = s.saleReturns.find((x) => x.id === id);
    if (!ret) {
      return (
        <EmptyState
          title="Return not found"
          description="This sales return record does not exist."
          action={<BizButton onClick={() => navigate('/business/sales/returns')}><ArrowLeft className="h-4 w-4" /> Back to Returns</BizButton>}
        />
      );
    }
    const linkedSale = s.sales.find((x) => x.id === ret.saleId || x.number === ret.invoiceNumber);
    return (
      <UnifiedDetailView
        backLabel="Sale Returns"
        backTo="/business/sales/returns"
        title={`Sale Return · ${ret.invoiceNumber}`}
        status="completed"
        statusLabel="REFUNDED"
        topSecondaryActions={
          <BizButton
            variant="outline"
            onClick={() =>
              handleDownloadPdf({
                title: `Sale Return Note - ${ret.invoiceNumber}`,
                subtitle: `Reason: ${ret.reason || 'Customer Return'}`,
                columns: ['Product', 'Qty Returned', 'Refund Method', 'Amount'],
                rows: [[ret.productName, ret.qty, ret.refundMethod.toUpperCase(), fm(ret.amount)]],
                alignments: ['left', 'right', 'left', 'right'],
                filename: `return-${ret.invoiceNumber}.pdf`,
              })
            }
          >
            <Printer className="h-4 w-4" /> Print PDF
          </BizButton>
        }
        topPrimaryAction={
          linkedSale
            ? { label: 'View Original Invoice', icon: <FileText className="h-4 w-4" />, onClick: () => navigate(`/business/sales/detail/${linkedSale.id}`) }
            : undefined
        }
        documentLabel="CREDIT & RETURN NOTE"
        documentNumber={`RET-${ret.id.slice(-4).toUpperCase()}`}
        documentMetaLines={[
          { label: 'Return Date', value: bizDate(ret.date) },
          { label: 'Original Invoice', value: ret.invoiceNumber },
          { label: 'Refund Channel', value: ret.refundMethod.toUpperCase() },
        ]}
        partyTitle="RETURN DETAILS"
        partyName={linkedSale?.customerName || 'Customer Return'}
        partyLines={[`Reason: ${ret.reason || 'Returned to store'}`, `Branch: ${branchName(ret.branchId)}`]}
        tableColumns={[
          { key: 'prod', label: 'Returned Product', render: (r) => <span className="font-semibold">{r.productName}</span> },
          { key: 'qty', label: 'Quantity', align: 'right', render: (r) => r.qty },
          { key: 'method', label: 'Refund Method', render: (r) => r.refundMethod.toUpperCase() },
          { key: 'amt', label: 'Refund Total', align: 'right', render: (r) => <span className="font-bold">{fm(r.amount)}</span> },
        ]}
        tableRows={[ret]}
        totals={[
          { label: 'Total Credited / Refunded', value: fm(ret.amount), bold: true, tone: 'danger', topDivider: true },
        ]}
        timeline={[
          {
            id: 'ret-1',
            timestamp: bizDate(ret.date),
            title: `Restocked ${ret.qty} unit(s) of ${ret.productName}`,
            subtitle: `Refunded ${fm(ret.amount)} via ${ret.refundMethod.toUpperCase()}`,
            status: 'completed',
            dotTone: 'success',
          },
        ]}
        quickActions={[
          ...(linkedSale
            ? [{ key: 'inv', label: 'Open Original Invoice', icon: <FileText className="h-4 w-4" />, onClick: () => navigate(`/business/sales/detail/${linkedSale.id}`) }]
            : []),
          {
            key: 'csv',
            label: 'Download CSV',
            icon: <Download className="h-4 w-4" />,
            onClick: () => {
              exportCsv(`return-${ret.invoiceNumber}.csv`, [
                {
                  Invoice: ret.invoiceNumber,
                  Product: ret.productName,
                  Qty: ret.qty,
                  'Refund Method': ret.refundMethod,
                  Amount: ret.amount,
                  Date: ret.date,
                },
              ]);
              toast.success('Return CSV downloaded');
            },
          },
          {
            key: 'del',
            label: 'Delete Return Record',
            icon: <Trash2 className="h-4 w-4" />,
            tone: 'danger',
            onClick: () => {
              app.deleteSaleReturn(ret.id);
              toast.success('Return deleted');
              navigate('/business/sales/returns');
            },
          },
        ]}
      />
    );
  }

  // 4. DEBT / RECEIVABLE / PAYABLE STATEMENT VIEW
  if (entityType === 'debt') {
    const debt = s.debts.find((x) => x.id === id);
    if (!debt) {
      return (
        <EmptyState
          title="Debt account not found"
          description="The selected receivable or payable statement could not be found."
          action={<BizButton onClick={() => navigate('/business/debts/overview')}><ArrowLeft className="h-4 w-4" /> Back to Debts</BizButton>}
        />
      );
    }
    const remaining = Math.max(0, +(debt.original - debt.paid).toFixed(2));
    const bucket = getAgeingBucket(debt.dueDate);
    const status = remaining <= 0.01 ? 'paid' : bucket !== 'Current' ? 'overdue' : debt.paid > 0 ? 'partial' : 'unpaid';
    const installments = debt.payments || [];
    const linkedPartyPhone =
      s.customers.find((c) => c.id === debt.partyId || c.name.toLowerCase() === debt.partyName.toLowerCase())?.phone ||
      s.suppliers.find((x) => x.id === debt.partyId || x.name.toLowerCase() === debt.partyName.toLowerCase())?.phone ||
      '';
    const debtWaLogs: UnifiedTimelineEvent[] = biz.whatsAppLogs
      .filter((l) => l.entityType === 'debt' && l.entityId === debt.id)
      .map((l) => ({
        id: l.id,
        timestamp: bizDateTime(l.timestamp),
        title: 'Sent via WhatsApp',
        subtitle: `To ${l.phone} (${l.language.toUpperCase()}) · By ${l.sentBy}`,
        status: 'sent',
        statusLabel: 'WhatsApp',
        dotTone: 'success' as const,
      }));
    const triggerDebtWhatsApp = () =>
      biz.openWhatsAppModal({
        entityType: 'debt',
        entityId: debt.id,
        recordCode: debt.reference || debt.id.toUpperCase(),
        customerName: debt.partyName,
        customerPhone: linkedPartyPhone,
        amount: remaining,
        statusLabel: status.toUpperCase(),
        dueDateLabel: bizDate(debt.dueDate),
      });

    return (
      <>
        <UnifiedDetailView
          backLabel="Debts & Receivables"
          backTo="/business/debts/overview"
          title={`${debt.type === 'receivable' ? 'Receivable' : 'Payable'} · ${debt.partyName}`}
          status={status}
          topSecondaryActions={
            <>
              <BizButton
                type="button"
                onClick={triggerDebtWhatsApp}
                className="bg-[#25D366] hover:bg-[#1ebe5d] text-white border-transparent shadow-xs"
              >
                <MessageCircle className="h-4 w-4" />
                Send via WhatsApp
              </BizButton>
              <BizButton
                variant="outline"
                onClick={() =>
                  handleDownloadPdf({
                    title: `${debt.type === 'receivable' ? 'Customer Receivable' : 'Supplier Payable'} Statement`,
                    subtitle: `${debt.partyName} · Ref: ${debt.reference}`,
                    columns: ['Date', 'Method', 'Wallet', 'Note', 'Amount'],
                    rows: installments.length
                      ? installments.map((p) => [bizDate(p.date), p.method.toUpperCase(), accountName(p.accountId), p.note || '-', fm(p.amount)])
                      : [[bizDate(debt.dueDate), '-', '-', 'Opening Balance', fm(debt.original)]],
                    alignments: ['left', 'left', 'left', 'left', 'right'],
                    kpis: [
                      { label: 'Original Amount', value: fm(debt.original) },
                      { label: 'Settled', value: fm(debt.paid) },
                      { label: 'Balance Due', value: fm(remaining) },
                    ],
                    filename: `debt-${debt.reference || debt.id}.pdf`,
                  })
                }
              >
                <Printer className="h-4 w-4" /> Print PDF
              </BizButton>
              <BizButton
                variant="outline"
                onClick={() => {
                  exportCsv(
                    `statement-${debt.partyName}.csv`,
                    installments.map((p) => ({
                      Date: p.date,
                      Method: p.method,
                      Account: accountName(p.accountId),
                      Amount: p.amount,
                      Note: p.note || '',
                    }))
                  );
                  toast.success('Statement CSV downloaded');
                }}
              >
                <Download className="h-4 w-4" /> Export CSV
              </BizButton>
            </>
          }
          topPrimaryAction={
            remaining > 0.01
              ? {
                  label: debt.type === 'receivable' ? 'Collect Payment' : 'Pay Supplier',
                  icon: <DollarSign className="h-4 w-4" />,
                  onClick: () => {
                    setPayAmt(String(remaining));
                    setPayNote('Installment settlement');
                    setPayModalOpen(true);
                  },
                }
              : undefined
          }
          documentLabel={`${debt.type === 'receivable' ? 'RECEIVABLE' : 'PAYABLE'} STATEMENT`}
          documentNumber={debt.reference || debt.id.toUpperCase()}
          documentMetaLines={[
            { label: 'Due Date', value: bizDate(debt.dueDate) },
            { label: 'Ageing Bucket', value: bucket },
            { label: 'Branch', value: branchName(debt.branchId) },
          ]}
          partyTitle={debt.type === 'receivable' ? 'DEBTOR DETAILS' : 'CREDITOR DETAILS'}
          partyName={debt.partyName}
          partyLines={[debt.notes || 'Credit ledger balance', `Reference: ${debt.reference}`]}
          tableTitle="Installment & Settlement History"
          tableColumns={[
            { key: 'date', label: 'Date', render: (p) => bizDate(p.date) },
            { key: 'method', label: 'Method', render: (p) => <span className="uppercase font-semibold">{p.method}</span> },
            { key: 'acc', label: 'Account / Wallet', render: (p) => accountName(p.accountId) },
            { key: 'note', label: 'Note', render: (p) => p.note || 'Installment payment' },
            { key: 'amt', label: 'Amount', align: 'right', render: (p) => <span className="font-bold text-emerald-600 dark:text-emerald-400">{fm(p.amount)}</span> },
          ]}
          tableRows={installments}
          emptyTableText="No installments recorded yet. Use Collect Payment / Pay Supplier to settle."
          totals={[
            { label: 'Original Balance', value: fm(debt.original) },
            { label: 'Amount Paid', value: fm(debt.paid), tone: 'success' },
            { label: 'Remaining Balance', value: fm(remaining), bold: true, topDivider: true, tone: remaining > 0 ? 'warning' : 'success' },
          ]}
          timelineTitle="Settlement Timeline"
          timeline={[
            ...debtWaLogs,
            ...installments
              .slice()
              .reverse()
              .map((p) => ({
                id: p.id,
                timestamp: bizDateTime(p.date),
                title: `Settled ${fm(p.amount)} via ${p.method.toUpperCase()}`,
                subtitle: p.note || accountName(p.accountId),
                status: 'completed',
                dotTone: 'success' as const,
              })),
            {
              id: 'debt-open',
              timestamp: bizDate(debt.dueDate),
              title: `${debt.type === 'receivable' ? 'Receivable' : 'Payable'} Created (${fm(debt.original)})`,
              subtitle: `Ref: ${debt.reference}`,
              status,
              dotTone: 'primary',
            },
          ]}
          quickActions={[
            {
              key: 'whatsapp',
              label: 'Send via WhatsApp',
              icon: <MessageCircle className="h-4 w-4" />,
              tone: 'whatsapp',
              onClick: triggerDebtWhatsApp,
            },
            {
              key: 'pay',
              label: remaining > 0.01 ? 'Record Installment' : 'Balance Fully Settled',
              icon: <DollarSign className="h-4 w-4" />,
              disabled: remaining <= 0.01,
              onClick: () => {
                setPayAmt(String(remaining));
                setPayModalOpen(true);
              },
            },
            {
              key: 'sms',
              label: 'Send Payment Reminder',
              icon: <MessageSquare className="h-4 w-4" />,
              onClick: () => toast.success(`Payment reminder sent to ${debt.partyName}`),
            },
            {
              key: 'party',
              label: `Open ${debt.type === 'receivable' ? 'Customer' : 'Supplier'} Profile`,
              icon: <FileText className="h-4 w-4" />,
              onClick: () =>
                navigate(
                  debt.type === 'receivable'
                    ? `/business/customers/detail/${debt.partyId}`
                    : `/business/suppliers/detail/${debt.partyId}`
                ),
            },
            {
              key: 'del',
              label: 'Delete Ledger Entry',
              icon: <Trash2 className="h-4 w-4" />,
              tone: 'danger',
              onClick: () => {
                app.deleteDebt(debt.id);
                toast.success('Debt deleted');
                navigate('/business/debts/overview');
              },
            },
          ]}
        />

        <ModalDialog open={payModalOpen} onClose={() => setPayModalOpen(false)} title={`Settle Balance · ${debt.partyName}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Math.max(0.01, Number(payAmt) || 0);
              app.recordDebtPayment({
                debtId: debt.id,
                amount: amt,
                accountId: payAccountId,
                method: payMethod,
                date: new Date().toISOString(),
                note: payNote || 'Installment payment',
              });
              setPayModalOpen(false);
              toast.success('Debt payment recorded');
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-muted/40 p-3 text-xs flex justify-between">
              <span>Remaining Balance</span>
              <strong className="tabular-nums">{fm(remaining)}</strong>
            </div>
            <BizInput label="Payment Amount ($)" type="number" step="any" required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <BizSelect label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="zaad">ZAAD</option>
                <option value="edahab">eDahab</option>
                <option value="bank">Bank</option>
              </BizSelect>
              <BizSelect label="Wallet / Account" value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)}>
                {s.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </BizSelect>
            </div>
            <BizInput label="Note" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
            <div className="flex justify-end gap-2">
              <BizButton variant="outline" onClick={() => setPayModalOpen(false)}>Cancel</BizButton>
              <BizButton type="submit">Save Payment</BizButton>
            </div>
          </form>
        </ModalDialog>
      </>
    );
  }

  // 5. FINANCE WALLET / ACCOUNT LEDGER VIEW
  if (entityType === 'account') {
    const acc = s.accounts.find((x) => x.id === id);
    if (!acc) {
      return (
        <EmptyState
          title="Wallet / Account not found"
          description="No treasury account matched this ID."
          action={<BizButton onClick={() => navigate('/business/finance/accounts')}><ArrowLeft className="h-4 w-4" /> Back to Accounts</BizButton>}
        />
      );
    }
    const accTxs = s.transactions.filter((t) => t.accountId === acc.id);
    const inflows = accTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const outflows = accTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);

    return (
      <>
        <UnifiedDetailView
          backLabel="Accounts & Wallets"
          backTo="/business/finance/accounts"
          title={`${acc.name} Ledger`}
          status="active"
          statusLabel={acc.type.toUpperCase()}
          topSecondaryActions={
            <>
              <BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print PDF</BizButton>
              <BizButton
                variant="outline"
                onClick={() => {
                  exportCsv(
                    `${acc.name}-ledger.csv`,
                    accTxs.map((t) => ({
                      Date: t.date,
                      Reference: t.reference,
                      Description: t.description,
                      Type: t.type,
                      Category: t.category,
                      Amount: t.amount,
                    }))
                  );
                  toast.success('Wallet CSV downloaded');
                }}
              >
                <Download className="h-4 w-4" /> Export CSV
              </BizButton>
            </>
          }
          topPrimaryAction={{
            label: 'Transfer Funds',
            icon: <ArrowLeftRight className="h-4 w-4" />,
            onClick: () => {
              setTransferToId(s.accounts.find((x) => x.id !== acc.id)?.id || '');
              setTransferAmt('');
              setTransferOpen(true);
            },
          }}
          documentLabel="WALLET LEDGER"
          documentNumber={acc.type.toUpperCase()}
          documentMetaLines={[
            { label: 'Currency', value: acc.currency },
            { label: 'Branch', value: branchName(acc.branchId) },
            { label: 'Transactions', value: accTxs.length },
          ]}
          partyTitle="ACCOUNT / WALLET DETAILS"
          partyName={acc.name}
          partyLines={[`Channel Type: ${acc.type.toUpperCase()}`, `Current Balance: ${fm(acc.openingBalance)}`]}
          tableTitle="Recent Wallet Movements"
          tableColumns={[
            { key: 'date', label: 'Date', render: (t) => bizDate(t.date) },
            { key: 'ref', label: 'Reference', render: (t) => <span className="font-mono text-xs">{t.reference || '—'}</span> },
            { key: 'desc', label: 'Description', render: (t) => t.description },
            { key: 'type', label: 'Type', render: (t) => <StatusBadge status={t.type} /> },
            {
              key: 'amt',
              label: 'Amount',
              align: 'right',
              render: (t) => (
                <span className={`font-bold ${t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : t.type === 'expense' ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                  {t.type === 'expense' ? '-' : '+'}{fm(t.amount)}
                </span>
              ),
            },
          ]}
          tableRows={accTxs.slice(0, 20)}
          emptyTableText="No transactions recorded on this wallet yet."
          totals={[
            { label: 'Tracked Inflows', value: fm(inflows), tone: 'success' },
            { label: 'Tracked Outflows', value: fm(outflows), tone: 'danger' },
            { label: 'Available Balance', value: fm(acc.openingBalance), bold: true, topDivider: true },
          ]}
          timelineTitle="Wallet Activity Timeline"
          timeline={
            accTxs.slice(0, 5).map((t) => ({
              id: t.id,
              timestamp: bizDateTime(t.date),
              title: `${t.description} (${fm(t.amount)})`,
              subtitle: `${t.type.toUpperCase()} · ${t.category}`,
              status: t.type,
              dotTone: t.type === 'income' ? 'success' : t.type === 'expense' ? 'danger' : 'primary',
            }))
          }
          quickActions={[
            {
              key: 'tr',
              label: 'Transfer to Another Wallet',
              icon: <ArrowLeftRight className="h-4 w-4" />,
              onClick: () => {
                setTransferToId(s.accounts.find((x) => x.id !== acc.id)?.id || '');
                setTransferOpen(true);
              },
            },
            {
              key: 'pdf',
              label: 'Download Ledger PDF',
              icon: <FileText className="h-4 w-4" />,
              onClick: () =>
                handleDownloadPdf({
                  title: `${acc.name} Wallet Ledger`,
                  subtitle: `Current Balance: ${fm(acc.openingBalance)}`,
                  columns: ['Date', 'Reference', 'Description', 'Type', 'Amount'],
                  rows: accTxs.map((t) => [bizDate(t.date), t.reference || '-', t.description, t.type.toUpperCase(), fm(t.amount)]),
                  alignments: ['left', 'left', 'left', 'left', 'right'],
                  filename: `${acc.name.toLowerCase().replace(/\s+/g, '-')}-ledger.pdf`,
                }),
            },
            {
              key: 'cb',
              label: 'Open Full Cashbook',
              icon: <CreditCard className="h-4 w-4" />,
              onClick: () => navigate('/business/finance/cashbook'),
            },
          ]}
        />

        <ModalDialog open={transferOpen} onClose={() => setTransferOpen(false)} title={`Transfer from ${acc.name}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Math.max(0.01, Number(transferAmt) || 0);
              if (!transferToId || transferToId === acc.id) {
                toast.error('Select a different destination wallet');
                return;
              }
              app.transferFunds({ fromAccountId: acc.id, toAccountId: transferToId, amount: amt, note: transferNote });
              setTransferOpen(false);
              toast.success('Wallet transfer completed');
            }}
            className="space-y-4"
          >
            <BizSelect label="Destination Wallet" value={transferToId} onChange={(e) => setTransferToId(e.target.value)}>
              {s.accounts.filter((x) => x.id !== acc.id).map((x) => <option key={x.id} value={x.id}>{x.name} ({fm(x.openingBalance)})</option>)}
            </BizSelect>
            <BizInput label="Amount ($)" type="number" step="any" required value={transferAmt} onChange={(e) => setTransferAmt(e.target.value)} />
            <BizInput label="Transfer Note" value={transferNote} onChange={(e) => setTransferNote(e.target.value)} />
            <div className="flex justify-end gap-2">
              <BizButton variant="outline" onClick={() => setTransferOpen(false)}>Cancel</BizButton>
              <BizButton type="submit">Transfer Funds</BizButton>
            </div>
          </form>
        </ModalDialog>
      </>
    );
  }

  // 6. TRANSACTION VOUCHER VIEW
  if (entityType === 'transaction') {
    const tx = s.transactions.find((x) => x.id === id);
    if (!tx) {
      return (
        <EmptyState
          title="Transaction not found"
          description="Transaction entry could not be found."
          action={<BizButton onClick={() => navigate('/business/finance/transactions')}><ArrowLeft className="h-4 w-4" /> Back to Transactions</BizButton>}
        />
      );
    }
    return (
      <UnifiedDetailView
        backLabel="Transactions"
        backTo="/business/finance/transactions"
        title={`Transaction · ${tx.reference || tx.id.toUpperCase()}`}
        status={tx.type}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Voucher</BizButton>}
        topPrimaryAction={{
          label: 'Open Wallet Ledger',
          icon: <CreditCard className="h-4 w-4" />,
          onClick: () => navigate(`/business/record/account/${tx.accountId}`),
        }}
        documentLabel="TRANSACTION VOUCHER"
        documentNumber={tx.reference || tx.id.toUpperCase()}
        documentMetaLines={[
          { label: 'Date', value: bizDateTime(tx.date) },
          { label: 'Wallet', value: accountName(tx.accountId) },
          { label: 'Category', value: tx.category },
        ]}
        partyTitle="VOUCHER DETAILS"
        partyName={tx.description}
        partyLines={[`Type: ${tx.type.toUpperCase()}`, `Branch: ${branchName(tx.branchId)}`]}
        tableColumns={[
          { key: 'desc', label: 'Description', render: (r) => <span className="font-semibold">{r.description}</span> },
          { key: 'cat', label: 'Category', render: (r) => r.category },
          { key: 'acc', label: 'Account', render: (r) => accountName(r.accountId) },
          { key: 'amt', label: 'Amount', align: 'right', render: (r) => <span className="font-bold">{fm(r.amount)}</span> },
        ]}
        tableRows={[tx]}
        totals={[{ label: 'Voucher Amount', value: fm(tx.amount), bold: true, topDivider: true, tone: tx.type === 'income' ? 'success' : 'danger' }]}
        timeline={[
          {
            id: 'tx-1',
            timestamp: bizDateTime(tx.date),
            title: `${tx.type === 'income' ? 'Credited' : 'Posted'} ${fm(tx.amount)} to ${accountName(tx.accountId)}`,
            subtitle: tx.description,
            status: 'completed',
            dotTone: tx.type === 'income' ? 'success' : 'primary',
          },
        ]}
        quickActions={[
          { key: 'acc', label: 'View Wallet Ledger', icon: <CreditCard className="h-4 w-4" />, onClick: () => navigate(`/business/record/account/${tx.accountId}`) },
          { key: 'csv', label: 'Download CSV', icon: <Download className="h-4 w-4" />, onClick: () => { exportCsv(`tx-${tx.id}.csv`, [{ Date: tx.date, Reference: tx.reference, Description: tx.description, Type: tx.type, Amount: tx.amount }]); toast.success('CSV downloaded'); } },
          { key: 'del', label: 'Delete Transaction', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteTransaction(tx.id); toast.success('Transaction deleted'); navigate('/business/finance/transactions'); } },
        ]}
      />
    );
  }

  // 7. JOURNAL ENTRY VIEW
  if (entityType === 'journal') {
    const j = s.journalEntries.find((x) => x.id === id);
    if (!j) {
      return (
        <EmptyState
          title="Journal entry not found"
          description="No journal voucher matched this ID."
          action={<BizButton onClick={() => navigate('/business/finance/journal-entries')}><ArrowLeft className="h-4 w-4" /> Back to Journals</BizButton>}
        />
      );
    }
    const debits = j.lines.reduce((a, b) => a + b.debit, 0);
    const credits = j.lines.reduce((a, b) => a + b.credit, 0);
    return (
      <UnifiedDetailView
        backLabel="Journal Entries"
        backTo="/business/finance/journal-entries"
        title={`Journal Entry · ${j.reference}`}
        status={j.posted ? 'posted' : 'draft'}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Journal</BizButton>}
        topPrimaryAction={{
          label: j.posted ? 'Unpost to Draft' : 'Post Entry',
          icon: <CheckCircle2 className="h-4 w-4" />,
          onClick: () => {
            app.updateJournalEntry(j.id, { posted: !j.posted });
            toast.success(j.posted ? 'Moved to draft' : 'Journal entry posted');
          },
        }}
        documentLabel="JOURNAL VOUCHER"
        documentNumber={j.reference}
        documentMetaLines={[
          { label: 'Posting Date', value: bizDate(j.date) },
          { label: 'Balanced', value: Math.abs(debits - credits) < 0.01 ? 'Yes (Dr = Cr)' : 'Unbalanced' },
        ]}
        partyTitle="MEMO / NARRATION"
        partyName={j.memo || 'Double-entry accounting journal'}
        partyLines={[`Branch: ${branchName(j.branchId)}`]}
        tableColumns={[
          { key: 'acc', label: 'Account', render: (l) => <span className="font-semibold">{l.account}</span> },
          { key: 'dr', label: 'Debit', align: 'right', render: (l) => l.debit > 0 ? fm(l.debit) : '—' },
          { key: 'cr', label: 'Credit', align: 'right', render: (l) => l.credit > 0 ? fm(l.credit) : '—' },
        ]}
        tableRows={j.lines}
        totals={[
          { label: 'Total Debits', value: fm(debits), bold: true },
          { label: 'Total Credits', value: fm(credits), bold: true },
          { label: 'Variance', value: fm(Math.abs(debits - credits)), topDivider: true, tone: Math.abs(debits - credits) < 0.01 ? 'success' : 'danger' },
        ]}
        timeline={[
          {
            id: 'j-1',
            timestamp: bizDate(j.date),
            title: j.posted ? `Posted ${j.reference} to General Ledger` : `Saved ${j.reference} as Draft`,
            subtitle: j.memo,
            status: j.posted ? 'posted' : 'draft',
            dotTone: j.posted ? 'success' : 'warning',
          },
        ]}
        quickActions={[
          { key: 'post', label: j.posted ? 'Mark as Draft' : 'Post to General Ledger', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { app.updateJournalEntry(j.id, { posted: !j.posted }); toast.success('Updated'); } },
          { key: 'gl', label: 'Open General Ledger', icon: <FileText className="h-4 w-4" />, onClick: () => navigate('/business/finance/general-ledger') },
          { key: 'del', label: 'Delete Journal Entry', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteJournalEntry(j.id); toast.success('Deleted'); navigate('/business/finance/journal-entries'); } },
        ]}
      />
    );
  }

  // 8. EXPENSE VOUCHER VIEW
  if (entityType === 'expense') {
    const exp = s.expenses.find((x) => x.id === id);
    if (!exp) {
      return (
        <EmptyState
          title="Expense voucher not found"
          description="No expense record found for this ID."
          action={<BizButton onClick={() => navigate('/business/expenses/all')}><ArrowLeft className="h-4 w-4" /> Back to Expenses</BizButton>}
        />
      );
    }
    const cat = s.expenseCategories.find((c) => c.id === exp.categoryId)?.name || 'General Expense';
    const voucherCode = `EXP-${exp.id.slice(-4).toUpperCase()}`;
    return (
      <UnifiedDetailView
        backLabel="Expenses"
        backTo="/business/expenses/all"
        title={`Expense Voucher · ${voucherCode}`}
        status="approved"
        statusLabel="APPROVED & PAID"
        topSecondaryActions={
          <>
            <BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print PDF</BizButton>
            <BizButton
              variant="outline"
              onClick={() =>
                handleDownloadPdf({
                  title: `Expense Voucher ${voucherCode}`,
                  subtitle: `Payee: ${exp.payee} · Category: ${cat}`,
                  columns: ['Category', 'Payee', 'Payment Wallet', 'Note', 'Amount'],
                  rows: [[cat, exp.payee, accountName(exp.accountId), exp.note || '-', fm(exp.amount)]],
                  alignments: ['left', 'left', 'left', 'left', 'right'],
                  filename: `${voucherCode}.pdf`,
                })
              }
            >
              <Share2 className="h-4 w-4" /> Export PDF
            </BizButton>
          </>
        }
        topPrimaryAction={{
          label: 'Edit Expense',
          icon: <Edit3 className="h-4 w-4" />,
          onClick: () => navigate(`/business/expenses/edit/${exp.id}`),
        }}
        documentLabel="EXPENSE VOUCHER"
        documentNumber={voucherCode}
        documentMetaLines={[
          { label: 'Expense Date', value: bizDate(exp.date) },
          { label: 'Category', value: cat },
          { label: 'Paid From', value: accountName(exp.accountId) },
        ]}
        partyTitle="PAID TO: PAYEE DETAILS"
        partyName={exp.payee}
        partyLines={[exp.note || 'Operating expenditure', `Branch: ${branchName(exp.branchId)}`]}
        tableColumns={[
          { key: 'cat', label: 'Expense Category', render: () => <span className="font-semibold">{cat}</span> },
          { key: 'note', label: 'Description / Memo', render: () => exp.note || 'Operating voucher' },
          { key: 'acc', label: 'Source Wallet', render: () => accountName(exp.accountId) },
          { key: 'amt', label: 'Amount', align: 'right', render: () => <span className="font-bold text-rose-600 dark:text-rose-400">{fm(exp.amount)}</span> },
        ]}
        tableRows={[exp]}
        totals={[
          { label: 'Total Expense Amount', value: fm(exp.amount), bold: true, topDivider: true, tone: 'danger' },
        ]}
        bottomExtraContent={
          exp.receipt ? (
            <div className="rounded-xl border border-border p-4 space-y-2 bg-muted/20">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Attached Receipt Preview</div>
              <img src={exp.receipt} alt="Expense receipt" className="max-h-64 rounded-lg border border-border object-contain" />
            </div>
          ) : undefined
        }
        timelineTitle="Approval Timeline"
        timeline={[
          {
            id: 'exp-paid',
            timestamp: bizDateTime(exp.date),
            title: `Disbursed ${fm(exp.amount)} from ${accountName(exp.accountId)}`,
            subtitle: `Payee: ${exp.payee}`,
            status: 'paid',
            dotTone: 'success',
          },
          {
            id: 'exp-app',
            timestamp: bizDateTime(exp.date),
            title: `Voucher ${voucherCode} Approved`,
            subtitle: `Category: ${cat}`,
            status: 'approved',
            dotTone: 'primary',
          },
        ]}
        quickActions={[
          { key: 'edit', label: 'Edit Expense Voucher', icon: <Edit3 className="h-4 w-4" />, onClick: () => navigate(`/business/expenses/edit/${exp.id}`) },
          { key: 'csv', label: 'Download CSV', icon: <Download className="h-4 w-4" />, onClick: () => { exportCsv(`${voucherCode}.csv`, [{ Code: voucherCode, Payee: exp.payee, Category: cat, Wallet: accountName(exp.accountId), Date: exp.date, Amount: exp.amount, Note: exp.note }]); toast.success('CSV downloaded'); } },
          { key: 'acc', label: 'View Payment Wallet', icon: <CreditCard className="h-4 w-4" />, onClick: () => navigate(`/business/record/account/${exp.accountId}`) },
          { key: 'del', label: 'Delete Voucher', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteExpense(exp.id); toast.success('Expense deleted'); navigate('/business/expenses/all'); } },
        ]}
      />
    );
  }

  // 9. EXPENSE APPROVAL VIEW
  if (entityType === 'expense-approval') {
    const ea = biz.expenseApprovals.find((x) => x.id === id);
    if (!ea) {
      return (
        <EmptyState
          title="Approval request not found"
          description="Expense approval voucher not found."
          action={<BizButton onClick={() => navigate('/business/expenses/approvals')}><ArrowLeft className="h-4 w-4" /> Back to Approvals</BizButton>}
        />
      );
    }
    return (
      <UnifiedDetailView
        backLabel="Expense Approvals"
        backTo="/business/expenses/approvals"
        title={`Approval · ${ea.reference}`}
        status={ea.status}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print PDF</BizButton>}
        topPrimaryAction={{
          label: ea.status === 'approved' ? 'Approved' : 'Approve Request',
          icon: <CheckCircle2 className="h-4 w-4" />,
          disabled: ea.status === 'approved',
          onClick: () => {
            biz.updateExpenseApproval(ea.id, 'approved');
            toast.success(`${ea.reference} approved`);
          },
        }}
        documentLabel="EXPENSE APPROVAL"
        documentNumber={ea.reference}
        documentMetaLines={[
          { label: 'Request Date', value: bizDate(ea.date) },
          { label: 'Requested By', value: ea.requestedBy },
          { label: 'Category', value: ea.category },
        ]}
        partyTitle="PAYEE & REQUESTER"
        partyName={ea.payee}
        partyLines={[`Requested by: ${ea.requestedBy}`, `Category: ${ea.category}`]}
        tableColumns={[
          { key: 'payee', label: 'Payee', render: () => <span className="font-semibold">{ea.payee}</span> },
          { key: 'cat', label: 'Category', render: () => ea.category },
          { key: 'req', label: 'Requested By', render: () => ea.requestedBy },
          { key: 'amt', label: 'Requested Amount', align: 'right', render: () => <span className="font-bold">{fm(ea.amount)}</span> },
        ]}
        tableRows={[ea]}
        totals={[{ label: 'Requested Amount', value: fm(ea.amount), bold: true, topDivider: true }]}
        timeline={[
          {
            id: 'ea-1',
            timestamp: bizDate(ea.date),
            title: `Submitted by ${ea.requestedBy}`,
            subtitle: `${ea.category} for ${ea.payee}`,
            status: ea.status,
            dotTone: ea.status === 'approved' ? 'success' : ea.status === 'rejected' ? 'danger' : 'warning',
          },
        ]}
        quickActions={[
          { key: 'app', label: 'Approve Request', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { biz.updateExpenseApproval(ea.id, 'approved'); toast.success('Approved'); } },
          { key: 'rej', label: 'Reject Request', icon: <XCircle className="h-4 w-4" />, tone: 'danger', onClick: () => { biz.updateExpenseApproval(ea.id, 'rejected'); toast.success('Rejected'); } },
        ]}
      />
    );
  }

  // 10. PAYROLL RUN / MONTHLY PAYSLIP VIEW
  if (entityType === 'payroll') {
    const run = s.payrollRuns.find((x) => x.id === id);
    if (!run) {
      return (
        <EmptyState
          title="Payroll run not found"
          description="No payroll period found for this ID."
          action={<BizButton onClick={() => navigate('/business/payroll/runs')}><ArrowLeft className="h-4 w-4" /> Back to Payroll</BizButton>}
        />
      );
    }
    return (
      <UnifiedDetailView
        backLabel="Payroll Runs"
        backTo="/business/payroll/runs"
        title={`Payroll · ${run.period}`}
        status={run.status}
        topSecondaryActions={
          <BizButton
            variant="outline"
            onClick={() =>
              handleDownloadPdf({
                title: `Payroll Schedule - ${run.period}`,
                subtitle: `${run.employees} Staff · Net Payout: ${fm(run.net)}`,
                columns: ['Employee', 'Basic', 'Allowances', 'Advances', 'Commission', 'Deductions', 'Net Pay'],
                rows: run.lines.map((l) => [l.employeeName, fm(l.basic), fm(l.allowances), fm(l.advances), fm(l.commission), fm(l.deductions), fm(l.net)]),
                alignments: ['left', 'right', 'right', 'right', 'right', 'right', 'right'],
                filename: `payroll-${run.period.replace(/\s+/g, '-')}.pdf`,
              })
            }
          >
            <Printer className="h-4 w-4" /> Print Payslips PDF
          </BizButton>
        }
        topPrimaryAction={{
          label: run.status === 'paid' ? 'Paid in Full' : 'Mark Payroll Paid',
          icon: <CheckCircle2 className="h-4 w-4" />,
          disabled: run.status === 'paid',
          onClick: () => {
            app.updatePayrollRun(run.id, { status: 'paid' });
            toast.success(`Payroll ${run.period} marked paid`);
          },
        }}
        documentLabel="MONTHLY PAYROLL"
        documentNumber={run.period}
        documentMetaLines={[
          { label: 'Run Date', value: bizDate(run.date) },
          { label: 'Headcount', value: `${run.employees} Employees` },
          { label: 'Branch', value: branchName(run.branchId) },
        ]}
        partyTitle="PAYROLL PERIOD SUMMARY"
        partyName={`${run.period} Salary Disbursement`}
        partyLines={[`Prepared by: ${biz.activeUser.name}`, `Total Net Payable: ${fm(run.net)}`]}
        tableTitle="Staff Payslip Breakdown"
        tableColumns={[
          { key: 'emp', label: 'Employee', render: (l) => <span className="font-semibold">{l.employeeName}</span> },
          { key: 'bas', label: 'Basic', align: 'right', render: (l) => fm(l.basic) },
          { key: 'all', label: 'Allowances', align: 'right', render: (l) => fm(l.allowances) },
          { key: 'adv', label: 'Advances', align: 'right', render: (l) => fm(l.advances) },
          { key: 'ded', label: 'Deductions', align: 'right', render: (l) => fm(l.deductions) },
          { key: 'net', label: 'Net Pay', align: 'right', render: (l) => <span className="font-bold text-emerald-600 dark:text-emerald-400">{fm(l.net)}</span> },
        ]}
        tableRows={run.lines}
        totals={[
          { label: 'Gross Payroll', value: fm(run.gross) },
          { label: 'Total Deductions', value: fm(run.deductions), tone: 'danger' },
          { label: 'Net Payroll Disbursement', value: fm(run.net), bold: true, topDivider: true, tone: 'success' },
        ]}
        timeline={[
          {
            id: 'pay-run-1',
            timestamp: bizDate(run.date),
            title: `Generated payroll for ${run.employees} staff`,
            subtitle: `Net total: ${fm(run.net)}`,
            status: run.status,
            dotTone: run.status === 'paid' ? 'success' : 'warning',
          },
        ]}
        quickActions={[
          { key: 'paid', label: run.status === 'paid' ? 'Reopen as Pending' : 'Mark as Paid', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { app.updatePayrollRun(run.id, { status: run.status === 'paid' ? 'pending' : 'paid' }); toast.success('Payroll status updated'); } },
          { key: 'csv', label: 'Download Payroll CSV', icon: <Download className="h-4 w-4" />, onClick: () => { exportCsv(`payroll-${run.period}.csv`, run.lines.map((l) => ({ Employee: l.employeeName, Basic: l.basic, Allowances: l.allowances, Advances: l.advances, Deductions: l.deductions, Net: l.net }))); toast.success('CSV downloaded'); } },
          { key: 'del', label: 'Delete Payroll Run', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deletePayrollRun(run.id); toast.success('Payroll run deleted'); navigate('/business/payroll/runs'); } },
        ]}
      />
    );
  }

  // 11. INVENTORY: BATCH / WAREHOUSE / STOCK TRANSFER / STOCK ADJUSTMENT / STOCK COUNT / STOCK MOVEMENT
  if (entityType === 'batch') {
    const batch = s.batches.find((x) => x.id === id);
    if (!batch) {
      return <EmptyState title="Batch not found" description="No batch record matched this ID." action={<BizButton onClick={() => navigate('/business/inventory/batches')}><ArrowLeft className="h-4 w-4" /> Back to Batches</BizButton>} />;
    }
    const prod = s.products.find((p) => p.id === batch.productId);
    const daysLeft = Math.ceil((new Date(batch.expiry).getTime() - Date.now()) / 86400000);
    const st = daysLeft <= 0 ? 'expired' : daysLeft <= 30 ? 'expiring' : 'active';
    return (
      <UnifiedDetailView
        backLabel="Batches & Expiry"
        backTo="/business/inventory/batches"
        title={`Batch ${batch.batchNo}`}
        status={st}
        statusLabel={daysLeft <= 0 ? 'EXPIRED' : daysLeft <= 30 ? `${daysLeft}D LEFT` : 'HEALTHY'}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Label</BizButton>}
        topPrimaryAction={prod ? { label: 'Open Product SKU', icon: <FileText className="h-4 w-4" />, onClick: () => navigate(`/business/products/detail/${prod.id}`) } : undefined}
        documentLabel="BATCH & EXPIRY"
        documentNumber={batch.batchNo}
        documentMetaLines={[
          { label: 'Expiry Date', value: bizDate(batch.expiry) },
          { label: 'Days Remaining', value: daysLeft <= 0 ? 'Expired' : `${daysLeft} days` },
          { label: 'Supplier', value: batch.supplier || '—' },
        ]}
        partyTitle="PRODUCT & STOCK LOT"
        partyName={batch.productName}
        partyLines={[`SKU: ${prod?.sku || '—'}`, `Batch Quantity: ${batch.qty} ${prod?.unit || 'units'}`]}
        tableColumns={[
          { key: 'b', label: 'Batch #', render: (r) => <span className="font-semibold">{r.batchNo}</span> },
          { key: 'p', label: 'Product', render: (r) => r.productName },
          { key: 'q', label: 'Lot Qty', align: 'right', render: (r) => `${r.qty} ${prod?.unit || 'pc'}` },
          { key: 'e', label: 'Expiry', render: (r) => bizDate(r.expiry) },
          { key: 's', label: 'Supplier', render: (r) => r.supplier },
        ]}
        tableRows={[batch]}
        totals={[{ label: 'Est. Lot Cost Value', value: fm(batch.qty * (prod?.purchasePrice || 0)), bold: true, topDivider: true }]}
        timeline={[
          { id: 'b-1', timestamp: bizDate(batch.expiry), title: `Batch ${batch.batchNo} (${batch.qty} units)`, subtitle: `Supplied by ${batch.supplier}`, status: st, dotTone: st === 'active' ? 'success' : st === 'expiring' ? 'warning' : 'danger' },
        ]}
        quickActions={[
          ...(prod ? [{ key: 'prod', label: 'View Product Details', icon: <FileText className="h-4 w-4" />, onClick: () => navigate(`/business/products/detail/${prod.id}`) }] : []),
          { key: 'del', label: 'Remove Batch', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteBatch(batch.id); toast.success('Batch deleted'); navigate('/business/inventory/batches'); } },
        ]}
      />
    );
  }

  if (entityType === 'warehouse') {
    const wh = s.warehouses.find((x) => x.id === id);
    if (!wh) {
      return <EmptyState title="Warehouse not found" description="Warehouse record not found." action={<BizButton onClick={() => navigate('/business/inventory/warehouses')}><ArrowLeft className="h-4 w-4" /> Back to Warehouses</BizButton>} />;
    }
    const whProducts = s.products.filter((p) => p.warehouseId === wh.id);
    const totalCost = whProducts.reduce((a, p) => a + p.stock * p.purchasePrice, 0);
    return (
      <UnifiedDetailView
        backLabel="Warehouses"
        backTo="/business/inventory/warehouses"
        title={wh.name}
        status={wh.status || 'active'}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Stock Sheet</BizButton>}
        topPrimaryAction={{ label: 'New Transfer', icon: <ArrowLeftRight className="h-4 w-4" />, onClick: () => navigate('/business/inventory/transfers') }}
        documentLabel="WAREHOUSE"
        documentNumber={wh.id.toUpperCase()}
        documentMetaLines={[
          { label: 'Location', value: wh.location || 'Main' },
          { label: 'Manager', value: wh.manager || 'Owner' },
          { label: 'Branch', value: branchName(wh.branchId) },
        ]}
        partyTitle="FACILITY DETAILS"
        partyName={wh.name}
        partyLines={[`Phone: ${wh.phone || '—'}`, wh.notes || 'Active storage & fulfillment warehouse']}
        tableTitle="Stored Inventory SKUs"
        tableColumns={[
          { key: 'name', label: 'Product', render: (p) => <span className="font-semibold">{p.name}</span> },
          { key: 'sku', label: 'SKU', render: (p) => p.sku },
          { key: 'qty', label: 'On Hand', align: 'right', render: (p) => `${p.stock} ${p.unit}` },
          { key: 'val', label: 'Cost Value', align: 'right', render: (p) => fm(p.stock * p.purchasePrice) },
        ]}
        tableRows={whProducts.slice(0, 20)}
        totals={[{ label: 'Total Stock Value', value: fm(totalCost), bold: true, topDivider: true }]}
        timeline={[
          { id: 'wh-1', timestamp: 'Live Status', title: `${whProducts.length} SKUs tracked in ${wh.name}`, subtitle: `Manager: ${wh.manager || 'Owner'}`, status: wh.status || 'active', dotTone: 'success' },
        ]}
        quickActions={[
          { key: 'csv', label: 'Export Warehouse Stock CSV', icon: <Download className="h-4 w-4" />, onClick: () => { exportCsv(`${wh.name}-stock.csv`, whProducts.map((p) => ({ Product: p.name, SKU: p.sku, Stock: p.stock, Unit: p.unit, Cost: p.purchasePrice }))); toast.success('CSV downloaded'); } },
          { key: 'trn', label: 'Warehouse Transfers', icon: <ArrowLeftRight className="h-4 w-4" />, onClick: () => navigate('/business/inventory/transfers') },
        ]}
      />
    );
  }

  if (entityType === 'stock-transfer') {
    const trf = s.stockTransfers.find((x) => x.id === id);
    if (!trf) {
      return <EmptyState title="Transfer not found" description="Warehouse transfer not found." action={<BizButton onClick={() => navigate('/business/inventory/transfers')}><ArrowLeft className="h-4 w-4" /> Back to Transfers</BizButton>} />;
    }
    const fromWh = s.warehouses.find((w) => w.id === trf.fromWarehouseId)?.name || trf.fromWarehouseId;
    const toWh = s.warehouses.find((w) => w.id === trf.toWarehouseId)?.name || trf.toWarehouseId;
    return (
      <UnifiedDetailView
        backLabel="Transfers"
        backTo="/business/inventory/transfers"
        title={`Transfer · ${trf.reference}`}
        status={trf.status}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Waybill</BizButton>}
        topPrimaryAction={{
          label: trf.status === 'completed' ? 'Completed' : 'Mark Completed',
          icon: <CheckCircle2 className="h-4 w-4" />,
          disabled: trf.status === 'completed',
          onClick: () => {
            app.updateStockTransfer(trf.id, { status: 'completed' });
            toast.success(`${trf.reference} marked completed`);
          },
        }}
        documentLabel="STOCK TRANSFER"
        documentNumber={trf.reference}
        documentMetaLines={[{ label: 'Transfer Date', value: bizDate(trf.date) }]}
        partyTitle="FROM WAREHOUSE"
        partyName={fromWh}
        partyLines={['Source storage location']}
        secondaryPartyTitle="TO WAREHOUSE"
        secondaryPartyName={toWh}
        secondaryPartyLines={['Destination storage location']}
        tableColumns={[
          { key: 'p', label: 'Product', render: (r) => <span className="font-semibold">{r.productName}</span> },
          { key: 'f', label: 'Source', render: () => fromWh },
          { key: 't', label: 'Destination', render: () => toWh },
          { key: 'q', label: 'Quantity', align: 'right', render: (r) => r.qty },
        ]}
        tableRows={[trf]}
        timeline={[
          { id: 'trf-1', timestamp: bizDate(trf.date), title: `${trf.qty} units moved from ${fromWh} to ${toWh}`, subtitle: trf.productName, status: trf.status, dotTone: trf.status === 'completed' ? 'success' : 'warning' },
        ]}
        quickActions={[
          { key: 'done', label: trf.status === 'completed' ? 'Set In Transit' : 'Mark Completed', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { app.updateStockTransfer(trf.id, { status: trf.status === 'completed' ? 'in_transit' : 'completed' }); toast.success('Updated'); } },
          { key: 'del', label: 'Delete Transfer', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteStockTransfer(trf.id); toast.success('Deleted'); navigate('/business/inventory/transfers'); } },
        ]}
      />
    );
  }

  if (entityType === 'stock-adjustment' || entityType === 'stock-movement' || entityType === 'stock-count') {
    const adj = entityType === 'stock-adjustment' ? s.stockAdjustments.find((x) => x.id === id) : undefined;
    const mov = entityType === 'stock-movement' ? s.stockMovements.find((x) => x.id === id) : undefined;
    const cnt = entityType === 'stock-count' ? biz.stockCounts.find((x) => x.id === id) : undefined;
    const rec = adj || mov || cnt;
    if (!rec) {
      return <EmptyState title="Inventory record not found" description="Record not found." action={<BizButton onClick={() => navigate('/business/inventory/overview')}><ArrowLeft className="h-4 w-4" /> Back to Inventory</BizButton>} />;
    }
    const code = adj?.reference || mov?.reference || cnt?.reference || id;
    return (
      <UnifiedDetailView
        backLabel="Inventory"
        backTo={entityType === 'stock-count' ? '/business/inventory/stock-counts' : entityType === 'stock-movement' ? '/business/inventory/movements' : '/business/inventory/adjustments'}
        title={`Inventory · ${code}`}
        status={cnt ? cnt.status : 'completed'}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print PDF</BizButton>}
        documentLabel={entityType.replace('-', ' ').toUpperCase()}
        documentNumber={code}
        documentMetaLines={[
          { label: 'Date', value: bizDate(rec.date) },
          ...(cnt ? [{ label: 'Warehouse', value: cnt.warehouse }] : []),
          ...(mov ? [{ label: 'Warehouse', value: mov.warehouse }, { label: 'Recorded By', value: mov.user }] : []),
          ...(adj ? [{ label: 'Type', value: adj.type.toUpperCase() }, { label: 'Recorded By', value: adj.user }] : []),
        ]}
        partyTitle="INVENTORY RECORD SUMMARY"
        partyName={adj?.productName || mov?.productName || cnt?.warehouse || code}
        partyLines={[adj ? `Reason: ${adj.reason}` : cnt ? `Items counted: ${cnt.countedItems}` : `Movement type: ${mov?.type.toUpperCase()}`]}
        tableColumns={[
          { key: 'ref', label: 'Reference', render: () => <span className="font-semibold">{code}</span> },
          { key: 'item', label: cnt ? 'Warehouse' : 'Product', render: () => adj?.productName || mov?.productName || cnt?.warehouse },
          { key: 'qty', label: cnt ? 'Variance' : 'Quantity', align: 'right', render: () => adj?.qty ?? mov?.qty ?? cnt?.variance ?? 0 },
        ]}
        tableRows={[rec]}
        timeline={[
          { id: 'inv-1', timestamp: bizDate(rec.date), title: `${code} Logged`, subtitle: adj?.reason || mov?.warehouse || cnt?.warehouse, status: cnt ? cnt.status : 'completed', dotTone: 'success' },
        ]}
        quickActions={[
          { key: 'ov', label: 'Inventory Overview', icon: <FileText className="h-4 w-4" />, onClick: () => navigate('/business/inventory/overview') },
        ]}
      />
    );
  }

  // 12. PURCHASE RETURN VIEW
  if (entityType === 'purchase-return') {
    const pr = biz.purchaseReturns.find((x) => x.id === id);
    if (!pr) {
      return <EmptyState title="Purchase return not found" description="Return note not found." action={<BizButton onClick={() => navigate('/business/purchases/returns')}><ArrowLeft className="h-4 w-4" /> Back to Returns</BizButton>} />;
    }
    return (
      <UnifiedDetailView
        backLabel="Purchase Returns"
        backTo="/business/purchases/returns"
        title={`Purchase Return · ${pr.number}`}
        status={pr.status}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Note</BizButton>}
        documentLabel="SUPPLIER RETURN NOTE"
        documentNumber={pr.number}
        documentMetaLines={[
          { label: 'Return Date', value: bizDate(pr.date) },
          { label: 'Settlement', value: (pr.refundMethod || 'credit').toUpperCase() },
        ]}
        partyTitle="SUPPLIER DETAILS"
        partyName={pr.supplier}
        partyLines={[pr.notes || 'Supplier stock return', `Product: ${pr.product}`]}
        tableColumns={[
          { key: 'prod', label: 'Product', render: () => <span className="font-semibold">{pr.product}</span> },
          { key: 'qty', label: 'Qty Returned', align: 'right', render: () => `${pr.qty} ${pr.unitShort || 'pc'}` },
          { key: 'amt', label: 'Credit Amount', align: 'right', render: () => <span className="font-bold">{fm(pr.amount)}</span> },
        ]}
        tableRows={[pr]}
        totals={[{ label: 'Credit / Refund Total', value: fm(pr.amount), bold: true, topDivider: true, tone: 'success' }]}
        timeline={[
          { id: 'pr-1', timestamp: bizDate(pr.date), title: `Returned ${pr.qty} ${pr.unitShort || 'pc'} of ${pr.product}`, subtitle: `Supplier: ${pr.supplier}`, status: pr.status, dotTone: pr.status === 'completed' ? 'success' : 'warning' },
        ]}
        quickActions={[
          { key: 'done', label: 'Mark Completed', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { biz.updatePurchaseReturn(pr.id, { status: 'completed' }); toast.success('Updated'); } },
          { key: 'del', label: 'Delete Return Note', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { biz.deletePurchaseReturn(pr.id); toast.success('Deleted'); navigate('/business/purchases/returns'); } },
        ]}
      />
    );
  }

  // 13. REPORT PREVIEW VIEW
  if (entityType === 'report') {
    const reportSlug = id.toLowerCase();
    const activeSales = scopedState.sales.filter((x) => x.status !== 'cancelled');
    const reportBuilders: Record<string, {
      title: string;
      subtitle: string;
      columns: string[];
      rows: (string | number)[][];
      totals?: UnifiedTotalRow[];
    }> = {
      sales: {
        title: 'Sales Financial Report',
        subtitle: 'All active customer invoices & payment settlements',
        columns: ['Invoice #', 'Customer', 'Date', 'Total', 'Paid', 'Status'],
        rows: activeSales.slice(0, 25).map((x) => [x.number, x.customerName, bizDate(x.date), fm(x.total), fm(x.paid), x.status.toUpperCase()]),
        totals: [
          { label: 'Gross Sales', value: fm(activeSales.reduce((a, x) => a + x.total, 0)), bold: true },
          { label: 'Collected', value: fm(activeSales.reduce((a, x) => a + x.paid, 0)), tone: 'success' },
        ],
      },
      profitability: {
        title: 'Profitability & Margin Report',
        subtitle: 'Revenue, cost of goods sold, and net operating profit',
        columns: ['Product', 'Stock Qty', 'Cost Price', 'Retail Price', 'Margin / Unit'],
        rows: scopedState.products.slice(0, 25).map((p) => [p.name, p.stock, fm(p.purchasePrice), fm(p.price), fm(p.price - p.purchasePrice)]),
        totals: [
          { label: 'Gross Revenue', value: fm(activeSales.reduce((a, x) => a + x.total, 0)) },
          { label: 'Operating Expenses', value: fm(scopedState.expenses.reduce((a, e) => a + e.amount, 0)), tone: 'danger' },
        ],
      },
      inventory: {
        title: 'Inventory Valuation Report',
        subtitle: 'SKU quantities and purchase cost valuation across warehouses',
        columns: ['Product', 'SKU', 'On Hand', 'Reorder', 'Unit Cost', 'Stock Value'],
        rows: scopedState.products.slice(0, 25).map((p) => [p.name, p.sku, `${p.stock} ${p.unit}`, p.reorderLevel, fm(p.purchasePrice), fm(p.stock * p.purchasePrice)]),
        totals: [{ label: 'Total Stock Cost Value', value: fm(scopedState.products.reduce((a, p) => a + p.stock * p.purchasePrice, 0)), bold: true }],
      },
      purchases: {
        title: 'Purchases & Receiving Report',
        subtitle: 'Supplier purchase orders and outstanding balances',
        columns: ['PO Number', 'Supplier', 'Date', 'Total', 'Paid', 'Status'],
        rows: scopedState.purchases.slice(0, 25).map((p) => [p.number, p.supplierName, bizDate(p.date), fm(p.total), fm(p.paid), p.status.toUpperCase()]),
        totals: [{ label: 'Total Purchases', value: fm(scopedState.purchases.reduce((a, p) => a + p.total, 0)), bold: true }],
      },
      expenses: {
        title: 'Operating Expenses Report',
        subtitle: 'Categorized operating vouchers and cash outflows',
        columns: ['Payee', 'Category', 'Date', 'Note', 'Amount'],
        rows: scopedState.expenses.slice(0, 25).map((e) => [e.payee, s.expenseCategories.find((c) => c.id === e.categoryId)?.name || 'General', bizDate(e.date), e.note || '—', fm(e.amount)]),
        totals: [{ label: 'Total Expenses', value: fm(scopedState.expenses.reduce((a, e) => a + e.amount, 0)), bold: true, tone: 'danger' }],
      },
      debts: {
        title: 'Receivables & Payables Ageing Report',
        subtitle: 'Open customer receivables and supplier payables',
        columns: ['Party', 'Type', 'Due Date', 'Original', 'Paid', 'Remaining'],
        rows: scopedState.debts.slice(0, 25).map((d) => [d.partyName, d.type.toUpperCase(), bizDate(d.dueDate), fm(d.original), fm(d.paid), fm(Math.max(0, d.original - d.paid))]),
        totals: [
          { label: 'Total Receivables', value: fm(scopedState.debts.filter((d) => d.type === 'receivable').reduce((a, d) => a + Math.max(0, d.original - d.paid), 0)), tone: 'warning' },
          { label: 'Total Payables', value: fm(scopedState.debts.filter((d) => d.type === 'payable').reduce((a, d) => a + Math.max(0, d.original - d.paid), 0)), tone: 'danger' },
        ],
      },
      finance: {
        title: 'Treasury & Accounts Summary Report',
        subtitle: 'Wallet balances and recent cashbook entries',
        columns: ['Account / Wallet', 'Channel', 'Currency', 'Current Balance'],
        rows: scopedState.accounts.map((a) => [a.name, a.type.toUpperCase(), a.currency, fm(a.openingBalance)]),
        totals: [{ label: 'Total Liquidity', value: fm(scopedState.accounts.reduce((a, x) => a + x.openingBalance, 0)), bold: true, tone: 'success' }],
      },
    };
    const spec = reportBuilders[reportSlug] || reportBuilders.sales;
    return (
      <UnifiedDetailView
        backLabel="Reports"
        backTo={`/business/reports/${reportSlug}`}
        title={spec.title}
        status="verified"
        statusLabel="LIVE REPORT"
        topSecondaryActions={
          <>
            <BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Report</BizButton>
            <BizButton
              variant="outline"
              onClick={() => {
                exportCsv(`${reportSlug}-report.csv`, toCsvRecords(spec.columns, spec.rows));
                toast.success('Report CSV downloaded');
              }}
            >
              <Download className="h-4 w-4" /> Export CSV
            </BizButton>
          </>
        }
        topPrimaryAction={{
          label: 'Download PDF',
          icon: <FileText className="h-4 w-4" />,
          onClick: () =>
            handleDownloadPdf({
              title: spec.title,
              subtitle: spec.subtitle,
              columns: spec.columns,
              rows: spec.rows,
              filename: `${reportSlug}-report.pdf`,
            }),
        }}
        documentLabel="BUSINESS REPORT"
        documentNumber={reportSlug.toUpperCase()}
        documentMetaLines={[
          { label: 'Generated', value: bizDate(new Date().toISOString()) },
          { label: 'Prepared By', value: biz.activeUser.name },
          { label: 'Rows Included', value: spec.rows.length },
        ]}
        partyTitle="REPORT SCOPE"
        partyName={activeOrg.name}
        partyLines={[spec.subtitle]}
        tableColumns={spec.columns.map((c, idx) => ({
          key: `col-${idx}`,
          label: c,
          render: (r: (string | number)[]) => r[idx],
        }))}
        tableRows={spec.rows}
        totals={spec.totals}
        timeline={[
          { id: 'rep-1', timestamp: bizDateTime(new Date().toISOString()), title: `Compiled ${spec.rows.length} live records`, subtitle: spec.title, status: 'verified', dotTone: 'success' },
        ]}
        quickActions={[
          { key: 'pdf', label: 'Export PDF', icon: <FileText className="h-4 w-4" />, onClick: () => handleDownloadPdf({ title: spec.title, subtitle: spec.subtitle, columns: spec.columns, rows: spec.rows, filename: `${reportSlug}-report.pdf` }) },
          { key: 'csv', label: 'Export CSV', icon: <Download className="h-4 w-4" />, onClick: () => { exportCsv(`${reportSlug}-report.csv`, toCsvRecords(spec.columns, spec.rows)); toast.success('CSV downloaded'); } },
          { key: 'gen', label: 'Open Full Generated Report', icon: <Share2 className="h-4 w-4" />, onClick: () => navigate('/business/reports/generated') },
        ]}
      />
    );
  }

  // 14. TASK DETAIL VIEW
  if (entityType === 'task') {
    const task = s.tasks.find((x) => x.id === id);
    if (!task) {
      return <EmptyState title="Task not found" description="Branch task not found." action={<BizButton onClick={() => navigate('/business/tasks/all')}><ArrowLeft className="h-4 w-4" /> Back to Tasks</BizButton>} />;
    }
    return (
      <UnifiedDetailView
        backLabel="Tasks"
        backTo="/business/tasks/all"
        title={task.title}
        status={task.status}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print</BizButton>}
        topPrimaryAction={{
          label: task.status === 'done' ? 'Reopen Task' : 'Mark Completed',
          icon: <CheckCircle2 className="h-4 w-4" />,
          onClick: () => {
            app.upsertTask({ ...task, status: task.status === 'done' ? 'todo' : 'done' });
            toast.success(task.status === 'done' ? 'Task reopened' : 'Task marked done');
          },
        }}
        documentLabel="BRANCH TASK"
        documentNumber={task.id.toUpperCase()}
        documentMetaLines={[
          { label: 'Due Date', value: bizDate(task.dueDate) },
          { label: 'Priority', value: task.priority.toUpperCase() },
          { label: 'Assignee', value: task.assignee },
        ]}
        partyTitle="TASK DESCRIPTION"
        partyName={task.title}
        partyLines={[task.description || 'Operational branch assignment']}
        tableColumns={[
          { key: 't', label: 'Task', render: () => <span className="font-semibold">{task.title}</span> },
          { key: 'a', label: 'Assignee', render: () => task.assignee },
          { key: 'p', label: 'Priority', render: () => task.priority.toUpperCase() },
          { key: 'd', label: 'Due Date', render: () => bizDate(task.dueDate) },
        ]}
        tableRows={[task]}
        timeline={[
          { id: 'tsk-1', timestamp: bizDate(task.dueDate), title: `Assigned to ${task.assignee}`, subtitle: `Priority: ${task.priority.toUpperCase()}`, status: task.status, dotTone: task.status === 'done' ? 'success' : 'warning' },
        ]}
        quickActions={[
          { key: 'tog', label: task.status === 'done' ? 'Reopen Task' : 'Mark Done', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { app.upsertTask({ ...task, status: task.status === 'done' ? 'todo' : 'done' }); toast.success('Updated'); } },
          { key: 'del', label: 'Delete Task', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteTask(task.id); toast.success('Task deleted'); navigate('/business/tasks/all'); } },
        ]}
      />
    );
  }

  // 15. FIXED ASSET VIEW
  if (entityType === 'asset') {
    const asset = s.assets.find((x) => x.id === id);
    if (!asset) {
      return <EmptyState title="Asset not found" description="Fixed asset not found." action={<BizButton onClick={() => navigate('/business/assets/all')}><ArrowLeft className="h-4 w-4" /> Back to Assets</BizButton>} />;
    }
    const maint = s.maintenance.filter((m) => m.assetId === asset.id);
    const dep = Math.max(0, +(asset.cost - asset.currentValue).toFixed(2));
    return (
      <UnifiedDetailView
        backLabel="Assets"
        backTo="/business/assets/all"
        title={`${asset.name} (${asset.code})`}
        status={asset.condition === 'Poor' || asset.condition === 'Needs service' ? 'pending' : 'active'}
        statusLabel={asset.condition}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print Asset Card</BizButton>}
        topPrimaryAction={{ label: 'Edit Asset', icon: <Edit3 className="h-4 w-4" />, onClick: () => navigate(`/business/assets/edit/${asset.id}`) }}
        documentLabel="FIXED ASSET"
        documentNumber={asset.code}
        documentMetaLines={[
          { label: 'Purchase Date', value: bizDate(asset.purchaseDate) },
          { label: 'Category', value: asset.category },
          { label: 'Warranty Expiry', value: asset.warrantyExpiry ? bizDate(asset.warrantyExpiry) : '—' },
        ]}
        partyTitle="ASSIGNMENT & BRANCH"
        partyName={asset.assignedTo || 'Unassigned'}
        partyLines={[`Branch: ${branchName(asset.branchId)}`, `Schedule: ${asset.maintenanceSchedule || 'Standard'}`]}
        tableTitle="Maintenance & Service History"
        tableColumns={[
          { key: 'd', label: 'Date', render: (m) => bizDate(m.date) },
          { key: 't', label: 'Service Type', render: (m) => m.type },
          { key: 'tech', label: 'Technician', render: (m) => m.technician },
          { key: 'c', label: 'Cost', align: 'right', render: (m) => fm(m.cost) },
        ]}
        tableRows={maint}
        emptyTableText="No maintenance logs recorded for this asset."
        totals={[
          { label: 'Acquisition Cost', value: fm(asset.cost) },
          { label: 'Accumulated Depreciation', value: `-${fm(dep)}`, tone: 'danger' },
          { label: 'Current Book Value', value: fm(asset.currentValue), bold: true, topDivider: true, tone: 'success' },
        ]}
        timeline={[
          ...maint.map((m) => ({
            id: m.id,
            timestamp: bizDate(m.date),
            title: `${m.type} by ${m.technician} (${fm(m.cost)})`,
            subtitle: m.notes,
            status: 'completed',
            dotTone: 'success' as const,
          })),
          { id: 'ast-1', timestamp: bizDate(asset.purchaseDate), title: `Purchased for ${fm(asset.cost)}`, subtitle: `Assigned to ${asset.assignedTo || 'Store'}`, status: 'active', dotTone: 'primary' },
        ]}
        quickActions={[
          { key: 'edit', label: 'Edit Asset Details', icon: <Edit3 className="h-4 w-4" />, onClick: () => navigate(`/business/assets/edit/${asset.id}`) },
          { key: 'del', label: 'Delete Asset', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => { app.deleteAsset(asset.id); toast.success('Asset deleted'); navigate('/business/assets/all'); } },
        ]}
      />
    );
  }

  // 16. SERVICE / SERVICE ORDER / BOOKING VIEW
  if (entityType === 'service' || entityType === 'service-order' || entityType === 'booking') {
    const svc = entityType === 'service' ? s.services.find((x) => x.id === id) : undefined;
    const ord = entityType === 'service-order' ? biz.serviceOrders.find((x) => x.id === id) : undefined;
    const bkg = entityType === 'booking' ? s.bookings.find((x) => x.id === id) : undefined;
    if (!svc && !ord && !bkg) {
      return <EmptyState title="Service record not found" description="Record not found." action={<BizButton onClick={() => navigate('/business/services/all')}><ArrowLeft className="h-4 w-4" /> Back to Services</BizButton>} />;
    }
    const title = svc?.name || (ord ? `Service Order ${ord.number}` : `Booking ${bkg?.id.slice(-4).toUpperCase()}`);
    const price = svc?.price ?? ord?.amount ?? bkg?.price ?? 0;
    const status = ord?.status || bkg?.status || 'active';
    return (
      <UnifiedDetailView
        backLabel="Services"
        backTo={entityType === 'service-order' ? '/business/services/orders' : entityType === 'booking' ? '/business/services/bookings' : '/business/services/all'}
        title={title}
        status={status}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print</BizButton>}
        documentLabel={entityType.replace('-', ' ').toUpperCase()}
        documentNumber={ord?.number || svc?.id.toUpperCase() || bkg?.id.toUpperCase() || ''}
        documentMetaLines={[
          { label: 'Rate / Amount', value: fm(price) },
          ...(svc ? [{ label: 'Duration', value: `${svc.duration} mins` }, { label: 'Category', value: svc.category }] : []),
          ...(ord ? [{ label: 'Date', value: bizDate(ord.date) }, { label: 'Assigned Staff', value: ord.staff }] : []),
          ...(bkg ? [{ label: 'Scheduled', value: `${bizDate(bkg.date)} · ${bkg.time}` }] : []),
        ]}
        partyTitle="SERVICE SPECIFICATION"
        partyName={ord?.customer || (bkg ? s.customers.find((c) => c.id === bkg.customerId)?.name : svc?.name) || title}
        partyLines={[svc?.description || bkg?.notes || ord?.service || 'Professional service item']}
        tableColumns={[
          { key: 's', label: 'Service', render: () => <span className="font-semibold">{svc?.name || ord?.service || s.services.find((x) => x.id === bkg?.serviceId)?.name || 'Service'}</span> },
          { key: 'p', label: 'Fee', align: 'right', render: () => fm(price) },
        ]}
        tableRows={[svc || ord || bkg]}
        totals={[{ label: 'Total Service Fee', value: fm(price), bold: true, topDivider: true }]}
        timeline={[
          { id: 'sv-1', timestamp: bizDate(ord?.date || bkg?.date || new Date().toISOString()), title: title, subtitle: `Fee: ${fm(price)}`, status, dotTone: 'primary' },
        ]}
        quickActions={[
          ...(ord ? [{ key: 'comp', label: 'Mark Completed', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { biz.updateServiceOrder(ord.id, { status: 'completed' }); toast.success('Completed'); } }] : []),
          ...(bkg ? [{ key: 'comp', label: 'Mark Completed', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { app.upsertBooking({ ...bkg, status: 'completed' }); toast.success('Completed'); } }] : []),
        ]}
      />
    );
  }

  // 17. PAYMENT GATEWAY CONFIGURATION VIEW
  if (entityType === 'payment-gateway') {
    const key = id.toLowerCase() as keyof typeof s.business.enabledPaymentMethods;
    const valid = ['cash', 'zaad', 'edahab', 'bank', 'card', 'credit'].includes(key);
    if (!valid) {
      return <EmptyState title="Gateway not found" description="Unknown payment gateway." action={<BizButton onClick={() => navigate('/business/settings/payment-methods')}><ArrowLeft className="h-4 w-4" /> Back to Payment Methods</BizButton>} />;
    }
    const enabled = Boolean(s.business.enabledPaymentMethods[key]);
    const matchingAccounts = s.accounts.filter((a) => a.type === key || (key === 'card' && a.type === 'bank'));
    const txCount = s.sales.filter((sale) => sale.payments.some((p) => p.method === key)).length;
    const volume = s.sales.reduce((sum, sale) => sum + sale.payments.filter((p) => p.method === key).reduce((a, p) => a + p.amount, 0), 0);

    return (
      <UnifiedDetailView
        backLabel="Payment Methods"
        backTo="/business/settings/payment-methods"
        title={`${key.toUpperCase()} Payment Gateway`}
        status={enabled ? 'active' : 'inactive'}
        statusLabel={enabled ? 'ENABLED' : 'DISABLED'}
        topPrimaryAction={{
          label: enabled ? 'Disable Gateway' : 'Enable Gateway',
          icon: <ShieldCheck className="h-4 w-4" />,
          onClick: () => {
            app.updateBusiness({
              enabledPaymentMethods: { ...s.business.enabledPaymentMethods, [key]: !enabled },
            });
            toast.success(`${key.toUpperCase()} ${enabled ? 'disabled' : 'enabled'}`);
          },
        }}
        documentLabel="PAYMENT GATEWAY"
        documentNumber={key.toUpperCase()}
        documentMetaLines={[
          { label: 'POS & Invoice Checkout', value: enabled ? 'Active' : 'Disabled' },
          { label: 'Invoices Settled', value: txCount },
          { label: 'Total Volume', value: fm(volume) },
        ]}
        partyTitle="GATEWAY CONFIGURATION"
        partyName={`${key.toUpperCase()} Settlement Channel`}
        partyLines={[`Store: ${activeOrg.name}`, `Linked Wallets: ${matchingAccounts.length}`]}
        tableTitle="Linked Treasury Wallets"
        tableColumns={[
          { key: 'name', label: 'Wallet Name', render: (a) => <span className="font-semibold">{a.name}</span> },
          { key: 'cur', label: 'Currency', render: (a) => a.currency },
          { key: 'bal', label: 'Balance', align: 'right', render: (a) => <span className="font-bold">{fm(a.openingBalance)}</span> },
        ]}
        tableRows={matchingAccounts}
        emptyTableText="Credit terms settle via Accounts Receivable ledger."
        totals={[{ label: 'Processed Checkout Volume', value: fm(volume), bold: true, topDivider: true, tone: 'success' }]}
        timeline={[
          { id: 'gw-1', timestamp: 'Live Configuration', title: `${key.toUpperCase()} is ${enabled ? 'enabled' : 'disabled'} at checkout`, subtitle: `${txCount} transactions processed`, status: enabled ? 'active' : 'inactive', dotTone: enabled ? 'success' : 'neutral' },
        ]}
        quickActions={[
          {
            key: 'tog',
            label: enabled ? 'Disable at POS & Invoices' : 'Enable at POS & Invoices',
            icon: <ShieldCheck className="h-4 w-4" />,
            onClick: () => {
              app.updateBusiness({ enabledPaymentMethods: { ...s.business.enabledPaymentMethods, [key]: !enabled } });
              toast.success('Gateway updated');
            },
          },
          { key: 'set', label: 'All Payment Settings', icon: <CreditCard className="h-4 w-4" />, onClick: () => navigate('/business/settings/payment-methods') },
        ]}
      />
    );
  }

  // 18. ATTENDANCE / LEAVE RECORD VIEW
  if (entityType === 'attendance' || entityType === 'leave') {
    const att = entityType === 'attendance' ? s.attendance.find((x) => x.id === id) : undefined;
    const lv = entityType === 'leave' ? biz.leaveRequests.find((x) => x.id === id) : undefined;
    if (!att && !lv) {
      return <EmptyState title="Record not found" description="Attendance record not found." action={<BizButton onClick={() => navigate('/business/attendance/records')}><ArrowLeft className="h-4 w-4" /> Back to Attendance</BizButton>} />;
    }
    const emp = att ? s.employees.find((e) => e.id === att.employeeId) : undefined;
    return (
      <UnifiedDetailView
        backLabel="Attendance"
        backTo={lv ? '/business/attendance/leave-requests' : '/business/attendance/records'}
        title={lv ? `Leave · ${lv.employee}` : `Attendance · ${emp?.name || 'Employee'}`}
        status={lv ? lv.status : att?.status || 'present'}
        topSecondaryActions={<BizButton variant="outline" onClick={handlePrint}><Printer className="h-4 w-4" /> Print</BizButton>}
        documentLabel={lv ? 'LEAVE REQUEST' : 'ATTENDANCE LOG'}
        documentNumber={(lv?.id || att?.id || '').toUpperCase()}
        documentMetaLines={
          lv
            ? [
                { label: 'Type', value: lv.type },
                { label: 'Duration', value: `${lv.days} day(s)` },
                { label: 'Period', value: `${bizDate(lv.from)} → ${bizDate(lv.to)}` },
              ]
            : [
                { label: 'Date', value: bizDate(att?.date || '') },
                { label: 'Check In', value: att?.checkIn || '—' },
                { label: 'Check Out', value: att?.checkOut || '—' },
              ]
        }
        partyTitle="STAFF DETAILS"
        partyName={lv?.employee || emp?.name || 'Staff Member'}
        partyLines={[lv ? `Department: ${lv.department}` : `Role: ${emp?.jobTitle || 'Staff'}`]}
        tableColumns={[
          { key: 'name', label: 'Employee', render: () => lv?.employee || emp?.name || 'Staff' },
          { key: 'info', label: lv ? 'Dates' : 'In / Out', render: () => (lv ? `${bizDate(lv.from)} - ${bizDate(lv.to)}` : `${att?.checkIn} / ${att?.checkOut}`) },
          { key: 'st', label: 'Status', render: () => <StatusBadge status={lv ? lv.status : att?.status || 'present'} /> },
        ]}
        tableRows={[lv || att]}
        timeline={[
          { id: 'at-1', timestamp: bizDate(lv?.from || att?.date || ''), title: lv ? `${lv.type} leave (${lv.days} days)` : `Checked in at ${att?.checkIn}`, status: lv ? lv.status : att?.status, dotTone: 'primary' },
        ]}
        quickActions={
          lv
            ? [
                { key: 'app', label: 'Approve Leave', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => { biz.updateLeaveStatus(lv.id, 'approved'); toast.success('Leave approved'); } },
                { key: 'rej', label: 'Reject Leave', icon: <XCircle className="h-4 w-4" />, tone: 'danger', onClick: () => { biz.updateLeaveStatus(lv.id, 'rejected'); toast.success('Leave rejected'); } },
              ]
            : [
                ...(emp ? [{ key: 'emp', label: 'Open Employee Profile', icon: <FileText className="h-4 w-4" />, onClick: () => navigate(`/business/employees/detail/${emp.id}`) }] : []),
              ]
        }
      />
    );
  }

  return (
    <EmptyState
      title="Record view not found"
      description={`No detail view registered for "${entityType}/${id}".`}
      action={
        <BizButton onClick={() => navigate('/business/hub')}>
          <ArrowLeft className="h-4 w-4" /> Portal Hub
        </BizButton>
      }
    />
  );
}
