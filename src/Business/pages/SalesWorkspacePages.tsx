import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Barcode, Check, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, Copy, CreditCard, DollarSign, Download, Eye, FileSpreadsheet, FileText,
  Mail, MessageCircle, MessageSquare, Pencil, Plus, Printer, ReceiptText, RotateCcw, Search, Share2,
  Trash2, UserPlus, X, XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { QuotationRecord, useBusiness } from '@/src/Business/lib/businessContext';
import { resolveTargetBranchId, scopeStateToBranch } from '@/src/lib/branchFilter';
import { isProductInChannel, isSaleInChannel } from '@/src/store/AppStore';
import { resolveWholesaleBasePrice } from '@/src/lib/productPricing';
import {
  bizDate, bizDateTime, exportCsv, exportExcel, exportInvoicePdf, exportQuotationPdf, exportSalesReportPdf, inDateRange,
} from '@/src/Business/lib/format';
import { resolveDocumentTemplate } from '@/src/lib/documentTemplate';
import {
  BizButton, BizInput, BizSelect, EmptyState, KPICard, ModalDialog, PageHeader, StatusBadge,
} from '@/src/Business/components/ui/Primitives';
import {
  UnifiedDetailView, UnifiedQuickAction, UnifiedTableColumn, UnifiedTimelineEvent, UnifiedTotalRow,
} from '@/src/Business/components/ui/UnifiedDetailView';
import { DataTable } from '@/src/Business/components/ui/DataTable';
import { ZReportPanel } from '@/src/components/ZReportPanel';
import { PaymentMethod, Product, Sale, SaleLineItem, Unit, WholesalePackUnit } from '@/src/types/store';

type DiscountMode = 'amount' | 'percent';
type PaymentStatusOption = 'paid' | 'partial' | 'unpaid';
type OrderStatusOption = 'completed' | 'confirmed' | 'pending' | 'draft';
type ChannelMode = 'retail' | 'wholesale';

interface UnitOption {
  short: string;
  name: string;
  factor: number;
  unitCategory: string;
}

interface SalesOrderRow {
  rowKey: string;
  productId: string;
  saleMode: ChannelMode;
  unitCategory: string;
  unitShort: string;
  customFactorInput?: string;
  qty: number;
  qtyInput?: string;
  customPurchaseCostInput?: string;
  customSellingPriceInput?: string;
  discountMode: DiscountMode;
  discountValue: string;
}

function inferUnitCategory(u: Pick<Unit, 'short' | 'unitCategory'>): string {
  if (u.unitCategory) return u.unitCategory;
  const s = (u.short || '').toLowerCase();
  if (s === 'ctn' || s === 'box' || s === 'case' || s === 'pallet') return 'Wholesale Packaging';
  if (s === 'pack' || s === 'dz' || s === 'pkt') return 'Packaging';
  if (s === 'kg' || s === 'g' || s === 'ton' || s === 'lb') return 'Weight';
  if (s === 'ltr' || s === 'ml' || s === 'gal') return 'Volume';
  if (s === 'bag' || s === 'sack') return 'Bulk';
  return 'Count';
}

function getProductUnitOptions(
  product: Product | undefined,
  storeUnits: Unit[],
  storePackUnits: WholesalePackUnit[],
  channel: ChannelMode = 'retail'
): UnitOption[] {
  const catalogUnits: UnitOption[] = [];

  storeUnits
    .filter((u) => u.status !== 'inactive')
    .filter((u) => channel === 'wholesale' || (Number(u.factor) || 1) === 1)
    .forEach((u) => {
      catalogUnits.push({
        short: u.short,
        name: u.name,
        factor: Math.max(1, Number(u.factor) || 1),
        unitCategory: inferUnitCategory(u),
      });
    });

  if (channel === 'wholesale') {
    storePackUnits
      .filter((w) => w.status !== 'inactive')
      .forEach((w) => {
        if (!catalogUnits.some((u) => u.short.toLowerCase() === w.short.toLowerCase())) {
          catalogUnits.push({
            short: w.short,
            name: w.name,
            factor: Math.max(1, Number(w.factor) || 1),
            unitCategory: w.unitCategory || 'Wholesale Packaging',
          });
        }
      });
  }

  if (catalogUnits.length === 0) {
    catalogUnits.push({ short: 'pc', name: 'Piece', factor: 1, unitCategory: 'Count' });
    if (channel === 'wholesale') {
      catalogUnits.push({ short: 'ctn', name: 'Carton', factor: 24, unitCategory: 'Wholesale Packaging' });
    }
  }

  if (!product) return catalogUnits;

  const baseShort = product.unit || 'pc';
  const baseUnitRecord = storeUnits.find((u) => u.short.toLowerCase() === baseShort.toLowerCase());
  const baseCat = product.unitCategory || baseUnitRecord?.unitCategory || inferUnitCategory({ short: baseShort, unitCategory: '' });
  const options: UnitOption[] = [
    { short: baseShort, name: `${baseUnitRecord?.name || baseShort.toUpperCase()} (Base)`, factor: 1, unitCategory: baseCat },
  ];

  if (channel === 'wholesale' && product.wholesaleUnit && (product.unitsPerPack || 0) >= 1) {
    const wsShort = product.wholesaleUnit;
    if (wsShort.toLowerCase() !== baseShort.toLowerCase()) {
      const packMeta = storePackUnits.find((w) => w.short.toLowerCase() === wsShort.toLowerCase());
      options.push({
        short: wsShort,
        name: `${packMeta?.name || wsShort.toUpperCase()} (×${product.unitsPerPack || packMeta?.factor || 1})`,
        factor: Math.max(1, Number(product.unitsPerPack) || packMeta?.factor || 1),
        unitCategory: packMeta?.unitCategory || 'Wholesale Packaging',
      });
    }
  }

  if (Array.isArray(product.unitConversions)) {
    product.unitConversions.forEach((conv) => {
      if (conv.unitShort && !options.some((o) => o.short.toLowerCase() === conv.unitShort.toLowerCase())) {
        options.push({
          short: conv.unitShort,
          name: `${conv.unitName || conv.unitShort.toUpperCase()} (×${conv.conversionRate})`,
          factor: Math.max(0.0001, Number(conv.conversionRate) || 1),
          unitCategory: product.unitCategory || 'Count',
        });
      }
    });
  }

  catalogUnits.forEach((u) => {
    if (!options.some((o) => o.short.toLowerCase() === u.short.toLowerCase())) {
      options.push(u);
    }
  });

  return options;
}

function useDropdownAnchor(open: boolean, triggerRef: React.RefObject<HTMLElement | null>) {
  const [rect, setRect] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 280) });
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open, triggerRef]);

  return rect;
}

function SearchableCustomerSelect({
  customers,
  value,
  onChange,
}: {
  customers: { id: string; name: string; phone: string; creditLimit: number }[];
  value: string;
  onChange: (customerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const rect = useDropdownAnchor(open, triggerRef);

  const selected = customers.find((c) => c.id === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q));
  }, [customers, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
        }}
        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground flex items-center justify-between gap-2 hover:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer"
      >
        <span className="truncate text-left">
          {value === 'walk-in'
            ? 'Walk-in Customer'
            : selected
            ? `${selected.name}${selected.phone ? ` (${selected.phone})` : ''}`
            : 'Select customer'}
        </span>
        <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: rect.top, left: rect.left, width: rect.width }}
            className="fixed z-[100] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden"
          >
            <div className="p-2 border-b border-border bg-muted/40 flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customer by name or phone..."
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-border/50">
              <button
                type="button"
                onClick={() => {
                  onChange('walk-in');
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between hover:bg-muted/70 cursor-pointer ${
                  value === 'walk-in' ? 'bg-primary/8 font-semibold text-primary' : 'text-foreground'
                }`}
              >
                <span>Walk-in Customer</span>
                {value === 'walk-in' && <Check className="h-4 w-4" />}
              </button>
              {filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onChange(c.id);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 hover:bg-muted/70 cursor-pointer ${
                    value === c.id ? 'bg-primary/8 font-semibold text-primary' : 'text-foreground'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {c.phone || 'No phone'}
                      {c.creditLimit > 0 ? ` · Credit limit $${c.creditLimit}` : ''}
                    </div>
                  </div>
                  {value === c.id && <Check className="h-4 w-4 shrink-0" />}
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  No matching customers found. Use + to register one.
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

function SearchableProductSelect({
  products,
  value,
  saleMode,
  fm,
  onSelect,
  allowOutOfStock = false,
}: {
  products: Product[];
  value: string;
  saleMode: ChannelMode;
  fm: (n: number) => string;
  onSelect: (product: Product) => void;
  allowOutOfStock?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const rect = useDropdownAnchor(open, triggerRef);

  const selected = products.find((p) => p.id === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.sku} ${p.barcode} ${p.id} ${p.brand}`.toLowerCase().includes(q)
    );
  }, [products, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
        }}
        className="h-9 w-full min-w-[200px] rounded-lg border border-input bg-background px-2.5 text-sm text-foreground flex items-center justify-between gap-2 hover:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer"
      >
        <span className="truncate text-left">
          {selected ? (
            <span className="font-medium">
              {selected.name}{' '}
              <span className="text-xs text-muted-foreground font-normal">({selected.sku || selected.barcode || selected.id})</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Select product by name, SKU or code...</span>
          )}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </button>

      {open &&
        rect &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: rect.top, left: rect.left, width: Math.max(rect.width, 360) }}
            className="fixed z-[100] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden"
          >
            <div className="p-2 border-b border-border bg-muted/40 flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const firstAvailable = filtered.find((p) => p.status === 'active' && p.stock > 0);
                    if (firstAvailable) {
                      onSelect(firstAvailable);
                      setOpen(false);
                    }
                  }
                }}
                placeholder="Search name, SKU, barcode or code..."
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-border/50">
              {filtered.map((p) => {
                const isInactive = p.status !== 'active';
                const isOut = p.stock <= 0;
                const unavailable = isInactive || (!allowOutOfStock && isOut);
                const displayPrice =
                  saleMode === 'wholesale' && p.wholesalePrice > 0 ? p.wholesalePrice : p.price;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={unavailable}
                    onClick={() => {
                      if (unavailable) {
                        toast.error(isInactive ? `${p.name} is inactive` : `${p.name} is out of stock`);
                        return;
                      }
                      onSelect(p);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-3 transition-colors ${
                      unavailable
                        ? 'opacity-50 cursor-not-allowed bg-muted/30'
                        : value === p.id
                        ? 'bg-primary/10 text-primary cursor-pointer'
                        : 'hover:bg-muted/70 text-foreground cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        SKU: {p.sku || '—'} · Cost: {fm(p.purchasePrice)} · W: {fm(p.wholesalePrice || p.price)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold tabular">{fm(displayPrice)}</div>
                      <div
                        className={`text-[11px] font-medium tabular ${
                          isInactive || isOut
                            ? 'text-rose-600'
                            : p.stock <= (p.reorderLevel || 5)
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {isInactive ? 'Inactive' : isOut ? 'Out of stock' : `Stock: ${p.stock} ${p.unit || 'pc'}`}
                      </div>
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                  No products match "{query}".
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function SaleWorkspacePage() {
  const { id: editId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { app, fm, activeUser, logAudit, quotations, updateQuotationStatus } = useBusiness();
  const { scopedState: s } = scopeStateToBranch(app.state);
  const editingSale = useMemo(
    () => (editId ? app.state.sales.find((x) => x.id === editId) : undefined),
    [editId, app.state.sales]
  );
  const fromQuoteId = useMemo(
    () => new URLSearchParams(location.search).get('fromQuote') || '',
    [location.search]
  );
  const sourceQuote = useMemo(
    () => (!editingSale && fromQuoteId ? quotations.find((q) => q.id === fromQuoteId) : undefined),
    [editingSale, fromQuoteId, quotations]
  );
  const [branchId, setBranchId] = useState<string>(() =>
    resolveTargetBranchId(app.state, editingSale?.branchId || sourceQuote?.branchId)
  );

  useEffect(() => {
    if (!editingSale && !sourceQuote && app.state.prefs.activeBranchId !== 'all') {
      setBranchId(resolveTargetBranchId(app.state));
    }
  }, [app.state.prefs.activeBranchId, app.state.branches, editingSale, sourceQuote]);

  const nextInvoiceNumber = useMemo(() => {
    const maxNum = app.state.sales.reduce((max, sale) => {
      const m = parseInt(sale.number.replace(/\D/g, ''), 10);
      return Number.isFinite(m) && m > max ? m : max;
    }, 1000);
    return `${s.business.invoicePrefix || 'INV'}-${maxNum + 1}`;
  }, [app.state.sales, s.business.invoicePrefix]);

  const orderChannel: ChannelMode =
    editingSale?.saleMode === 'wholesale' || editingSale?.saleMode === 'retail'
      ? editingSale.saleMode
      : sourceQuote?.saleMode === 'wholesale' || sourceQuote?.saleMode === 'retail'
      ? sourceQuote.saleMode
      : app.workspaceChannel;

  const channelProducts = useMemo(
    () => s.products.filter((p) => isProductInChannel(p, orderChannel)),
    [s.products, orderChannel]
  );

  const firstAvailableProduct = useMemo(
    () => channelProducts.find((p) => p.status === 'active' && p.stock > 0),
    [channelProducts]
  );

  const [customerId, setCustomerId] = useState<string>(
    () => editingSale?.customerId || sourceQuote?.customerId || 'walk-in'
  );
  const [orderDate, setOrderDate] = useState<string>(() =>
    editingSale ? editingSale.date.slice(0, 10) : new Date().toISOString().slice(0, 10)
  );
  const [supplierId, setSupplierId] = useState<string>(
    () => editingSale?.supplierId || sourceQuote?.supplierId || ''
  );
  const [salesman, setSalesman] = useState<string>(
    () => editingSale?.employee || sourceQuote?.salesman || activeUser.name || s.session.name || 'Owner'
  );
  const [orderNumber, setOrderNumber] = useState<string>(() => editingSale?.number || nextInvoiceNumber);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusOption>(() =>
    editingSale?.status === 'partial' ? 'partial' : editingSale?.status === 'unpaid' ? 'unpaid' : 'paid'
  );
  const [orderStatus, setOrderStatus] = useState<OrderStatusOption>(() =>
    editingSale?.orderStatus && editingSale.orderStatus !== 'cancelled' ? editingSale.orderStatus : 'completed'
  );
  const [payMethod, setPayMethod] = useState<PaymentMethod>(
    () => editingSale?.payments[0]?.method || (editingSale?.status === 'unpaid' ? 'credit' : 'cash')
  );
  const [paidAmt, setPaidAmt] = useState<string>(() => (editingSale ? String(editingSale.paid || '') : ''));
  const [notes, setNotes] = useState<string>(
    () => editingSale?.notes || (sourceQuote ? sourceQuote.notes || `Converted from ${sourceQuote.number}` : '')
  );

  const [orderDiscountMode, setOrderDiscountMode] = useState<DiscountMode>('amount');
  const [orderDiscountInput, setOrderDiscountInput] = useState<string>(() =>
    editingSale ? String(editingSale.discount || 0) : sourceQuote ? String(sourceQuote.discount || 0) : '0'
  );
  const [taxMode, setTaxMode] = useState<DiscountMode>(() =>
    editingSale || sourceQuote?.tax !== undefined ? 'amount' : 'percent'
  );
  const [taxInput, setTaxInput] = useState<string>(() =>
    editingSale
      ? String(editingSale.tax || 0)
      : sourceQuote?.tax !== undefined
      ? String(sourceQuote.tax || 0)
      : String(s.business.taxRate || 0)
  );
  const [shippingInput, setShippingInput] = useState<string>(() =>
    editingSale ? String(editingSale.shipping || 0) : sourceQuote ? String(sourceQuote.shipping || 0) : '0'
  );

  const createRowDefaults = (product: Product | undefined, mode: ChannelMode, rowKey: string): SalesOrderRow => {
    const unitOpts = getProductUnitOptions(product, s.units, s.wholesalePackUnits, mode);
    const preferred =
      mode === 'wholesale' && product?.wholesaleUnit
        ? unitOpts.find((u) => u.short.toLowerCase() === product.wholesaleUnit?.toLowerCase()) || unitOpts[0]
        : unitOpts.find((u) => u.short.toLowerCase() === (product?.unit || 'pc').toLowerCase()) || unitOpts[0];

    return {
      rowKey,
      productId: product?.id || '',
      saleMode: mode,
      unitCategory: preferred?.unitCategory || 'Count',
      unitShort: preferred?.short || product?.unit || 'pc',
      customFactorInput: String(preferred?.factor || 1),
      qty: 1,
      qtyInput: '1',
      discountMode: 'amount',
      discountValue: '0',
    };
  };

  const [rows, setRows] = useState<SalesOrderRow[]>(() => {
    const prefillItems =
      editingSale && editingSale.items.length > 0
        ? editingSale.items
        : sourceQuote?.items && sourceQuote.items.length > 0
        ? sourceQuote.items
        : null;
    if (prefillItems) {
      return prefillItems.map((it, idx) => ({
        rowKey: `row-edit-${idx + 1}`,
        productId: it.productId,
        saleMode: it.saleMode || orderChannel,
        unitCategory: it.unitCategory || 'Count',
        unitShort: it.unitShort || 'pc',
        customFactorInput: it.unitFactor ? String(it.unitFactor) : undefined,
        qty: Math.max(1, it.qty),
        qtyInput: String(Math.max(1, it.qty)),
        customPurchaseCostInput: it.purchaseCost !== undefined ? String(it.purchaseCost) : undefined,
        customSellingPriceInput:
          it.retailCost !== undefined ? String(it.retailCost) : it.price !== undefined ? String(it.price) : undefined,
        discountMode: it.discountType || 'amount',
        discountValue: String(it.discountValue ?? it.unitDiscount ?? 0),
      }));
    }
    return [createRowDefaults(firstAvailableProduct, orderChannel, 'row-1')];
  });

  // Active inline draft for computed columns (Net Unit, Disc. Total, Total Cost)
  const [cellDraft, setCellDraft] = useState<{
    rowKey: string;
    field: 'netUnit' | 'discTotal' | 'totalCost';
    value: string;
  } | null>(null);

  // Quick product barcode/SKU search bar state
  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);

  // Quick Add Customer Modal state
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustCreditLimit, setNewCustCreditLimit] = useState('0');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const rowSeq = useRef(
    editingSale ? editingSale.items.length + 2 : sourceQuote?.items?.length ? sourceQuote.items.length + 2 : 2
  );

  useEffect(() => {
    if (!editingSale) setOrderNumber(nextInvoiceNumber);
  }, [nextInvoiceNumber, editingSale]);

  useEffect(() => {
    if (editingSale || sourceQuote) return;
    setRows((prev) =>
      prev.map((r) => {
        const prod = channelProducts.find((p) => p.id === r.productId);
        if (!prod) {
          return createRowDefaults(undefined, orderChannel, r.rowKey);
        }
        return createRowDefaults(prod, orderChannel, r.rowKey);
      })
    );
  }, [orderChannel, editingSale, sourceQuote]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const quickFilteredProducts = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return channelProducts.slice(0, 12);
    return channelProducts.filter((p) =>
      `${p.name} ${p.sku} ${p.barcode} ${p.id} ${p.brand}`.toLowerCase().includes(q)
    );
  }, [channelProducts, quickQuery]);

  const allowNegativeStock = Boolean(s.business.allowNegativeStock);

  const handleQuickAddProduct = (product: Product) => {
    if (product.status !== 'active') {
      toast.error(`${product.name} is inactive and cannot be added.`);
      return;
    }
    if (!allowNegativeStock && product.trackInventory !== false && product.stock <= 0 && !editingSale) {
      toast.error(`${product.name} is out of stock.`);
      return;
    }
    setRows((prev) => {
      const existingIdx = prev.findIndex((r) => r.productId === product.id);
      if (existingIdx >= 0) {
        return prev.map((r, i) =>
          i === existingIdx ? { ...r, qty: r.qty + 1, qtyInput: String(r.qty + 1) } : r
        );
      }
      const emptyIdx = prev.findIndex((r) => !r.productId);
      if (emptyIdx >= 0) {
        return prev.map((r, i) => (i === emptyIdx ? createRowDefaults(product, orderChannel, r.rowKey) : r));
      }
      rowSeq.current += 1;
      return [...prev, createRowDefaults(product, orderChannel, `row-${rowSeq.current}`)];
    });
    setQuickQuery('');
    setQuickOpen(false);
  };

  const addEmptyRow = () => {
    rowSeq.current += 1;
    setRows((prev) => [...prev, createRowDefaults(undefined, orderChannel, `row-${rowSeq.current}`)]);
  };

  const duplicateRow = (rowKey: string) => {
    const target = rows.find((r) => r.rowKey === rowKey);
    if (!target) return;
    rowSeq.current += 1;
    setRows((prev) => [...prev, { ...target, rowKey: `row-${rowSeq.current}` }]);
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.rowKey !== rowKey);
      return next.length > 0 ? next : [createRowDefaults(undefined, orderChannel, `row-${++rowSeq.current}`)];
    });
  };

  // Compute exact unit-scaled line-by-line values & order summary
  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const product = channelProducts.find((p) => p.id === row.productId);
      const unitOptions = getProductUnitOptions(product, s.units, s.wholesalePackUnits, orderChannel);
      const categories = Array.from(new Set(unitOptions.map((u) => u.unitCategory)));
      const unitsForCat = unitOptions.filter((u) => u.unitCategory === row.unitCategory);
      const activeUnit =
        unitOptions.find((u) => u.short.toLowerCase() === row.unitShort.toLowerCase()) ||
        unitsForCat[0] ||
        unitOptions[0];
      const defaultFactor = activeUnit?.factor || 1;
      const parsedCustomFactor = Number(row.customFactorInput);
      const factor =
        row.customFactorInput !== undefined &&
        Number.isFinite(parsedCustomFactor) &&
        parsedCustomFactor > 0
          ? parsedCustomFactor
          : defaultFactor;

      const qty = Math.max(1, Number(row.qty) || 1);
      const baseQty = +(qty * factor).toFixed(4);

      const basePurchase = product ? Number(product.purchasePrice) || 0 : 0;
      const baseSelling = product
        ? row.saleMode === 'wholesale'
          ? resolveWholesaleBasePrice(product, baseQty)
          : Number(product.price) || 0
        : 0;

      const defaultPurchaseCost = +(basePurchase * factor).toFixed(2);
      const defaultSellingCost = +(baseSelling * factor).toFixed(2);

      const parsedCustomPurchase =
        row.customPurchaseCostInput !== undefined && row.customPurchaseCostInput.trim() !== ''
          ? Number(row.customPurchaseCostInput)
          : NaN;
      const purchaseCost =
        Number.isFinite(parsedCustomPurchase) && parsedCustomPurchase >= 0
          ? +parsedCustomPurchase.toFixed(2)
          : defaultPurchaseCost;

      const parsedCustomSelling =
        row.customSellingPriceInput !== undefined && row.customSellingPriceInput.trim() !== ''
          ? Number(row.customSellingPriceInput)
          : NaN;
      const retailCost =
        Number.isFinite(parsedCustomSelling) && parsedCustomSelling >= 0
          ? +parsedCustomSelling.toFixed(2)
          : defaultSellingCost;

      const rawDiscount = Math.max(0, Number(row.discountValue) || 0);
      const unitDiscountRaw =
        row.discountMode === 'percent' ? retailCost * (Math.min(100, rawDiscount) / 100) : rawDiscount;
      const unitDiscount = Math.min(retailCost, +unitDiscountRaw.toFixed(2));
      const unitCost = +Math.max(0, retailCost - unitDiscount).toFixed(2);
      const rowTotalDiscount = +(unitDiscount * qty).toFixed(2);
      const rowTotalCost = +(unitCost * qty).toFixed(2);
      const rowPurchaseTotal = +(purchaseCost * qty).toFixed(2);
      const rowRetailTotal = +(retailCost * qty).toFixed(2);
      const exceedsStock = Boolean(product && product.trackInventory !== false && baseQty > product.stock);

      return {
        ...row,
        product,
        unitCategories: categories,
        unitsInCategory: unitsForCat.length > 0 ? unitsForCat : unitOptions,
        activeUnit,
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
  }, [rows, channelProducts, s.units, s.wholesalePackUnits, orderChannel]);

  const summary = useMemo(() => {
    const valid = computedRows.filter((r) => Boolean(r.product));
    const subtotal = +valid.reduce((sum, r) => sum + r.rowRetailTotal, 0).toFixed(2);
    const totalPurchaseCost = +valid.reduce((sum, r) => sum + r.rowPurchaseTotal, 0).toFixed(2);
    const totalRetailCost = subtotal;
    const totalItemDiscount = +valid.reduce((sum, r) => sum + r.rowTotalDiscount, 0).toFixed(2);
    const netAfterItemDiscounts = +Math.max(0, subtotal - totalItemDiscount).toFixed(2);

    const rawOrderDisc = Math.max(0, Number(orderDiscountInput) || 0);
    const additionalOrderDiscount =
      orderDiscountMode === 'percent'
        ? +(netAfterItemDiscounts * (Math.min(100, rawOrderDisc) / 100)).toFixed(2)
        : +Math.min(netAfterItemDiscounts, rawOrderDisc).toFixed(2);

    const taxableBase = +Math.max(0, netAfterItemDiscounts - additionalOrderDiscount).toFixed(2);
    const rawTax = Math.max(0, Number(taxInput) || 0);
    const taxAmount =
      taxMode === 'percent' ? +(taxableBase * (rawTax / 100)).toFixed(2) : +rawTax.toFixed(2);

    const shippingAmount = +Math.max(0, Number(shippingInput) || 0).toFixed(2);
    const grandTotal = +Math.max(
      0,
      subtotal - totalItemDiscount - additionalOrderDiscount + taxAmount + shippingAmount
    ).toFixed(2);

    const revenueExclTaxShipping = +Math.max(0, grandTotal - taxAmount - shippingAmount).toFixed(2);
    const totalProfit = +(revenueExclTaxShipping - totalPurchaseCost).toFixed(2);
    const marginPercent =
      revenueExclTaxShipping > 0 ? +((totalProfit / revenueExclTaxShipping) * 100).toFixed(1) : 0;

    return {
      subtotal,
      totalPurchaseCost,
      totalRetailCost,
      totalItemDiscount,
      additionalOrderDiscount,
      taxAmount,
      shippingAmount,
      grandTotal,
      totalProfit,
      marginPercent,
      validCount: valid.length,
    };
  }, [computedRows, orderDiscountInput, orderDiscountMode, taxInput, taxMode, shippingInput]);

  const handleSaveNewCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCustName.trim();
    const cleanPhone = newCustPhone.trim();
    if (!cleanName || !cleanPhone) {
      toast.error('Customer name and phone number are required');
      return;
    }
    const created = app.upsertCustomer({
      name: cleanName,
      phone: cleanPhone,
      email: newCustEmail.trim(),
      address: newCustAddress.trim(),
      groupId: s.customerGroups[0]?.id || '',
      openingBalance: 0,
      creditLimit: Number(newCustCreditLimit) || 0,
      notes: 'Created from Business Add Sales',
      loyaltyPoints: 0,
    });
    setCustomerId(created.id);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustEmail('');
    setNewCustAddress('');
    setNewCustCreditLimit('0');
    setCustModalOpen(false);
    toast.success(`${created.name} added & selected`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const activeItems = computedRows.filter((r) => Boolean(r.product));
    if (activeItems.length === 0) {
      toast.error('Please select at least one product to create the sales order.');
      return;
    }

    const inactiveItem = activeItems.find((r) => r.product && r.product.status !== 'active');
    if (inactiveItem?.product) {
      toast.error(`${inactiveItem.product.name} is inactive and cannot be sold.`);
      return;
    }

    if (!allowNegativeStock && !editingSale) {
      const overStock = activeItems.find(
        (r) => r.product && r.product.trackInventory !== false && (r.product.stock <= 0 || r.exceedsStock)
      );
      if (overStock?.product) {
        toast.error(
          `Insufficient stock for ${overStock.product.name}: available ${overStock.product.stock} ${overStock.product.unit}, requested ${overStock.baseQty} ${overStock.product.unit}. Enable Negative Stock in Settings to override.`
        );
        return;
      }
    }

    if (!orderDate) {
      toast.error('Order date is required.');
      return;
    }

    const isCreditSale = paymentStatus === 'unpaid' || paymentStatus === 'partial' || payMethod === 'credit';
    if (isCreditSale && customerId === 'walk-in') {
      toast.error('Partial, unpaid, or credit sales require selecting or registering a customer.');
      setCustModalOpen(true);
      return;
    }

    let payNow = 0;
    if (paymentStatus === 'paid' && payMethod !== 'credit') {
      payNow = summary.grandTotal;
    } else if (paymentStatus === 'partial' && payMethod !== 'credit') {
      payNow = Math.min(summary.grandTotal, Math.max(0, Number(paidAmt) || 0));
      if (payNow <= 0) {
        toast.error('Enter the partial payment amount received.');
        return;
      }
    }

    const saleItems: SaleLineItem[] = activeItems.map((r) => ({
      productId: r.product!.id,
      name: r.product!.name,
      sku: r.product!.sku,
      qty: r.qty,
      saleMode: r.saleMode,
      unitCategory: r.unitCategory,
      unitShort: r.activeUnit?.short || r.product!.unit,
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
      payMethod === 'zaad'
        ? 'acc-zaad'
        : payMethod === 'edahab'
        ? 'acc-edahab'
        : payMethod === 'bank' || payMethod === 'card'
        ? 'acc-bank'
        : 'acc-cash';

    const selectedSupplier = supplierId ? s.suppliers.find((sp) => sp.id === supplierId) : undefined;
    const selectedCustomer = s.customers.find((c) => c.id === customerId);

    setIsSubmitting(true);
    try {
      if (editingSale) {
        const netSubtotal = +(saleItems.reduce((sum, it) => sum + (it.qty * it.price - it.discount), 0)).toFixed(2);
        const nextStatus: Sale['status'] =
          payNow >= summary.grandTotal - 0.005 ? 'paid' : payNow > 0 ? 'partial' : 'unpaid';
        app.updateSale(editingSale.id, {
          number: orderNumber.trim() || editingSale.number,
          date: orderDate ? new Date(`${orderDate}T12:00:00`).toISOString() : editingSale.date,
          customerId,
          customerName: selectedCustomer?.name || 'Walk-in customer',
          customerPhone: selectedCustomer?.phone,
          supplierId: selectedSupplier?.id,
          supplierName: selectedSupplier ? selectedSupplier.company || selectedSupplier.name : undefined,
          branchId: resolveTargetBranchId(app.state, branchId),
          employee: salesman,
          saleMode: orderChannel,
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
          payments:
            payNow > 0 && payMethod !== 'credit'
              ? [{ method: payMethod, amount: payNow, accountId, date: orderDate }]
              : [],
          status: nextStatus,
          orderStatus,
          notes: notes.trim(),
        });
        logAudit('Sale Updated', 'Sales', `Updated ${orderNumber || editingSale.number} (${fm(summary.grandTotal)})`);
        toast.success(`Sales order ${orderNumber || editingSale.number} updated`);
        navigate(`/business/sales/detail/${editingSale.id}`);
        return;
      }

      const created = app.createSale({
        number: orderNumber.trim() || undefined,
        date: orderDate,
        customerId,
        supplierId: selectedSupplier?.id,
        supplierName: selectedSupplier ? selectedSupplier.company || selectedSupplier.name : undefined,
        branchId: resolveTargetBranchId(app.state, branchId),
        employee: salesman,
        createdBy: activeUser.name || s.session.name || 'Owner',
        saleMode: orderChannel,
        items: saleItems,
        grossSubtotal: summary.subtotal,
        itemDiscountTotal: summary.totalItemDiscount,
        discount: summary.additionalOrderDiscount,
        tax: summary.taxAmount,
        shipping: summary.shippingAmount,
        totalPurchaseCost: summary.totalPurchaseCost,
        expectedProfit: summary.totalProfit,
        orderStatus,
        payments:
          payNow > 0 && payMethod !== 'credit'
            ? [{ method: payMethod, amount: payNow, accountId, date: orderDate }]
            : [],
        notes: notes.trim(),
      });

      if (sourceQuote && sourceQuote.status !== 'accepted') {
        updateQuotationStatus(sourceQuote.id, 'accepted');
      }

      logAudit(
        'Sale Created',
        'Sales',
        `Created ${created.number} (${created.saleMode || orderChannel}) · ${created.customerName} · ${fm(created.total)}`
      );
      toast.success(`Sales order ${created.number} saved (${fm(created.total)})`);
      navigate(`/business/sales/detail/${created.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save sales order';
      toast.error(msg);
      setIsSubmitting(false);
    }
  };

  const selectedCustomerObj = s.customers.find((c) => c.id === customerId);
  const customerOpenDebt = useMemo(() => {
    if (!selectedCustomerObj) return 0;
    return s.debts
      .filter((d) => d.type === 'receivable' && d.partyId === selectedCustomerObj.id)
      .reduce((sum, d) => sum + Math.max(0, d.original - d.paid), 0);
  }, [s.debts, selectedCustomerObj]);

  const paidNowPreview =
    paymentStatus === 'paid' && payMethod !== 'credit'
      ? summary.grandTotal
      : paymentStatus === 'partial' && payMethod !== 'credit'
      ? Math.min(summary.grandTotal, Math.max(0, Number(paidAmt) || 0))
      : 0;
  const balanceDuePreview = Math.max(0, +(summary.grandTotal - paidNowPreview).toFixed(2));
  const stockAlerts = computedRows.filter((r) => r.exceedsStock && r.product);

  return (
    <div className="w-full">
      <form
        onSubmit={handleSubmit}
        className="w-full gp-card rounded-2xl border border-border bg-card shadow-lg overflow-hidden flex flex-col"
      >
        {/* Top Modal-Style Header */}
        <div className="px-4 py-4 sm:px-6 border-b border-border flex flex-wrap items-center justify-between gap-3 sm:gap-4 bg-card">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              {editingSale
                ? `Edit ${orderChannel === 'wholesale' ? 'Wholesale' : 'Retail'} Sale · ${editingSale.number}`
                : orderChannel === 'wholesale'
                ? 'Add Wholesale Sale'
                : 'Add Retail Sale'}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2">
              <span>Ref: <strong className="text-foreground tabular">{orderNumber || nextInvoiceNumber}</strong></span>
              <span aria-hidden="true">·</span>
              <span>
                Branch:{' '}
                <strong className="text-foreground">
                  {s.branches.find((b) => b.id === branchId)?.name || 'Main Branch'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>{summary.validCount} item{summary.validCount === 1 ? '' : 's'}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide border ${
                orderChannel === 'wholesale'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-accent text-accent-foreground border-primary/25'
              }`}
            >
              {orderChannel === 'wholesale' ? 'Wholesale Sale' : 'Retail Sale'}
            </span>

            <button
              type="button"
              onClick={() => navigate('/business/sales/all')}
              aria-label="Close Add Sales"
              title="Close and return to sales list"
              className="h-8 w-8 rounded-full bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-6 space-y-6">
          {/* Customer & Order Top Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <SearchableCustomerSelect
                    customers={s.customers}
                    value={customerId}
                    onChange={setCustomerId}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCustModalOpen(true)}
                  title="Add New Customer"
                  aria-label="Add New Customer"
                  className="h-10 w-10 rounded-lg bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Order Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="">Direct Retail / Wholesale</option>
                {s.suppliers.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.company || sp.name} {sp.company && sp.name ? `(${sp.name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Order Reference, Branch, Salesman, Payment Status & Order Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Sales Order Ref / Invoice #</label>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder={nextInvoiceNumber}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground tabular focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Branch</label>
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  app.setActiveBranch(e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                {s.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Salesman</label>
              <select
                value={salesman}
                onChange={(e) => setSalesman(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value={activeUser.name}>{activeUser.name}</option>
                {s.employees
                  .filter((emp) => emp.name !== activeUser.name)
                  .map((emp) => (
                    <option key={emp.id} value={emp.name}>
                      {emp.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Payment Status <span className="text-rose-500">*</span>
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => {
                  const next = e.target.value as PaymentStatusOption;
                  setPaymentStatus(next);
                  if (next === 'unpaid') {
                    setPayMethod('credit');
                  } else if (payMethod === 'credit') {
                    setPayMethod('cash');
                  }
                }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial Payment</option>
                <option value="unpaid">Unpaid / Credit</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Order Status <span className="text-rose-500">*</span>
              </label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as OrderStatusOption)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="completed">Completed</option>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="draft">Draft (Hold Stock)</option>
              </select>
            </div>
          </div>

          {selectedCustomerObj && (
            <div className="rounded-xl border border-border bg-muted/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-foreground">{selectedCustomerObj.name}</span>
                {selectedCustomerObj.phone && <span className="text-muted-foreground">{selectedCustomerObj.phone}</span>}
                {selectedCustomerObj.address && <span className="text-muted-foreground">· {selectedCustomerObj.address}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular">
                <span>
                  Open Balance:{' '}
                  <strong className={customerOpenDebt > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}>
                    {fm(customerOpenDebt)}
                  </strong>
                </span>
                <span>
                  Credit Limit: <strong className="text-foreground">{fm(selectedCustomerObj.creditLimit)}</strong>
                </span>
                <span>
                  Points: <strong className="text-primary">{selectedCustomerObj.loyaltyPoints || 0}</strong>
                </span>
              </div>
            </div>
          )}

          {stockAlerts.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Stock warning:{' '}
                <strong>
                  {stockAlerts.map((r) => `${r.product!.name} (need ${r.baseQty}, avail ${r.product!.stock} ${r.product!.unit})`).join(', ')}
                </strong>
              </span>
            </div>
          )}

          {/* Quick Product Search / Barcode Bar */}
          <div ref={quickSearchRef} className="space-y-1.5 relative">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1">
              Product <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={quickQuery}
                onFocus={() => setQuickOpen(true)}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  setQuickOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const q = quickQuery.trim().toLowerCase();
                    const exact = channelProducts.find(
                      (p) =>
                        p.barcode?.toLowerCase() === q ||
                        p.sku?.toLowerCase() === q ||
                        p.id.toLowerCase() === q
                    );
                    const candidate =
                      exact || quickFilteredProducts.find((p) => p.status === 'active' && p.stock > 0);
                    if (candidate) {
                      handleQuickAddProduct(candidate);
                    } else {
                      toast.error('No active in-stock product matched your search.');
                    }
                  }
                }}
                placeholder="Please type product name, SKU, barcode, or product code and select"
                className="h-10 w-full rounded-lg border border-input bg-background pl-3.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
              <Barcode className="h-4 w-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {quickOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl max-h-64 overflow-y-auto divide-y divide-border/50">
                {quickFilteredProducts.map((p) => {
                  const unavailable = p.status !== 'active' || p.stock <= 0;
                  const unitPrice =
                    orderChannel === 'wholesale' && p.wholesalePrice > 0 ? p.wholesalePrice : p.price;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => handleQuickAddProduct(p)}
                      className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-3 ${
                        unavailable
                          ? 'opacity-50 cursor-not-allowed bg-muted/30'
                          : 'hover:bg-muted/70 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          SKU: {p.sku || '—'} · Retail: {fm(p.price)} · Wholesale: {fm(p.wholesalePrice || p.price)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold text-foreground tabular">{fm(unitPrice)}</div>
                        <div
                          className={`text-xs font-medium tabular ${
                            p.status !== 'active' || p.stock <= 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {p.status !== 'active'
                            ? 'Inactive'
                            : p.stock <= 0
                            ? 'Out of stock'
                            : `${p.stock} ${p.unit || 'pc'} available`}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {quickFilteredProducts.length === 0 && (
                  <div className="px-4 py-5 text-center text-xs text-muted-foreground">
                    No products found matching "{quickQuery}".
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Clean Horizontal Sales Invoice Product Items Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground lg:hidden">
              <span>Line Items ({summary.validCount})</span>
              <span>Swipe horizontally to inspect all invoice columns →</span>
            </div>
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1320px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-border text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-2.5 w-[36px] text-center">#</th>
                      <th className="py-3 px-2.5 min-w-[235px]">Product</th>
                      <th className="py-3 px-2 w-[145px]">Category Unit</th>
                      <th className="py-3 px-2 w-[175px]">Unit</th>
                      <th className="py-3 px-2 w-[84px] text-right">Qty</th>
                      <th className="py-3 px-2 w-[116px] text-right whitespace-nowrap">Purchase Cost</th>
                      <th className="py-3 px-2 w-[120px] text-right whitespace-nowrap">
                        {orderChannel === 'wholesale' ? 'Wholesale Price' : 'Retail Price'}
                      </th>
                      <th className="py-3 px-2 w-[136px]">Item Discount</th>
                      <th className="py-3 px-2 w-[114px] text-right whitespace-nowrap">Net Unit</th>
                      <th className="py-3 px-2 w-[110px] text-right whitespace-nowrap">Disc. Total</th>
                      <th className="py-3 px-2 w-[118px] text-right whitespace-nowrap">Total Cost</th>
                      <th className="py-3 px-2 w-[78px] text-center" aria-label="Actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-sm bg-card">
                    {computedRows.map((row, rowIdx) => (
                      <tr key={row.rowKey} className="align-middle hover:bg-muted/20 transition-colors">
                        {/* # */}
                        <td className="px-2.5 py-3 text-center text-xs font-bold text-muted-foreground tabular">
                          {rowIdx + 1}
                        </td>

                        {/* 1. Product */}
                        <td className="px-2.5 py-2.5">
                          <SearchableProductSelect
                            products={channelProducts}
                            value={row.productId}
                            saleMode={orderChannel}
                            fm={fm}
                            onSelect={(prod) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? createRowDefaults(prod, orderChannel, r.rowKey) : r
                                )
                              )
                            }
                          />
                          {row.product && (
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] tabular">
                              <span
                                className={
                                  row.exceedsStock
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : 'text-muted-foreground'
                                }
                              >
                                Avail: {row.product.stock} {row.product.unit || 'pc'}
                                {row.exceedsStock && ` · Needs ${row.baseQty} ${row.product.unit}`}
                              </span>
                              <span className="text-muted-foreground">
                                {row.baseQty} {row.product.unit}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* 2. Category Unit (Separate Invoice Column) */}
                        <td className="px-2 py-2.5">
                          <select
                            aria-label="Category Unit"
                            value={row.unitCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const unitOpts = getProductUnitOptions(row.product, s.units, s.wholesalePackUnits, orderChannel);
                              const firstInCat = unitOpts.find((u) => u.unitCategory === nextCat) || unitOpts[0];
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey
                                    ? {
                                        ...r,
                                        saleMode: orderChannel,
                                        unitCategory: nextCat,
                                        unitShort: firstInCat.short,
                                        customFactorInput: String(firstInCat.factor || 1),
                                        customPurchaseCostInput: undefined,
                                        customSellingPriceInput: undefined,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          >
                            {row.unitCategories.map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                        </td>

                        {/* 3. Unit (Separate Invoice Column — open editable pack number for Retail & Wholesale) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <select
                              aria-label="Unit"
                              value={row.activeUnit?.short || row.unitShort}
                              onChange={(e) => {
                                const nextShort = e.target.value;
                                const nextOpt = row.unitsInCategory.find(
                                  (u) => u.short.toLowerCase() === nextShort.toLowerCase()
                                );
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? {
                                          ...r,
                                          saleMode: orderChannel,
                                          unitShort: nextShort,
                                          customFactorInput: String(nextOpt?.factor || 1),
                                          customPurchaseCostInput: undefined,
                                          customSellingPriceInput: undefined,
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="h-full bg-muted/40 border-r border-border px-1.5 text-xs font-semibold text-foreground focus:outline-none shrink-0"
                            >
                              {row.unitsInCategory.map((u) => (
                                <option key={u.short} value={u.short}>
                                  {u.short.toUpperCase()}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={0.01}
                              step="any"
                              aria-label="Unit Quantity"
                              value={
                                row.customFactorInput !== undefined
                                  ? row.customFactorInput
                                  : String(row.factor)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? {
                                          ...r,
                                          customFactorInput: val,
                                          customPurchaseCostInput: undefined,
                                          customSellingPriceInput: undefined,
                                        }
                                      : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customFactorInput);
                                if (!Number.isFinite(parsed) || parsed <= 0) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            customFactorInput: String(row.activeUnit?.factor || 1),
                                          }
                                        : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent px-2 text-xs font-bold text-right tabular text-foreground focus:outline-none"
                            />
                            <span className="pr-2 text-[11px] font-medium text-muted-foreground shrink-0">
                              {row.product?.unit || 'pc'}
                            </span>
                          </div>
                        </td>

                        {/* 5. Qty (Separate Invoice Column) */}
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            aria-label="Qty"
                            value={row.qtyInput !== undefined ? row.qtyInput : String(row.qty)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed = Math.floor(Number(raw));
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey
                                    ? {
                                        ...r,
                                        qtyInput: raw,
                                        qty: Number.isFinite(parsed) && parsed >= 1 ? parsed : r.qty,
                                      }
                                    : r
                                )
                              );
                            }}
                            onBlur={() => {
                              const parsed = Math.floor(Number(row.qtyInput));
                              const safe = Number.isFinite(parsed) && parsed >= 1 ? parsed : Math.max(1, row.qty);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? { ...r, qty: safe, qtyInput: String(safe) } : r
                                )
                              );
                            }}
                            className={`h-9 w-full rounded-lg border bg-background px-2 text-sm font-semibold text-right tabular focus:outline-none focus:ring-2 focus:ring-primary/25 ${
                              row.exceedsStock
                                ? 'border-amber-500 text-amber-700 dark:text-amber-300'
                                : 'border-input text-foreground'
                            }`}
                          />
                        </td>

                        {/* 6. Purchase Cost (Editable) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Purchase Cost"
                              value={
                                row.customPurchaseCostInput !== undefined
                                  ? row.customPurchaseCostInput
                                  : row.purchaseCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, customPurchaseCostInput: val } : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customPurchaseCostInput);
                                if (
                                  row.customPurchaseCostInput === undefined ||
                                  row.customPurchaseCostInput.trim() === '' ||
                                  !Number.isFinite(parsed) ||
                                  parsed < 0
                                ) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, customPurchaseCostInput: undefined } : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent text-xs font-medium text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        {/* 7. Retail / Wholesale Price (Editable) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label={orderChannel === 'wholesale' ? 'Wholesale Price' : 'Retail Price'}
                              value={
                                row.customSellingPriceInput !== undefined
                                  ? row.customSellingPriceInput
                                  : row.retailCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, customSellingPriceInput: val } : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customSellingPriceInput);
                                if (
                                  row.customSellingPriceInput === undefined ||
                                  row.customSellingPriceInput.trim() === '' ||
                                  !Number.isFinite(parsed) ||
                                  parsed < 0
                                ) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, customSellingPriceInput: undefined } : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        {/* 8. Item Discount Input */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={row.discountValue}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, discountValue: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full h-full bg-transparent px-2 text-sm text-right tabular text-foreground focus:outline-none"
                            />
                            <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, discountMode: 'amount' } : r
                                    )
                                  )
                                }
                                className={`px-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  row.discountMode === 'amount'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                                title="Fixed discount per selected unit"
                              >
                                $
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, discountMode: 'percent' } : r
                                    )
                                  )
                                }
                                className={`px-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  row.discountMode === 'percent'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                                title="Percentage discount"
                              >
                                %
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* 9. Net Unit (Editable) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Net Unit"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'netUnit'
                                  ? cellDraft.value
                                  : row.unitCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'netUnit', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      if (r.rowKey !== row.rowKey) return r;
                                      if (parsed <= row.retailCost) {
                                        return {
                                          ...r,
                                          discountMode: 'amount',
                                          discountValue: String(+(row.retailCost - parsed).toFixed(2)),
                                        };
                                      }
                                      return {
                                        ...r,
                                        customSellingPriceInput: String(+parsed.toFixed(2)),
                                        discountMode: 'amount',
                                        discountValue: '0',
                                      };
                                    })
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        {/* 10. Disc. Total (Editable) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-rose-500 mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Disc. Total"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'discTotal'
                                  ? cellDraft.value
                                  : row.rowTotalDiscount.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'discTotal', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  const perUnit = +(parsed / Math.max(1, row.qty)).toFixed(2);
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, discountMode: 'amount', discountValue: String(perUnit) }
                                        : r
                                    )
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-rose-600 dark:text-rose-400 focus:outline-none"
                            />
                          </div>
                        </td>

                        {/* 11. Total Cost (Editable) */}
                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-semibold text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Total Cost"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'totalCost'
                                  ? cellDraft.value
                                  : row.rowTotalCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'totalCost', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  const targetUnitCost = +(parsed / Math.max(1, row.qty)).toFixed(2);
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      if (r.rowKey !== row.rowKey) return r;
                                      if (targetUnitCost <= row.retailCost) {
                                        return {
                                          ...r,
                                          discountMode: 'amount',
                                          discountValue: String(+(row.retailCost - targetUnitCost).toFixed(2)),
                                        };
                                      }
                                      return {
                                        ...r,
                                        customSellingPriceInput: String(targetUnitCost),
                                        discountMode: 'amount',
                                        discountValue: '0',
                                      };
                                    })
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-bold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        {/* 12. Duplicate & Remove */}
                        <td className="px-2 py-2.5 text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => duplicateRow(row.rowKey)}
                              title="Duplicate line"
                              aria-label="Duplicate line"
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowKey)}
                              title="Remove product"
                              aria-label="Remove product"
                              className="h-8 w-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <BizButton type="button" variant="outline" size="sm" onClick={addEmptyRow}>
                <Plus className="h-3.5 w-3.5" />
                Add Another Product
              </BizButton>
              <span className="text-xs text-muted-foreground">
                Prices &amp; Purchase Cost scale automatically by Unit Factor (e.g. Carton = 24 × Piece) · Stock deducts exact Base Units
              </span>
            </div>
          </div>

          {/* Lower Section: Adjustments & Notes + Sales Order Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_410px] gap-6 pt-2 border-t border-border items-start">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Order Tax ({taxMode === 'percent' ? '%' : '$'})
                  </label>
                  <div className="flex items-center h-10 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={taxInput}
                      onChange={(e) => setTaxInput(e.target.value)}
                      className="w-full h-full bg-transparent px-3 text-sm tabular text-foreground focus:outline-none"
                    />
                    <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTaxMode('percent')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          taxMode === 'percent' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaxMode('amount')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          taxMode === 'amount' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        $
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Additional Order Discount ({orderDiscountMode === 'percent' ? '%' : '$'})
                  </label>
                  <div className="flex items-center h-10 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={orderDiscountInput}
                      onChange={(e) => setOrderDiscountInput(e.target.value)}
                      className="w-full h-full bg-transparent px-3 text-sm tabular text-foreground focus:outline-none"
                    />
                    <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOrderDiscountMode('amount')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          orderDiscountMode === 'amount' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        $
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrderDiscountMode('percent')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          orderDiscountMode === 'percent' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        %
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Shipping ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={shippingInput}
                    onChange={(e) => setShippingInput(e.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm tabular text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Payment Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => {
                      const m = e.target.value as PaymentMethod;
                      setPayMethod(m);
                      if (m === 'credit') setPaymentStatus('unpaid');
                      else if (paymentStatus === 'unpaid') setPaymentStatus('paid');
                    }}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  >
                    <option value="cash">Cash</option>
                    <option value="zaad">Zaad</option>
                    <option value="edahab">eDahab</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="credit">On Credit (Receivable)</option>
                  </select>
                </div>

                {paymentStatus === 'partial' && payMethod !== 'credit' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Paid Amount Now ($)</label>
                    <input
                      type="number"
                      min={0}
                      max={summary.grandTotal}
                      step="0.01"
                      value={paidAmt}
                      onChange={(e) => setPaidAmt(e.target.value)}
                      placeholder={String(summary.grandTotal)}
                      className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm tabular text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Notes / Description</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional delivery instructions, wholesale pallet notes, or credit terms..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-y"
                />
              </div>
            </div>

            {/* Sales Order Summary */}
            <div className="rounded-xl border border-border overflow-hidden bg-card">
              <div className="px-4 py-2.5 bg-slate-100/90 dark:bg-slate-800/80 border-b border-border text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Sales Order Summary
              </div>
              <table className="w-full text-sm border-collapse">
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25 w-[55%]">Subtotal</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.subtotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Purchase Cost</td>
                    <td className="py-2.5 px-4 text-right font-medium text-muted-foreground tabular">
                      {fm(summary.totalPurchaseCost)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Retail / Gross Value</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.totalRetailCost)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Item Discount</td>
                    <td className="py-2.5 px-4 text-right font-medium text-rose-600 dark:text-rose-400 tabular">
                      {summary.totalItemDiscount > 0 ? `-${fm(summary.totalItemDiscount)}` : fm(0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Additional Order Discount</td>
                    <td className="py-2.5 px-4 text-right font-medium text-rose-600 dark:text-rose-400 tabular">
                      {summary.additionalOrderDiscount > 0 ? `-${fm(summary.additionalOrderDiscount)}` : fm(0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Tax</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.taxAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Shipping</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.shippingAmount)}
                    </td>
                  </tr>
                  <tr className="bg-primary/10 dark:bg-primary/15">
                    <td className="py-3 px-4 font-bold text-foreground">Grand Total</td>
                    <td className="py-3 px-4 text-right text-base font-extrabold text-primary tabular">
                      {fm(summary.grandTotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Paid Now ({payMethod.toUpperCase()})</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular">
                      {fm(paidNowPreview)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Balance Due</td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold tabular ${
                        balanceDuePreview > 0.01 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'
                      }`}
                    >
                      {fm(balanceDuePreview)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25 font-medium">
                      Total Profit / Expected Margin
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold tabular ${
                        summary.totalProfit >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fm(summary.totalProfit)} ({summary.marginPercent}%)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Bottom-Right Footer Actions */}
        <div className="px-4 py-4 sm:px-6 border-t border-border bg-muted/30 flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => navigate('/business/sales/all')}
            className="h-10 px-5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || summary.validCount === 0}
            className="h-10 px-6 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer"
          >
            {isSubmitting ? 'Saving...' : editingSale ? 'Update Sale' : 'Submit Sale'}
          </button>
        </div>
      </form>

      {/* Quick Add New Customer Modal */}
      <ModalDialog
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title="Add New Customer"
        subtitle="Register a customer immediately for this sales order or credit sale."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveNewCustomer} className="space-y-3.5">
          <BizInput
            label="Full Name *"
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder="e.g. Hodan Abdi"
            required
          />
          <BizInput
            label="Phone Number *"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder="+252 63 4000000"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BizInput
              label="Email"
              type="email"
              value={newCustEmail}
              onChange={(e) => setNewCustEmail(e.target.value)}
              placeholder="customer@email.com"
            />
            <BizInput
              label="Credit Limit ($)"
              type="number"
              min={0}
              step="0.01"
              value={newCustCreditLimit}
              onChange={(e) => setNewCustCreditLimit(e.target.value)}
            />
          </div>
          <BizInput
            label="Address"
            value={newCustAddress}
            onChange={(e) => setNewCustAddress(e.target.value)}
            placeholder="District / Street"
          />
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setCustModalOpen(false)}>
              Cancel
            </BizButton>
            <BizButton type="submit">
              <UserPlus className="h-4 w-4" />
              Save Customer
            </BizButton>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export function QuotationWorkspacePage() {
  const { id: editId } = useParams();
  const navigate = useNavigate();
  const { app, fm, activeUser, logAudit, quotations, addQuotation, updateQuotation } = useBusiness();
  const { scopedState: s } = scopeStateToBranch(app.state);

  const editingQuote = useMemo(
    () => (editId ? quotations.find((x) => x.id === editId) : undefined),
    [editId, quotations]
  );

  const [branchId, setBranchId] = useState<string>(() =>
    resolveTargetBranchId(app.state, editingQuote?.branchId)
  );

  useEffect(() => {
    if (!editingQuote && app.state.prefs.activeBranchId !== 'all') {
      setBranchId(resolveTargetBranchId(app.state));
    }
  }, [app.state.prefs.activeBranchId, app.state.branches, editingQuote]);

  const nextQuoteNumber = useMemo(() => {
    const maxNum = quotations.reduce((max, q) => {
      const m = parseInt(q.number.replace(/\D/g, ''), 10);
      return Number.isFinite(m) && m > max ? m : max;
    }, 401);
    return `QT-${maxNum + 1}`;
  }, [quotations]);

  const quoteChannel: ChannelMode =
    editingQuote?.saleMode === 'wholesale' || editingQuote?.saleMode === 'retail'
      ? editingQuote.saleMode
      : app.workspaceChannel;

  const channelProducts = useMemo(
    () => s.products.filter((p) => isProductInChannel(p, quoteChannel)),
    [s.products, quoteChannel]
  );

  const firstAvailableProduct = useMemo(
    () => channelProducts.find((p) => p.status === 'active' && p.stock > 0) || channelProducts.find((p) => p.status === 'active'),
    [channelProducts]
  );

  const defaultValidUntil = useMemo(() => {
    const d = new Date(Date.now() + 14 * 86400000);
    return d.toISOString().slice(0, 10);
  }, []);

  const [customerId, setCustomerId] = useState<string>(() => {
    if (editingQuote?.customerId) return editingQuote.customerId;
    if (editingQuote?.customer) {
      const byName = s.customers.find((c) => c.name.toLowerCase() === editingQuote.customer.toLowerCase());
      if (byName) return byName.id;
    }
    return 'walk-in';
  });
  const [quoteDate, setQuoteDate] = useState<string>(() =>
    editingQuote ? editingQuote.date.slice(0, 10) : new Date().toISOString().slice(0, 10)
  );
  const [validUntil, setValidUntil] = useState<string>(() =>
    editingQuote?.validUntil ? editingQuote.validUntil.slice(0, 10) : defaultValidUntil
  );
  const [supplierId, setSupplierId] = useState<string>(() => editingQuote?.supplierId || '');
  const [salesman, setSalesman] = useState<string>(
    () => editingQuote?.salesman || activeUser.name || s.session.name || 'Owner'
  );
  const [quoteNumber, setQuoteNumber] = useState<string>(() => editingQuote?.number || nextQuoteNumber);
  const [quoteStatus, setQuoteStatus] = useState<QuotationRecord['status']>(
    () => editingQuote?.status || 'sent'
  );
  const [notes, setNotes] = useState<string>(() => editingQuote?.notes || '');

  const [orderDiscountMode, setOrderDiscountMode] = useState<DiscountMode>('amount');
  const [orderDiscountInput, setOrderDiscountInput] = useState<string>(() =>
    editingQuote ? String(editingQuote.discount || 0) : '0'
  );
  const [taxMode, setTaxMode] = useState<DiscountMode>(() =>
    editingQuote && editingQuote.tax !== undefined ? 'amount' : 'percent'
  );
  const [taxInput, setTaxInput] = useState<string>(() =>
    editingQuote && editingQuote.tax !== undefined
      ? String(editingQuote.tax || 0)
      : String(s.business.taxRate || 0)
  );
  const [shippingInput, setShippingInput] = useState<string>(() =>
    editingQuote ? String(editingQuote.shipping || 0) : '0'
  );

  const createRowDefaults = (product: Product | undefined, mode: ChannelMode, rowKey: string): SalesOrderRow => {
    const unitOpts = getProductUnitOptions(product, s.units, s.wholesalePackUnits, mode);
    const preferred =
      mode === 'wholesale' && product?.wholesaleUnit
        ? unitOpts.find((u) => u.short.toLowerCase() === product.wholesaleUnit?.toLowerCase()) || unitOpts[0]
        : unitOpts.find((u) => u.short.toLowerCase() === (product?.unit || 'pc').toLowerCase()) || unitOpts[0];

    return {
      rowKey,
      productId: product?.id || '',
      saleMode: mode,
      unitCategory: preferred?.unitCategory || 'Count',
      unitShort: preferred?.short || product?.unit || 'pc',
      customFactorInput: String(preferred?.factor || 1),
      qty: 1,
      qtyInput: '1',
      discountMode: 'amount',
      discountValue: '0',
    };
  };

  const [rows, setRows] = useState<SalesOrderRow[]>(() => {
    if (editingQuote?.items && editingQuote.items.length > 0) {
      return editingQuote.items.map((it, idx) => ({
        rowKey: `qrow-edit-${idx + 1}`,
        productId: it.productId,
        saleMode: it.saleMode || quoteChannel,
        unitCategory: it.unitCategory || 'Count',
        unitShort: it.unitShort || 'pc',
        customFactorInput: it.unitFactor ? String(it.unitFactor) : undefined,
        qty: Math.max(1, it.qty),
        qtyInput: String(Math.max(1, it.qty)),
        customPurchaseCostInput: it.purchaseCost !== undefined ? String(it.purchaseCost) : undefined,
        customSellingPriceInput:
          it.retailCost !== undefined ? String(it.retailCost) : it.price !== undefined ? String(it.price) : undefined,
        discountMode: it.discountType || 'amount',
        discountValue: String(it.discountValue ?? it.unitDiscount ?? 0),
      }));
    }
    return [createRowDefaults(firstAvailableProduct, quoteChannel, 'qrow-1')];
  });

  const [cellDraft, setCellDraft] = useState<{
    rowKey: string;
    field: 'netUnit' | 'discTotal' | 'totalCost';
    value: string;
  } | null>(null);

  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);

  const [custModalOpen, setCustModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustCreditLimit, setNewCustCreditLimit] = useState('0');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const rowSeq = useRef(editingQuote?.items?.length ? editingQuote.items.length + 2 : 2);

  useEffect(() => {
    if (!editingQuote) setQuoteNumber(nextQuoteNumber);
  }, [nextQuoteNumber, editingQuote]);

  useEffect(() => {
    if (editingQuote) return;
    setRows((prev) =>
      prev.map((r) => {
        const prod = channelProducts.find((p) => p.id === r.productId);
        if (!prod) {
          return createRowDefaults(undefined, quoteChannel, r.rowKey);
        }
        return createRowDefaults(prod, quoteChannel, r.rowKey);
      })
    );
  }, [quoteChannel, editingQuote]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const quickFilteredProducts = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return channelProducts.slice(0, 12);
    return channelProducts.filter((p) =>
      `${p.name} ${p.sku} ${p.barcode} ${p.id} ${p.brand}`.toLowerCase().includes(q)
    );
  }, [channelProducts, quickQuery]);

  const handleQuickAddProduct = (product: Product) => {
    if (product.status !== 'active') {
      toast.error(`${product.name} is inactive and cannot be added.`);
      return;
    }
    setRows((prev) => {
      const existingIdx = prev.findIndex((r) => r.productId === product.id);
      if (existingIdx >= 0) {
        return prev.map((r, i) =>
          i === existingIdx ? { ...r, qty: r.qty + 1, qtyInput: String(r.qty + 1) } : r
        );
      }
      const emptyIdx = prev.findIndex((r) => !r.productId);
      if (emptyIdx >= 0) {
        return prev.map((r, i) => (i === emptyIdx ? createRowDefaults(product, quoteChannel, r.rowKey) : r));
      }
      rowSeq.current += 1;
      return [...prev, createRowDefaults(product, quoteChannel, `qrow-${rowSeq.current}`)];
    });
    setQuickQuery('');
    setQuickOpen(false);
  };

  const addEmptyRow = () => {
    rowSeq.current += 1;
    setRows((prev) => [...prev, createRowDefaults(undefined, quoteChannel, `qrow-${rowSeq.current}`)]);
  };

  const duplicateRow = (rowKey: string) => {
    const target = rows.find((r) => r.rowKey === rowKey);
    if (!target) return;
    rowSeq.current += 1;
    setRows((prev) => [...prev, { ...target, rowKey: `qrow-${rowSeq.current}` }]);
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.rowKey !== rowKey);
      return next.length > 0 ? next : [createRowDefaults(undefined, quoteChannel, `qrow-${++rowSeq.current}`)];
    });
  };

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const product = channelProducts.find((p) => p.id === row.productId);
      const unitOptions = getProductUnitOptions(product, s.units, s.wholesalePackUnits, quoteChannel);
      const categories = Array.from(new Set(unitOptions.map((u) => u.unitCategory)));
      const unitsForCat = unitOptions.filter((u) => u.unitCategory === row.unitCategory);
      const activeUnit =
        unitOptions.find((u) => u.short.toLowerCase() === row.unitShort.toLowerCase()) ||
        unitsForCat[0] ||
        unitOptions[0];
      const defaultFactor = activeUnit?.factor || 1;
      const parsedCustomFactor = Number(row.customFactorInput);
      const factor =
        row.customFactorInput !== undefined &&
        Number.isFinite(parsedCustomFactor) &&
        parsedCustomFactor > 0
          ? parsedCustomFactor
          : defaultFactor;

      const qty = Math.max(1, Number(row.qty) || 1);
      const baseQty = +(qty * factor).toFixed(4);

      const basePurchase = product ? Number(product.purchasePrice) || 0 : 0;
      const baseSelling = product
        ? row.saleMode === 'wholesale' && product.wholesalePrice > 0
          ? Number(product.wholesalePrice) || 0
          : Number(product.price) || 0
        : 0;

      const defaultPurchaseCost = +(basePurchase * factor).toFixed(2);
      const defaultSellingCost = +(baseSelling * factor).toFixed(2);

      const parsedCustomPurchase =
        row.customPurchaseCostInput !== undefined && row.customPurchaseCostInput.trim() !== ''
          ? Number(row.customPurchaseCostInput)
          : NaN;
      const purchaseCost =
        Number.isFinite(parsedCustomPurchase) && parsedCustomPurchase >= 0
          ? +parsedCustomPurchase.toFixed(2)
          : defaultPurchaseCost;

      const parsedCustomSelling =
        row.customSellingPriceInput !== undefined && row.customSellingPriceInput.trim() !== ''
          ? Number(row.customSellingPriceInput)
          : NaN;
      const retailCost =
        Number.isFinite(parsedCustomSelling) && parsedCustomSelling >= 0
          ? +parsedCustomSelling.toFixed(2)
          : defaultSellingCost;

      const rawDiscount = Math.max(0, Number(row.discountValue) || 0);
      const unitDiscountRaw =
        row.discountMode === 'percent' ? retailCost * (Math.min(100, rawDiscount) / 100) : rawDiscount;
      const unitDiscount = Math.min(retailCost, +unitDiscountRaw.toFixed(2));
      const unitCost = +Math.max(0, retailCost - unitDiscount).toFixed(2);
      const rowTotalDiscount = +(unitDiscount * qty).toFixed(2);
      const rowTotalCost = +(unitCost * qty).toFixed(2);
      const rowPurchaseTotal = +(purchaseCost * qty).toFixed(2);
      const rowRetailTotal = +(retailCost * qty).toFixed(2);
      const exceedsStock = Boolean(product && baseQty > product.stock);

      return {
        ...row,
        product,
        unitCategories: categories,
        unitsInCategory: unitsForCat.length > 0 ? unitsForCat : unitOptions,
        activeUnit,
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
  }, [rows, channelProducts, s.units, s.wholesalePackUnits, quoteChannel]);

  const summary = useMemo(() => {
    const valid = computedRows.filter((r) => Boolean(r.product));
    const subtotal = +valid.reduce((sum, r) => sum + r.rowRetailTotal, 0).toFixed(2);
    const totalPurchaseCost = +valid.reduce((sum, r) => sum + r.rowPurchaseTotal, 0).toFixed(2);
    const totalRetailCost = subtotal;
    const totalItemDiscount = +valid.reduce((sum, r) => sum + r.rowTotalDiscount, 0).toFixed(2);
    const netAfterItemDiscounts = +Math.max(0, subtotal - totalItemDiscount).toFixed(2);

    const rawOrderDisc = Math.max(0, Number(orderDiscountInput) || 0);
    const additionalOrderDiscount =
      orderDiscountMode === 'percent'
        ? +(netAfterItemDiscounts * (Math.min(100, rawOrderDisc) / 100)).toFixed(2)
        : +Math.min(netAfterItemDiscounts, rawOrderDisc).toFixed(2);

    const taxableBase = +Math.max(0, netAfterItemDiscounts - additionalOrderDiscount).toFixed(2);
    const rawTax = Math.max(0, Number(taxInput) || 0);
    const taxAmount =
      taxMode === 'percent' ? +(taxableBase * (rawTax / 100)).toFixed(2) : +rawTax.toFixed(2);

    const shippingAmount = +Math.max(0, Number(shippingInput) || 0).toFixed(2);
    const grandTotal = +Math.max(
      0,
      subtotal - totalItemDiscount - additionalOrderDiscount + taxAmount + shippingAmount
    ).toFixed(2);

    const revenueExclTaxShipping = +Math.max(0, grandTotal - taxAmount - shippingAmount).toFixed(2);
    const totalProfit = +(revenueExclTaxShipping - totalPurchaseCost).toFixed(2);
    const marginPercent =
      revenueExclTaxShipping > 0 ? +((totalProfit / revenueExclTaxShipping) * 100).toFixed(1) : 0;

    return {
      subtotal,
      totalPurchaseCost,
      totalRetailCost,
      totalItemDiscount,
      additionalOrderDiscount,
      taxAmount,
      shippingAmount,
      grandTotal,
      totalProfit,
      marginPercent,
      validCount: valid.length,
    };
  }, [computedRows, orderDiscountInput, orderDiscountMode, taxInput, taxMode, shippingInput]);

  const handleSaveNewCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCustName.trim();
    const cleanPhone = newCustPhone.trim();
    if (!cleanName || !cleanPhone) {
      toast.error('Customer name and phone number are required');
      return;
    }
    const created = app.upsertCustomer({
      name: cleanName,
      phone: cleanPhone,
      email: newCustEmail.trim(),
      address: newCustAddress.trim(),
      groupId: s.customerGroups[0]?.id || '',
      openingBalance: 0,
      creditLimit: Number(newCustCreditLimit) || 0,
      notes: 'Created from Business New Quotation',
      loyaltyPoints: 0,
    });
    setCustomerId(created.id);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustEmail('');
    setNewCustAddress('');
    setNewCustCreditLimit('0');
    setCustModalOpen(false);
    toast.success(`${created.name} added & selected`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const activeItems = computedRows.filter((r) => Boolean(r.product));
    if (activeItems.length === 0) {
      toast.error('Please select at least one product to create the quotation.');
      return;
    }
    if (!quoteDate || !validUntil) {
      toast.error('Quote date and valid-until date are required.');
      return;
    }

    const quoteItems: SaleLineItem[] = activeItems.map((r) => ({
      productId: r.product!.id,
      name: r.product!.name,
      sku: r.product!.sku,
      qty: r.qty,
      saleMode: r.saleMode,
      unitCategory: r.unitCategory,
      unitShort: r.activeUnit?.short || r.product!.unit,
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

    const selectedSupplier = supplierId ? s.suppliers.find((sp) => sp.id === supplierId) : undefined;
    const selectedCustomer = s.customers.find((c) => c.id === customerId);
    const resolvedBranchId = resolveTargetBranchId(app.state, branchId);
    const resolvedBranchName =
      app.state.branches.find((b) => b.id === resolvedBranchId)?.name || 'Main Branch';
    const netSubtotal = +(quoteItems.reduce((sum, it) => sum + (it.qty * it.price - it.discount), 0)).toFixed(2);
    const customerLabel = selectedCustomer?.name || editingQuote?.customer || 'Walk-in Customer';

    setIsSubmitting(true);
    try {
      const payload: Omit<QuotationRecord, 'id'> = {
        number: quoteNumber.trim() || nextQuoteNumber,
        customer: customerLabel,
        customerId: selectedCustomer?.id || (customerId === 'walk-in' ? 'walk-in' : undefined),
        customerPhone: selectedCustomer?.phone,
        supplierId: selectedSupplier?.id,
        supplierName: selectedSupplier ? selectedSupplier.company || selectedSupplier.name : undefined,
        salesman,
        saleMode: quoteChannel,
        date: quoteDate,
        validUntil,
        items: quoteItems,
        grossSubtotal: summary.subtotal,
        itemDiscountTotal: summary.totalItemDiscount,
        subtotal: netSubtotal,
        discount: summary.additionalOrderDiscount,
        tax: summary.taxAmount,
        shipping: summary.shippingAmount > 0 ? summary.shippingAmount : undefined,
        total: summary.grandTotal,
        totalPurchaseCost: summary.totalPurchaseCost,
        expectedProfit: summary.totalProfit,
        status: quoteStatus,
        branch: resolvedBranchName,
        branchId: resolvedBranchId,
        notes: notes.trim(),
      };

      if (editingQuote) {
        updateQuotation(editingQuote.id, payload);
        logAudit('Quotation Updated', 'Sales', `Updated ${payload.number} (${fm(payload.total)})`);
        toast.success(`Quotation ${payload.number} updated`);
      } else {
        const created = addQuotation(payload);
        logAudit(
          'Quotation Created',
          'Sales',
          `Created ${created.number} (${quoteChannel}) · ${created.customer} · ${fm(created.total)}`
        );
        toast.success(`Quotation ${created.number} saved (${fm(created.total)})`);
      }
      navigate('/business/sales/quotations');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save quotation';
      toast.error(msg);
      setIsSubmitting(false);
    }
  };

  const selectedCustomerObj = s.customers.find((c) => c.id === customerId);
  const customerOpenDebt = useMemo(() => {
    if (!selectedCustomerObj) return 0;
    return s.debts
      .filter((d) => d.type === 'receivable' && d.partyId === selectedCustomerObj.id)
      .reduce((sum, d) => sum + Math.max(0, d.original - d.paid), 0);
  }, [s.debts, selectedCustomerObj]);

  const stockAlerts = computedRows.filter((r) => r.exceedsStock && r.product);

  return (
    <div className="w-full">
      <form
        onSubmit={handleSubmit}
        className="w-full gp-card rounded-2xl border border-border bg-card shadow-lg overflow-hidden flex flex-col"
      >
        {/* Top Modal-Style Header */}
        <div className="px-4 py-4 sm:px-6 border-b border-border flex flex-wrap items-center justify-between gap-3 sm:gap-4 bg-card">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              {editingQuote
                ? `Edit ${quoteChannel === 'wholesale' ? 'Wholesale' : 'Retail'} Quotation · ${editingQuote.number}`
                : quoteChannel === 'wholesale'
                ? 'Add Wholesale Quotation'
                : 'Add Retail Quotation'}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2">
              <span>Ref: <strong className="text-foreground tabular">{quoteNumber || nextQuoteNumber}</strong></span>
              <span aria-hidden="true">·</span>
              <span>
                Branch:{' '}
                <strong className="text-foreground">
                  {s.branches.find((b) => b.id === branchId)?.name || 'Main Branch'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>{summary.validCount} item{summary.validCount === 1 ? '' : 's'}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide border ${
                quoteChannel === 'wholesale'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-accent text-accent-foreground border-primary/25'
              }`}
            >
              {quoteChannel === 'wholesale' ? 'Wholesale Quotation' : 'Retail Quotation'}
            </span>

            <button
              type="button"
              onClick={() => navigate('/business/sales/quotations')}
              aria-label="Close Add Quotation"
              title="Close and return to quotations list"
              className="h-8 w-8 rounded-full bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-6 space-y-6">
          {/* Customer & Quotation Dates Top Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <SearchableCustomerSelect
                    customers={s.customers}
                    value={customerId}
                    onChange={setCustomerId}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCustModalOpen(true)}
                  title="Add New Customer"
                  aria-label="Add New Customer"
                  className="h-10 w-10 rounded-lg bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Quote Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={quoteDate}
                onChange={(e) => setQuoteDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Valid Until <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>
          </div>

          {/* Quote Reference, Branch, Salesman, Supplier & Quotation Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Quotation Ref #</label>
              <input
                type="text"
                value={quoteNumber}
                onChange={(e) => setQuoteNumber(e.target.value)}
                placeholder={nextQuoteNumber}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground tabular focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Branch</label>
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  app.setActiveBranch(e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                {s.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Salesman</label>
              <select
                value={salesman}
                onChange={(e) => setSalesman(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value={activeUser.name}>{activeUser.name}</option>
                {s.employees
                  .filter((emp) => emp.name !== activeUser.name)
                  .map((emp) => (
                    <option key={emp.id} value={emp.name}>
                      {emp.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="">Direct Retail / Wholesale</option>
                {s.suppliers.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.company || sp.name} {sp.company && sp.name ? `(${sp.name})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Quote Status <span className="text-rose-500">*</span>
              </label>
              <select
                value={quoteStatus}
                onChange={(e) => setQuoteStatus(e.target.value as QuotationRecord['status'])}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="accepted">Accepted</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>

          {selectedCustomerObj && (
            <div className="rounded-xl border border-border bg-muted/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-foreground">{selectedCustomerObj.name}</span>
                {selectedCustomerObj.phone && <span className="text-muted-foreground">{selectedCustomerObj.phone}</span>}
                {selectedCustomerObj.address && <span className="text-muted-foreground">· {selectedCustomerObj.address}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular">
                <span>
                  Open Balance:{' '}
                  <strong className={customerOpenDebt > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}>
                    {fm(customerOpenDebt)}
                  </strong>
                </span>
                <span>
                  Credit Limit: <strong className="text-foreground">{fm(selectedCustomerObj.creditLimit)}</strong>
                </span>
                <span>
                  Points: <strong className="text-primary">{selectedCustomerObj.loyaltyPoints || 0}</strong>
                </span>
              </div>
            </div>
          )}

          {stockAlerts.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Stock notice (quoted quantities exceed current stock):{' '}
                <strong>
                  {stockAlerts.map((r) => `${r.product!.name} (quoted ${r.baseQty}, avail ${r.product!.stock} ${r.product!.unit})`).join(', ')}
                </strong>
              </span>
            </div>
          )}

          {/* Quick Product Search / Barcode Bar */}
          <div ref={quickSearchRef} className="space-y-1.5 relative">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1">
              Product <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={quickQuery}
                onFocus={() => setQuickOpen(true)}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  setQuickOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const q = quickQuery.trim().toLowerCase();
                    const exact = channelProducts.find(
                      (p) =>
                        p.barcode?.toLowerCase() === q ||
                        p.sku?.toLowerCase() === q ||
                        p.id.toLowerCase() === q
                    );
                    const candidate = exact || quickFilteredProducts.find((p) => p.status === 'active');
                    if (candidate) {
                      handleQuickAddProduct(candidate);
                    } else {
                      toast.error('No active product matched your search.');
                    }
                  }
                }}
                placeholder="Please type product name, SKU, barcode, or product code and select"
                className="h-10 w-full rounded-lg border border-input bg-background pl-3.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
              <Barcode className="h-4 w-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {quickOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl max-h-64 overflow-y-auto divide-y divide-border/50">
                {quickFilteredProducts.map((p) => {
                  const unavailable = p.status !== 'active';
                  const unitPrice =
                    quoteChannel === 'wholesale' && p.wholesalePrice > 0 ? p.wholesalePrice : p.price;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => handleQuickAddProduct(p)}
                      className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-3 ${
                        unavailable
                          ? 'opacity-50 cursor-not-allowed bg-muted/30'
                          : 'hover:bg-muted/70 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          SKU: {p.sku || '—'} · Retail: {fm(p.price)} · Wholesale: {fm(p.wholesalePrice || p.price)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold text-foreground tabular">{fm(unitPrice)}</div>
                        <div
                          className={`text-xs font-medium tabular ${
                            p.status !== 'active' ? 'text-rose-600' : p.stock <= 0 ? 'text-amber-600' : 'text-emerald-600'
                          }`}
                        >
                          {p.status !== 'active'
                            ? 'Inactive'
                            : p.stock <= 0
                            ? '0 in stock (Pre-order)'
                            : `${p.stock} ${p.unit || 'pc'} available`}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {quickFilteredProducts.length === 0 && (
                  <div className="px-4 py-5 text-center text-xs text-muted-foreground">
                    No products found matching "{quickQuery}".
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Clean Horizontal Quotation Product Items Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground lg:hidden">
              <span>Line Items ({summary.validCount})</span>
              <span>Swipe horizontally to inspect all quotation columns →</span>
            </div>
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1320px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-border text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-2.5 w-[36px] text-center">#</th>
                      <th className="py-3 px-2.5 min-w-[235px]">Product</th>
                      <th className="py-3 px-2 w-[145px]">Category Unit</th>
                      <th className="py-3 px-2 w-[175px]">Unit</th>
                      <th className="py-3 px-2 w-[84px] text-right">Qty</th>
                      <th className="py-3 px-2 w-[116px] text-right whitespace-nowrap">Purchase Cost</th>
                      <th className="py-3 px-2 w-[120px] text-right whitespace-nowrap">
                        {quoteChannel === 'wholesale' ? 'Wholesale Price' : 'Retail Price'}
                      </th>
                      <th className="py-3 px-2 w-[136px]">Item Discount</th>
                      <th className="py-3 px-2 w-[114px] text-right whitespace-nowrap">Net Unit</th>
                      <th className="py-3 px-2 w-[110px] text-right whitespace-nowrap">Disc. Total</th>
                      <th className="py-3 px-2 w-[118px] text-right whitespace-nowrap">Total Cost</th>
                      <th className="py-3 px-2 w-[78px] text-center" aria-label="Actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-sm bg-card">
                    {computedRows.map((row, rowIdx) => (
                      <tr key={row.rowKey} className="align-middle hover:bg-muted/20 transition-colors">
                        <td className="px-2.5 py-3 text-center text-xs font-bold text-muted-foreground tabular">
                          {rowIdx + 1}
                        </td>

                        <td className="px-2.5 py-2.5">
                          <SearchableProductSelect
                            products={channelProducts}
                            value={row.productId}
                            saleMode={quoteChannel}
                            fm={fm}
                            allowOutOfStock
                            onSelect={(prod) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? createRowDefaults(prod, quoteChannel, r.rowKey) : r
                                )
                              )
                            }
                          />
                          {row.product && (
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] tabular">
                              <span
                                className={
                                  row.exceedsStock
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : 'text-muted-foreground'
                                }
                              >
                                Avail: {row.product.stock} {row.product.unit || 'pc'}
                                {row.exceedsStock && ` · Quotes ${row.baseQty} ${row.product.unit}`}
                              </span>
                              <span className="text-muted-foreground">
                                {row.baseQty} {row.product.unit}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-2.5">
                          <select
                            aria-label="Category Unit"
                            value={row.unitCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const unitOpts = getProductUnitOptions(row.product, s.units, s.wholesalePackUnits, quoteChannel);
                              const firstInCat = unitOpts.find((u) => u.unitCategory === nextCat) || unitOpts[0];
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey
                                    ? {
                                        ...r,
                                        saleMode: quoteChannel,
                                        unitCategory: nextCat,
                                        unitShort: firstInCat.short,
                                        customFactorInput: String(firstInCat.factor || 1),
                                        customPurchaseCostInput: undefined,
                                        customSellingPriceInput: undefined,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          >
                            {row.unitCategories.map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <select
                              aria-label="Unit"
                              value={row.activeUnit?.short || row.unitShort}
                              onChange={(e) => {
                                const nextShort = e.target.value;
                                const nextOpt = row.unitsInCategory.find(
                                  (u) => u.short.toLowerCase() === nextShort.toLowerCase()
                                );
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? {
                                          ...r,
                                          saleMode: quoteChannel,
                                          unitShort: nextShort,
                                          customFactorInput: String(nextOpt?.factor || 1),
                                          customPurchaseCostInput: undefined,
                                          customSellingPriceInput: undefined,
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="h-full bg-muted/40 border-r border-border px-1.5 text-xs font-semibold text-foreground focus:outline-none shrink-0"
                            >
                              {row.unitsInCategory.map((u) => (
                                <option key={u.short} value={u.short}>
                                  {u.short.toUpperCase()}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={0.01}
                              step="any"
                              aria-label="Unit Quantity"
                              value={
                                row.customFactorInput !== undefined
                                  ? row.customFactorInput
                                  : String(row.factor)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey
                                      ? {
                                          ...r,
                                          customFactorInput: val,
                                          customPurchaseCostInput: undefined,
                                          customSellingPriceInput: undefined,
                                        }
                                      : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customFactorInput);
                                if (!Number.isFinite(parsed) || parsed <= 0) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            customFactorInput: String(row.activeUnit?.factor || 1),
                                          }
                                        : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent px-2 text-xs font-bold text-right tabular text-foreground focus:outline-none"
                            />
                            <span className="pr-2 text-[11px] font-medium text-muted-foreground shrink-0">
                              {row.product?.unit || 'pc'}
                            </span>
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            aria-label="Qty"
                            value={row.qtyInput !== undefined ? row.qtyInput : String(row.qty)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed = Math.floor(Number(raw));
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey
                                    ? {
                                        ...r,
                                        qtyInput: raw,
                                        qty: Number.isFinite(parsed) && parsed >= 1 ? parsed : r.qty,
                                      }
                                    : r
                                )
                              );
                            }}
                            onBlur={() => {
                              const parsed = Math.floor(Number(row.qtyInput));
                              const safe = Number.isFinite(parsed) && parsed >= 1 ? parsed : Math.max(1, row.qty);
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? { ...r, qty: safe, qtyInput: String(safe) } : r
                                )
                              );
                            }}
                            className={`h-9 w-full rounded-lg border bg-background px-2 text-sm font-semibold text-right tabular focus:outline-none focus:ring-2 focus:ring-primary/25 ${
                              row.exceedsStock
                                ? 'border-amber-500 text-amber-700 dark:text-amber-300'
                                : 'border-input text-foreground'
                            }`}
                          />
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Purchase Cost"
                              value={
                                row.customPurchaseCostInput !== undefined
                                  ? row.customPurchaseCostInput
                                  : row.purchaseCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, customPurchaseCostInput: val } : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customPurchaseCostInput);
                                if (
                                  row.customPurchaseCostInput === undefined ||
                                  row.customPurchaseCostInput.trim() === '' ||
                                  !Number.isFinite(parsed) ||
                                  parsed < 0
                                ) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, customPurchaseCostInput: undefined } : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent text-xs font-medium text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label={quoteChannel === 'wholesale' ? 'Wholesale Price' : 'Retail Price'}
                              value={
                                row.customSellingPriceInput !== undefined
                                  ? row.customSellingPriceInput
                                  : row.retailCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, customSellingPriceInput: val } : r
                                  )
                                );
                              }}
                              onBlur={() => {
                                const parsed = Number(row.customSellingPriceInput);
                                if (
                                  row.customSellingPriceInput === undefined ||
                                  row.customSellingPriceInput.trim() === '' ||
                                  !Number.isFinite(parsed) ||
                                  parsed < 0
                                ) {
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, customSellingPriceInput: undefined } : r
                                    )
                                  );
                                }
                              }}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={row.discountValue}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowKey === row.rowKey ? { ...r, discountValue: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full h-full bg-transparent px-2 text-sm text-right tabular text-foreground focus:outline-none"
                            />
                            <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, discountMode: 'amount' } : r
                                    )
                                  )
                                }
                                className={`px-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  row.discountMode === 'amount'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                                title="Fixed discount per selected unit"
                              >
                                $
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, discountMode: 'percent' } : r
                                    )
                                  )
                                }
                                className={`px-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  row.discountMode === 'percent'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                                title="Percentage discount"
                              >
                                %
                              </button>
                            </div>
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Net Unit"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'netUnit'
                                  ? cellDraft.value
                                  : row.unitCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'netUnit', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      if (r.rowKey !== row.rowKey) return r;
                                      if (parsed <= row.retailCost) {
                                        return {
                                          ...r,
                                          discountMode: 'amount',
                                          discountValue: String(+(row.retailCost - parsed).toFixed(2)),
                                        };
                                      }
                                      return {
                                        ...r,
                                        customSellingPriceInput: String(+parsed.toFixed(2)),
                                        discountMode: 'amount',
                                        discountValue: '0',
                                      };
                                    })
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-medium text-rose-500 mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Disc. Total"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'discTotal'
                                  ? cellDraft.value
                                  : row.rowTotalDiscount.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'discTotal', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  const perUnit = +(parsed / Math.max(1, row.qty)).toFixed(2);
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, discountMode: 'amount', discountValue: String(perUnit) }
                                        : r
                                    )
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-semibold text-right tabular text-rose-600 dark:text-rose-400 focus:outline-none"
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <div className="flex items-center h-9 rounded-lg border border-input bg-background px-2 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                            <span className="text-[11px] font-semibold text-muted-foreground mr-1 select-none">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label="Total Cost"
                              value={
                                cellDraft?.rowKey === row.rowKey && cellDraft.field === 'totalCost'
                                  ? cellDraft.value
                                  : row.rowTotalCost.toFixed(2)
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setCellDraft({ rowKey: row.rowKey, field: 'totalCost', value: val });
                                const parsed = Number(val);
                                if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                                  const targetUnitCost = +(parsed / Math.max(1, row.qty)).toFixed(2);
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      if (r.rowKey !== row.rowKey) return r;
                                      if (targetUnitCost <= row.retailCost) {
                                        return {
                                          ...r,
                                          discountMode: 'amount',
                                          discountValue: String(+(row.retailCost - targetUnitCost).toFixed(2)),
                                        };
                                      }
                                      return {
                                        ...r,
                                        customSellingPriceInput: String(targetUnitCost),
                                        discountMode: 'amount',
                                        discountValue: '0',
                                      };
                                    })
                                  );
                                }
                              }}
                              onBlur={() => setCellDraft(null)}
                              className="w-full h-full bg-transparent text-xs font-bold text-right tabular text-foreground focus:outline-none"
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2.5 text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => duplicateRow(row.rowKey)}
                              title="Duplicate line"
                              aria-label="Duplicate line"
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowKey)}
                              title="Remove product"
                              aria-label="Remove product"
                              className="h-8 w-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <BizButton type="button" variant="outline" size="sm" onClick={addEmptyRow}>
                <Plus className="h-3.5 w-3.5" />
                Add Another Product
              </BizButton>
              <span className="text-xs text-muted-foreground">
                Prices &amp; Purchase Cost scale automatically by Unit Factor (e.g. Carton = 24 × Piece) · Quotations do not deduct stock until converted to a sale
              </span>
            </div>
          </div>

          {/* Lower Section: Adjustments & Notes + Quotation Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_410px] gap-6 pt-2 border-t border-border items-start">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Quote Tax ({taxMode === 'percent' ? '%' : '$'})
                  </label>
                  <div className="flex items-center h-10 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={taxInput}
                      onChange={(e) => setTaxInput(e.target.value)}
                      className="w-full h-full bg-transparent px-3 text-sm tabular text-foreground focus:outline-none"
                    />
                    <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTaxMode('percent')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          taxMode === 'percent' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaxMode('amount')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          taxMode === 'amount' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        $
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Additional Quote Discount ({orderDiscountMode === 'percent' ? '%' : '$'})
                  </label>
                  <div className="flex items-center h-10 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={orderDiscountInput}
                      onChange={(e) => setOrderDiscountInput(e.target.value)}
                      className="w-full h-full bg-transparent px-3 text-sm tabular text-foreground focus:outline-none"
                    />
                    <div className="flex h-full border-l border-border bg-muted/50 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOrderDiscountMode('amount')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          orderDiscountMode === 'amount' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        $
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrderDiscountMode('percent')}
                        className={`px-2 text-xs font-semibold cursor-pointer ${
                          orderDiscountMode === 'percent' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        %
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Shipping / Delivery ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={shippingInput}
                    onChange={(e) => setShippingInput(e.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm tabular text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Notes / Terms &amp; Validity Conditions</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional pro-forma validity terms, delivery lead time, wholesale pallet pricing conditions..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-y"
                />
              </div>
            </div>

            {/* Quotation Summary */}
            <div className="rounded-xl border border-border overflow-hidden bg-card">
              <div className="px-4 py-2.5 bg-slate-100/90 dark:bg-slate-800/80 border-b border-border text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Quotation Summary
              </div>
              <table className="w-full text-sm border-collapse">
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25 w-[55%]">Subtotal</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.subtotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Purchase Cost</td>
                    <td className="py-2.5 px-4 text-right font-medium text-muted-foreground tabular">
                      {fm(summary.totalPurchaseCost)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Retail / Gross Value</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.totalRetailCost)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Total Item Discount</td>
                    <td className="py-2.5 px-4 text-right font-medium text-rose-600 dark:text-rose-400 tabular">
                      {summary.totalItemDiscount > 0 ? `-${fm(summary.totalItemDiscount)}` : fm(0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Additional Quote Discount</td>
                    <td className="py-2.5 px-4 text-right font-medium text-rose-600 dark:text-rose-400 tabular">
                      {summary.additionalOrderDiscount > 0 ? `-${fm(summary.additionalOrderDiscount)}` : fm(0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Tax</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.taxAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25">Shipping</td>
                    <td className="py-2.5 px-4 text-right font-medium text-foreground tabular">
                      {fm(summary.shippingAmount)}
                    </td>
                  </tr>
                  <tr className="bg-primary/10 dark:bg-primary/15">
                    <td className="py-3 px-4 font-bold text-foreground">Quoted Grand Total</td>
                    <td className="py-3 px-4 text-right text-base font-extrabold text-primary tabular">
                      {fm(summary.grandTotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-muted-foreground bg-muted/25 font-medium">
                      Expected Profit / Margin
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold tabular ${
                        summary.totalProfit >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fm(summary.totalProfit)} ({summary.marginPercent}%)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Bottom-Right Footer Actions */}
        <div className="px-4 py-4 sm:px-6 border-t border-border bg-muted/30 flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => navigate('/business/sales/quotations')}
            className="h-10 px-5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || summary.validCount === 0}
            className="h-10 px-6 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer"
          >
            {isSubmitting ? 'Saving...' : editingQuote ? 'Update Quotation' : 'Submit Quotation'}
          </button>
        </div>
      </form>

      {/* Quick Add New Customer Modal */}
      <ModalDialog
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title="Add New Customer"
        subtitle="Register a customer immediately for this quotation."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveNewCustomer} className="space-y-3.5">
          <BizInput
            label="Full Name *"
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder="e.g. Hodan Abdi"
            required
          />
          <BizInput
            label="Phone Number *"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder="+252 63 4000000"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BizInput
              label="Email"
              type="email"
              value={newCustEmail}
              onChange={(e) => setNewCustEmail(e.target.value)}
              placeholder="customer@email.com"
            />
            <BizInput
              label="Credit Limit ($)"
              type="number"
              min={0}
              step="0.01"
              value={newCustCreditLimit}
              onChange={(e) => setNewCustCreditLimit(e.target.value)}
            />
          </div>
          <BizInput
            label="Address"
            value={newCustAddress}
            onChange={(e) => setNewCustAddress(e.target.value)}
            placeholder="District / Street"
          />
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setCustModalOpen(false)}>
              Cancel
            </BizButton>
            <BizButton type="submit">
              <UserPlus className="h-4 w-4" />
              Save Customer
            </BizButton>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export function SalesListPage({ mode = 'sales' }: { mode?: 'sales' | 'invoices' }) {
  const navigate = useNavigate();
  const { app, fm, dateRange, setDateRange, activeOrg, activeUser, logAudit, openWhatsAppModal } = useBusiness();
  const { scopedState: s } = scopeStateToBranch(app.state);
  const isInvoices = mode === 'invoices';

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setBranchFilter('all');
    setPage(1);
    setSelectedIds([]);
  }, [app.state.prefs.activeBranchId]);

  // Action Modals
  const [editSale, setEditSale] = useState<Sale | null>(null);
  const [editCustomer, setEditCustomer] = useState('');
  const [editEmployee, setEditEmployee] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState<Sale['status']>('paid');
  const [editNotes, setEditNotes] = useState('');

  const [paySale, setPaySale] = useState<Sale | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('zaad');

  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const [returnItemIdx, setReturnItemIdx] = useState(0);
  const [returnQty, setReturnQty] = useState('1');
  const [returnReason, setReturnReason] = useState('Damaged or returned by customer');

  const [deleteSaleTarget, setDeleteSaleTarget] = useState<Sale | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const branchName = (branchId: string) =>
    s.branches.find((b) => b.id === branchId)?.name || 'Main Branch';

  const paymentMethodLabel = (sale: Sale) => {
    if (!sale.payments || sale.payments.length === 0) return 'Credit';
    const methods = Array.from(new Set(sale.payments.map((p) => p.method.toUpperCase())));
    return methods.join(', ');
  };

  const channel = app.workspaceChannel;

  const filteredSales = useMemo(() => {
    const q = query.trim().toLowerCase();
    return s.sales.filter((sale) => {
      if (!isSaleInChannel(sale, channel)) return false;
      if (!inDateRange(sale.date, dateRange)) return false;
      if (statusFilter !== 'all' && sale.status !== statusFilter) return false;
      if (branchFilter !== 'all' && sale.branchId !== branchFilter) return false;
      if (methodFilter !== 'all') {
        const hasMethod =
          methodFilter === 'credit'
            ? sale.payments.length === 0 || sale.payments.some((p) => p.method === 'credit')
            : sale.payments.some((p) => p.method === methodFilter);
        if (!hasMethod) return false;
      }
      if (q) {
        const productsTxt = sale.items.map((i) => i.name).join(' ');
        const hay = `${sale.number} ${sale.customerName} ${sale.employee} ${sale.createdBy || ''} ${branchName(sale.branchId)} ${productsTxt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [s.sales, s.branches, channel, dateRange, statusFilter, branchFilter, methodFilter, query]);

  const totalRev = filteredSales.filter((x) => x.status !== 'cancelled').reduce((a, b) => a + b.total, 0);
  const collected = filteredSales.filter((x) => x.status !== 'cancelled').reduce((a, b) => a + b.paid, 0);
  const outstanding = Math.max(0, totalRev - collected);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedSales = filteredSales.slice(startIdx, startIdx + pageSize);

  const pageIds = pagedSales.map((x) => x.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const targetExportSales = useMemo(() => {
    if (selectedIds.length > 0) {
      const set = new Set(selectedIds);
      return filteredSales.filter((x) => set.has(x.id));
    }
    return filteredSales;
  }, [filteredSales, selectedIds]);

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExportExcel = () => {
    if (targetExportSales.length === 0) {
      toast.error('No sales records to export');
      return;
    }
    const rows = targetExportSales.map((sale) => {
      const totalQty = sale.items.reduce((sum, it) => sum + it.qty, 0);
      const due = Math.max(0, sale.total - sale.paid);
      return {
        'Invoice No': sale.number,
        Customer: sale.customerName,
        Branch: branchName(sale.branchId),
        Salesman: sale.employee || '—',
        Date: bizDate(sale.date),
        Products: sale.items.map((it) => `${it.name} (${it.qty}${it.unitShort ? ` ${it.unitShort}` : ''})`).join('; '),
        Qty: totalQty,
        Subtotal: fm(sale.subtotal),
        Discount: fm(sale.discount),
        Tax: fm(sale.tax),
        Total: fm(sale.total),
        Paid: fm(sale.paid),
        Due: fm(due),
        'Payment Method': paymentMethodLabel(sale),
        Channel: sale.saleMode === 'wholesale' ? 'Wholesale' : 'Retail',
        Status: sale.status,
        'Created By': sale.createdBy || sale.employee || activeUser.name || 'Owner',
      };
    });
    const activeRows = targetExportSales.filter((sale) => sale.status !== 'cancelled');
    const sumSub = activeRows.reduce((a, b) => a + b.subtotal, 0);
    const sumDisc = activeRows.reduce((a, b) => a + b.discount, 0);
    const sumTax = activeRows.reduce((a, b) => a + b.tax, 0);
    const sumTot = activeRows.reduce((a, b) => a + b.total, 0);
    const sumPaid = activeRows.reduce((a, b) => a + b.paid, 0);
    const sumDue = Math.max(0, sumTot - sumPaid);
    const collectionPct = sumTot > 0 ? Math.round((sumPaid / sumTot) * 100) : 0;

    exportExcel(isInvoices ? 'invoices-list.csv' : 'sales-list.csv', rows, {
      businessName: activeOrg.name,
      businessCity: activeOrg.city || s.business.city,
      businessPhone: s.business.phone,
      reportTitle: isInvoices ? 'INVOICES & FINANCIAL SUMMARY REPORT' : 'SALES & FINANCIAL SUMMARY REPORT',
      generatedBy: activeUser.name,
      periodLabel: `${dateRange === 'all' ? 'All time' : `Last ${dateRange} days`} · ${targetExportSales.length} Invoices`,
      summaryLines: [
        { label: 'Active Invoices', value: String(activeRows.length), hint: `${targetExportSales.length - activeRows.length} cancelled` },
        { label: 'Gross Sales', value: fm(sumTot), hint: `Tax: ${fm(sumTax)} · Disc: ${fm(sumDisc)}` },
        { label: 'Collected Cash', value: fm(sumPaid), hint: `${collectionPct}% settlement` },
        { label: 'Outstanding Due', value: fm(sumDue), hint: 'open receivables' },
      ],
      totalsRow: {
        'Invoice No': 'TOTALS',
        Customer: `${activeRows.length} active`,
        Branch: '',
        Salesman: '',
        Date: '',
        Products: '',
        Qty: '',
        Subtotal: fm(sumSub),
        Discount: fm(sumDisc),
        Tax: fm(sumTax),
        Total: fm(sumTot),
        Paid: fm(sumPaid),
        Due: fm(sumDue),
        'Payment Method': '',
        Channel: '',
        Status: '',
        'Created By': '',
      },
    });
    toast.success(`Exported ${rows.length} sales records to CSV`);
  };

  const handleExportPdf = async () => {
    if (targetExportSales.length === 0) {
      toast.error('No sales records to export');
      return;
    }
    await exportSalesReportPdf({
      businessName: activeOrg.name,
      businessCity: activeOrg.city,
      businessPhone: s.business.phone,
      generatedBy: activeUser.name,
      sales: targetExportSales,
      dateRangeLabel: dateRange === 'all' ? 'All time' : `Last ${dateRange} days`,
      formatMoney: fm,
      formatDate: bizDate,
      filename: isInvoices ? 'invoices-report.pdf' : 'sales-report.pdf',
    });
    toast.success('Sales PDF downloaded');
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    selectedIds.forEach((id) => app.deleteSale(id));
    logAudit('Bulk Delete Sales', 'Sales', `Deleted ${selectedIds.length} sales orders`);
    toast.success(`Deleted ${selectedIds.length} selected sales record(s)`);
    setSelectedIds([]);
    setBulkDeleteOpen(false);
  };

  const openEditModal = (sale: Sale) => {
    setEditSale(sale);
    setEditCustomer(sale.customerName);
    setEditEmployee(sale.employee || activeUser.name);
    setEditDate(sale.date.slice(0, 10));
    setEditStatus(sale.status);
    setEditNotes(sale.notes || '');
  };

  const openReceivePaymentModal = (sale: Sale) => {
    const due = Math.max(0, +(sale.total - sale.paid).toFixed(2));
    setPaySale(sale);
    setPayAmt(due > 0 ? due.toFixed(2) : '0');
    setPayMethod('zaad');
  };

  const openReturnModal = (sale: Sale) => {
    setReturnSale(sale);
    setReturnItemIdx(0);
    setReturnQty('1');
    setReturnReason('Returned by customer');
  };

  const handleSingleInvoicePdf = async (sale: Sale) => {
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
      sale,
      formatMoney: fm,
      formatDate: bizDate,
      filename: `${sale.number}.pdf`,
    });
    toast.success(`${sale.number}.pdf downloaded`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={channel === 'wholesale' ? 'WHOLESALE SALES' : 'RETAIL SALES'}
        title={
          isInvoices
            ? channel === 'wholesale'
              ? 'Wholesale Invoices'
              : 'Retail Invoices'
            : channel === 'wholesale'
            ? 'Wholesale Sales'
            : 'Retail Sales'
        }
        subtitle={
          channel === 'wholesale'
            ? 'Dedicated Wholesale (Jumlo) ledger isolated from retail transactions.'
            : 'Dedicated Retail (Tafaariiq) ledger isolated from wholesale transactions.'
        }
        actions={
          <>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'all' | '7' | '30' | '90')}
              className="h-9 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
            <BizButton onClick={() => navigate('/business/sales/new')}>
              <Plus className="h-4 w-4" />
              New Sale
            </BizButton>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard
          title={isInvoices ? 'Total Invoices' : 'Sales Orders'}
          value={filteredSales.length}
          subtitle="matching filters"
          icon={<ReceiptText className="h-4 w-4" />}
          tone="primary"
        />
        <KPICard
          title="Gross Sales"
          value={fm(totalRev)}
          subtitle="excluding cancelled"
          icon={<DollarSign className="h-4 w-4" />}
          tone="success"
        />
        <KPICard
          title="Paid / Collected"
          value={fm(collected)}
          subtitle={`${totalRev ? Math.round((collected / totalRev) * 100) : 0}% settled`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="info"
        />
        <KPICard
          title="Total Due"
          value={fm(outstanding)}
          subtitle="open customer balance"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="warning"
        />
      </div>

      <div className="gp-card overflow-hidden">
        {/* Search & Filters */}
        <div className="p-4 border-b border-border flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative w-full xl:w-80">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search Invoice No, Customer, Salesman, Product..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="all">Status: All</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="all">Branch: All</option>
              {s.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>

            <span
              className={`h-9 px-3 rounded-lg inline-flex items-center text-xs font-bold uppercase tracking-wide border ${
                channel === 'wholesale'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-accent text-accent-foreground border-primary/25'
              }`}
            >
              {channel === 'wholesale' ? 'Wholesale Only' : 'Retail Only'}
            </span>

            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="all">Method: All</option>
              <option value="cash">Cash</option>
              <option value="zaad">Zaad</option>
              <option value="edahab">eDahab</option>
              <option value="bank">Bank</option>
              <option value="card">Card</option>
              <option value="credit">Credit</option>
            </select>
          </div>
        </div>

        {/* Select All & Bulk Action Bar */}
        <div className="px-4 py-2.5 border-b border-border bg-muted/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={toggleSelectAllPage}
                className="h-4 w-4 rounded border-input text-primary accent-primary"
              />
              <span>Select All</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="text-xs font-medium text-primary tabular">
                {selectedIds.length} selected
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BizButton variant="outline" size="sm" onClick={handleExportExcel}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Export to CSV
            </BizButton>
            <BizButton variant="outline" size="sm" onClick={handleExportPdf}>
              <FileText className="h-3.5 w-3.5 text-rose-600" />
              Export PDF
            </BizButton>
            <BizButton variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </BizButton>
            <BizButton
              variant="danger"
              size="sm"
              disabled={selectedIds.length === 0}
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
            </BizButton>
          </div>
        </div>

        {/* Exact 17-Column + Actions Sales Table */}
        <div className="gp-scroll">
          <table className="w-full min-w-[1620px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllPage}
                    aria-label="Select all sales on page"
                    className="h-4 w-4 rounded border-input text-primary accent-primary"
                  />
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Invoice No</th>
                <th className="py-3 px-3 whitespace-nowrap">Customer</th>
                <th className="py-3 px-3 whitespace-nowrap">Branch</th>
                <th className="py-3 px-3 whitespace-nowrap">Salesman</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Products</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Qty</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Subtotal</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Discount</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Tax</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Paid</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Due</th>
                <th className="py-3 px-3 whitespace-nowrap">Payment Method</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Created By</th>
                <th className="py-3 px-3 text-right whitespace-nowrap sticky right-0 bg-muted/95 backdrop-blur-xs">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-[13px]">
              {pagedSales.length === 0 ? (
                <tr>
                  <td colSpan={18} className="py-12 text-center text-sm text-muted-foreground">
                    No matching sales records found.
                  </td>
                </tr>
              ) : (
                pagedSales.map((sale) => {
                  const checked = selectedIds.includes(sale.id);
                  const totalQty = sale.items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
                  const due = Math.max(0, +(sale.total - sale.paid).toFixed(2));
                  const prodSummary =
                    sale.items.length === 0
                      ? '—'
                      : sale.items.length === 1
                      ? sale.items[0].name
                      : `${sale.items[0].name} +${sale.items.length - 1} more`;
                  const creator = sale.createdBy || sale.employee || activeUser.name || 'Owner';

                  return (
                    <tr
                      key={sale.id}
                      onClick={() => navigate(`/business/sales/detail/${sale.id}`)}
                      className={`transition-colors cursor-pointer ${
                        checked ? 'bg-primary/5' : 'hover:bg-muted/35'
                      }`}
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRow(sale.id)}
                          aria-label={`Select ${sale.number}`}
                          className="h-4 w-4 rounded border-input text-primary accent-primary"
                        />
                      </td>
                      <td className="py-3 px-3 font-semibold text-primary whitespace-nowrap tabular">
                        <div>{sale.number}</div>
                        {sale.saleMode && (
                          <div className="text-[10.5px] font-medium text-muted-foreground capitalize">
                            {sale.saleMode}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground whitespace-nowrap">
                        {sale.customerName}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        {branchName(sale.branchId)}
                      </td>
                      <td className="py-3 px-3 text-foreground whitespace-nowrap">
                        {sale.employee || '—'}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap tabular">
                        {bizDate(sale.date)}
                      </td>
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="truncate text-foreground font-medium" title={sale.items.map((i) => i.name).join(', ')}>
                          {prodSummary}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular whitespace-nowrap">
                        {totalQty}
                        {sale.items[0]?.unitShort ? ` ${sale.items[0].unitShort}` : ''}
                      </td>
                      <td className="py-3 px-3 text-right tabular whitespace-nowrap">
                        {fm(sale.subtotal)}
                      </td>
                      <td className="py-3 px-3 text-right tabular text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        {sale.discount > 0 ? `-${fm(sale.discount)}` : fm(0)}
                      </td>
                      <td className="py-3 px-3 text-right tabular whitespace-nowrap">
                        {fm(sale.tax)}
                      </td>
                      <td className="py-3 px-3 text-right tabular font-bold text-foreground whitespace-nowrap">
                        {fm(sale.total)}
                      </td>
                      <td className="py-3 px-3 text-right tabular text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap">
                        {fm(sale.paid)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right tabular font-semibold whitespace-nowrap ${
                          due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
                        }`}
                      >
                        {fm(due)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs font-semibold uppercase text-foreground">
                        {paymentMethodLabel(sale)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusBadge status={sale.status} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-muted-foreground">
                        {creator}
                      </td>
                      <td
                        className="py-3 px-3 text-right whitespace-nowrap sticky right-0 bg-card/95 backdrop-blur-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            title="Send via WhatsApp"
                            aria-label={`Send ${sale.number} via WhatsApp`}
                            onClick={() => {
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
                            className="h-7 w-7 rounded-md border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="View"
                            aria-label={`View ${sale.number}`}
                            onClick={() => navigate(`/business/sales/detail/${sale.id}`)}
                            className="h-7 w-7 rounded-md border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/40 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit full invoice"
                            aria-label={`Edit ${sale.number}`}
                            onClick={() => navigate(`/business/sales/edit/${sale.id}`)}
                            className="h-7 w-7 rounded-md border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            aria-label={`Delete ${sale.number}`}
                            onClick={() => setDeleteSaleTarget(sale)}
                            className="h-7 w-7 rounded-md border border-border bg-background flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Pagination */}
        <div className="px-4 py-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>Row Per Page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <span className="tabular">
              Showing {filteredSales.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filteredSales.length)} of {filteredSales.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 rounded-full border border-border flex items-center justify-center hover:bg-muted disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1)
              .slice(Math.max(0, safePage - 3), Math.max(0, safePage - 3) + 5)
              .map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`h-8 w-8 rounded-full text-xs font-bold tabular transition-colors cursor-pointer ${
                    pNum === safePage
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border text-foreground hover:bg-muted'
                  }`}
                >
                  {pNum}
                </button>
              ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 rounded-full border border-border flex items-center justify-center hover:bg-muted disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Edit Sale Modal */}
      <ModalDialog
        open={Boolean(editSale)}
        onClose={() => setEditSale(null)}
        title={`Edit Sale · ${editSale?.number || ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editSale) return;
            app.updateSale(editSale.id, {
              customerName: editCustomer.trim() || editSale.customerName,
              employee: editEmployee.trim() || editSale.employee,
              date: editDate ? new Date(`${editDate}T12:00:00`).toISOString() : editSale.date,
              status: editStatus,
              notes: editNotes,
            });
            logAudit('Sale Updated', 'Sales', `Updated ${editSale.number}`);
            toast.success(`${editSale.number} updated`);
            setEditSale(null);
          }}
          className="space-y-3.5"
        >
          <BizInput label="Customer Name" value={editCustomer} onChange={(e) => setEditCustomer(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BizInput label="Salesman" value={editEmployee} onChange={(e) => setEditEmployee(e.target.value)} required />
            <BizInput label="Date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} required />
          </div>
          <BizSelect label="Payment Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as Sale['status'])}>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="unpaid">Unpaid</option>
            <option value="cancelled">Cancelled</option>
          </BizSelect>
          <div className="space-y-1.5">
            <label className="gp-label">Notes</label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setEditSale(null)}>Cancel</BizButton>
            <BizButton type="submit">Update Sale</BizButton>
          </div>
        </form>
      </ModalDialog>

      {/* Receive Payment Modal */}
      <ModalDialog
        open={Boolean(paySale)}
        onClose={() => setPaySale(null)}
        title={`Receive Payment · ${paySale?.number || ''}`}
      >
        {paySale && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const due = Math.max(0, paySale.total - paySale.paid);
              const amt = Math.min(due, Math.max(0.01, Number(payAmt) || 0));
              const accountId =
                payMethod === 'zaad' ? 'acc-zaad' : payMethod === 'edahab' ? 'acc-edahab' : payMethod === 'bank' || payMethod === 'card' ? 'acc-bank' : 'acc-cash';
              app.recordSalePayment(paySale.id, {
                method: payMethod,
                amount: amt,
                accountId,
                date: new Date().toISOString().slice(0, 10),
              });
              logAudit('Sale Payment Recorded', 'Sales', `Recorded ${fm(amt)} on ${paySale.number}`);
              toast.success(`Recorded ${fm(amt)} on ${paySale.number}`);
              setPaySale(null);
            }}
            className="space-y-4"
          >
            <div className="rounded-xl border border-border bg-muted/30 p-3 flex justify-between text-sm">
              <span className="text-muted-foreground">Balance Due:</span>
              <span className="font-bold text-rose-600 tabular">{fm(Math.max(0, paySale.total - paySale.paid))}</span>
            </div>
            <BizInput label="Payment Amount ($)" type="number" step="0.01" min="0.01" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} required />
            <BizSelect label="Payment Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option value="zaad">Zaad</option>
              <option value="cash">Cash</option>
              <option value="edahab">eDahab</option>
              <option value="bank">Bank Transfer</option>
              <option value="card">Card</option>
            </BizSelect>
            <div className="flex justify-end gap-2 pt-2">
              <BizButton variant="outline" onClick={() => setPaySale(null)}>Cancel</BizButton>
              <BizButton type="submit">Confirm Payment</BizButton>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Create Sale Return Modal */}
      <ModalDialog
        open={Boolean(returnSale)}
        onClose={() => setReturnSale(null)}
        title={`Create Return · ${returnSale?.number || ''}`}
      >
        {returnSale && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const item = returnSale.items[returnItemIdx];
              if (!item) return;
              const q = Math.min(item.qty, Math.max(1, Number(returnQty) || 1));
              const factor = item.unitFactor || 1;
              const baseReturnQty = +(q * factor).toFixed(4);
              const unitNet = item.qty > 0 ? item.total / item.qty : item.price;
              const refundAmt = +(unitNet * q).toFixed(2);

              app.createSaleReturn({
                saleId: returnSale.id,
                invoiceNumber: returnSale.number,
                productId: item.productId,
                productName: item.name,
                qty: baseReturnQty,
                amount: refundAmt,
                reason: returnReason.trim() || 'Returned by customer',
                refundMethod: returnSale.payments[0]?.method || 'cash',
              });
              logAudit('Sale Return Created', 'Sales', `Returned ${q} ${item.unitShort || 'pc'} of ${item.name} from ${returnSale.number}`);
              toast.success(`Returned ${q} ${item.unitShort || ''} of ${item.name} & restored stock`);
              setReturnSale(null);
            }}
            className="space-y-4"
          >
            <BizSelect
              label="Product Item"
              value={String(returnItemIdx)}
              onChange={(e) => setReturnItemIdx(Number(e.target.value))}
            >
              {returnSale.items.map((it, idx) => (
                <option key={idx} value={idx}>
                  {it.name} (Sold: {it.qty} {it.unitShort || 'pc'})
                </option>
              ))}
            </BizSelect>
            <BizInput
              label="Return Qty"
              type="number"
              min={1}
              max={returnSale.items[returnItemIdx]?.qty || 1}
              value={returnQty}
              onChange={(e) => setReturnQty(e.target.value)}
              required
            />
            <BizInput
              label="Reason"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <BizButton variant="outline" onClick={() => setReturnSale(null)}>Cancel</BizButton>
              <BizButton type="submit">Process Return</BizButton>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Delete Single Sale Modal */}
      <ModalDialog
        open={Boolean(deleteSaleTarget)}
        onClose={() => setDeleteSaleTarget(null)}
        title="Delete Sale Invoice"
        maxWidth="max-w-md"
      >
        {deleteSaleTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Permanently delete invoice <strong className="text-foreground">{deleteSaleTarget.number}</strong> ({deleteSaleTarget.customerName})?
            </p>
            <div className="flex justify-end gap-2">
              <BizButton variant="outline" onClick={() => setDeleteSaleTarget(null)}>Cancel</BizButton>
              <BizButton
                variant="danger"
                onClick={() => {
                  app.deleteSale(deleteSaleTarget.id);
                  setSelectedIds((prev) => prev.filter((id) => id !== deleteSaleTarget.id));
                  logAudit('Sale Deleted', 'Sales', `Deleted ${deleteSaleTarget.number}`);
                  toast.success(`${deleteSaleTarget.number} deleted`);
                  setDeleteSaleTarget(null);
                }}
              >
                Delete
              </BizButton>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Bulk Delete Modal */}
      <ModalDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Delete Selected Sales"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Permanently delete <strong className="text-foreground">{selectedIds.length}</strong> selected sales invoice(s)?
          </p>
          <div className="flex justify-end gap-2">
            <BizButton variant="outline" onClick={() => setBulkDeleteOpen(false)}>Cancel</BizButton>
            <BizButton variant="danger" onClick={handleBulkDelete}>Delete Selected</BizButton>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}

export function InvoiceDetailPage() {
  const { id } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { app, fm, activeOrg, whatsAppLogs, openWhatsAppModal } = useBusiness();
  const { scopedState } = scopeStateToBranch(app.state);
  const s = app.state;
  const sale = (id ? s.sales.find((x) => x.id === id) : undefined) || scopedState.sales[0] || s.sales[0];

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('zaad');

  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('print') === '1' && sale) {
      const t = window.setTimeout(() => window.print(), 250);
      return () => window.clearTimeout(t);
    }
  }, [search, sale]);

  if (!sale) {
    return (
      <EmptyState
        title="Invoice not found"
        description="The selected invoice could not be located."
        action={<BizButton onClick={() => navigate('/business/sales/all')}>Back to all sales</BizButton>}
      />
    );
  }

  const branchName = s.branches.find((b) => b.id === sale.branchId)?.name || 'Main Branch';
  const customerObj = sale.customerId ? s.customers.find((c) => c.id === sale.customerId) : undefined;
  const balanceDue = Math.max(0, sale.total - sale.paid);

  const tpl = resolveDocumentTemplate(s.business);

  const enrichedSale: Sale = {
    ...sale,
    items: sale.items.map((it) => ({
      ...it,
      unitShort: it.unitShort || s.products.find((p) => p.id === it.productId)?.unit || 'pc',
    })),
  };

  const runInvoicePdf = async (share = false) => {
    const mode = await exportInvoicePdf({
      businessName: activeOrg.name,
      businessLogo: s.business.logo,
      businessCity: activeOrg.city || s.business.city,
      businessCountry: s.business.country,
      businessPhone: s.business.phone,
      businessEmail: s.business.email,
      businessAddress: s.business.address,
      businessRegNo: s.business.regNo,
      branchName,
      receiptFooter: s.business.receiptFooter,
      template: tpl,
      sale: enrichedSale,
      formatMoney: fm,
      formatDate: bizDate,
      filename: `${sale.number}.pdf`,
      share,
    });
    toast.success(mode === 'shared' ? `Shared ${sale.number}.pdf` : `${sale.number}.pdf downloaded`);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0.01, Number(payAmount) || balanceDue);
    app.recordSalePayment(sale.id, { method: payMethod, amount: amt, accountId: 'acc-zaad', date: new Date().toISOString().slice(0, 10) });
    setPayOpen(false);
    toast.success(`Recorded ${fm(amt)} payment on ${sale.number}`);
  };

  const paymentMethodSummary =
    sale.payments.length > 0
      ? Array.from(new Set(sale.payments.map((p) => p.method.toUpperCase()))).join(' & ')
      : 'CREDIT';

  const columns: UnifiedTableColumn<SaleLineItem>[] = [
    {
      key: 'name',
      label: 'Item Name',
      render: (it) => (
        <div>
          <div className="font-medium text-foreground">{it.name}</div>
          {(it.sku || it.saleMode) && (
            <div className="text-[11px] text-muted-foreground capitalize">
              {[it.sku, it.saleMode].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'qty',
      label: 'Quantity',
      align: 'right',
      render: (it) => (
        <span>
          {it.qty} <span className="text-xs uppercase text-muted-foreground">{it.unitShort || 'pc'}</span>
        </span>
      ),
    },
    {
      key: 'price',
      label: 'Unit Price',
      align: 'right',
      render: (it) => fm(it.price),
    },
    {
      key: 'tax',
      label: 'Tax / Disc',
      align: 'right',
      render: (it) => ((it.discount || 0) > 0 ? `-${fm(it.discount || 0)}` : '—'),
    },
    {
      key: 'total',
      label: 'Total',
      align: 'right',
      render: (it) => <span className="font-semibold">{fm(it.total)}</span>,
    },
  ];

  const totals: UnifiedTotalRow[] = [
    { label: 'Subtotal', value: fm(sale.subtotal) },
    ...(sale.discount > 0 ? [{ label: 'Discount', value: `-${fm(sale.discount)}`, tone: 'danger' as const }] : []),
    { label: s.business.taxName || 'Tax', value: fm(sale.tax) },
    ...((sale.shipping || 0) > 0 ? [{ label: 'Shipping', value: fm(sale.shipping || 0) }] : []),
    { label: 'Total Amount', value: fm(sale.total), bold: true, topDivider: true },
    { label: 'Amount Paid', value: fm(sale.paid), tone: 'success' },
    {
      label: 'Balance Due',
      value: fm(balanceDue),
      bold: true,
      topDivider: true,
      tone: balanceDue > 0 ? 'danger' : 'default',
    },
  ];

  const invoiceWaLogs: UnifiedTimelineEvent[] = whatsAppLogs
    .filter((l) => l.entityType === 'invoice' && l.entityId === sale.id)
    .map((l) => ({
      id: l.id,
      timestamp: bizDateTime(l.timestamp),
      title: 'Sent via WhatsApp',
      subtitle: `To ${l.phone} (${l.language.toUpperCase()}) · By ${l.sentBy}`,
      status: 'sent',
      statusLabel: 'WhatsApp',
      dotTone: 'success' as const,
    }));

  const timeline: UnifiedTimelineEvent[] = [
    ...invoiceWaLogs,
    ...sale.payments
      .slice()
      .reverse()
      .map((p, idx) => ({
        id: `pay-${idx}`,
        timestamp: bizDate(p.date),
        title: `Paid ${fm(p.amount)} via ${p.method.toUpperCase()}`,
        subtitle: `Settled into ${p.method.toUpperCase()} account`,
        status: 'completed',
        statusLabel: 'Completed',
        dotTone: 'success' as const,
      })),
    {
      id: 'issued',
      timestamp: bizDate(sale.date),
      title: `Invoice ${sale.number} Issued`,
      subtitle: `${branchName} · Served by ${sale.employee || s.session.name || 'Owner'}`,
      status: sale.status,
      dotTone: 'neutral',
    },
  ];

  const triggerInvoiceWhatsApp = () =>
    openWhatsAppModal({
      entityType: 'invoice',
      entityId: sale.id,
      recordCode: sale.number,
      customerName: sale.customerName,
      customerPhone: sale.customerPhone || customerObj?.phone || '',
      amount: sale.total,
      statusLabel: sale.status.toUpperCase(),
      dueDateLabel: bizDate(sale.date),
    });

  const quickActions: UnifiedQuickAction[] = [
    {
      key: 'whatsapp',
      label: 'Send via WhatsApp',
      icon: <MessageCircle className="h-4 w-4" />,
      tone: 'whatsapp',
      onClick: triggerInvoiceWhatsApp,
    },
    {
      key: 'email',
      label: 'Email Customer',
      icon: <Mail className="h-4 w-4" />,
      onClick: () => toast.success(`Invoice ${sale.number} emailed to ${customerObj?.email || sale.customerName}`),
    },
    {
      key: 'sms',
      label: 'Send SMS Receipt',
      icon: <MessageSquare className="h-4 w-4" />,
      onClick: () => toast.success(`SMS receipt dispatched to ${sale.customerPhone || sale.customerName}`),
    },
    {
      key: 'csv',
      label: 'Download CSV',
      icon: <Download className="h-4 w-4" />,
      onClick: () => {
        exportCsv(
          `${sale.number}.csv`,
          enrichedSale.items.map((it) => ({
            Item: it.name,
            SKU: it.sku || '',
            Qty: it.qty,
            Unit: it.unitShort || 'pc',
            Price: it.price,
            Total: it.total,
          }))
        );
        toast.success(`${sale.number}.csv downloaded`);
      },
    },
    {
      key: 'dup',
      label: 'Duplicate Invoice',
      icon: <Copy className="h-4 w-4" />,
      onClick: () => navigate('/business/sales/new'),
    },
    {
      key: 'edit',
      label: 'Edit Invoice',
      icon: <Pencil className="h-4 w-4" />,
      onClick: () => navigate(`/business/sales/edit/${sale.id}`),
    },
    ...(sale.customerId
      ? [
          {
            key: 'cust',
            label: 'View Customer Profile',
            icon: <Eye className="h-4 w-4" />,
            onClick: () => navigate(`/business/customers/detail/${sale.customerId}`),
          },
        ]
      : []),
    {
      key: 'ret',
      label: 'Create Return',
      icon: <RotateCcw className="h-4 w-4" />,
      onClick: () => navigate('/business/sales/returns'),
    },
    ...(sale.status !== 'cancelled'
      ? [
          {
            key: 'void',
            label: 'Void Invoice',
            icon: <XCircle className="h-4 w-4" />,
            tone: 'danger' as const,
            onClick: () => {
              app.cancelSale(sale.id);
              toast.success(`${sale.number} voided`);
            },
          },
        ]
      : []),
  ];

  return (
    <>
      <UnifiedDetailView
        backLabel="Invoices"
        backTo="/business/sales/all"
        title="Invoice"
        status={sale.status}
        topSecondaryActions={
          <>
            <BizButton
              type="button"
              onClick={triggerInvoiceWhatsApp}
              className="bg-[#25D366] hover:bg-[#1ebe5d] text-white border-transparent shadow-xs"
            >
              <MessageCircle className="h-4 w-4" />
              Send via WhatsApp
            </BizButton>
            <BizButton variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print PDF
            </BizButton>
            <BizButton variant="outline" onClick={() => runInvoicePdf(true)}>
              <Share2 className="h-4 w-4" />
              Share Receipt
            </BizButton>
          </>
        }
        topPrimaryAction={
          balanceDue > 0 && sale.status !== 'cancelled'
            ? {
                label: 'Record Payment',
                icon: <DollarSign className="h-4 w-4" />,
                onClick: () => {
                  setPayAmount(balanceDue.toFixed(2));
                  setPayOpen(true);
                },
              }
            : {
                label: 'Download PDF',
                icon: <Download className="h-4 w-4" />,
                onClick: () => runInvoicePdf(false),
              }
        }
        documentLabel={tpl.invoiceTitle || 'INVOICE'}
        documentNumber={sale.number}
        branchSubtitle={`${branchName} · ${(sale.saleMode || 'retail').toUpperCase()}`}
        documentMetaLines={[
          { label: 'Date', value: bizDate(sale.date) },
          { label: 'Due Date', value: bizDate(sale.date) },
          { label: 'Payment Method', value: paymentMethodSummary },
        ]}
        partyTitle="BILL TO: Customer Details"
        partyName={sale.customerName}
        partyLines={[
          sale.customerPhone || customerObj?.phone || 'Walk-in / Registered Account',
          customerObj?.address || branchName,
        ]}
        secondaryPartyTitle="SERVED BY"
        secondaryPartyName={sale.employee || s.session.name || 'Owner'}
        secondaryPartyLines={[
          branchName,
          `Order Status: ${(sale.orderStatus || 'completed').toUpperCase()}`,
        ]}
        tableColumns={columns}
        tableRows={enrichedSale.items}
        totals={totals}
        footerNote={sale.notes || s.business.receiptFooter || `Thank you for shopping with ${activeOrg.name}!`}
        timelineTitle="Payment Timeline"
        timeline={timeline}
        quickActions={quickActions}
      />

      <ModalDialog open={payOpen} onClose={() => setPayOpen(false)} title={`Record Payment · ${sale.number}`}>
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <BizInput label="Amount ($)" type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
          <BizSelect label="Payment Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
            <option value="zaad">Zaad</option>
            <option value="cash">Cash</option>
            <option value="edahab">eDahab</option>
            <option value="bank">Bank Transfer</option>
            <option value="card">Card</option>
          </BizSelect>
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setPayOpen(false)}>Cancel</BizButton>
            <BizButton type="submit">Confirm payment</BizButton>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}

export function QuotationDetailPage() {
  const { id } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { app, fm, activeOrg, quotations, updateQuotationStatus, deleteQuotation, whatsAppLogs, openWhatsAppModal } = useBusiness();
  const s = app.state;
  const quotation = (id ? quotations.find((x) => x.id === id) : undefined) || quotations[0];

  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('print') === '1' && quotation) {
      const t = window.setTimeout(() => window.print(), 250);
      return () => window.clearTimeout(t);
    }
  }, [search, quotation]);

  if (!quotation) {
    return (
      <EmptyState
        title="Quotation not found"
        description="The selected quotation could not be located."
        action={<BizButton onClick={() => navigate('/business/sales/quotations')}>Back to quotations</BizButton>}
      />
    );
  }

  const branchName = quotation.branch || 'Main Branch';
  const tpl = resolveDocumentTemplate(s.business);

  const items = quotation.items || [];
  const subtotalVal = quotation.subtotal ?? items.reduce((sum, it) => sum + it.total, 0) ?? quotation.total;
  const discountVal = quotation.discount ?? 0;
  const taxVal = quotation.tax ?? 0;
  const shippingVal = quotation.shipping ?? 0;

  const enrichedItems = items.map((it) => ({
    ...it,
    unitShort: it.unitShort || s.products.find((p) => p.id === it.productId)?.unit || 'pc',
  }));
  const enrichedQuotation = { ...quotation, items: enrichedItems };

  const runQuotationPdf = async (share = false) => {
    const mode = await exportQuotationPdf({
      businessName: activeOrg.name,
      businessLogo: s.business.logo,
      businessCity: activeOrg.city || s.business.city,
      businessCountry: s.business.country,
      businessPhone: s.business.phone,
      businessEmail: s.business.email,
      businessAddress: s.business.address,
      businessRegNo: s.business.regNo,
      receiptFooter: s.business.receiptFooter,
      template: tpl,
      quotation: enrichedQuotation,
      formatMoney: fm,
      formatDate: bizDate,
      filename: `${quotation.number}.pdf`,
      share,
    });
    toast.success(mode === 'shared' ? `Shared ${quotation.number}.pdf` : `${quotation.number}.pdf downloaded`);
  };

  const columns: UnifiedTableColumn<SaleLineItem>[] = [
    {
      key: 'name',
      label: 'Item Name',
      render: (it) => (
        <div>
          <div className="font-medium text-foreground">{it.name}</div>
          {(it.sku || it.saleMode) && (
            <div className="text-[11px] text-muted-foreground capitalize">
              {[it.sku, it.saleMode].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'qty',
      label: 'Quantity',
      align: 'right',
      render: (it) => (
        <span>
          {it.qty} <span className="text-xs uppercase text-muted-foreground">{it.unitShort || 'pc'}</span>
        </span>
      ),
    },
    {
      key: 'price',
      label: 'Unit Price',
      align: 'right',
      render: (it) => fm(it.price),
    },
    {
      key: 'discount',
      label: 'Discount',
      align: 'right',
      render: (it) => ((it.discount || 0) > 0 ? `-${fm(it.discount || 0)}` : '—'),
    },
    {
      key: 'total',
      label: 'Total',
      align: 'right',
      render: (it) => <span className="font-semibold">{fm(it.total)}</span>,
    },
  ];

  const totals: UnifiedTotalRow[] = [
    { label: 'Subtotal', value: fm(subtotalVal) },
    ...(discountVal > 0 ? [{ label: 'Discount', value: `-${fm(discountVal)}`, tone: 'danger' as const }] : []),
    { label: s.business.taxName || 'Tax', value: fm(taxVal) },
    ...(shippingVal > 0 ? [{ label: 'Shipping', value: fm(shippingVal) }] : []),
    { label: 'Quoted Total', value: fm(quotation.total), bold: true, topDivider: true, tone: 'primary' },
  ];

  const quoteCustomer =
    (quotation.customerId ? s.customers.find((c) => c.id === quotation.customerId) : undefined) ||
    s.customers.find((c) => c.name.toLowerCase() === quotation.customer.toLowerCase());

  const quoteWaLogs: UnifiedTimelineEvent[] = whatsAppLogs
    .filter((l) => l.entityType === 'quotation' && l.entityId === quotation.id)
    .map((l) => ({
      id: l.id,
      timestamp: bizDateTime(l.timestamp),
      title: 'Sent via WhatsApp',
      subtitle: `To ${l.phone} (${l.language.toUpperCase()}) · By ${l.sentBy}`,
      status: 'sent',
      statusLabel: 'WhatsApp',
      dotTone: 'success' as const,
    }));

  const timeline: UnifiedTimelineEvent[] = [
    ...quoteWaLogs,
    {
      id: 'qt-status',
      timestamp: bizDate(quotation.validUntil),
      title: `Quotation Valid Until ${bizDate(quotation.validUntil)}`,
      subtitle: `Current status: ${quotation.status.toUpperCase()}`,
      status: quotation.status,
      dotTone: quotation.status === 'accepted' ? 'success' : quotation.status === 'expired' ? 'danger' : 'primary',
    },
    {
      id: 'qt-created',
      timestamp: bizDate(quotation.date),
      title: `Quotation ${quotation.number} Prepared`,
      subtitle: `${branchName} · Prepared by ${quotation.salesman || s.session.name || 'Owner'}`,
      status: 'completed',
      statusLabel: 'Issued',
      dotTone: 'neutral',
    },
  ];

  const triggerQuotationWhatsApp = () =>
    openWhatsAppModal({
      entityType: 'quotation',
      entityId: quotation.id,
      recordCode: quotation.number,
      customerName: quotation.customer,
      customerPhone: quotation.customerPhone || quoteCustomer?.phone || '',
      amount: quotation.total,
      statusLabel: quotation.status.toUpperCase(),
      dueDateLabel: bizDate(quotation.validUntil),
    });

  const quickActions: UnifiedQuickAction[] = [
    {
      key: 'whatsapp',
      label: 'Send via WhatsApp',
      icon: <MessageCircle className="h-4 w-4" />,
      tone: 'whatsapp',
      onClick: triggerQuotationWhatsApp,
    },
    {
      key: 'email',
      label: 'Email Quotation',
      icon: <Mail className="h-4 w-4" />,
      onClick: () => toast.success(`Quotation ${quotation.number} emailed to ${quotation.customer}`),
    },
    {
      key: 'sms',
      label: 'Send SMS Quote',
      icon: <MessageSquare className="h-4 w-4" />,
      onClick: () => toast.success(`SMS link sent to ${quotation.customerPhone || quotation.customer}`),
    },
    {
      key: 'csv',
      label: 'Download CSV',
      icon: <Download className="h-4 w-4" />,
      onClick: () => {
        exportCsv(
          `${quotation.number}.csv`,
          enrichedItems.map((it) => ({
            Item: it.name,
            Qty: it.qty,
            Unit: it.unitShort || 'pc',
            Price: it.price,
            Total: it.total,
          }))
        );
        toast.success(`${quotation.number}.csv downloaded`);
      },
    },
    ...(quotation.status !== 'accepted'
      ? [
          {
            key: 'accept',
            label: 'Mark Accepted',
            icon: <CheckCircle2 className="h-4 w-4" />,
            tone: 'primary' as const,
            onClick: () => {
              updateQuotationStatus(quotation.id, 'accepted');
              toast.success(`${quotation.number} marked accepted`);
            },
          },
        ]
      : []),
    {
      key: 'edit',
      label: 'Edit Quotation',
      icon: <Pencil className="h-4 w-4" />,
      onClick: () => navigate(`/business/sales/quotations/edit/${quotation.id}`),
    },
    ...(quotation.customerId
      ? [
          {
            key: 'cust',
            label: 'View Customer Profile',
            icon: <Eye className="h-4 w-4" />,
            onClick: () => navigate(`/business/customers/detail/${quotation.customerId}`),
          },
        ]
      : []),
    {
      key: 'delete',
      label: 'Delete Quotation',
      icon: <Trash2 className="h-4 w-4" />,
      tone: 'danger',
      onClick: () => {
        deleteQuotation(quotation.id);
        toast.success(`${quotation.number} deleted`);
        navigate('/business/sales/quotations');
      },
    },
  ];

  return (
    <UnifiedDetailView
      backLabel="Quotations"
      backTo="/business/sales/quotations"
      title="Quotation"
      status={quotation.status}
      topSecondaryActions={
        <>
          <BizButton
            type="button"
            onClick={triggerQuotationWhatsApp}
            className="bg-[#25D366] hover:bg-[#1ebe5d] text-white border-transparent shadow-xs"
          >
            <MessageCircle className="h-4 w-4" />
            Send via WhatsApp
          </BizButton>
          <BizButton variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print PDF
          </BizButton>
          <BizButton variant="outline" onClick={() => runQuotationPdf(true)}>
            <Share2 className="h-4 w-4" />
            Share
          </BizButton>
          <BizButton variant="outline" onClick={() => runQuotationPdf(false)}>
            <Download className="h-4 w-4" />
            PDF
          </BizButton>
        </>
      }
      topPrimaryAction={{
        label: 'Convert to Sale',
        icon: <ReceiptText className="h-4 w-4" />,
        onClick: () => navigate(`/business/sales/new?fromQuote=${quotation.id}`),
      }}
      documentLabel="QUOTATION"
      documentNumber={quotation.number}
      branchSubtitle={`${branchName} · ${(quotation.saleMode || 'retail').toUpperCase()}`}
      documentMetaLines={[
        { label: 'Issued Date', value: bizDate(quotation.date) },
        { label: 'Valid Until', value: bizDate(quotation.validUntil) },
        { label: 'Salesman', value: quotation.salesman || s.session.name || 'Owner' },
      ]}
      partyTitle="QUOTE TO: Customer Details"
      partyName={quotation.customer}
      partyLines={[
        quotation.customerPhone || 'Registered / Pro-forma Account',
        branchName,
      ]}
      tableColumns={columns}
      tableRows={enrichedItems}
      emptyTableText={`Summary estimate — Quoted Total: ${fm(quotation.total)}`}
      totals={totals}
      bottomExtraContent={
        <div className="print:hidden rounded-xl border border-border bg-muted/25 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-muted-foreground">Pipeline Stage</span>
          <div className="flex flex-wrap gap-1.5">
            {(['draft', 'sent', 'accepted', 'expired'] as const).map((st) => (
              <BizButton
                key={st}
                variant={quotation.status === st ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  updateQuotationStatus(quotation.id, st);
                  toast.success(`${quotation.number} set to ${st}`);
                }}
              >
                {st.charAt(0).toUpperCase() + st.slice(1)}
              </BizButton>
            ))}
          </div>
        </div>
      }
      footerNote={quotation.notes || s.business.receiptFooter || `This pro-forma quotation is valid until ${bizDate(quotation.validUntil)}.`}
      timelineTitle="Quotation Timeline"
      timeline={timeline}
      quickActions={quickActions}
    />
  );
}

export function CashRegisterPage() {
  const navigate = useNavigate();
  const { cashSessions, fm, openCashRegister, closeCashRegister, updateCashSession, deleteCashSession, app } = useBusiness();
  const [activeTab, setActiveTab] = useState<'zreport' | 'sessions'>('zreport');
  const [floatInput, setFloatInput] = useState('150');
  const resolvedBranchId = resolveTargetBranchId(app.state);
  const resolvedBranchName = app.state.branches.find((b) => b.id === resolvedBranchId)?.name || app.state.branches[0]?.name || 'Main Branch';
  const [branch, setBranch] = useState(resolvedBranchName);
  useEffect(() => {
    setBranch(resolvedBranchName);
  }, [resolvedBranchName]);
  const [editItem, setEditItem] = useState<typeof cashSessions[number] | null>(null);
  const [editCashier, setEditCashier] = useState('');
  const [editFloat, setEditFloat] = useState('150');
  const [editCounted, setEditCounted] = useState('0');
  const [editStatus, setEditStatus] = useState<'open' | 'closed'>('open');
  const [deleteItem, setDeleteItem] = useState<typeof cashSessions[number] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const openSession = cashSessions.find((c) => c.status === 'open');
  const branchOptions = Array.from(new Set(cashSessions.map((c) => c.branch)));

  const startEdit = (r: typeof cashSessions[number]) => {
    setEditItem(r);
    setEditCashier(r.cashier);
    setEditFloat(String(r.openingFloat));
    setEditCounted(String(r.countedCash));
    setEditStatus(r.status);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="SALES"
        title="Cash Register & Z-Reports"
        subtitle="Open or close counter drawer shifts and reconcile Cash, ZAAD, eDahab, and Bank totals."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('zreport')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === 'zreport'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                End-of-Day Z-Report
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sessions')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === 'sessions'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Drawer Shift Log ({cashSessions.length})
              </button>
            </div>
            {activeTab === 'sessions' && (
              <>
                <BizButton variant="outline" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" /> Open Register
                </BizButton>
                {openSession && (
                  <BizButton
                    variant="danger"
                    onClick={() => {
                      closeCashRegister(openSession.id, openSession.expectedCash);
                      toast.success(`Closed register ${openSession.code}`);
                    }}
                  >
                    Close Active Register ({fm(openSession.expectedCash)})
                  </BizButton>
                )}
              </>
            )}
          </div>
        }
      />

      {activeTab === 'zreport' ? (
        <ZReportPanel variant="business" />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard title="Register Status" value={openSession ? 'Open' : 'Closed'} subtitle={openSession ? openSession.code : 'ready to open'} icon={<CheckCircle2 className="h-4 w-4" />} tone={openSession ? 'success' : 'warning'} />
        <KPICard title="Opening Float" value={fm(openSession?.openingFloat || 0)} subtitle="starting cash" icon={<CreditCard className="h-4 w-4" />} tone="primary" />
        <KPICard title="Drawer Cash Sales" value={fm(openSession?.cashSales || 0)} subtitle="cash receipts" icon={<DollarSign className="h-4 w-4" />} tone="info" />
        <KPICard title="Expected Drawer Cash" value={fm(openSession?.expectedCash || 0)} subtitle="float + cash sales" icon={<DollarSign className="h-4 w-4" />} tone="success" />
      </div>

      <DataTable
        rows={cashSessions}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.code} ${r.branch} ${r.cashier}`}
        filters={[
          {
            key: 'status',
            label: 'All status',
            options: [
              { label: 'Open', value: 'open' },
              { label: 'Closed', value: 'closed' },
            ],
            predicate: (r, v) => r.status === v,
          },
          {
            key: 'branch',
            label: 'All branches',
            options: branchOptions.map((b) => ({ label: b, value: b })),
            predicate: (r, v) => r.branch === v,
          },
        ]}
        onRowClick={(r) => navigate(`/business/record/cash-session/${r.id}`)}
        onView={(r) => navigate(`/business/record/cash-session/${r.id}`)}
        onEdit={startEdit}
        onDelete={(r) => setDeleteItem(r)}
        columns={[
          { key: 'code', label: 'Session #', sortValue: (r) => r.code, render: (r) => <span className="font-semibold">{r.code}</span> },
          { key: 'branch', label: 'Branch', sortValue: (r) => r.branch, render: (r) => r.branch },
          { key: 'cashier', label: 'Cashier', sortValue: (r) => r.cashier, render: (r) => r.cashier },
          { key: 'opened', label: 'Opened', render: (r) => r.openedAt },
          { key: 'float', label: 'Float', align: 'right', sortValue: (r) => r.openingFloat, render: (r) => fm(r.openingFloat) },
          { key: 'sales', label: 'Cash Sales', align: 'right', sortValue: (r) => r.cashSales, render: (r) => fm(r.cashSales) },
          { key: 'expected', label: 'Expected', align: 'right', sortValue: (r) => r.expectedCash, render: (r) => fm(r.expectedCash) },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]}
      />
        </>
      )}

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Open Cash Register">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            openCashRegister(Number(floatInput) || 150, branch);
            toast.success('Cash register opened');
            setCreateOpen(false);
          }}
          className="space-y-4"
        >
          <BizSelect label="Branch Counter" value={branch} onChange={(e) => setBranch(e.target.value)}>
            {app.state.branches.map((b) => (
              <option key={b.id} value={b.name}>{b.name}</option>
            ))}
          </BizSelect>
          <BizInput label="Opening Float ($)" type="number" step="0.01" value={floatInput} onChange={(e) => setFloatInput(e.target.value)} required />
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setCreateOpen(false)}>Cancel</BizButton>
            <BizButton type="submit">Start Shift</BizButton>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(editItem)} onClose={() => setEditItem(null)} title={`Edit Register · ${editItem?.code || ''}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editItem) return;
            updateCashSession(editItem.id, {
              cashier: editCashier,
              openingFloat: Number(editFloat) || 0,
              countedCash: Number(editCounted) || 0,
              status: editStatus,
            });
            toast.success('Register session updated');
            setEditItem(null);
          }}
          className="space-y-3.5"
        >
          <BizInput label="Cashier" value={editCashier} onChange={(e) => setEditCashier(e.target.value)} required />
          <BizInput label="Opening Float ($)" type="number" step="0.01" value={editFloat} onChange={(e) => setEditFloat(e.target.value)} required />
          <BizInput label="Counted Cash ($)" type="number" step="0.01" value={editCounted} onChange={(e) => setEditCounted(e.target.value)} required />
          <BizSelect label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'open' | 'closed')}>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </BizSelect>
          <div className="flex justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setEditItem(null)}>Cancel</BizButton>
            <BizButton type="submit">Update Session</BizButton>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(deleteItem)} onClose={() => setDeleteItem(null)} title="Delete Register Session" maxWidth="max-w-md">
        {deleteItem && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Delete cash session <strong>{deleteItem.code}</strong>?</p>
            <div className="flex justify-end gap-2">
              <BizButton variant="outline" onClick={() => setDeleteItem(null)}>Cancel</BizButton>
              <BizButton variant="danger" onClick={() => { deleteCashSession(deleteItem.id); toast.success('Register session deleted'); setDeleteItem(null); }}>Delete</BizButton>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
