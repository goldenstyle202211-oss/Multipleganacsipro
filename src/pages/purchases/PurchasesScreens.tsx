import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Building2, CheckCircle2, Edit3, HandCoins, Mail, MapPin, PackageCheck, Phone, Plus, Search,
  ShoppingBag, Sparkles, Trash2, Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { AiReceiptScannerModal, ScannedPurchaseApplyPayload } from '@/src/components/AiReceiptScannerModal';
import { AppShell } from '@/src/components/layout/AppShell';
import {
  DetailButton, DetailHero, DetailSectionTitle, MetricStrip, SpecListCard,
} from '@/src/components/DetailKit';
import {
  Avatar, Card, ConfirmDialog, EmptyState, Field, IconBubble, PageHeader,
  Pill, SectionHeader, Select, Sheet, StickyFooter, TabBar, TextArea, TextInput,
} from '@/src/components/ui-kit';
import { useAppStore } from '@/src/store/AppStore';
import { useSharedBiz } from '@/src/store/SharedBizContext';
import { resolveBranchWarehouse, resolveTargetBranchId, scopeStateToBranch } from '@/src/lib/branchFilter';
import { CURRENCY_RATES, formatDate, getStockState } from '@/src/lib/format';
import { computePurchaseLineBase, computePurchaseSummary, deriveLegacyPurchaseStatus, round2 } from '@/src/lib/purchaseCalculations';
import {
  CurrencyCode, InspectionStatus, LandedCostAllocationMethod, PaymentMethod, Product,
  PurchaseLineItem, PurchaseOrderStatus, StockReceivingStatus, Unit, WholesalePackUnit,
} from '@/src/types/store';

export function PurchasesScreen({ initialTab = 'all' }: { initialTab?: 'all' | 'orders' | 'returns' }) {
  const { state, money } = useAppStore();
  const { purchaseReturns, addPurchaseReturn, deletePurchaseReturn } = useSharedBiz();
  const { scopedState } = scopeStateToBranch(state);
  const navigate = useNavigate();
  const [tab, setTab] = useState<string>(initialTab);
  const [query, setQuery] = useState('');
  const [retOpen, setRetOpen] = useState(false);
  const [retPoId, setRetPoId] = useState('');
  const [retSupId, setRetSupId] = useState(() => state.suppliers[0]?.id || '');
  const [retProdId, setRetProdId] = useState(() => state.products[0]?.id || '');
  const [retWhId, setRetWhId] = useState(() => resolveBranchWarehouse(state)?.id || state.warehouses[0]?.id || 'wh-1');
  const [retQty, setRetQty] = useState('1');
  const [retAmount, setRetAmount] = useState('');
  const [retMethod, setRetMethod] = useState<PaymentMethod>('cash');
  const [retAccountId, setRetAccountId] = useState('acc-cash');
  const [retDate, setRetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [retNotes, setRetNotes] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedState.purchases.filter((p) => {
      if (tab === 'orders' && p.status !== 'ordered' && p.status !== 'draft') return false;
      if (q) {
        const whName = state.warehouses.find((w) => w.id === p.warehouseId)?.name || '';
        const match =
          p.number.toLowerCase().includes(q) ||
          p.supplierName.toLowerCase().includes(q) ||
          (p.reference || '').toLowerCase().includes(q) ||
          whName.toLowerCase().includes(q) ||
          p.items.some((it) => it.name.toLowerCase().includes(q) || (it.sku || '').toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [scopedState.purchases, state.warehouses, tab, query]);

  const filteredReturns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return purchaseReturns.filter((r) => {
      if (!q) return true;
      return `${r.number} ${r.supplier} ${r.product} ${r.status}`.toLowerCase().includes(q);
    });
  }, [purchaseReturns, query]);

  const totalPurchases = scopedState.purchases.reduce((s, p) => s + p.total, 0);
  const unpaidTotal = scopedState.purchases.reduce((s, p) => s + Math.max(0, p.total - p.paid), 0);

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Purchases"
          subtitle={`${scopedState.purchases.length} purchase orders · ${purchaseReturns.length} returns`}
          backTo="/mobile/app/more"
          right={
            tab === 'returns' ? (
              <button
                type="button"
                onClick={() => {
                  const defaultPo = scopedState.purchases[0];
                  setRetPoId(defaultPo?.id || '');
                  setRetSupId(defaultPo?.supplierId || scopedState.suppliers[0]?.id || state.suppliers[0]?.id || '');
                  const firstProdId = defaultPo?.items[0]?.productId || scopedState.products[0]?.id || state.products[0]?.id || '';
                  setRetProdId(firstProdId);
                  const prod = state.products.find((p) => p.id === firstProdId);
                  setRetQty('1');
                  setRetAmount(String(prod?.purchasePrice || 0));
                  setRetOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1.5 press shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                New Return
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/mobile/app/purchases/new')}
                className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1.5 press shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                New PO
              </button>
            )
          }
        />

        <div className="grid grid-cols-2 gap-2.5">
          <Card className="p-3.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Total Purchased</div>
            <div className="tnum font-heading text-[18px] font-extrabold text-foreground mt-1">{money(totalPurchases)}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">Balance Owed</div>
            <div className="tnum font-heading text-[18px] font-extrabold text-warning mt-1">{money(unpaidTotal)}</div>
          </Card>
        </div>

        <TabBar
          value={tab}
          onChange={(next) => {
            setTab(next);
            if (next === 'orders') navigate('/mobile/app/purchases/orders');
            else if (next === 'returns') navigate('/mobile/app/purchases/returns');
            else navigate('/mobile/app/purchases');
          }}
          tabs={[
            { id: 'all', label: 'All Purchases' },
            { id: 'orders', label: 'Orders' },
            { id: 'returns', label: 'Returns' },
          ]}
        />

        <TextInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          leftIcon={<Search className="w-4 h-4" />}
          placeholder="Search PO #, bill ref, supplier, SKU or warehouse"
        />

        {tab === 'returns' ? (
          filteredReturns.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="w-5 h-5" />}
              title="No supplier returns"
              description="Record damaged or excess purchased items returned to suppliers."
              actionLabel="Record Supplier Return"
              onAction={() => {
                const defaultPo = scopedState.purchases[0];
                setRetPoId(defaultPo?.id || '');
                setRetSupId(defaultPo?.supplierId || scopedState.suppliers[0]?.id || state.suppliers[0]?.id || '');
                const firstProdId = defaultPo?.items[0]?.productId || scopedState.products[0]?.id || state.products[0]?.id || '';
                setRetProdId(firstProdId);
                const prod = state.products.find((p) => p.id === firstProdId);
                setRetQty('1');
                setRetAmount(String(prod?.purchasePrice || 0));
                setRetOpen(true);
              }}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredReturns.map((ret) => (
                <Card key={ret.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-foreground">{ret.number} · {ret.product}</div>
                      <div className="text-[12px] text-muted-foreground truncate">
                        {ret.supplier} · Qty {ret.qty} {ret.unitShort || 'pc'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Pill status={ret.status} />
                      <button
                        type="button"
                        onClick={() => {
                          deletePurchaseReturn(ret.id);
                          toast.success(`${ret.number} removed`);
                        }}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive"
                        aria-label="Delete return"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[12px]">
                    <span className="text-muted-foreground">
                      {formatDate(ret.date)} · {(ret.refundMethod || 'cash').toUpperCase()}
                    </span>
                    <span className="tnum font-bold text-foreground">{money(ret.amount)}</span>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="w-5 h-5" />}
            title="No purchase orders found"
            description="Create a new purchase order to restock inventory from a supplier."
            actionLabel="Create Purchase Order"
            onAction={() => navigate('/mobile/app/purchases/new')}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((po) => {
              const due = Math.max(0, po.total - po.paid);
              const whName = state.warehouses.find((w) => w.id === po.warehouseId)?.name || 'Main Warehouse';
              return (
                <Card key={po.id} onClick={() => navigate(`/mobile/app/purchases/detail/${po.id}`)} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-bold text-foreground">{po.number}</span>
                        {po.reference && (
                          <span className="text-[10.5px] text-muted-foreground font-semibold">· Ref {po.reference}</span>
                        )}
                      </div>
                      <div className="text-[12px] text-muted-foreground truncate">
                        {po.supplierName} · {whName}
                      </div>
                    </div>
                    <Pill status={po.status} />
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[12px]">
                    <span className="text-muted-foreground">
                      {formatDate(po.date)} · {po.items.length} items · {(po.paymentMethod || 'cash').toUpperCase()}
                    </span>
                    <div className="text-right tnum">
                      <span className="font-bold text-foreground">{money(po.total)}</span>
                      <span className={`block text-[10.5px] font-semibold ${due > 0.01 ? 'text-warning' : 'text-success'}`}>
                        {due > 0.01 ? `Paid ${money(po.paid)} · ${money(due)} due` : 'Paid in full'}
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Sheet
        open={retOpen}
        onOpenChange={setRetOpen}
        title="Record Purchase Return"
        footer={
          <button
            type="button"
            onClick={() => {
              const sup = state.suppliers.find((s) => s.id === retSupId);
              const prod = state.products.find((p) => p.id === retProdId);
              const po = state.purchases.find((p) => p.id === retPoId);
              if (!sup || !prod) {
                toast.error('Select supplier and product');
                return;
              }
              const qtyVal = Math.max(0.01, Number(retQty) || 1);
              const amtVal = Number(retAmount) || +(qtyVal * (prod.purchasePrice || 0)).toFixed(2);
              const nextNum = `PRET-${String(purchaseReturns.length + 1).padStart(3, '0')}`;
              addPurchaseReturn({
                number: nextNum,
                purchaseId: po?.id,
                supplierId: sup.id,
                supplier: sup.name,
                productId: prod.id,
                product: prod.name,
                warehouseId: retWhId,
                qty: qtyVal,
                unitShort: prod.unit,
                unitFactor: 1,
                baseQty: qtyVal,
                amount: amtVal,
                date: retDate,
                refundMethod: retMethod,
                accountId: retAccountId,
                notes: retNotes.trim(),
                status: 'completed',
                branchId: resolveTargetBranchId(state),
              });
              setRetOpen(false);
              toast.success(`${nextNum} recorded & stock updated`);
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold press"
          >
            Submit Purchase Return
          </button>
        }
      >
        <Field label="Linked Purchase Order (Optional)">
          <Select
            value={retPoId}
            onChange={(e) => {
              const po = state.purchases.find((p) => p.id === e.target.value);
              setRetPoId(e.target.value);
              if (po) {
                if (po.supplierId) setRetSupId(po.supplierId);
                if (po.warehouseId) setRetWhId(po.warehouseId);
                const firstItem = po.items[0];
                if (firstItem) {
                  setRetProdId(firstItem.productId);
                  setRetQty(String(firstItem.qty || 1));
                  setRetAmount(String(firstItem.total || 0));
                }
              }
            }}
          >
            <option value="">Standalone Return (No PO)</option>
            {scopedState.purchases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.number} · {p.supplierName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Supplier" required>
          <Select value={retSupId} onChange={(e) => setRetSupId(e.target.value)}>
            {state.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Product" required>
          <Select
            value={retProdId}
            onChange={(e) => {
              const p = state.products.find((x) => x.id === e.target.value);
              setRetProdId(e.target.value);
              if (p) {
                const q = Number(retQty) || 1;
                setRetAmount(String(+(q * p.purchasePrice).toFixed(2)));
              }
            }}
          >
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stock} {p.unit})
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Return Qty">
            <TextInput
              type="number"
              step="0.01"
              value={retQty}
              onChange={(e) => {
                setRetQty(e.target.value);
                const p = state.products.find((x) => x.id === retProdId);
                const q = Number(e.target.value) || 0;
                if (p && q > 0) setRetAmount(String(+(q * p.purchasePrice).toFixed(2)));
              }}
            />
          </Field>
          <Field label="Credit / Refund ($)">
            <TextInput type="number" step="0.01" value={retAmount} onChange={(e) => setRetAmount(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Warehouse">
            <Select value={retWhId} onChange={(e) => setRetWhId(e.target.value)}>
              {state.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Return Date">
            <TextInput type="date" value={retDate} onChange={(e) => setRetDate(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Refund Method">
            <Select value={retMethod} onChange={(e) => setRetMethod(e.target.value as PaymentMethod)}>
              <option value="cash">Cash Refund</option>
              <option value="zaad">Zaad</option>
              <option value="edahab">eDahab</option>
              <option value="bank">Bank Transfer</option>
              <option value="credit">Supplier Credit Note</option>
            </Select>
          </Field>
          <Field label="Account">
            <Select value={retAccountId} onChange={(e) => setRetAccountId(e.target.value)}>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Reason / Notes">
          <TextArea rows={2} value={retNotes} onChange={(e) => setRetNotes(e.target.value)} placeholder="Damaged goods, wrong items, etc." />
        </Field>
      </Sheet>
    </AppShell>
  );
}

function getMobilePoUnitOptions(
  product: Product | undefined,
  units: Unit[],
  packUnits: WholesalePackUnit[]
): Array<{ short: string; label: string; factor: number; unitCategory: string }> {
  const opts: Array<{ short: string; label: string; factor: number; unitCategory: string }> = [];
  const push = (o: { short: string; label: string; factor: number; unitCategory: string }) => {
    const clean = o.short.trim();
    if (!clean || opts.some((x) => x.short.toLowerCase() === clean.toLowerCase())) return;
    opts.push({ ...o, short: clean, factor: Math.max(0.0001, Number(o.factor) || 1) });
  };
  if (product) {
    const baseShort = product.unit || 'pc';
    push({ short: baseShort, label: `${baseShort.toUpperCase()} (Base ×1)`, factor: 1, unitCategory: product.unitCategory || 'Count' });
    if (product.purchaseUnit && product.purchaseUnit.toLowerCase() !== baseShort.toLowerCase()) {
      const f = Math.max(0.0001, Number(product.purchaseConversionRate) || 1);
      push({ short: product.purchaseUnit, label: `${product.purchaseUnit.toUpperCase()} (×${f})`, factor: f, unitCategory: 'Wholesale Packaging' });
    }
    if (product.wholesaleUnit && product.wholesaleUnit.toLowerCase() !== baseShort.toLowerCase()) {
      const f = Math.max(1, Number(product.unitsPerPack) || 1);
      push({ short: product.wholesaleUnit, label: `${product.wholesaleUnit.toUpperCase()} (×${f})`, factor: f, unitCategory: 'Wholesale Packaging' });
    }
    (product.unitConversions || []).forEach((c) => {
      push({ short: c.unitShort, label: `${c.unitShort.toUpperCase()} (×${c.conversionRate})`, factor: c.conversionRate, unitCategory: 'Custom' });
    });
  }
  packUnits.filter((w) => w.status !== 'inactive').forEach((w) => {
    push({ short: w.short, label: `${w.name} (${w.short.toUpperCase()} ×${w.factor})`, factor: w.factor, unitCategory: w.unitCategory || 'Wholesale Packaging' });
  });
  units.filter((u) => u.status !== 'inactive').forEach((u) => {
    push({ short: u.short, label: `${u.name} (${u.short.toUpperCase()})`, factor: u.factor || 1, unitCategory: u.unitCategory || 'Count' });
  });
  if (opts.length === 0) {
    opts.push({ short: 'pc', label: 'PC (×1)', factor: 1, unitCategory: 'Count' });
  }
  return opts;
}

interface MobilePoRow {
  rowKey: string;
  productId: string;
  purchaseUnit: string;
  orderedQty: number;
  receivedQty: number;
  bonusQty: number;
  damagedQty: number;
  buyCostInput: string;
  discountMode: 'amount' | 'percent';
  discountValue: string;
  taxMode: 'amount' | 'percent';
  taxValue: string;
  batchNumber: string;
  expiryDate: string;
}

export function PurchaseFormScreen() {
  const { id } = useParams();
  const { state, money, createPurchase, updatePurchase, upsertSupplier } = useAppStore();
  const { scopedState, isAllBranches } = scopeStateToBranch(state);
  const navigate = useNavigate();

  const existing = id ? state.purchases.find((p) => p.id === id) : undefined;
  const isEdit = Boolean(existing);
  const initialBranchId = resolveTargetBranchId(state, existing?.branchId);
  const initialWhId = resolveBranchWarehouse(state, initialBranchId, existing?.warehouseId)?.id || state.warehouses[0]?.id || '';

  const nextPoNumber = useMemo(() => {
    const maxPo = state.purchases.reduce((max, po) => {
      const m = parseInt(po.number.replace(/\D/g, ''), 10);
      return Number.isFinite(m) && m > max ? m : max;
    }, 1000);
    return `PO-${maxPo + 1}`;
  }, [state.purchases]);

  const initialSup = state.suppliers.find((s) => s.id === (existing?.supplierId || state.suppliers[0]?.id));
  const [poNumber, setPoNumber] = useState(existing?.number || nextPoNumber);
  const [supplierId, setSupplierId] = useState(existing?.supplierId || state.suppliers[0]?.id || '');
  const [supplierCode, setSupplierCode] = useState(existing?.supplierCode || initialSup?.code || '');
  const [supplierContact, setSupplierContact] = useState(existing?.supplierContact || initialSup?.phone || '');
  const [supplierAddress, setSupplierAddress] = useState(existing?.supplierAddress || initialSup?.address || '');
  const [supplierPaymentTerms, setSupplierPaymentTerms] = useState(existing?.supplierPaymentTerms || initialSup?.paymentTerms || 'Net 15');
  const [currency, setCurrency] = useState<CurrencyCode>(existing?.currency || initialSup?.currency || state.business.currency || 'USD');
  const [exchangeRate, setExchangeRate] = useState(String(existing?.exchangeRate ?? CURRENCY_RATES[existing?.currency || state.business.currency || 'USD'] ?? 1));

  const [warehouseId, setWarehouseId] = useState(initialWhId);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [date, setDate] = useState(() => existing?.date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(() => existing?.expectedDeliveryDate?.slice(0, 10) || '');
  const [dueDate, setDueDate] = useState(() => existing?.dueDate?.slice(0, 10) || '');
  const [reference, setReference] = useState(existing?.reference || '');
  const [purchaseReference, setPurchaseReference] = useState(existing?.purchaseReference || '');

  const [poStatus, setPoStatus] = useState<PurchaseOrderStatus>(() => {
    if (existing?.poStatus) return existing.poStatus;
    if (existing?.status === 'received') return 'fully_received';
    if (existing?.status === 'draft') return 'draft';
    return 'fully_received';
  });
  const [receivingStatus, setReceivingStatus] = useState<StockReceivingStatus>(() => {
    if (existing?.receivingStatus) return existing.receivingStatus;
    if (existing?.status === 'ordered' || existing?.status === 'draft') return 'pending_delivery';
    return 'stock_posted';
  });
  const [inspectionStatus, setInspectionStatus] = useState<InspectionStatus>(existing?.inspectionStatus || 'passed');
  const [receivedBy, setReceivedBy] = useState(existing?.receivedBy || state.session.name || 'Owner');
  const [receivedDate, setReceivedDate] = useState(existing?.receivedDate?.slice(0, 10) || new Date().toISOString().slice(0, 10));

  const createDefaultRow = (product: Product | undefined, rowKey: string): MobilePoRow => {
    const unitOpts = getMobilePoUnitOptions(product, state.units, state.wholesalePackUnits);
    const preferred =
      (product?.purchaseUnit && unitOpts.find((u) => u.short.toLowerCase() === product.purchaseUnit?.toLowerCase())) ||
      (product?.wholesaleUnit && (product.unitsPerPack || 1) > 1
        ? unitOpts.find((u) => u.short.toLowerCase() === product.wholesaleUnit?.toLowerCase())
        : undefined) ||
      unitOpts[0];
    const factor = preferred?.factor || 1;
    return {
      rowKey,
      productId: product?.id || '',
      purchaseUnit: preferred?.short || product?.unit || 'pc',
      orderedQty: 5,
      receivedQty: receivingStatus === 'stock_posted' ? 5 : 0,
      bonusQty: 0,
      damagedQty: 0,
      buyCostInput: product ? String(round2(product.purchasePrice * factor)) : '0',
      discountMode: 'amount',
      discountValue: '0',
      taxMode: 'percent',
      taxValue: '0',
      batchNumber: '',
      expiryDate: '',
    };
  };

  const [rows, setRows] = useState<MobilePoRow[]>(() => {
    if (existing?.items?.length) {
      return existing.items.map((it, idx) => ({
        rowKey: `mpo-${idx + 1}`,
        productId: it.productId,
        purchaseUnit: it.purchaseUnit || it.unitShort || 'pc',
        orderedQty: Math.max(1, it.orderedQty ?? it.qty),
        receivedQty: Math.max(0, it.receivedQty ?? (existing.stockPosted || existing.status === 'received' ? it.qty : 0)),
        bonusQty: Math.max(0, it.bonusQty ?? 0),
        damagedQty: Math.max(0, it.damagedQty ?? 0),
        buyCostInput: String(it.cost ?? 0),
        discountMode: it.discountType || 'amount',
        discountValue: String(it.discountValue ?? it.discount ?? 0),
        taxMode: it.taxType || 'amount',
        taxValue: String(it.taxValue ?? it.tax ?? 0),
        batchNumber: it.batchNumber || '',
        expiryDate: it.expiryDate || '',
      }));
    }
    return [];
  });

  const [prodQuery, setProdQuery] = useState('');
  const [selectedProdId, setSelectedProdId] = useState(scopedState.products[0]?.id || state.products[0]?.id || '');

  const [orderDiscountMode, setOrderDiscountMode] = useState<'amount' | 'percent'>(existing?.orderDiscountType || 'amount');
  const [orderDiscountInput, setOrderDiscountInput] = useState(String(existing?.orderDiscountValue ?? existing?.discount ?? 0));
  const [orderTaxMode, setOrderTaxMode] = useState<'amount' | 'percent'>(existing?.orderTaxType || 'amount');
  const [orderTaxInput, setOrderTaxInput] = useState(String(existing?.orderTaxValue ?? existing?.tax ?? 0));
  const [shipping, setShipping] = useState(String(existing?.shipping ?? 0));
  const [customsDuty, setCustomsDuty] = useState(String(existing?.customsDuty ?? 0));
  const [handlingCharges, setHandlingCharges] = useState(String(existing?.handlingCharges ?? 0));
  const [otherExpenses, setOtherExpenses] = useState(String(existing?.otherExpenses ?? 0));
  const [landedCostMethod, setLandedCostMethod] = useState<LandedCostAllocationMethod>(existing?.landedCostMethod || 'by_value');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(existing?.paymentMethod || 'cash');
  const [paymentAccountId, setPaymentAccountId] = useState(existing?.paymentAccountId || state.accounts[0]?.id || 'acc-cash');
  const [paid, setPaid] = useState(existing ? String(existing.paid) : '');
  const [paymentDate, setPaymentDate] = useState(existing?.paymentDate?.slice(0, 10) || new Date().toISOString().slice(0, 10));
  const [transactionReference, setTransactionReference] = useState(existing?.transactionReference || '');
  const [receivingNotes, setReceivingNotes] = useState(existing?.receivingNotes || '');
  const [notes, setNotes] = useState(existing?.notes || '');

  const [supSheet, setSupSheet] = useState(false);
  const [supName, setSupName] = useState('');
  const [supCompany, setSupCompany] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleSupplierChange = (nextSupId: string) => {
    setSupplierId(nextSupId);
    const sup = state.suppliers.find((s) => s.id === nextSupId);
    if (sup) {
      setSupplierCode(sup.code || '');
      setSupplierContact(sup.phone || sup.email || '');
      setSupplierAddress(sup.address || '');
      if (sup.paymentTerms) setSupplierPaymentTerms(sup.paymentTerms);
      if (sup.currency) {
        setCurrency(sup.currency);
        setExchangeRate(String(CURRENCY_RATES[sup.currency] ?? 1));
      }
    }
  };

  const branchWarehouses = useMemo(() => {
    const byBranch = state.warehouses.filter((w) => w.branchId === branchId);
    const base = byBranch.length > 0 ? byBranch : !isAllBranches && scopedState.warehouses.length > 0 ? scopedState.warehouses : state.warehouses;
    if (existing?.warehouseId && !base.some((w) => w.id === existing.warehouseId)) {
      const exWh = state.warehouses.find((w) => w.id === existing.warehouseId);
      if (exWh) return [...base, exWh];
    }
    return base;
  }, [state.warehouses, branchId, isAllBranches, scopedState.warehouses, existing?.warehouseId]);

  const matchingProducts = useMemo(() => {
    const pool = scopedState.products.length > 0 ? scopedState.products : state.products;
    const q = prodQuery.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((p) => `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(q));
  }, [scopedState.products, state.products, prodQuery]);

  const lowStockCount = useMemo(
    () => scopedState.products.filter((p) => getStockState(p) !== 'in').length,
    [scopedState.products]
  );

  const baseRows = useMemo(() => {
    return rows.map((row) => {
      const product = state.products.find((p) => p.id === row.productId);
      const unitOptions = getMobilePoUnitOptions(product, state.units, state.wholesalePackUnits);
      const activeUnit = unitOptions.find((u) => u.short.toLowerCase() === row.purchaseUnit.toLowerCase()) || unitOptions[0];
      const factor = activeUnit?.factor || 1;
      const baseUnit = product?.unit || 'pc';
      const catalogUnitCost = product ? round2(product.purchasePrice * factor) : 0;
      const calc = computePurchaseLineBase({
        productId: row.productId,
        orderedQty: Math.max(1, Number(row.orderedQty) || 1),
        receivedQty: Math.max(0, Number(row.receivedQty) || 0),
        bonusQty: Math.max(0, Number(row.bonusQty) || 0),
        damagedQty: Math.max(0, Number(row.damagedQty) || 0),
        conversionFactor: factor,
        buyPrice: Math.max(0, Number(row.buyCostInput) || 0),
        catalogCost: catalogUnitCost,
        discountMode: row.discountMode,
        discountValue: Math.max(0, Number(row.discountValue) || 0),
        taxMode: row.taxMode,
        taxValue: Math.max(0, Number(row.taxValue) || 0),
      });
      return { ...row, product, unitOptions, activeUnit, baseUnit, calc };
    });
  }, [rows, state.products, state.units, state.wholesalePackUnits]);

  const provisionalTotal = useMemo(() => {
    const sum = computePurchaseSummary({
      lines: baseRows.filter((r) => Boolean(r.product)).map((r) => r.calc),
      orderDiscountMode,
      orderDiscountValue: Number(orderDiscountInput) || 0,
      orderTaxMode,
      orderTaxValue: Number(orderTaxInput) || 0,
      shipping: Number(shipping) || 0,
      customsDuty: Number(customsDuty) || 0,
      handlingCharges: Number(handlingCharges) || 0,
      otherExpenses: Number(otherExpenses) || 0,
      landedCostMethod,
      amountPaid: 0,
    });
    return sum.grandTotal;
  }, [baseRows, orderDiscountMode, orderDiscountInput, orderTaxMode, orderTaxInput, shipping, customsDuty, handlingCharges, otherExpenses, landedCostMethod]);

  const effectivePaidInput = paid === '' ? (paymentMethod === 'credit' ? 0 : provisionalTotal) : Math.max(0, Number(paid) || 0);

  const summary = useMemo(
    () =>
      computePurchaseSummary({
        lines: baseRows.filter((r) => Boolean(r.product)).map((r) => r.calc),
        orderDiscountMode,
        orderDiscountValue: Number(orderDiscountInput) || 0,
        orderTaxMode,
        orderTaxValue: Number(orderTaxInput) || 0,
        shipping: Number(shipping) || 0,
        customsDuty: Number(customsDuty) || 0,
        handlingCharges: Number(handlingCharges) || 0,
        otherExpenses: Number(otherExpenses) || 0,
        landedCostMethod,
        amountPaid: paymentMethod === 'credit' ? 0 : effectivePaidInput,
      }),
    [baseRows, orderDiscountMode, orderDiscountInput, orderTaxMode, orderTaxInput, shipping, customsDuty, handlingCharges, otherExpenses, landedCostMethod, paymentMethod, effectivePaidInput]
  );

  const computedRows = useMemo(() => {
    let validIdx = 0;
    return baseRows.map((row) => {
      if (!row.product) return { ...row, finalCalc: row.calc };
      const allocated = summary.allocatedLines[validIdx] || row.calc;
      validIdx += 1;
      return { ...row, finalCalc: allocated };
    });
  }, [baseRows, summary.allocatedLines]);

  const addProductRow = (prodId: string) => {
    const prod = state.products.find((p) => p.id === prodId);
    if (!prod) return;
    setRows((prev) => {
      const idx = prev.findIndex((r) => r.productId === prod.id);
      if (idx >= 0) {
        return prev.map((r, i) =>
          i === idx ? { ...r, orderedQty: r.orderedQty + 1, receivedQty: receivingStatus === 'stock_posted' ? r.orderedQty + 1 : r.receivedQty } : r
        );
      }
      return [...prev, createDefaultRow(prod, `mpo-${Date.now()}-${prev.length}`)];
    });
  };

  const addLowStockLines = () => {
    const lows = scopedState.products.filter((p) => getStockState(p) !== 'in');
    if (lows.length === 0) return;
    setRows((prev) => {
      const next = [...prev];
      lows.forEach((p, idx) => {
        if (next.some((x) => x.productId === p.id)) return;
        const need = Math.max(5, (p.reorderLevel || 5) * 2 - p.stock);
        next.push({
          ...createDefaultRow(p, `mpo-low-${Date.now()}-${idx}`),
          orderedQty: need,
          receivedQty: receivingStatus === 'stock_posted' ? need : 0,
        });
      });
      return next;
    });
    toast.success(`Added ${lows.length} low-stock products`);
  };

  const handleApplyScannedInvoice = (payload: ScannedPurchaseApplyPayload) => {
    if (payload.supplierName.trim()) {
      const q = payload.supplierName.trim().toLowerCase();
      const supHit = state.suppliers.find((s) => s.company.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
      if (supHit) handleSupplierChange(supHit.id);
    }
    if (payload.invoiceNumber.trim()) setReference(payload.invoiceNumber.trim());
    if (/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) setDate(payload.date);
    if (typeof payload.discount === 'number') setOrderDiscountInput(String(payload.discount));
    if (typeof payload.tax === 'number') setOrderTaxInput(String(payload.tax));
    if (typeof payload.shipping === 'number') setShipping(String(payload.shipping));
    if (payload.notes) setNotes((prev) => (prev ? `${prev} · ${payload.notes}` : payload.notes));

    const mapped: MobilePoRow[] = [];
    payload.items.forEach((it, idx) => {
      const prod = it.productId ? state.products.find((p) => p.id === it.productId) : undefined;
      if (!prod) return;
      const unitOpts = getMobilePoUnitOptions(prod, state.units, state.wholesalePackUnits);
      const hit = (it.unit && unitOpts.find((u) => u.short.toLowerCase() === it.unit?.toLowerCase())) || unitOpts[0];
      const q = Math.max(1, Math.round(it.qty));
      mapped.push({
        rowKey: `mpo-scan-${Date.now()}-${idx}`,
        productId: prod.id,
        purchaseUnit: hit?.short || prod.unit || 'pc',
        orderedQty: q,
        receivedQty: receivingStatus === 'stock_posted' ? q : 0,
        bonusQty: 0,
        damagedQty: 0,
        buyCostInput: String(Math.max(0, Number(it.cost) || prod.purchasePrice)),
        discountMode: 'amount',
        discountValue: '0',
        taxMode: 'percent',
        taxValue: '0',
        batchNumber: '',
        expiryDate: '',
      });
    });
    if (mapped.length > 0) {
      setRows((prev) => [...prev, ...mapped]);
      toast.success(`Imported ${mapped.length} item(s)`);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = computedRows.filter((r) => Boolean(r.product));
    if (!supplierId || validRows.length === 0) {
      toast.error('Select a supplier and add at least one product line');
      return;
    }
    if (receivingStatus === 'stock_posted' && inspectionStatus === 'failed') {
      toast.error('Cannot post stock when inspection status is Failed');
      return;
    }
    const sup = state.suppliers.find((s) => s.id === supplierId);
    const items: PurchaseLineItem[] = validRows.map((r) => ({
      productId: r.product!.id,
      name: r.product!.name,
      sku: r.product!.sku,
      barcode: r.product!.barcode,
      brand: r.product!.brand,
      qty: r.finalCalc.orderedQty,
      orderedQty: r.finalCalc.orderedQty,
      receivedQty: r.finalCalc.receivedQty,
      remainingQty: r.finalCalc.remainingQty,
      bonusQty: r.finalCalc.bonusQty,
      damagedQty: r.finalCalc.damagedQty,
      shortageQty: r.finalCalc.shortageQty,
      unitCategory: r.activeUnit?.unitCategory || 'Count',
      purchaseUnit: r.activeUnit?.short || r.product!.unit || 'pc',
      unitShort: r.activeUnit?.short || r.product!.unit || 'pc',
      baseUnit: r.baseUnit,
      unitFactor: r.finalCalc.conversionFactor,
      conversionFactor: r.finalCalc.conversionFactor,
      baseQty: r.finalCalc.orderedBaseQty,
      receivedBaseQty: r.finalCalc.receivedBaseQty,
      cost: r.finalCalc.buyPrice,
      catalogCost: r.finalCalc.catalogCost,
      discount: r.finalCalc.rowTotalDiscount,
      discountType: r.discountMode,
      discountValue: Number(r.discountValue) || 0,
      tax: r.finalCalc.rowTotalTax,
      taxType: r.taxMode,
      taxValue: Number(r.taxValue) || 0,
      netUnitCost: r.finalCalc.netUnitCost,
      allocatedLandedCost: r.finalCalc.allocatedLandedCost,
      finalCostPerBaseUnit: r.finalCalc.finalCostPerBaseUnit,
      total: r.finalCalc.rowTotalCost,
      batchNumber: r.batchNumber.trim() || undefined,
      expiryDate: r.expiryDate || undefined,
    }));

    const legacyStatus = deriveLegacyPurchaseStatus({
      poStatus,
      receivingStatus,
      paymentStatus: summary.paymentStatus,
    });

    const payload = {
      number: poNumber.trim() || undefined,
      supplierId,
      supplierName: sup?.company || sup?.name || 'Supplier',
      supplierCode: supplierCode.trim() || undefined,
      supplierContact: supplierContact.trim() || undefined,
      supplierAddress: supplierAddress.trim() || undefined,
      supplierPaymentTerms: supplierPaymentTerms.trim() || undefined,
      currency,
      exchangeRate: Math.max(0.0001, Number(exchangeRate) || 1),
      warehouseId,
      branchId: resolveTargetBranchId(state, branchId),
      reference: reference.trim() || undefined,
      purchaseReference: purchaseReference.trim() || undefined,
      createdBy: existing?.createdBy || state.session.name || 'Owner',
      receivedBy: receivedBy.trim() || undefined,
      purchaser: existing?.purchaser || state.session.name || 'Owner',
      date,
      expectedDeliveryDate: expectedDeliveryDate || undefined,
      receivedDate: receivedDate || undefined,
      dueDate: dueDate || undefined,
      items,
      grossSubtotal: summary.grossSubtotal,
      itemDiscountTotal: summary.totalItemDiscount,
      subtotal: summary.grossSubtotal,
      discount: round2(summary.totalItemDiscount + summary.additionalOrderDiscount),
      orderDiscountType: orderDiscountMode,
      orderDiscountValue: Number(orderDiscountInput) || 0,
      tax: summary.totalTax,
      orderTaxType: orderTaxMode,
      orderTaxValue: Number(orderTaxInput) || 0,
      shipping: summary.shippingAmount > 0 ? summary.shippingAmount : undefined,
      customsDuty: summary.customsDutyAmount > 0 ? summary.customsDutyAmount : undefined,
      handlingCharges: summary.handlingChargesAmount > 0 ? summary.handlingChargesAmount : undefined,
      otherExpenses: summary.otherExpensesAmount > 0 ? summary.otherExpensesAmount : undefined,
      landedCostMethod,
      totalLandedCost: summary.totalLandedCost,
      total: summary.grandTotal,
      paid: summary.amountPaid,
      paymentMethod,
      paymentAccountId,
      paymentDate: paymentDate || undefined,
      transactionReference: transactionReference.trim() || undefined,
      orderedBaseUnits: summary.orderedBaseUnits,
      receivedBaseUnits: summary.receivedBaseUnits,
      remainingBaseUnits: summary.remainingBaseUnits,
      poStatus,
      receivingStatus,
      paymentStatus: summary.paymentStatus,
      inspectionStatus,
      receivingNotes: receivingNotes.trim() || undefined,
      status: legacyStatus,
      notes: notes.trim(),
    };

    if (isEdit && existing) {
      updatePurchase(existing.id, { ...payload, number: poNumber.trim() || existing.number });
      toast.success(`Updated ${poNumber || existing.number}`);
      navigate(`/mobile/app/purchases/detail/${existing.id}`);
    } else {
      const created = createPurchase(payload);
      toast.success(`Purchase ${created.number} saved`);
      navigate(`/mobile/app/purchases/detail/${created.id}`);
    }
  };

  return (
    <AppShell hideBottomNav>
      <form onSubmit={handleSave} className="px-4 pt-3 pb-28 space-y-4">
        <PageHeader
          title={isEdit ? `Edit ${existing?.number}` : 'New Purchase Order'}
          subtitle="Aligned with Business PO & Receiving"
          backTo={isEdit && existing ? `/mobile/app/purchases/detail/${existing.id}` : '/mobile/app/purchases'}
          right={
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-primary/12 text-primary text-[11px] font-bold inline-flex items-center gap-1 press"
            >
              <Sparkles className="w-3.5 h-3.5" /> AI Scan
            </button>
          }
        />

        {/* 1. Supplier & Metadata */}
        <Card className="space-y-3">
          <h3 className="font-heading text-[13.5px] font-bold text-foreground">1. Supplier &amp; PO Details</h3>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <Field label="Supplier" required>
                <Select value={supplierId} onChange={(e) => handleSupplierChange(e.target.value)}>
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.company || s.name}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <button
              type="button"
              onClick={() => setSupSheet(true)}
              className="h-[42px] px-3 rounded-xl border border-primary/40 bg-primary/10 text-primary text-[12px] font-bold shrink-0 press"
            >
              + New
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="PO Number">
              <TextInput value={poNumber} onChange={(e) => setPoNumber(e.target.value)} />
            </Field>
            <Field label="PO Date">
              <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Branch">
              <Select
                value={branchId}
                onChange={(e) => {
                  const nextBranchId = e.target.value;
                  setBranchId(nextBranchId);
                  const matchedWh = resolveBranchWarehouse(state, nextBranchId);
                  if (matchedWh) setWarehouseId(matchedWh.id);
                }}
              >
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Warehouse">
              <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {branchWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Supplier Bill Ref #">
              <TextInput value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. SUP-INV-89" />
            </Field>
            <Field label="Purchase Ref">
              <TextInput value={purchaseReference} onChange={(e) => setPurchaseReference(e.target.value)} placeholder="Internal ref" />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Currency">
              <Select
                value={currency}
                onChange={(e) => {
                  const next = e.target.value as CurrencyCode;
                  setCurrency(next);
                  setExchangeRate(String(CURRENCY_RATES[next] ?? 1));
                }}
              >
                <option value="USD">USD ($)</option>
                <option value="SOS">SOS</option>
                <option value="SLS">SLS</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AED">AED</option>
              </Select>
            </Field>
            <Field label="Exchange Rate">
              <TextInput type="number" step="0.0001" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Expected Delivery">
              <TextInput type="date" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} />
            </Field>
            <Field label="Due Date">
              <TextInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Payment Terms">
              <Select value={supplierPaymentTerms} onChange={(e) => setSupplierPaymentTerms(e.target.value)}>
                <option value="Due on Receipt">Due on Receipt</option>
                <option value="Net 7">Net 7</option>
                <option value="Net 15">Net 15</option>
                <option value="Net 30">Net 30</option>
                <option value="Net 60">Net 60</option>
                <option value="Cash on Delivery">Cash on Delivery</option>
              </Select>
            </Field>
            <Field label="Supplier Contact">
              <TextInput value={supplierContact} onChange={(e) => setSupplierContact(e.target.value)} placeholder="Phone / Email" />
            </Field>
          </div>
        </Card>

        {/* 2. Order Lines (Open Editable) */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SectionHeader title="2. Order Lines" subtitle={`${rows.length} line(s) · ${summary.orderedBaseUnits} base`} />
            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={addLowStockLines}
                className="px-2.5 py-1 rounded-lg bg-warning/15 text-warning text-[11px] font-bold flex items-center gap-1 press"
              >
                <Sparkles className="w-3 h-3" /> +{lowStockCount} Low Stock
              </button>
            )}
          </div>

          <TextInput
            value={prodQuery}
            onChange={(e) => {
              const v = e.target.value;
              setProdQuery(v);
              const exact = state.products.find((p) => p.sku.toLowerCase() === v.trim().toLowerCase() || (p.barcode || '').toLowerCase() === v.trim().toLowerCase());
              if (exact) {
                addProductRow(exact.id);
                setProdQuery('');
              }
            }}
            leftIcon={<Search className="w-4 h-4" />}
            placeholder="Scan barcode or search SKU / product name..."
          />

          <div className="flex gap-2 items-end">
            <div className="flex-1 min-w-0">
              <Field label="Add Product">
                <Select value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)}>
                  {matchingProducts.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.sku} · {p.stock} {p.unit})</option>
                  ))}
                </Select>
              </Field>
            </div>
            <button
              type="button"
              onClick={() => addProductRow(selectedProdId)}
              className="h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold shrink-0 press"
            >
              + Add
            </button>
          </div>

          {computedRows.length > 0 && (
            <div className="space-y-2.5 pt-1 border-t border-border/70">
              {computedRows.map((row) => (
                <div key={row.rowKey} className="rounded-xl border border-border p-3 space-y-2.5 bg-muted/20">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-foreground truncate">{row.product?.name || 'Select Product'}</div>
                      <div className="text-[11px] text-muted-foreground tnum">
                        1 {row.activeUnit?.short.toUpperCase()} = {row.finalCalc.conversionFactor} {row.baseUnit} · +{row.finalCalc.orderedBaseQty} {row.baseUnit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((x) => x.rowKey !== row.rowKey))}
                      className="text-destructive p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Unit">
                      <Select
                        value={row.activeUnit?.short || row.purchaseUnit}
                        onChange={(e) => {
                          const nextShort = e.target.value;
                          const nextOpt = row.unitOptions.find((u) => u.short.toLowerCase() === nextShort.toLowerCase());
                          const f = nextOpt?.factor || 1;
                          setRows((prev) =>
                            prev.map((x) =>
                              x.rowKey === row.rowKey
                                ? {
                                    ...x,
                                    purchaseUnit: nextShort,
                                    buyCostInput: row.product ? String(round2(row.product.purchasePrice * f)) : x.buyCostInput,
                                  }
                                : x
                            )
                          );
                        }}
                      >
                        {row.unitOptions.map((u) => (
                          <option key={u.short} value={u.short}>{u.short.toUpperCase()} (×{u.factor})</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Ordered Qty">
                      <TextInput
                        type="number"
                        min={1}
                        step="any"
                        value={row.orderedQty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x) => (x.rowKey === row.rowKey ? { ...x, orderedQty: Math.max(1, Number(e.target.value) || 1) } : x))
                          )
                        }
                      />
                    </Field>
                    <Field label="Buy Price ($)">
                      <TextInput
                        type="number"
                        step="0.01"
                        min={0}
                        value={row.buyCostInput}
                        onChange={(e) =>
                          setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, buyCostInput: e.target.value } : x)))
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Received">
                      <TextInput
                        type="number"
                        min={0}
                        max={row.orderedQty}
                        step="any"
                        value={row.receivedQty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x) =>
                              x.rowKey === row.rowKey
                                ? { ...x, receivedQty: Math.min(row.orderedQty, Math.max(0, Number(e.target.value) || 0)) }
                                : x
                            )
                          )
                        }
                      />
                    </Field>
                    <Field label="Bonus">
                      <TextInput
                        type="number"
                        min={0}
                        step="any"
                        value={row.bonusQty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x) => (x.rowKey === row.rowKey ? { ...x, bonusQty: Math.max(0, Number(e.target.value) || 0) } : x))
                          )
                        }
                      />
                    </Field>
                    <Field label="Damaged">
                      <TextInput
                        type="number"
                        min={0}
                        max={row.receivedQty}
                        step="any"
                        value={row.damagedQty}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x) =>
                              x.rowKey === row.rowKey
                                ? { ...x, damagedQty: Math.min(row.receivedQty, Math.max(0, Number(e.target.value) || 0)) }
                                : x
                            )
                          )
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Field label={`Item Disc (${row.discountMode === 'percent' ? '%' : '$'})`}>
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
                          className="px-2.5 rounded-xl border border-border bg-card text-[11px] font-bold"
                        >
                          {row.discountMode === 'percent' ? '%' : '$'}
                        </button>
                      </div>
                    </Field>
                    <Field label={`Item Tax (${row.taxMode === 'percent' ? '%' : '$'})`}>
                      <div className="flex gap-1">
                        <TextInput
                          type="number"
                          step="0.01"
                          value={row.taxValue}
                          onChange={(e) =>
                            setRows((prev) => prev.map((x) => (x.rowKey === row.rowKey ? { ...x, taxValue: e.target.value } : x)))
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.map((x) =>
                                x.rowKey === row.rowKey ? { ...x, taxMode: x.taxMode === 'percent' ? 'amount' : 'percent' } : x
                              )
                            )
                          }
                          className="px-2.5 rounded-xl border border-border bg-card text-[11px] font-bold"
                        >
                          {row.taxMode === 'percent' ? '%' : '$'}
                        </button>
                      </div>
                    </Field>
                  </div>

                  <div className="flex justify-between items-center pt-1.5 border-t border-border/50 text-[11.5px] font-bold tnum">
                    <span className="text-muted-foreground">
                      Net: {money(row.finalCalc.netUnitCost)}/{row.activeUnit?.short} · {money(row.finalCalc.finalCostPerBaseUnit)}/{row.baseUnit}
                    </span>
                    <span className="text-primary">{money(row.finalCalc.rowTotalCost)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 3. Receiving & Inspection */}
        <Card className="space-y-3">
          <h3 className="font-heading text-[13.5px] font-bold text-foreground">3. Receiving &amp; Inspection</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="PO Workflow Status">
              <Select value={poStatus} onChange={(e) => setPoStatus(e.target.value as PurchaseOrderStatus)}>
                <option value="draft">Draft</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="ordered">Ordered</option>
                <option value="partially_received">Partially Received</option>
                <option value="fully_received">Fully Received</option>
                <option value="closed">Closed</option>
              </Select>
            </Field>
            <Field label="Receiving Status">
              <Select
                value={receivingStatus}
                onChange={(e) => {
                  const nextRec = e.target.value as StockReceivingStatus;
                  setReceivingStatus(nextRec);
                  if (nextRec === 'stock_posted' || nextRec === 'received' || nextRec === 'inspected') {
                    setRows((prev) => prev.map((r) => (r.receivedQty === 0 ? { ...r, receivedQty: r.orderedQty } : r)));
                  }
                }}
              >
                <option value="pending_delivery">Pending Delivery</option>
                <option value="receiving">Receiving</option>
                <option value="partially_received">Partially Received</option>
                <option value="received">Received</option>
                <option value="inspected">Inspected</option>
                <option value="stock_posted">Stock Posted (Update Stock)</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Inspection Status">
              <Select value={inspectionStatus} onChange={(e) => setInspectionStatus(e.target.value as InspectionStatus)}>
                <option value="pending">Pending</option>
                <option value="passed">Passed</option>
                <option value="partial_damage">Partial Damage</option>
                <option value="failed">Failed (Hold Stock)</option>
              </Select>
            </Field>
            <Field label="Received Date">
              <TextInput type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Received By">
              <TextInput value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} />
            </Field>
            <Field label="Receiving Notes">
              <TextInput value={receivingNotes} onChange={(e) => setReceivingNotes(e.target.value)} placeholder="Dock notes" />
            </Field>
          </div>
        </Card>

        {/* 4. Landed Costs, Payment & Summary */}
        <Card className="space-y-3">
          <h3 className="font-heading text-[13.5px] font-bold text-foreground">4. Landed Costs &amp; Payment</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label={`Order Disc (${orderDiscountMode === 'percent' ? '%' : '$'})`}>
              <div className="flex gap-1">
                <TextInput type="number" step="0.01" value={orderDiscountInput} onChange={(e) => setOrderDiscountInput(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setOrderDiscountMode((m) => (m === 'amount' ? 'percent' : 'amount'))}
                  className="px-2.5 rounded-xl border border-border bg-card text-[11px] font-bold"
                >
                  {orderDiscountMode === 'percent' ? '%' : '$'}
                </button>
              </div>
            </Field>
            <Field label={`Order Tax (${orderTaxMode === 'percent' ? '%' : '$'})`}>
              <div className="flex gap-1">
                <TextInput type="number" step="0.01" value={orderTaxInput} onChange={(e) => setOrderTaxInput(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setOrderTaxMode((m) => (m === 'percent' ? 'amount' : 'percent'))}
                  className="px-2.5 rounded-xl border border-border bg-card text-[11px] font-bold"
                >
                  {orderTaxMode === 'percent' ? '%' : '$'}
                </button>
              </div>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Shipping / Freight ($)"><TextInput type="number" step="0.01" value={shipping} onChange={(e) => setShipping(e.target.value)} /></Field>
            <Field label="Customs Duty ($)"><TextInput type="number" step="0.01" value={customsDuty} onChange={(e) => setCustomsDuty(e.target.value)} /></Field>
            <Field label="Handling Charges ($)"><TextInput type="number" step="0.01" value={handlingCharges} onChange={(e) => setHandlingCharges(e.target.value)} /></Field>
            <Field label="Other Expenses ($)"><TextInput type="number" step="0.01" value={otherExpenses} onChange={(e) => setOtherExpenses(e.target.value)} /></Field>
          </div>

          <Field label="Landed Cost Allocation">
            <Select value={landedCostMethod} onChange={(e) => setLandedCostMethod(e.target.value as LandedCostAllocationMethod)}>
              <option value="by_value">By Line Value</option>
              <option value="by_quantity">By Base Quantity</option>
              <option value="equal">Equal Split</option>
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Paid Now ($)">
              <TextInput
                type="number"
                step="0.01"
                min="0"
                placeholder={String(summary.grandTotal)}
                value={paid}
                onChange={(e) => setPaid(e.target.value)}
              />
            </Field>
            <Field label="Payment Method">
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="zaad">ZAAD</option>
                <option value="edahab">eDahab</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit">On Credit (Unpaid)</option>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Payment Account">
              <Select value={paymentAccountId} onChange={(e) => setPaymentAccountId(e.target.value)}>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Payment Date">
              <TextInput type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </Field>
          </div>

          <Field label="Transaction Ref #">
            <TextInput value={transactionReference} onChange={(e) => setTransactionReference(e.target.value)} placeholder="Bank / Zaad TXN ID" />
          </Field>

          <Field label="Notes">
            <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery terms or invoice reference" />
          </Field>

          <div className="space-y-1 pt-2 border-t border-border/70 text-[12.5px] tnum">
            <div className="flex justify-between text-muted-foreground"><span>Gross Subtotal</span><span>{money(summary.grossSubtotal)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Discounts</span><span>-{money(round2(summary.totalItemDiscount + summary.additionalOrderDiscount))}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Landed Costs</span><span>{money(summary.totalLandedCost)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Total Tax</span><span>{money(summary.totalTax)}</span></div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[13px] font-bold text-foreground">Grand Total</span>
              <span className="font-heading text-[20px] font-extrabold text-primary">{money(summary.grandTotal)}</span>
            </div>
            {summary.balancePayable > 0.01 && (
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-muted-foreground">Balance Owed Supplier</span>
                <span className="font-bold text-warning">{money(summary.balancePayable)}</span>
              </div>
            )}
          </div>
        </Card>

        <StickyFooter>
          <button type="submit" className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground text-[14px] font-bold shadow-float press">
            {isEdit ? 'Update Purchase Order' : 'Save Purchase Order'}
          </button>
        </StickyFooter>
      </form>

      <Sheet open={supSheet} onOpenChange={setSupSheet} title="Quick Add Supplier">
        <div className="space-y-3">
          <Field label="Supplier Name" required><TextInput value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="e.g. Horn Wholesale" /></Field>
          <Field label="Company"><TextInput value={supCompany} onChange={(e) => setSupCompany(e.target.value)} placeholder="Company name" /></Field>
          <Field label="Phone"><TextInput value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="+252 63..." /></Field>
          <button
            type="button"
            onClick={() => {
              if (!supName.trim()) {
                toast.error('Supplier name required');
                return;
              }
              const saved = upsertSupplier({
                name: supName.trim(),
                company: supCompany.trim() || supName.trim(),
                phone: supPhone.trim(),
                email: '',
                address: state.business.city || '',
                taxNo: '',
                openingBalance: 0,
                notes: '',
              });
              handleSupplierChange(saved.id);
              setSupName('');
              setSupCompany('');
              setSupPhone('');
              setSupSheet(false);
              toast.success(`${saved.name} selected`);
            }}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground text-[13px] font-bold press"
          >
            Save &amp; Select Supplier
          </button>
        </div>
      </Sheet>

      <AiReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        products={scopedState.products.length > 0 ? scopedState.products : state.products}
        onApply={handleApplyScannedInvoice}
      />
    </AppShell>
  );
}

export function PurchaseDetailScreen() {
  const { id } = useParams();
  const { state, money, receivePurchase, recordPurchasePayment, deletePurchase } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const navigate = useNavigate();

  const po = state.purchases.find((p) => p.id === id);
  const due = po ? Math.max(0, po.total - po.paid) : 0;
  const availableAccounts = scopedState.accounts.length > 0 ? scopedState.accounts : state.accounts;

  const [paySheet, setPaySheet] = useState(false);
  const [payAmt, setPayAmt] = useState(due ? due.toFixed(2) : '');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(po?.paymentMethod || 'cash');
  const [payAccId, setPayAccId] = useState(availableAccounts[0]?.id || 'acc-cash');
  const [confirmDel, setConfirmDel] = useState(false);

  if (!po) {
    return (
      <AppShell>
        <div className="p-4">
          <EmptyState icon={<ShoppingBag className="w-5 h-5" />} title="Purchase order not found" description="This PO may have been removed." actionLabel="Back to Purchases" onAction={() => navigate('/mobile/app/purchases')} />
        </div>
      </AppShell>
    );
  }

  const warehouse = state.warehouses.find((w) => w.id === po.warehouseId);
  const branch = state.branches.find((b) => b.id === po.branchId);

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader title={po.number} subtitle={formatDate(po.date)} backTo="/mobile/app/purchases" badge={<Pill status={po.status} />} />

        <DetailHero
          tone="brand"
          kicker="PURCHASE ORDER TOTAL"
          value={money(po.total)}
          subLabel={due > 0.01 ? 'BALANCE OWED' : 'STATUS'}
          subValue={due > 0.01 ? money(due) : 'Settled'}
          meta={
            <>
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{po.supplierName}</span>
              <span>·</span>
              <span>{warehouse?.name || 'Main Warehouse'}</span>
            </>
          }
          footer={
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-white/80 font-semibold">
                <span>Supplier settled</span>
                <span className="tnum">
                  {money(po.paid)} / {money(po.total)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, (po.paid / Math.max(1, po.total)) * 100))}%` }}
                />
              </div>
            </div>
          }
        />

        <SpecListCard
          title="Logistics & Order Details"
          rows={[
            { label: 'Supplier', value: po.supplierName },
            { label: 'Receiving Warehouse', value: warehouse?.name || 'Main Warehouse' },
            { label: 'Branch', value: branch?.name || 'Main Branch' },
            { label: 'Payment Method', value: (po.paymentMethod || 'Cash').toUpperCase() },
            ...(po.reference ? [{ label: 'Bill Reference', value: po.reference, mono: true }] : []),
            ...(po.expectedDeliveryDate ? [{ label: 'Expected Delivery', value: formatDate(po.expectedDeliveryDate) }] : []),
          ]}
          note={po.notes}
        />

        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">Order Items</h3>
            <span className="text-[11.5px] font-semibold text-muted-foreground">{po.items.length} products</span>
          </div>
          <div className="divide-y divide-border/70 px-4">
            {po.items.map((it, idx) => (
              <div key={`${it.productId}-${idx}`} className="py-3 flex items-center justify-between gap-3 text-[12.5px]">
                <div className="min-w-0">
                  <div className="font-bold text-foreground truncate">{it.name}</div>
                  <div className="text-[11px] text-muted-foreground tnum mt-0.5">
                    {it.qty} {it.unitShort || 'pcs'} × {money(it.cost)}
                    {it.unitFactor && it.unitFactor > 1 ? ` · = ${it.qty * it.unitFactor} base` : ''}
                  </div>
                </div>
                <div className="tnum font-extrabold text-foreground shrink-0">{money(it.total ?? it.qty * it.cost)}</div>
              </div>
            ))}
          </div>
          <div className="px-4 py-3.5 border-t border-border/70 bg-muted/25 space-y-1.5 text-[12.5px]">
            <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span className="tnum font-semibold text-foreground">{money(po.subtotal)}</span></div>
            {po.discount > 0 && (
              <div className="flex justify-between text-destructive"><span>Discount</span><span className="tnum font-semibold">-{money(po.discount)}</span></div>
            )}
            <div className="flex justify-between text-muted-foreground"><span>Tax</span><span className="tnum font-semibold text-foreground">{money(po.tax)}</span></div>
            {(po.shipping || 0) > 0 && (
              <div className="flex justify-between text-muted-foreground"><span>Shipping</span><span className="tnum font-semibold text-foreground">{money(po.shipping || 0)}</span></div>
            )}
            <div className="flex justify-between pt-2 border-t border-border/70 text-[14px] font-extrabold text-foreground">
              <span>Total</span><span className="tnum">{money(po.total)}</span>
            </div>
            <div className="flex justify-between text-success font-semibold"><span>Paid</span><span className="tnum">{money(po.paid)}</span></div>
            {due > 0.01 && <div className="flex justify-between text-warning font-bold"><span>Balance Owed</span><span className="tnum">{money(due)}</span></div>}
          </div>
        </Card>

        {po.status !== 'received' && (
          <DetailButton
            variant="success"
            fullWidth
            icon={<PackageCheck className="w-4 h-4" />}
            label="Mark Stock as Received"
            onClick={() => {
              receivePurchase(po.id);
              toast.success('Stock received into warehouse');
            }}
          />
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <DetailButton
            icon={<Edit3 className="w-4 h-4" />}
            label="Edit PO"
            onClick={() => navigate(`/mobile/app/purchases/edit/${po.id}`)}
          />
          {due > 0.01 ? (
            <DetailButton
              variant="primary"
              icon={<HandCoins className="w-4 h-4" />}
              label="Pay Supplier"
              onClick={() => {
                setPayAmt(due.toFixed(2));
                setPaySheet(true);
              }}
            />
          ) : (
            <DetailButton
              variant="danger"
              icon={<Trash2 className="w-4 h-4" />}
              label="Delete PO"
              onClick={() => setConfirmDel(true)}
            />
          )}
        </div>

        {due > 0.01 && (
          <DetailButton
            variant="danger"
            fullWidth
            icon={<Trash2 className="w-4 h-4" />}
            label="Delete Purchase Order"
            onClick={() => setConfirmDel(true)}
          />
        )}
      </div>

      <Sheet open={paySheet} onOpenChange={setPaySheet} title={`Pay ${po.supplierName}`}>
        <div className="space-y-3">
          <Field label="Payment Amount ($)" required>
            <TextInput type="number" step="0.01" min="0.01" max={due} value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Account">
              <Select value={payAccId} onChange={(e) => setPayAccId(e.target.value)}>
                {availableAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
            <Field label="Method">
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="zaad">ZAAD</option>
                <option value="edahab">eDahab</option>
                <option value="bank">Bank Transfer</option>
              </Select>
            </Field>
          </div>
          <button
            type="button"
            onClick={() => {
              const amt = Number(payAmt);
              if (!Number.isFinite(amt) || amt <= 0) {
                toast.error('Enter valid payment amount');
                return;
              }
              recordPurchasePayment(po.id, {
                amount: amt,
                method: payMethod,
                accountId: payAccId,
                date: new Date().toISOString().slice(0, 10),
              });
              setPaySheet(false);
              toast.success(`Paid ${money(amt)} to ${po.supplierName}`);
            }}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground text-[13px] font-bold press"
          >
            Confirm Payment
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        title="Delete purchase order?"
        description={`Remove ${po.number} from purchases?`}
        confirmLabel="Delete"
        onConfirm={() => {
          deletePurchase(po.id);
          toast.success('Purchase order deleted');
          navigate('/mobile/app/purchases');
        }}
      />
    </AppShell>
  );
}

export function SuppliersScreen() {
  const { state, money } = useAppStore();
  const { scopedState, isAllBranches } = scopeStateToBranch(state);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const filtered = state.suppliers.filter((s) => {
    const q = query.trim().toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.company.toLowerCase().includes(q) || s.phone.includes(q);
  });

  const getPayable = (supId: string, opening: number) =>
    (isAllBranches ? opening : 0) +
    scopedState.debts.filter((d) => d.type === 'payable' && d.partyId === supId).reduce((sum, d) => sum + Math.max(0, d.original - d.paid), 0);

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Suppliers"
          subtitle={`${state.suppliers.length} active vendors`}
          backTo="/mobile/app/more"
          right={
            <button
              type="button"
              onClick={() => navigate('/mobile/app/suppliers/add')}
              className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1.5 press"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          }
        />

        <TextInput value={query} onChange={(e) => setQuery(e.target.value)} leftIcon={<Search className="w-4 h-4" />} placeholder="Search suppliers by name or company" />

        {filtered.length === 0 ? (
          <EmptyState icon={<Truck className="w-5 h-5" />} title="No suppliers match" description="Add a supplier to track purchase orders and payables." actionLabel="Add Supplier" onAction={() => navigate('/mobile/app/suppliers/add')} />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((sup) => {
              const owed = getPayable(sup.id, sup.openingBalance);
              return (
                <Card key={sup.id} onClick={() => navigate(`/mobile/app/suppliers/detail/${sup.id}`)} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={sup.name} />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-foreground truncate">{sup.name}</div>
                      <div className="text-[11.5px] text-muted-foreground truncate">{sup.company} · {sup.phone}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`tnum text-[13px] font-bold ${owed > 0 ? 'text-warning' : 'text-success'}`}>
                      {owed > 0 ? money(owed) : 'Settled'}
                    </div>
                    <div className="text-[10.5px] text-muted-foreground">{owed > 0 ? 'Owed' : 'No balance'}</div>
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

export function SupplierFormScreen() {
  const { id } = useParams();
  const { state, upsertSupplier } = useAppStore();
  const navigate = useNavigate();
  const existing = id ? state.suppliers.find((s) => s.id === id) : undefined;

  const [name, setName] = useState(existing?.name || '');
  const [company, setCompany] = useState(existing?.company || '');
  const [code, setCode] = useState(existing?.code || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [email, setEmail] = useState(existing?.email || '');
  const [address, setAddress] = useState(existing?.address || '');
  const [taxNo, setTaxNo] = useState(existing?.taxNo || '');
  const [openingBalance, setOpeningBalance] = useState(String(existing?.openingBalance ?? 0));
  const [paymentTerms, setPaymentTerms] = useState(existing?.paymentTerms || '');
  const [currency, setCurrency] = useState<CurrencyCode>(existing?.currency || 'USD');
  const [notes, setNotes] = useState(existing?.notes || '');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Supplier name is required');
      return;
    }
    const saved = upsertSupplier({
      id: existing?.id,
      name: name.trim(),
      company: company.trim() || name.trim(),
      code: code.trim() || undefined,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim() || state.business.city || '',
      taxNo: taxNo.trim(),
      openingBalance: Number(openingBalance) || 0,
      paymentTerms: paymentTerms.trim() || undefined,
      currency,
      notes: notes.trim(),
    });
    toast.success(existing ? `${saved.name} updated` : `${saved.name} added`);
    navigate(`/mobile/app/suppliers/detail/${saved.id}`);
  };

  return (
    <AppShell hideBottomNav>
      <form onSubmit={submit} className="px-4 pt-3 pb-28 space-y-4">
        <PageHeader
          title={existing ? `Edit ${existing.name}` : 'Add Supplier'}
          subtitle="Vendor & wholesale profile"
          backTo={existing ? `/mobile/app/suppliers/detail/${existing.id}` : '/mobile/app/suppliers'}
        />
        <Card className="space-y-3">
          <Field label="Contact / Supplier Name" required><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Berbera Port Trading" /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Company Name"><TextInput value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Registered company" /></Field>
            <Field label="Supplier Code"><TextInput value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUP-001" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Phone"><TextInput value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+252 63..." /></Field>
            <Field label="Email"><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sales@..." /></Field>
          </div>
          <Field label="Address"><TextInput value={address} onChange={(e) => setAddress(e.target.value)} placeholder="City, district" /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Tax / Reg No"><TextInput value={taxNo} onChange={(e) => setTaxNo(e.target.value)} /></Field>
            <Field label="Opening Balance ($)"><TextInput type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Payment Terms"><TextInput value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="e.g. Net 30 / COD" /></Field>
            <Field label="Currency">
              <Select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                <option value="USD">USD ($)</option>
                <option value="SOS">SOS</option>
                <option value="SLS">SLS</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AED">AED</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes"><TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </Card>
        <StickyFooter>
          <button type="submit" className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground text-[14px] font-bold shadow-float press">
            {existing ? 'Update Supplier' : 'Save Supplier'}
          </button>
        </StickyFooter>
      </form>
    </AppShell>
  );
}

export function SupplierDetailScreen() {
  const { id } = useParams();
  const { state, money, deleteSupplier } = useAppStore();
  const { scopedState, isAllBranches } = scopeStateToBranch(state);
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const sup = state.suppliers.find((s) => s.id === id);

  if (!sup) {
    return (
      <AppShell>
        <div className="p-4"><EmptyState icon={<Truck className="w-5 h-5" />} title="Supplier not found" description="Return to suppliers directory." actionLabel="Back" onAction={() => navigate('/mobile/app/suppliers')} /></div>
      </AppShell>
    );
  }

  const orders = scopedState.purchases.filter((p) => p.supplierId === sup.id);
  const payable = (isAllBranches ? sup.openingBalance : 0) + scopedState.debts.filter((d) => d.type === 'payable' && d.partyId === sup.id).reduce((s, d) => s + Math.max(0, d.original - d.paid), 0);
  const totalOrdered = orders.reduce((s, o) => s + o.total, 0);

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader title={sup.name} subtitle={sup.company} backTo="/mobile/app/suppliers" />

        <Card className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={sup.name} size="lg" />
            <div className="min-w-0">
              <div className="font-heading text-[16px] font-extrabold text-foreground truncate">{sup.name}</div>
              <div className="text-[12px] text-muted-foreground flex items-center gap-1.5 truncate mt-0.5">
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{sup.company}</span>
              </div>
            </div>
          </div>
          {sup.phone && (
            <button
              type="button"
              onClick={() => toast.info(`Calling ${sup.phone}`)}
              aria-label="Call supplier"
              className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 press"
            >
              <Phone className="w-4 h-4" />
            </button>
          )}
        </Card>

        <MetricStrip
          items={[
            { label: 'Payable Balance', value: money(payable), tone: payable > 0 ? 'warning' : 'success' },
            { label: 'Purchase Orders', value: orders.length },
            { label: 'Total Ordered', value: money(totalOrdered), tone: 'primary' },
            { label: 'Opening Bal', value: money(sup.openingBalance) },
          ]}
        />

        <SpecListCard
          title="Vendor Details"
          rows={[
            ...(sup.code ? [{ label: 'Code', value: sup.code, mono: true }] : []),
            { label: 'Phone', value: sup.phone },
            { label: 'Email', value: sup.email },
            { label: 'Address', value: sup.address },
            ...(sup.taxNo ? [{ label: 'Tax / Reg No', value: sup.taxNo, mono: true }] : []),
            ...(sup.paymentTerms ? [{ label: 'Payment Terms', value: sup.paymentTerms }] : []),
            ...(sup.currency ? [{ label: 'Currency', value: sup.currency }] : []),
          ]}
          note={sup.notes}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <DetailButton
            variant="primary"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Pay Supplier"
            onClick={() => navigate('/mobile/app/debts/record-payment')}
          />
          <DetailButton
            icon={<Edit3 className="w-4 h-4" />}
            label="Edit Details"
            onClick={() => navigate(`/mobile/app/suppliers/edit/${sup.id}`)}
          />
        </div>

        <DetailSectionTitle
          title="Purchase History"
          meta={`${orders.length} orders`}
          action={
            <button
              type="button"
              onClick={() => navigate('/mobile/app/purchases/new')}
              className="text-[12px] font-bold text-primary hover:underline"
            >
              + New PO
            </button>
          }
        />
        {orders.length === 0 ? (
          <EmptyState icon={<ShoppingBag className="w-5 h-5" />} title="No orders yet" description="Create a PO for this supplier." actionLabel="New Purchase" onAction={() => navigate('/mobile/app/purchases/new')} />
        ) : (
          <Card className="p-0 overflow-hidden">
            <div className="divide-y divide-border/70">
              {orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => navigate(`/mobile/app/purchases/detail/${o.id}`)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-muted/35 press"
                >
                  <div>
                    <div className="text-[13px] font-bold text-foreground font-mono">{o.number}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{formatDate(o.date)}</div>
                  </div>
                  <div className="text-right">
                    <div className="tnum text-[13px] font-bold text-foreground">{money(o.total)}</div>
                    <div className="mt-0.5"><Pill status={o.status} /></div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        )}

        <DetailButton
          variant="danger"
          fullWidth
          icon={<Trash2 className="w-4 h-4" />}
          label="Delete Supplier"
          onClick={() => setConfirmOpen(true)}
        />

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Delete supplier?"
          description={`Remove ${sup.name} from your suppliers directory?`}
          confirmLabel="Delete"
          onConfirm={() => {
            deleteSupplier(sup.id);
            toast.success('Supplier deleted');
            navigate('/mobile/app/suppliers');
          }}
        />
      </div>
    </AppShell>
  );
}
