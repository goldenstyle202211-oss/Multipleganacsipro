import React, { useEffect, useMemo, useState } from 'react';
import type { jsPDF } from 'jspdf';
import {
  CheckCircle2, Download, ExternalLink, FileText, Loader2, MessageCircle, Pencil, Phone, Share2, Store,
} from 'lucide-react';
import { toast } from 'sonner';
import { BizButton, BizInput, ModalDialog } from '@/src/Business/components/ui/Primitives';
import {
  buildWhatsAppPdfCaption, buildWhatsAppUrl, cleanWhatsAppPhone, resolveActiveBusinessSender,
  WhatsAppLanguage, WhatsAppTarget,
} from '@/src/Business/lib/whatsapp';
import { useBusiness } from '@/src/Business/lib/businessContext';
import { bizDate, bizMoney } from '@/src/Business/lib/format';
import { resolveDocumentTemplate } from '@/src/lib/documentTemplate';
import {
  buildCustomerStatementPdfDoc, buildDebtStatementPdfDoc, buildInvoicePdfDoc, buildQuotationPdfDoc,
} from '@/src/lib/pdfReports';
import { Customer, Debt, Sale } from '@/src/types/store';

function safePdfSlug(code: string, fallback: string) {
  const cleaned = (code || fallback).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '');
  return cleaned || fallback;
}

export function WhatsAppSendModal({
  target,
  onClose,
}: {
  target: WhatsAppTarget | null;
  onClose: () => void;
}) {
  const { app, activeOrg, currency, exchangeRates, quotations, recordWhatsAppSend } = useBusiness();
  const s = app.state;
  const defaultLang: WhatsAppLanguage = s.prefs.language === 'so' ? 'so' : 'en';

  const [phone, setPhone] = useState('');
  const [language, setLanguage] = useState<WhatsAppLanguage>(defaultLang);
  const [caption, setCaption] = useState('');
  const [editingCaption, setEditingCaption] = useState(false);

  const [pdfDoc, setPdfDoc] = useState<jsPDF | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfSizeKb, setPdfSizeKb] = useState<string>('');
  const [pdfBuilding, setPdfBuilding] = useState(false);

  const sender = useMemo(
    () =>
      resolveActiveBusinessSender({
        activeOrgName: activeOrg.name,
        business: s.business,
        accounts: s.accounts,
        currency,
      }),
    [activeOrg.name, s.business, s.accounts, currency]
  );

  const formatCurr = useMemo(
    () => (usd: number) => bizMoney(usd, sender.currency, exchangeRates),
    [sender.currency, exchangeRates]
  );

  const resolvedRecord = useMemo(() => {
    if (!target) return null;
    if (target.entityType === 'invoice') {
      const found = s.sales.find((x) => x.id === target.entityId || x.number === target.recordCode);
      const fallbackSale: Sale = found || {
        id: target.entityId,
        number: target.recordCode,
        customerId: '',
        customerName: target.customerName,
        customerPhone: target.customerPhone,
        date: new Date().toISOString().slice(0, 10),
        branchId: s.branches[0]?.id || '',
        employee: s.session.name || 'Staff',
        items: [
          {
            productId: 'item-1',
            name: `Invoice #${target.recordCode}`,
            qty: 1,
            unitShort: 'pc',
            price: target.amount,
            discount: 0,
            total: target.amount,
          },
        ],
        subtotal: target.amount,
        discount: 0,
        tax: 0,
        total: target.amount,
        paid: target.statusLabel === 'PAID' ? target.amount : 0,
        payments: [],
        status: target.statusLabel === 'PAID' ? 'paid' : target.statusLabel === 'PARTIAL' ? 'partial' : 'unpaid',
        notes: '',
      };
      const branchName = s.branches.find((b) => b.id === fallbackSale.branchId)?.name || 'Main Branch';
      return { kind: 'invoice' as const, sale: fallbackSale, branchName };
    }

    if (target.entityType === 'quotation') {
      const found = quotations.find((q) => q.id === target.entityId || q.number === target.recordCode);
      const quotation = found || {
        id: target.entityId,
        number: target.recordCode,
        customer: target.customerName,
        customerPhone: target.customerPhone,
        branch: s.branches[0]?.name || 'Main Branch',
        salesman: s.session.name || 'Sales Team',
        date: new Date().toISOString().slice(0, 10),
        validUntil: target.dueDateLabel || new Date().toISOString().slice(0, 10),
        status: (target.statusLabel || 'sent').toLowerCase() as 'draft' | 'sent' | 'accepted' | 'expired',
        items: [
          {
            productId: 'quote-1',
            name: `Quotation #${target.recordCode}`,
            qty: 1,
            unitShort: 'pc',
            price: target.amount,
            discount: 0,
            total: target.amount,
          },
        ],
        subtotal: target.amount,
        discount: 0,
        tax: 0,
        total: target.amount,
        notes: '',
      };
      return { kind: 'quotation' as const, quotation };
    }

    if (target.entityType === 'debt') {
      const found = s.debts.find((d) => d.id === target.entityId || d.reference === target.recordCode);
      const debt: Debt = found || {
        id: target.entityId,
        type: 'receivable',
        partyId: '',
        partyName: target.customerName,
        reference: target.recordCode,
        original: target.amount,
        paid: 0,
        dueDate: new Date().toISOString().slice(0, 10),
        branchId: s.branches[0]?.id || '',
        notes: '',
        payments: [],
      };
      return { kind: 'debt' as const, debt };
    }

    const foundCust = s.customers.find((c) => c.id === target.entityId || c.name === target.customerName);
    const customer: Customer = foundCust || {
      id: target.entityId,
      name: target.customerName,
      phone: target.customerPhone || '',
      email: '',
      address: '',
      groupId: '',
      openingBalance: target.amount,
      creditLimit: 0,
      notes: '',
      loyaltyPoints: 0,
    };
    const custSales = s.sales.filter((sl) => sl.customerId === customer.id || sl.customerName === customer.name);
    const custDebts = s.debts.filter((d) => d.type === 'receivable' && (d.partyId === customer.id || d.partyName === customer.name));
    return { kind: 'customer' as const, customer, sales: custSales, debts: custDebts };
  }, [target, s.sales, s.branches, s.session.name, s.debts, s.customers, quotations]);

  const pdfFilename = useMemo(() => {
    if (!target) return 'document.pdf';
    if (target.entityType === 'customer') {
      return `${safePdfSlug(target.customerName, 'customer')}-statement.pdf`;
    }
    return `${safePdfSlug(target.recordCode, target.entityType)}.pdf`;
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const initLang: WhatsAppLanguage = s.prefs.language === 'so' ? 'so' : 'en';
    setPhone(target.customerPhone || '');
    setLanguage(initLang);
    setEditingCaption(false);
    setCaption(
      buildWhatsAppPdfCaption({
        target,
        sender,
        language: initLang,
        pdfFilename,
        exchangeRates,
      })
    );
  }, [target, s.prefs.language, sender, pdfFilename, exchangeRates]);

  useEffect(() => {
    if (!target || !resolvedRecord) {
      setPdfDoc(null);
      setPdfFile(null);
      setPdfSizeKb('');
      return;
    }

    let cancelled = false;
    setPdfBuilding(true);

    const buildAsync = async () => {
      try {
        const template = resolveDocumentTemplate(s.business);
        const paymentInstructions = {
          zaadNumber: sender.zaadNumber,
          edahabNumber: sender.edahabNumber,
        };
        let doc: jsPDF;
        if (resolvedRecord.kind === 'invoice') {
          doc = await buildInvoicePdfDoc({
            businessName: sender.name,
            businessLogo: s.business.logo,
            businessCity: activeOrg.city || s.business.city,
            businessCountry: s.business.country,
            businessPhone: sender.phone,
            businessEmail: s.business.email,
            businessAddress: s.business.address,
            businessRegNo: s.business.regNo,
            branchName: resolvedRecord.branchName,
            receiptFooter: s.business.receiptFooter,
            template,
            sale: resolvedRecord.sale,
            formatMoney: formatCurr,
            formatDate: bizDate,
            language,
            paymentInstructions,
          });
        } else if (resolvedRecord.kind === 'quotation') {
          doc = await buildQuotationPdfDoc({
            businessName: sender.name,
            businessLogo: s.business.logo,
            businessCity: activeOrg.city || s.business.city,
            businessCountry: s.business.country,
            businessPhone: sender.phone,
            businessEmail: s.business.email,
            businessAddress: s.business.address,
            businessRegNo: s.business.regNo,
            receiptFooter: s.business.receiptFooter,
            template,
            quotation: resolvedRecord.quotation,
            formatMoney: formatCurr,
            formatDate: bizDate,
            language,
            paymentInstructions,
          });
        } else if (resolvedRecord.kind === 'debt') {
          doc = await buildDebtStatementPdfDoc({
            businessName: sender.name,
            businessLogo: s.business.logo,
            businessCity: activeOrg.city || s.business.city,
            businessPhone: sender.phone,
            businessEmail: s.business.email,
            businessAddress: s.business.address,
            receiptFooter: s.business.receiptFooter,
            debt: resolvedRecord.debt,
            customerPhone: phone || target.customerPhone,
            formatMoney: formatCurr,
            formatDate: bizDate,
            language,
            paymentInstructions,
          });
        } else {
          doc = await buildCustomerStatementPdfDoc({
            businessName: sender.name,
            businessLogo: s.business.logo,
            businessCity: activeOrg.city || s.business.city,
            businessPhone: sender.phone,
            businessEmail: s.business.email,
            businessAddress: s.business.address,
            receiptFooter: s.business.receiptFooter,
            customer: resolvedRecord.customer,
            sales: resolvedRecord.sales,
            debts: resolvedRecord.debts,
            formatMoney: formatCurr,
            formatDate: bizDate,
            language,
            paymentInstructions,
          });
        }

        if (cancelled) return;
        const blob = doc.output('blob');
        const file = new File([blob], pdfFilename, { type: 'application/pdf' });
        setPdfDoc(doc);
        setPdfFile(file);
        setPdfSizeKb(`${Math.max(1, Math.round(blob.size / 1024))} KB`);
      } catch {
        if (!cancelled) {
          setPdfDoc(null);
          setPdfFile(null);
          setPdfSizeKb('');
        }
      } finally {
        if (!cancelled) setPdfBuilding(false);
      }
    };

    void buildAsync();
    return () => {
      cancelled = true;
    };
  }, [
    target,
    resolvedRecord,
    language,
    sender,
    s.business,
    activeOrg.city,
    formatCurr,
    pdfFilename,
    phone,
  ]);

  const handleLanguageSwitch = (nextLang: WhatsAppLanguage) => {
    setLanguage(nextLang);
    if (!target) return;
    setCaption(
      buildWhatsAppPdfCaption({
        target,
        sender,
        language: nextLang,
        pdfFilename,
        exchangeRates,
      })
    );
  };

  if (!target || !resolvedRecord) return null;

  const isSo = language === 'so';
  const cleanPhone = cleanWhatsAppPhone(phone);
  const waUrl = buildWhatsAppUrl(phone, caption);
  const canNativeShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    Boolean(pdfFile) &&
    (typeof navigator.canShare !== 'function' || (pdfFile ? navigator.canShare({ files: [pdfFile] }) : false));

  const entityLabel =
    target.entityType === 'invoice'
      ? `Invoice #${target.recordCode}`
      : target.entityType === 'quotation'
      ? `Quotation #${target.recordCode}`
      : target.entityType === 'debt'
      ? `Debt Statement #${target.recordCode}`
      : `Customer Statement · ${target.customerName}`;

  const handleDownloadPdf = () => {
    if (!pdfDoc) {
      toast.error('PDF is still preparing, please wait a moment.');
      return;
    }
    pdfDoc.save(pdfFilename);
    toast.success(`${pdfFilename} downloaded`);
  };

  const handleNativeSharePdf = async () => {
    if (!pdfFile) return;
    try {
      await navigator.share({
        files: [pdfFile],
        title: `${sender.name} · ${pdfFilename}`,
        text: caption,
      });
      if (cleanPhone) {
        recordWhatsAppSend({
          entityType: target.entityType,
          entityId: target.entityId,
          recordCode: target.recordCode,
          customerName: target.customerName,
          phone: phone.trim() || cleanPhone,
          language,
          message: `PDF Shared (${pdfFilename}): ${caption}`,
        });
      }
      toast.success(`${pdfFilename} shared`);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      handleDownloadPdf();
    }
  };

  const handleSendWhatsAppClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!cleanPhone) {
      e.preventDefault();
      toast.error('Please enter a valid customer phone number before opening WhatsApp.');
      return;
    }
    if (pdfDoc) {
      pdfDoc.save(pdfFilename);
    }
    recordWhatsAppSend({
      entityType: target.entityType,
      entityId: target.entityId,
      recordCode: target.recordCode,
      customerName: target.customerName,
      phone: phone.trim() || cleanPhone,
      language,
      message: `PDF (${pdfFilename}): ${caption}`,
    });
    toast.success(`${pdfFilename} downloaded — attach it in WhatsApp for ${target.customerName}`);
    onClose();
  };

  const brandColor = s.business.documentTemplate?.accentColor || s.business.brandTheme?.primaryColor || '#FF5A00';

  return (
    <ModalDialog
      open={Boolean(target)}
      onClose={onClose}
      title="Send PDF via WhatsApp"
      subtitle={`${entityLabel} · ${sender.name}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Top Row: Active Business Banner + Customer Phone + Language */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
          <div className="sm:col-span-7 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Store className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{sender.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    ZAAD: {sender.zaadNumber} · eDahab: {sender.edahabNumber}
                  </div>
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('en')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    language === 'en'
                      ? 'bg-emerald-600 text-white'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('so')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    language === 'so'
                      ? 'bg-emerald-600 text-white'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  SO
                </button>
              </div>
            </div>
          </div>

          <div className="sm:col-span-5 rounded-xl border border-border bg-background p-3 space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-muted-foreground">
                Customer WhatsApp
              </label>
              {cleanPhone && (
                <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold tabular">
                  wa.me/{cleanPhone}
                </span>
              )}
            </div>
            <div className="relative">
              <Phone className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <BizInput
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+252 63 4412345"
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Live PDF Document Preview ("Warqada PDF ah") */}
        <div className="rounded-xl border border-border bg-slate-100/90 dark:bg-slate-900/70 overflow-hidden">
          {/* PDF Viewer Toolbar */}
          <div className="px-3.5 py-2.5 bg-card border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                <FileText className="h-3 w-3" />
                PDF
              </span>
              <span className="text-xs font-bold text-foreground truncate">{pdfFilename}</span>
              <span className="text-[11px] text-muted-foreground tabular shrink-0">
                {pdfBuilding ? (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" /> Preparing...
                  </span>
                ) : pdfSizeKb ? (
                  `· ${pdfSizeKb} · A4`
                ) : null}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {canNativeShareFiles && (
                <button
                  type="button"
                  onClick={handleNativeSharePdf}
                  className="h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Share2 className="h-3 w-3" />
                  Share PDF
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!pdfDoc}
                className="h-7 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                Download PDF
              </button>
            </div>
          </div>

          {/* Scrollable A4 Document Sheet Preview */}
          <div className="p-3 sm:p-4 max-h-[360px] overflow-y-auto">
            <div className="bg-white text-slate-900 rounded-lg border border-slate-200 shadow-sm mx-auto max-w-[560px] overflow-hidden">
              <div className="h-1.5 w-full" style={{ backgroundColor: brandColor }} />
              <div className="p-5 sm:p-6 space-y-4 text-xs">
                {/* Paper Header */}
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div className="flex items-start gap-3 min-w-0">
                    {s.business.logo && /^(data:image\/|https?:\/\/)/i.test(s.business.logo) ? (
                      <img
                        src={s.business.logo}
                        alt={sender.name}
                        className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div
                        className="h-10 w-10 rounded-lg text-white flex items-center justify-center font-bold text-base shrink-0"
                        style={{ backgroundColor: brandColor }}
                      >
                        {sender.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{sender.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {[s.business.address, activeOrg.city || s.business.city, sender.phone]
                          .filter(Boolean)
                          .join(' · ') || 'Official Business Document'}
                      </div>
                      {s.business.email && (
                        <div className="text-[10.5px] text-slate-400">{s.business.email}</div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: brandColor }}>
                      {resolvedRecord.kind === 'invoice'
                        ? isSo ? 'RASIIDH / BIIL' : 'INVOICE'
                        : resolvedRecord.kind === 'quotation'
                        ? isSo ? 'QIIME-SHEEG' : 'QUOTATION'
                        : resolvedRecord.kind === 'debt'
                        ? isSo ? 'WARBIXINTA DEYNTA' : 'DEBT STATEMENT'
                        : isSo ? 'XISAAB-CELINTA MACMIILKA' : 'CUSTOMER STATEMENT'}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 tabular">
                      {resolvedRecord.kind === 'customer'
                        ? resolvedRecord.customer.name
                        : target.recordCode}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {resolvedRecord.kind === 'invoice'
                        ? `${bizDate(resolvedRecord.sale.date)} · ${resolvedRecord.sale.status.toUpperCase()}`
                        : resolvedRecord.kind === 'quotation'
                        ? `${bizDate(resolvedRecord.quotation.date)} · ${resolvedRecord.quotation.status.toUpperCase()}`
                        : resolvedRecord.kind === 'debt'
                        ? `${isSo ? 'Xilliga' : 'Due'}: ${bizDate(resolvedRecord.debt.dueDate)}`
                        : bizDate(new Date().toISOString().slice(0, 10))}
                    </div>
                  </div>
                </div>

                {/* Invoice Paper Body */}
                {resolvedRecord.kind === 'invoice' && (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          {isSo ? 'MACMIILKA' : 'BILL TO'}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">{resolvedRecord.sale.customerName}</div>
                        <div className="text-slate-500">
                          {phone || resolvedRecord.sale.customerPhone || (isSo ? 'Macmiil diiwaangashan' : 'Registered Account')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          {isSo ? 'LAANTA & SHAQAALAHA' : 'BRANCH & STAFF'}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">{resolvedRecord.branchName}</div>
                        <div className="text-slate-500">{resolvedRecord.sale.employee || 'Staff'}</div>
                      </div>
                    </div>

                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-bold">
                          <th className="py-1.5 px-2 text-left">{isSo ? 'Alaabta' : 'Item'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Tiro' : 'Qty'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Qiime' : 'Price'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Wadarta' : 'Total'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {resolvedRecord.sale.items.map((it, idx) => (
                          <tr key={`${it.productId}-${idx}`}>
                            <td className="py-1.5 px-2 font-medium text-slate-800">{it.name}</td>
                            <td className="py-1.5 px-2 text-right tabular text-slate-600">
                              {it.qty} {it.unitShort || 'pc'}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular text-slate-600">{formatCurr(it.price)}</td>
                            <td className="py-1.5 px-2 text-right tabular font-semibold text-slate-900">{formatCurr(it.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="flex justify-end">
                      <div className="w-52 space-y-1 text-[11px]">
                        <div className="flex justify-between text-slate-500">
                          <span>{isSo ? 'Wadarta Hoose' : 'Subtotal'}</span>
                          <span className="tabular text-slate-800">{formatCurr(resolvedRecord.sale.subtotal)}</span>
                        </div>
                        {resolvedRecord.sale.discount > 0 && (
                          <div className="flex justify-between text-slate-500">
                            <span>{isSo ? 'Dhimis' : 'Discount'}</span>
                            <span className="tabular text-rose-600">-{formatCurr(resolvedRecord.sale.discount)}</span>
                          </div>
                        )}
                        {resolvedRecord.sale.tax > 0 && (
                          <div className="flex justify-between text-slate-500">
                            <span>{isSo ? 'Canshuur' : 'Tax'}</span>
                            <span className="tabular text-slate-800">{formatCurr(resolvedRecord.sale.tax)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-slate-200" style={{ color: brandColor }}>
                          <span>{isSo ? 'Wadarta Guud' : 'Total'}</span>
                          <span className="tabular">{formatCurr(resolvedRecord.sale.total)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>{isSo ? 'La Bixiyay' : 'Paid'}</span>
                          <span className="tabular">{formatCurr(resolvedRecord.sale.paid)}</span>
                        </div>
                        {resolvedRecord.sale.total - resolvedRecord.sale.paid > 0.01 && (
                          <div className="flex justify-between text-rose-600 font-bold">
                            <span>{isSo ? 'Hadhaaga Dhiman' : 'Balance Due'}</span>
                            <span className="tabular">
                              {formatCurr(Math.max(0, resolvedRecord.sale.total - resolvedRecord.sale.paid))}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Quotation Paper Body */}
                {resolvedRecord.kind === 'quotation' && (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          {isSo ? 'MACMIILKA' : 'QUOTE TO'}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">{resolvedRecord.quotation.customer}</div>
                        <div className="text-slate-500">
                          {phone || resolvedRecord.quotation.customerPhone || (isSo ? 'Macmiil diiwaangashan' : 'Registered Account')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          {isSo ? 'SHAQAYNAYA ILAA' : 'VALID UNTIL'}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {bizDate(resolvedRecord.quotation.validUntil)}
                        </div>
                        <div className="text-slate-500">{resolvedRecord.quotation.branch}</div>
                      </div>
                    </div>

                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-bold">
                          <th className="py-1.5 px-2 text-left">{isSo ? 'Alaabta' : 'Item'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Tiro' : 'Qty'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Qiime' : 'Price'}</th>
                          <th className="py-1.5 px-2 text-right">{isSo ? 'Wadarta' : 'Total'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(resolvedRecord.quotation.items || []).map((it, idx) => (
                          <tr key={`${it.productId}-${idx}`}>
                            <td className="py-1.5 px-2 font-medium text-slate-800">{it.name}</td>
                            <td className="py-1.5 px-2 text-right tabular text-slate-600">
                              {it.qty} {it.unitShort || 'pc'}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular text-slate-600">{formatCurr(it.price)}</td>
                            <td className="py-1.5 px-2 text-right tabular font-semibold text-slate-900">{formatCurr(it.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="flex justify-end">
                      <div className="w-52 space-y-1 text-[11px]">
                        <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-slate-200" style={{ color: brandColor }}>
                          <span>{isSo ? 'Wadarta Qiime-Sheegga' : 'Quoted Total'}</span>
                          <span className="tabular">{formatCurr(resolvedRecord.quotation.total)}</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Debt Statement Paper Body */}
                {resolvedRecord.kind === 'debt' && (() => {
                  const d = resolvedRecord.debt;
                  const rem = Math.max(0, +(d.original - d.paid).toFixed(2));
                  return (
                    <>
                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-center">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'Deynta Asalka ah' : 'Original'}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 tabular mt-0.5">{formatCurr(d.original)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'La Bixiyay' : 'Paid'}
                          </div>
                          <div className="text-xs font-extrabold text-emerald-700 tabular mt-0.5">{formatCurr(d.paid)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'Hadhaaga' : 'Balance Due'}
                          </div>
                          <div className={`text-xs font-extrabold tabular mt-0.5 ${rem > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {formatCurr(rem)}
                          </div>
                        </div>
                      </div>

                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-bold">
                            <th className="py-1.5 px-2 text-left">{isSo ? 'Taariikhda' : 'Date'}</th>
                            <th className="py-1.5 px-2 text-left">{isSo ? 'Habka' : 'Method'}</th>
                            <th className="py-1.5 px-2 text-right">{isSo ? 'Qaddarka' : 'Amount'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(d.payments || []).length > 0 ? (
                            (d.payments || []).map((p) => (
                              <tr key={p.id}>
                                <td className="py-1.5 px-2 text-slate-700">{bizDate(p.date)}</td>
                                <td className="py-1.5 px-2 uppercase text-slate-600">{p.method}</td>
                                <td className="py-1.5 px-2 text-right tabular font-semibold text-emerald-700">{formatCurr(p.amount)}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={3} className="py-2 px-2 text-center text-slate-400">
                                {isSo ? 'Weli lacag bixin lagama diiwaangelin.' : 'No installment payments recorded yet.'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </>
                  );
                })()}

                {/* Customer Statement Paper Body */}
                {resolvedRecord.kind === 'customer' && (() => {
                  const totalBilled = resolvedRecord.sales.reduce((a, b) => a + b.total, 0);
                  const totalPaid = resolvedRecord.sales.reduce((a, b) => a + b.paid, 0);
                  const openDebts = resolvedRecord.debts.reduce((a, d) => a + Math.max(0, d.original - d.paid), 0);
                  const openBal = Math.max(0, +(openDebts || resolvedRecord.customer.openingBalance || 0).toFixed(2));
                  return (
                    <>
                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-center">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'Wadarta Iibka' : 'Total Billed'}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 tabular mt-0.5">{formatCurr(totalBilled)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'La Bixiyay' : 'Total Paid'}
                          </div>
                          <div className="text-xs font-extrabold text-emerald-700 tabular mt-0.5">{formatCurr(totalPaid)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            {isSo ? 'Hadhaaga' : 'Open Balance'}
                          </div>
                          <div className={`text-xs font-extrabold tabular mt-0.5 ${openBal > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {formatCurr(openBal)}
                          </div>
                        </div>
                      </div>

                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-bold">
                            <th className="py-1.5 px-2 text-left">{isSo ? 'Biil #' : 'Invoice #'}</th>
                            <th className="py-1.5 px-2 text-left">{isSo ? 'Taariikhda' : 'Date'}</th>
                            <th className="py-1.5 px-2 text-right">{isSo ? 'Wadarta' : 'Total'}</th>
                            <th className="py-1.5 px-2 text-right">{isSo ? 'Xaaladda' : 'Status'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {resolvedRecord.sales.length > 0 ? (
                            resolvedRecord.sales.slice(0, 6).map((sl) => (
                              <tr key={sl.id}>
                                <td className="py-1.5 px-2 font-semibold text-slate-800">{sl.number}</td>
                                <td className="py-1.5 px-2 text-slate-500">{bizDate(sl.date)}</td>
                                <td className="py-1.5 px-2 text-right tabular font-semibold text-slate-900">{formatCurr(sl.total)}</td>
                                <td className="py-1.5 px-2 text-right uppercase text-[10px] font-bold text-slate-600">{sl.status}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-2 px-2 text-center text-slate-400">
                                {isSo ? 'Rasiidho hore lama hayo.' : 'No invoices recorded yet.'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </>
                  );
                })()}

                {/* Payment Accounts Bar inside PDF */}
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-semibold text-emerald-800 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {isSo ? 'Ku bixi' : 'Pay via'}: ZAAD ({sender.zaadNumber}) · eDahab ({sender.edahabNumber})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> {sender.name}
                  </span>
                </div>

                {/* Paper Footer */}
                <div className="pt-2 border-t border-slate-100 text-center text-[10px] text-slate-400">
                  {s.business.receiptFooter || `${isSo ? 'Waad ku mahadsan tahay la macaamilka' : 'Thank you for your business'} · ${sender.name}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Companion Caption Row */}
        <div className="rounded-xl border border-border bg-muted/25 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground">
              WhatsApp note accompanying <strong className="text-foreground">{pdfFilename}</strong>
            </span>
            <button
              type="button"
              onClick={() => setEditingCaption((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              {editingCaption ? 'Done' : 'Edit note'}
            </button>
          </div>
          {editingCaption ? (
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
            />
          ) : (
            <p className="text-xs text-foreground/85 line-clamp-2">{caption}</p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border">
          <span className="text-[11px] text-muted-foreground">
            Downloads <strong className="text-foreground">{pdfFilename}</strong> and opens WhatsApp chat
          </span>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <BizButton variant="outline" onClick={onClose}>
              Cancel
            </BizButton>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleSendWhatsAppClick}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-[13px] font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              Send PDF on WhatsApp
              <ExternalLink className="h-3.5 w-3.5 opacity-85" />
            </a>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
