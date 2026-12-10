import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Banknote,
  Bluetooth,
  Calculator,
  Camera,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Eye,
  Landmark,
  Layers,
  LayoutGrid,
  Minus,
  Package,
  Pause,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  UserPlus,
  Wallet,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useBusiness } from '@/src/Business/lib/businessContext';
import { isProductInChannel } from '@/src/store/AppStore';
import { scopeStateToBranch } from '@/src/lib/branchFilter';
import { initials } from '@/src/Business/lib/format';
import { resolveWholesaleBasePrice } from '@/src/lib/productPricing';
import { PaymentMethod, Product, Sale } from '@/src/types/store';
import { BizButton, BizInput, ModalDialog } from '@/src/Business/components/ui/Primitives';
import { BarcodeScannerSheet } from '@/src/components/BarcodeScannerSheet';
import { DocumentTemplatePreview } from '@/src/components/DocumentTemplatePreview';
import { resolveDocumentTemplate } from '@/src/lib/documentTemplate';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  getConnectedPrinterName,
  isWebBluetoothSupported,
  printReceiptViaBluetooth,
} from '@/src/lib/bluetoothPrinter';

const METHODS: { id: PaymentMethod; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'zaad', label: 'Zaad', icon: Smartphone },
  { id: 'edahab', label: 'eDahab', icon: Wallet },
  { id: 'bank', label: 'Bank', icon: Landmark },
  { id: 'credit', label: 'Credit', icon: Clock },
];

function formatTimerHMS(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const sec = seconds % 60;
  return [h, m, sec].map((v) => String(v).padStart(2, '0')).join(':');
}

function playScanBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 1280 : 340, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.09 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.09 : 0.18));
  } catch {
    // ignore audio restrictions
  }
}

export function PosTerminalPage() {
  const navigate = useNavigate();
  const { app, fm, activeOrg, activeUser, heldCart, setHeldCart, recordPosCheckout, cashSessions } = useBusiness();
  const s = app.state;
  const { scopedState, branchLabel, isAllBranches } = useMemo(() => scopeStateToBranch(app.state), [app.state]);

  const posMode = app.workspaceChannel;
  const allowNegativeStock = Boolean(s.business.allowNegativeStock);

  // Filters & catalog controls
  const [query, setQuery] = useState('');
  const [catId, setCatId] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);

  // Live session timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSeconds((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Checkout charges & payment
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [shippingCost, setShippingCost] = useState(0);
  const [taxRatePct, setTaxRatePct] = useState(() => Number(s.business.taxRate) || 0);
  const [roundoffEnabled, setRoundoffEnabled] = useState(false);
  const [editingField, setEditingField] = useState<'shipping' | 'tax' | 'discount' | null>(null);
  const [editDraft, setEditDraft] = useState('');

  // Quick Customer modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custCreditLimit, setCustCreditLimit] = useState('');

  // Hardware + Camera Barcode Scanning
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [scannerInput, setScannerInput] = useState('');
  const [lastScannedNotice, setLastScannedNotice] = useState<{ ok: boolean; label: string } | null>(null);
  const scannerModalInputRef = useRef<HTMLInputElement | null>(null);
  const brandMenuRef = useRef<HTMLDivElement | null>(null);

  // Modals for Bottom Action Bar & Compact Receipt Printing
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [tenderedInput, setTenderedInput] = useState('');
  const [viewOrdersOpen, setViewOrdersOpen] = useState(false);
  const [transactionsOpen, setTransactionsOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<'58mm' | '80mm'>(
    s.business.receiptSize === '58mm' ? '58mm' : '80mm'
  );
  const [connectedPrinter, setConnectedPrinter] = useState<string | null>(() => getConnectedPrinterName());
  const [btPrinting, setBtPrinting] = useState(false);

  // Close brand dropdown on outside click
  useEffect(() => {
    if (!brandMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (brandMenuRef.current && !brandMenuRef.current.contains(e.target as Node)) {
        setBrandMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [brandMenuOpen]);

  // Distinct brands from catalog
  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    scopedState.products.forEach((p) => {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedState.products]);

  // Next invoice number preview
  const nextInvoiceNumber = useMemo(() => {
    const maxNum = s.sales.reduce((max, sale) => {
      const m = parseInt(sale.number.replace(/\D/g, ''), 10);
      return Number.isFinite(m) && m > max ? m : max;
    }, 1000);
    return `${s.business.invoicePrefix || 'INV'}-${maxNum + 1}`;
  }, [s.sales, s.business.invoicePrefix]);

  // Helper to resolve display price and unit per channel
  const getProductPosPricing = useCallback(
    (p: Product, targetQtyInCart = 1) => {
      const isWs = posMode === 'wholesale';
      const hasPack = isWs && Boolean(p.wholesaleUnit && (p.unitsPerPack || 0) > 1);
      const factor = hasPack ? p.unitsPerPack || 1 : 1;
      const unitLabel = hasPack && p.wholesaleUnit ? p.wholesaleUnit : p.unit;
      const basePrice = isWs ? resolveWholesaleBasePrice(p, Math.max(1, targetQtyInCart) * factor) : p.price;
      const displayPrice = +(basePrice * factor).toFixed(2);
      return { factor, unitLabel, displayPrice };
    },
    [posMode]
  );

  const addProductToPosCart = useCallback(
    (p: Product) => {
      if (p.status !== 'active') {
        toast.error(`${p.name} is inactive.`);
        return false;
      }
      const tracksStock = p.trackInventory !== false;
      if (!allowNegativeStock && tracksStock && p.stock <= 0) {
        toast.error(`${p.name} is out of stock.`);
        return false;
      }
      const existingBaseInCart = s.cart
        .filter((c) => c.productId === p.id)
        .reduce((sum, c) => sum + c.qty * (c.unitFactor || 1), 0);

      if (posMode === 'wholesale') {
        const hasPack = Boolean(p.wholesaleUnit && (p.unitsPerPack || 0) > 1);
        const factor = hasPack ? p.unitsPerPack || 1 : 1;
        const unitLabel = hasPack && p.wholesaleUnit ? p.wholesaleUnit : p.unit;
        if (!allowNegativeStock && tracksStock && existingBaseInCart + factor > p.stock + 0.0001) {
          toast.error(`Only ${p.stock} ${p.unit} left in stock (1 ${unitLabel} = ${factor} ${p.unit})`);
          return false;
        }
        const nextBaseQty = existingBaseInCart + factor;
        const baseWs = resolveWholesaleBasePrice(p, nextBaseQty);
        const price = +(baseWs * factor).toFixed(2);
        app.addToCart(p, 1, { saleMode: 'wholesale', unit: unitLabel, unitFactor: factor, price });
      } else {
        if (!allowNegativeStock && tracksStock && existingBaseInCart + 1 > p.stock + 0.0001) {
          toast.error(`Only ${p.stock} ${p.unit} left in stock.`);
          return false;
        }
        app.addToCart(p, 1, { saleMode: 'retail', unit: p.unit, unitFactor: 1, price: p.price });
      }
      return true;
    },
    [allowNegativeStock, app, posMode, s.cart]
  );

  const decrementProductInCart = useCallback(
    (p: Product) => {
      const match = s.cart.find((c) => c.productId === p.id && (c.saleMode || 'retail') === posMode);
      if (!match) return;
      app.updateCartQty(p.id, -1, match.unit, posMode);
    },
    [app, posMode, s.cart]
  );

  // Lookup product by scanned barcode, SKU, product ID, or variant ID/SKU & auto-add to cart
  const handleBarcodeMatch = useCallback(
    (rawCode: string, source: 'wedge' | 'modal' | 'search' | 'camera' = 'wedge') => {
      const clean = rawCode.trim();
      if (!clean) return false;
      const lower = clean.toLowerCase();

      const pool = scopedState.products.length > 0 ? scopedState.products : s.products;
      const matched =
        pool.find((p) => p.barcode?.trim().toLowerCase() === lower) ||
        pool.find((p) => p.sku?.trim().toLowerCase() === lower) ||
        pool.find((p) => p.id?.trim().toLowerCase() === lower) ||
        pool.find((p) =>
          p.variants?.some(
            (v) => v.sku?.trim().toLowerCase() === lower || v.id?.trim().toLowerCase() === lower
          )
        );

      if (!matched) {
        playScanBeep(false);
        setLastScannedNotice({ ok: false, label: `No product found for "${clean}"` });
        if (source !== 'search') {
          toast.error(`Barcode not found: ${clean}`);
        }
        return false;
      }

      const added = addProductToPosCart(matched);
      if (added) {
        playScanBeep(true);
        setLastScannedNotice({ ok: true, label: `Added ${matched.name} (${matched.barcode || matched.sku || matched.id})` });
        toast.success(`Scanned: ${matched.name}`);
      }
      return added;
    },
    [addProductToPosCart, s.products, scopedState.products]
  );

  // Global USB / Bluetooth HID Hardware Barcode Scanner Wedge Listener
  const scanBufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const clearScanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || receiptSale || quickCustOpen || paymentModalOpen || viewOrdersOpen || transactionsOpen || printerModalOpen || cameraScanOpen) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isInputFocused = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target?.isContentEditable);
      const isScannerModalInput = target === scannerModalInputRef.current;
      const now = Date.now();
      const delta = now - lastKeyTimeRef.current;

      // Clear stale buffer if typing stopped > 90ms
      if (delta > 90) {
        scanBufferRef.current = '';
      }
      lastKeyTimeRef.current = now;

      if (e.key === 'Enter' || e.key === 'Tab') {
        const buffered = scanBufferRef.current.trim();
        scanBufferRef.current = '';
        if (clearScanTimerRef.current) {
          window.clearTimeout(clearScanTimerRef.current);
          clearScanTimerRef.current = null;
        }
        if (!isInputFocused && buffered.length >= 3) {
          e.preventDefault();
          handleBarcodeMatch(buffered, 'wedge');
        } else if (isInputFocused && !isScannerModalInput && buffered.length >= 4 && delta < 55) {
          // Ultra-fast hardware scan burst while cursor happened to be in another input
          e.preventDefault();
          handleBarcodeMatch(buffered, 'wedge');
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!isInputFocused || (!isScannerModalInput && delta < 45)) {
          scanBufferRef.current += e.key;
          if (clearScanTimerRef.current) window.clearTimeout(clearScanTimerRef.current);
          clearScanTimerRef.current = window.setTimeout(() => {
            scanBufferRef.current = '';
          }, 220);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (clearScanTimerRef.current) window.clearTimeout(clearScanTimerRef.current);
    };
  }, [
    cameraScanOpen,
    handleBarcodeMatch,
    paymentModalOpen,
    printerModalOpen,
    quickCustOpen,
    receiptSale,
    transactionsOpen,
    viewOrdersOpen,
  ]);

  // Auto-focus scanner modal input when opened
  useEffect(() => {
    if (scanModalOpen) {
      window.setTimeout(() => scannerModalInputRef.current?.focus(), 60);
    }
  }, [scanModalOpen]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedState.products.filter((p) => {
      if (!isProductInChannel(p, posMode)) return false;
      if (catId !== 'all' && p.categoryId !== catId) return false;
      if (brandFilter !== 'all' && (p.brand || '').trim().toLowerCase() !== brandFilter.toLowerCase()) return false;
      if (featuredOnly && p.stock <= 0 && !p.image) return false;
      if (q && !`${p.name} ${p.sku} ${p.barcode} ${p.brand || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scopedState.products, posMode, catId, brandFilter, featuredOnly, query]);

  const activeCart = useMemo(() => {
    const channelCart = s.cart.filter((c) => (c.saleMode || 'retail') === posMode);
    return channelCart.length > 0 ? channelCart : s.cart;
  }, [s.cart, posMode]);

  const totalItemsQty = useMemo(() => activeCart.reduce((sum, it) => sum + it.qty, 0), [activeCart]);

  const subtotal = useMemo(
    () => +activeCart.reduce((sum, it) => sum + it.qty * it.price - it.discount, 0).toFixed(2),
    [activeCart]
  );

  const effectiveDiscount = useMemo(
    () => Math.min(subtotal, Math.max(0, Number(s.cartDiscount) || 0)),
    [subtotal, s.cartDiscount]
  );

  const discountedSubtotal = Math.max(0, +(subtotal - effectiveDiscount).toFixed(2));
  const computedTax = +((discountedSubtotal * Math.max(0, taxRatePct)) / 100).toFixed(2);
  const rawPayable = +(discountedSubtotal + computedTax + Math.max(0, shippingCost)).toFixed(2);
  const roundoffDelta = roundoffEnabled ? +(Math.round(rawPayable) - rawPayable).toFixed(2) : 0;
  const totalPayable = +Math.max(0, rawPayable + roundoffDelta).toFixed(2);

  const resetAllOrderState = () => {
    app.clearCart();
    setShippingCost(0);
    setTaxRatePct(Number(s.business.taxRate) || 0);
    setRoundoffEnabled(false);
    setEditingField(null);
  };

  const handleHold = () => {
    if (!activeCart.length) {
      if (heldCart) {
        heldCart.items.forEach((it) => {
          const prod = scopedState.products.find((p) => p.id === it.productId) || s.products.find((p) => p.id === it.productId);
          if (prod) {
            for (let i = 0; i < it.qty; i++) addProductToPosCart(prod);
          }
        });
        app.setCartCustomer(heldCart.customerId);
        setHeldCart(null);
        toast.success('Held order restored');
      } else {
        toast.info('Add items to hold an order');
      }
      return;
    }
    setHeldCart({
      customerId: s.cartCustomerId,
      items: activeCart.map((c) => ({ productId: c.productId, name: c.name, price: c.price, qty: c.qty })),
    });
    resetAllOrderState();
    toast.success('Order put on hold');
  };

  const buildDraftReceiptSale = (): Sale => {
    const customer = s.customers.find((c) => c.id === s.cartCustomerId);
    const items = activeCart.map((c) => {
      const prod = s.products.find((p) => p.id === c.productId);
      return {
        productId: c.productId,
        name: c.name,
        sku: prod?.sku,
        qty: c.qty,
        saleMode: posMode,
        unitShort: c.unit || prod?.unit || 'pc',
        unitFactor: c.unitFactor || 1,
        baseQty: +(c.qty * (c.unitFactor || 1)).toFixed(4),
        price: c.price,
        discount: c.discount,
        total: +(c.qty * c.price - c.discount).toFixed(2),
      };
    });
    return {
      id: 'draft-preview',
      number: nextInvoiceNumber,
      customerId: s.cartCustomerId || 'walk-in',
      customerName: customer?.name || 'Walk-in Customer',
      customerPhone: customer?.phone,
      date: new Date().toISOString(),
      branchId:
        !s.prefs.activeBranchId || s.prefs.activeBranchId === 'all'
          ? s.branches[0]?.id || 'main'
          : s.prefs.activeBranchId,
      employee: activeUser.name,
      saleMode: posMode,
      items,
      subtotal,
      discount: effectiveDiscount,
      tax: computedTax,
      shipping: shippingCost > 0 ? shippingCost : undefined,
      total: totalPayable,
      paid: method === 'credit' ? 0 : totalPayable,
      payments: method === 'credit' ? [] : [{ method, amount: totalPayable, accountId: 'acc-cash', date: new Date().toISOString() }],
      status: method === 'credit' ? 'unpaid' : 'paid',
      notes: 'POS Pre-Receipt',
    };
  };

  const handlePrintOrderClick = () => {
    if (activeCart.length > 0) {
      setReceiptSale(buildDraftReceiptSale());
      return;
    }
    const latestPosSale = s.sales[0];
    if (latestPosSale) {
      setReceiptSale(latestPosSale);
      return;
    }
    toast.info('Add items or complete an order to print a receipt');
  };

  const handlePlaceOrder = () => {
    if (!activeCart.length) {
      toast.error('Tap any product to add items to the order');
      return;
    }
    if (method === 'credit' && !s.cartCustomerId) {
      toast.error('Credit sales require a customer. Register or select a customer first.');
      setQuickCustOpen(true);
      return;
    }

    const saleId = recordPosCheckout(method, s.cartCustomerId, {
      discount: effectiveDiscount,
      tax: computedTax,
      shipping: shippingCost,
      salesperson: activeUser.name,
    });

    if (saleId) {
      const draftFallback = buildDraftReceiptSale();
      resetAllOrderState();
      setPaymentModalOpen(false);
      setTenderedInput('');
      toast.success(`Order completed (${fm(draftFallback.total)} · ${method.toUpperCase()})`);

      // Look up created sale from latest state snapshot or build clean copy for instant compact receipt print
      window.setTimeout(() => {
        const found = app.state.sales.find((x) => x.id === saleId);
        setReceiptSale(found || { ...draftFallback, id: saleId });
      }, 20);
    }
  };

  const triggerThermalBrowserPrint = () => {
    document.body.dataset.thermalPrint = receiptWidth;
    const cleanup = () => {
      delete document.body.dataset.thermalPrint;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  const handleBluetoothThermalPrint = async (targetSale: Sale) => {
    setBtPrinting(true);
    try {
      const res = await printReceiptViaBluetooth(targetSale, s.business, fm, receiptWidth);
      if (res.ok) {
        setConnectedPrinter(res.deviceName || getConnectedPrinterName());
        toast.success(`Printed on ${res.deviceName || 'Thermal Printer'}`);
      } else {
        toast.error(res.error || 'Could not print to Bluetooth printer');
      }
    } finally {
      setBtPrinting(false);
    }
  };

  const handleQuickCustomerSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = custName.trim();
    const cleanPhone = custPhone.trim();
    if (!cleanName || !cleanPhone) {
      toast.error('Customer name and phone are required');
      return;
    }
    const created = app.upsertCustomer({
      name: cleanName,
      phone: cleanPhone,
      email: '',
      address: custAddress.trim(),
      groupId: s.customerGroups[0]?.id || '',
      openingBalance: 0,
      creditLimit: Number(custCreditLimit) || 0,
      notes: 'Registered from Business POS',
      loyaltyPoints: 0,
    });
    app.setCartCustomer(created.id);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustCreditLimit('');
    setQuickCustOpen(false);
    toast.success(`${created.name} registered & selected`);
  };

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  const recentPosSales = useMemo(() => scopedState.sales.slice(0, 20), [scopedState.sales]);

  const startInlineEdit = (field: 'shipping' | 'tax' | 'discount') => {
    setEditingField(field);
    if (field === 'shipping') setEditDraft(String(shippingCost));
    else if (field === 'tax') setEditDraft(String(taxRatePct));
    else setEditDraft(String(effectiveDiscount));
  };

  const commitInlineEdit = () => {
    const val = Math.max(0, Number(editDraft) || 0);
    if (editingField === 'shipping') setShippingCost(val);
    else if (editingField === 'tax') setTaxRatePct(Math.min(100, val));
    else if (editingField === 'discount') {
      app.setCartDiscount(val);
    }
    setEditingField(null);
  };

  const openCashRegisterSession = cashSessions.find((cs) => cs.status === 'open');
  const tenderedAmount = Number(tenderedInput) || 0;
  const changeDue = Math.max(0, +(tenderedAmount - totalPayable).toFixed(2));

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#F6F7FB] dark:bg-background text-foreground overflow-x-hidden lg:overflow-hidden">
      {/* 1. Dedicated Full-Viewport POS Top Bar */}
      <header className="h-14 shrink-0 bg-card border-b border-border px-3 sm:px-5 flex items-center justify-between gap-3 z-20 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0 overflow-hidden">
            {s.business.logo ? (
              <img src={s.business.logo} alt={activeOrg.name} className="h-full w-full object-cover" />
            ) : (
              <ShoppingBag className="h-4 w-4 text-primary" />
            )}
          </div>
          <span className="font-heading font-extrabold text-sm sm:text-[15px] tracking-tight uppercase truncate max-w-[150px] sm:max-w-[220px]">
            {activeOrg.name}
          </span>
          <span className="hidden sm:inline-flex items-center rounded-md bg-emerald-500 text-white px-2.5 py-1 text-[11px] font-bold tabular">
            {formatTimerHMS(elapsedSeconds)}
          </span>
          <button
            type="button"
            onClick={() => app.setWorkspaceChannel(posMode === 'wholesale' ? 'retail' : 'wholesale')}
            title="Switch POS Channel (Retail / Wholesale)"
            className="inline-flex items-center rounded-md border border-border bg-muted/50 hover:bg-muted px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {posMode === 'wholesale' ? 'WHOLESALE POS' : 'RETAIL POS'}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/business/dashboard')}
            className="h-9 px-3 sm:px-3.5 rounded-lg bg-[#4361EE] hover:bg-[#3451D8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </button>

          <div className="hidden md:flex items-center h-9 rounded-lg border border-border bg-background px-2.5 gap-1.5">
            <Store className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <select
              value={s.prefs.activeBranchId || 'all'}
              onChange={(e) => app.setActiveBranch(e.target.value)}
              aria-label="Select Branch"
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-none cursor-pointer pr-1"
            >
              <option value="all">All Branches</option>
              {s.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => navigate('/business/sales/cash-register')}
            title="Cash Register"
            className="h-9 w-9 rounded-lg border border-border bg-background hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Landmark className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setPrinterModalOpen(true)}
            title={connectedPrinter ? `Thermal Printer: ${connectedPrinter}` : 'Setup Compact Thermal Receipt Printer'}
            className="relative h-9 w-9 rounded-lg border border-border bg-background hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span
              className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ${
                connectedPrinter ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-1">
            <div className="h-8 w-8 rounded-full bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center">
              {initials(activeUser.name)}
            </div>
            <span className="text-xs font-semibold text-foreground max-w-[90px] truncate">{activeUser.name}</span>
          </div>
        </div>
      </header>

      {/* 2. Main 3-Zone Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden print:hidden">
        {/* Far-Left Vertical Category Rail */}
        <aside className="lg:w-[88px] shrink-0 bg-card border-b lg:border-b-0 lg:border-r border-border flex lg:flex-col items-center gap-2 px-3 py-2.5 lg:py-3 overflow-x-auto lg:overflow-y-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setCatId('all')}
            className={`w-[68px] shrink-0 rounded-xl border p-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
              catId === 'all'
                ? 'border-primary/60 bg-primary/10 text-primary shadow-xs'
                : 'border-border bg-background hover:bg-muted/60 text-muted-foreground'
            }`}
          >
            <LayoutGrid className="h-5 w-5" />
            <span className="text-[11px] font-semibold leading-tight">All</span>
          </button>

          {s.categories.map((c) => {
            const active = catId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatId(c.id)}
                className={`w-[68px] shrink-0 rounded-xl border p-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'border-primary/60 bg-primary/10 text-primary shadow-xs'
                    : 'border-border bg-background hover:bg-muted/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                {c.image ? (
                  <img src={c.image} alt={c.name} className="h-6 w-6 rounded object-cover" />
                ) : (
                  <Package className="h-5 w-5 opacity-80" />
                )}
                <span className="text-[10.5px] font-medium leading-tight text-center line-clamp-1 w-full">
                  {c.name}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Center Product Catalog Panel */}
        <section className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-5 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-base sm:text-lg font-bold text-foreground leading-tight">
                Welcome, {activeUser.name}
              </h1>
              <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2">
                <span>{todayFormatted}</span>
                <span>·</span>
                <span>{isAllBranches ? 'All Branches' : branchLabel}</span>
                {lastScannedNotice && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                      lastScannedNotice.ok
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 text-rose-600'
                    }`}
                  >
                    <ScanBarcode className="h-3 w-3" />
                    {lastScannedNotice.label}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && query.trim()) {
                      e.preventDefault();
                      e.stopPropagation();
                      scanBufferRef.current = '';
                      const exactOk = handleBarcodeMatch(query, 'search');
                      if (exactOk) {
                        setQuery('');
                      } else if (filteredProducts.length === 1) {
                        if (addProductToPosCart(filteredProducts[0])) setQuery('');
                      }
                    }
                  }}
                  placeholder="Search Product or Scan..."
                  className="h-9 w-full sm:w-56 rounded-xl border border-border bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setScanModalOpen(true)}
                    title="Open Barcode Scanner (Hardware / Camera)"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary cursor-pointer"
                  >
                    <ScanBarcode className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* View All Brands Dropdown */}
              <div className="relative" ref={brandMenuRef}>
                <button
                  type="button"
                  onClick={() => setBrandMenuOpen((v) => !v)}
                  className="h-9 px-3.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{brandFilter === 'all' ? 'View All Brands' : brandFilter}</span>
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </button>
                {brandMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border bg-card shadow-xl py-1 z-30 max-h-64 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setBrandFilter('all');
                        setBrandMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs font-medium hover:bg-muted flex items-center justify-between cursor-pointer ${
                        brandFilter === 'all' ? 'text-primary font-bold bg-primary/5' : 'text-foreground'
                      }`}
                    >
                      <span>All Brands</span>
                      {brandFilter === 'all' && <Check className="h-3.5 w-3.5" />}
                    </button>
                    {availableBrands.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setBrandFilter(b);
                          setBrandMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs font-medium hover:bg-muted flex items-center justify-between cursor-pointer ${
                          brandFilter === b ? 'text-primary font-bold bg-primary/5' : 'text-foreground'
                        }`}
                      >
                        <span className="truncate">{b}</span>
                        {brandFilter === b && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Featured Toggle */}
              <button
                type="button"
                onClick={() => setFeaturedOnly((v) => !v)}
                className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  featuredOnly
                    ? 'bg-primary text-primary-foreground ring-2 ring-primary/30'
                    : 'bg-[#F7931E] hover:bg-[#E58312] text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Featured</span>
              </button>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-2">
              <Package className="h-10 w-10 text-muted-foreground/50 mx-auto" />
              <div className="text-sm font-semibold text-foreground">No products match this filter</div>
              <div className="text-xs text-muted-foreground">
                Try clearing search or switching category/brand filters.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredProducts.map((p) => {
                const out = p.stock <= 0;
                const disabled = p.status !== 'active' || (out && !allowNegativeStock && p.trackInventory !== false);
                const cartLine = activeCart.find((c) => c.productId === p.id);
                const qtyInCart = cartLine?.qty || 0;
                const { displayPrice } = getProductPosPricing(p, Math.max(1, qtyInCart));
                const categoryName = s.categories.find((c) => c.id === p.categoryId)?.name || 'General';

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border bg-card p-3 flex flex-col justify-between gap-2.5 transition-all ${
                      qtyInCart > 0
                        ? 'border-primary/60 ring-1 ring-primary/20 shadow-sm'
                        : 'border-border hover:border-border/80 hover:shadow-sm'
                    } ${disabled ? 'opacity-50' : ''}`}
                  >
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => addProductToPosCart(p)}
                      className="text-left space-y-2.5 cursor-pointer disabled:cursor-not-allowed group"
                    >
                      <div className="relative h-32 w-full rounded-lg bg-muted/30 border border-border/50 overflow-hidden flex items-center justify-center">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt={p.name}
                            className="h-full w-full object-contain sm:object-cover group-hover:scale-[1.03] transition-transform"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-muted-foreground">
                            <span className="text-3xl leading-none">{p.emoji || '📦'}</span>
                            <span className="mt-1 text-[10px] font-bold tracking-wider uppercase opacity-70">
                              {initials(p.name)}
                            </span>
                          </div>
                        )}
                        {out && p.trackInventory !== false && (
                          <span className="absolute top-1.5 right-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white">
                            Out of stock
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-[11px] text-muted-foreground truncate">{categoryName}</div>
                        <div className="text-[13px] font-bold text-foreground truncate mt-0.5">{p.name}</div>
                      </div>
                    </button>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-sm font-bold text-foreground tabular">{fm(displayPrice)}</span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={qtyInCart <= 0}
                          onClick={() => decrementProductInCart(p)}
                          aria-label={`Decrease ${p.name}`}
                          className="h-6 w-6 rounded-full border border-border bg-background hover:bg-muted flex items-center justify-center text-muted-foreground disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-bold tabular text-foreground">{qtyInCart}</span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => addProductToPosCart(p)}
                          aria-label={`Increase ${p.name}`}
                          className="h-6 w-6 rounded-full border border-border bg-background hover:bg-primary hover:text-white hover:border-primary flex items-center justify-center text-muted-foreground transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Order List Sidebar */}
        <aside className="w-full lg:w-[375px] xl:w-[400px] shrink-0 bg-card border-t lg:border-t-0 lg:border-l border-border flex flex-col overflow-y-auto p-4 space-y-3.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-foreground">Order List</h2>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-[#0F172A] text-white text-[11px] font-bold tabular">
                {nextInvoiceNumber}
              </span>
              <button
                type="button"
                onClick={resetAllOrderState}
                title="Clear order"
                className="h-7 w-7 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Customer Information + Quick Add + Hardware/Camera Barcode Scanner */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">Customer Information</label>
            <div className="flex items-center gap-2">
              <select
                value={s.cartCustomerId}
                onChange={(e) => app.setCartCustomer(e.target.value)}
                className="h-9 flex-1 min-w-0 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Walk-in Customer</option>
                {scopedState.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setQuickCustOpen(true)}
                title="Add new customer"
                className="h-9 w-9 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setCameraScanOpen(true)}
                title="Camera Barcode Scanner"
                aria-label="Camera Barcode Scanner"
                className="h-9 w-9 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/15 text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Camera className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setScanModalOpen(true)}
                title="Scan Barcode (Hardware Scanner Ready + Camera)"
                className="relative h-9 w-9 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ScanBarcode className="h-4 w-4" />
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-card" />
              </button>
            </div>
          </div>

          {/* Order Details */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-foreground">Order Details</span>
                <span className="px-2 py-0.5 rounded bg-muted text-[11px] font-semibold text-muted-foreground tabular">
                  Items: {totalItemsQty}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  app.clearCart();
                }}
                className="px-2.5 py-1 rounded-md bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
              >
                Clear all
              </button>
            </div>

            <div className="grid grid-cols-[1fr_78px_64px] text-[11px] font-semibold text-muted-foreground pb-1 border-b border-border">
              <span>Item</span>
              <span className="text-center">QTY</span>
              <span className="text-right">Cost</span>
            </div>

            <div className="min-h-[92px] max-h-[175px] overflow-y-auto divide-y divide-border/70">
              {activeCart.length === 0 ? (
                <div className="py-7 text-center text-xs text-muted-foreground">
                  Tap any product to add to order.
                </div>
              ) : (
                activeCart.map((item) => (
                  <div
                    key={`${item.productId}-${item.unit || 'pc'}-${item.saleMode || 'retail'}`}
                    className="py-2 grid grid-cols-[1fr_78px_64px] items-center gap-1.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">{item.name}</div>
                      <div className="text-[10.5px] text-muted-foreground tabular">
                        {fm(item.price)} / {item.unit || 'pc'}
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => app.updateCartQty(item.productId, -1, item.unit, item.saleMode)}
                        className="h-5 w-5 rounded-full border border-border flex items-center justify-center hover:bg-muted cursor-pointer"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold tabular">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => app.updateCartQty(item.productId, 1, item.unit, item.saleMode)}
                        className="h-5 w-5 rounded-full border border-border flex items-center justify-center hover:bg-muted cursor-pointer"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    <div className="text-right flex items-center justify-end gap-1">
                      <span className="text-xs font-bold tabular text-foreground">
                        {fm(item.qty * item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => app.removeFromCart(item.productId, item.unit, item.saleMode)}
                        className="text-rose-500 hover:text-rose-600 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Payment Summary */}
          <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1.5 text-xs">
            <div className="font-bold text-foreground pb-0.5">Payment Summary</div>

            {/* Shipping */}
            <div className="flex items-center justify-between text-muted-foreground">
              <button
                type="button"
                onClick={() => startInlineEdit('shipping')}
                className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
              >
                <span>Shipping</span>
                <Pencil className="h-3 w-3 opacity-70" />
              </button>
              {editingField === 'shipping' ? (
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  autoFocus
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={commitInlineEdit}
                  onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                  className="h-6 w-20 rounded border border-primary bg-background px-1.5 text-right text-xs tabular text-foreground"
                />
              ) : (
                <span className="tabular font-medium text-foreground">{fm(shippingCost)}</span>
              )}
            </div>

            {/* Tax (%) */}
            <div className="flex items-center justify-between text-muted-foreground">
              <button
                type="button"
                onClick={() => startInlineEdit('tax')}
                className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
              >
                <span>Tax ({taxRatePct}%)</span>
                <Pencil className="h-3 w-3 opacity-70" />
              </button>
              {editingField === 'tax' ? (
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  autoFocus
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={commitInlineEdit}
                  onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                  className="h-6 w-20 rounded border border-primary bg-background px-1.5 text-right text-xs tabular text-foreground"
                />
              ) : (
                <span className="tabular font-medium text-foreground">{fm(computedTax)}</span>
              )}
            </div>

            {/* Discount */}
            <div className="flex items-center justify-between text-rose-500">
              <button
                type="button"
                onClick={() => startInlineEdit('discount')}
                className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
              >
                <span>Discount</span>
                <Pencil className="h-3 w-3 opacity-80" />
              </button>
              {editingField === 'discount' ? (
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  autoFocus
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={commitInlineEdit}
                  onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                  className="h-6 w-20 rounded border border-primary bg-background px-1.5 text-right text-xs tabular text-foreground"
                />
              ) : (
                <span className="tabular font-semibold">-{fm(effectiveDiscount)}</span>
              )}
            </div>

            {/* Roundoff */}
            <div className="flex items-center justify-between text-muted-foreground">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={roundoffEnabled}
                  onChange={(e) => setRoundoffEnabled(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary cursor-pointer"
                />
                <span>Roundoff</span>
              </label>
              <span className="tabular font-medium text-foreground">
                {roundoffDelta >= 0 ? `+${roundoffDelta.toFixed(2)}` : roundoffDelta.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between text-muted-foreground pt-1 border-t border-border/70">
              <span>Sub Total</span>
              <span className="tabular font-semibold text-foreground">{fm(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between text-sm font-bold text-foreground pt-1 border-t border-border">
              <span>Total Payable</span>
              <span className="tabular">{fm(totalPayable)}</span>
            </div>
          </div>

          {/* Select Payment */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-foreground">Select Payment</div>
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`h-9 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-50/90 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'border-border bg-background text-foreground hover:bg-muted/60'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 opacity-80" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {method === 'credit' && !s.cartCustomerId && (
            <div className="rounded-lg border border-amber-300/70 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300">
              <span>Select or register a customer for Credit.</span>
              <button
                type="button"
                onClick={() => setQuickCustOpen(true)}
                className="font-bold underline shrink-0 cursor-pointer"
              >
                + Add
              </button>
            </div>
          )}

          {/* Print Order & Place Order */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handlePrintOrderClick}
              className="h-10 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Order</span>
            </button>
            <button
              type="button"
              onClick={handlePlaceOrder}
              className="h-10 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ReceiptText className="h-3.5 w-3.5" />
              <span>Place Order</span>
            </button>
          </div>
        </aside>
      </div>

      {/* 3. Pinned Bottom Action Bar */}
      <footer className="h-[60px] shrink-0 bg-card border-t border-border px-4 flex items-center justify-center gap-2.5 overflow-x-auto no-scrollbar print:hidden">
        <button
          type="button"
          onClick={handleHold}
          className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <Pause className="h-3.5 w-3.5" />
          <span>{heldCart && !activeCart.length ? 'Recall Hold' : 'Hold'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!activeCart.length) {
              toast.info('Order is already empty');
              return;
            }
            resetAllOrderState();
            toast.info('Current order voided');
          }}
          className="h-9 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <XCircle className="h-3.5 w-3.5" />
          <span>Void</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!activeCart.length) {
              toast.error('Add items before taking payment');
              return;
            }
            setTenderedInput(totalPayable.toFixed(2));
            setPaymentModalOpen(true);
          }}
          className="h-9 px-4 rounded-lg bg-[#06B6D4] hover:bg-[#0891B2] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <Calculator className="h-3.5 w-3.5" />
          <span>Payment</span>
        </button>

        <button
          type="button"
          onClick={() => setViewOrdersOpen(true)}
          className="h-9 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>View Orders</span>
        </button>

        <button
          type="button"
          onClick={() => {
            resetAllOrderState();
            toast.success('POS order reset');
          }}
          className="h-9 px-4 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={() => setTransactionsOpen(true)}
          className="h-9 px-4 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <ReceiptText className="h-3.5 w-3.5" />
          <span>Transaction</span>
        </button>
      </footer>

      {/* Hardware + Camera Barcode Scan Modal */}
      <ModalDialog
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        title="Scan Barcode"
        subtitle="Use a USB/Bluetooth barcode reader machine directly, or open your camera scanner."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>
              <strong>Hardware Barcode Reader Active:</strong> Point your scanner at any item barcode and scan — items add automatically.
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!scannerInput.trim()) return;
              handleBarcodeMatch(scannerInput, 'modal');
              setScannerInput('');
              scannerModalInputRef.current?.focus();
            }}
            className="space-y-2"
          >
            <label className="text-xs font-semibold text-foreground block">
              Barcode / SKU Input
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={scannerModalInputRef}
                value={scannerInput}
                onChange={(e) => setScannerInput(e.target.value)}
                placeholder="Scan with barcode machine or type code..."
                className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
              <BizButton type="submit">Add</BizButton>
            </div>
          </form>

          {lastScannedNotice && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                lastScannedNotice.ok
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-600'
              }`}
            >
              {lastScannedNotice.label}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <BizButton
              type="button"
              variant="outline"
              onClick={() => {
                setScanModalOpen(false);
                setCameraScanOpen(true);
              }}
            >
              <Camera className="h-4 w-4" />
              Use Camera Scanner
            </BizButton>
            <BizButton type="button" variant="outline" onClick={() => setScanModalOpen(false)}>
              Done
            </BizButton>
          </div>
        </div>
      </ModalDialog>

      {/* Camera Barcode Scanner Sheet */}
      <BarcodeScannerSheet
        open={cameraScanOpen}
        onOpenChange={setCameraScanOpen}
        products={scopedState.products.length > 0 ? scopedState.products : s.products}
        money={fm}
        autoAddOnScan
        onScanCode={(scannedId, product) => {
          if (product) {
            if (addProductToPosCart(product)) {
              playScanBeep(true);
              setLastScannedNotice({
                ok: true,
                label: `Added ${product.name} (${scannedId})`,
              });
              toast.success(`Scanned: ${product.name}`);
              setCameraScanOpen(false);
            }
          } else {
            handleBarcodeMatch(scannedId, 'camera');
          }
        }}
        onAddToPos={(product) => {
          if (addProductToPosCart(product)) {
            playScanBeep(true);
            toast.success(`Added ${product.name}`);
            setCameraScanOpen(false);
          }
        }}
      />

      {/* Quick Register Customer Modal */}
      <ModalDialog
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Register Customer"
        subtitle="Quickly add a customer so they can be selected for Cash or Credit sales."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickCustomerSave} className="space-y-3.5">
          <BizInput
            label="Full Name"
            value={custName}
            onChange={(e) => setCustName(e.target.value)}
            placeholder="e.g. Mohamed Hassan"
            required
          />
          <BizInput
            label="Phone Number"
            value={custPhone}
            onChange={(e) => setCustPhone(e.target.value)}
            placeholder="+252 63 000 0000"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <BizInput
              label="Address / City"
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
              placeholder="Optional"
            />
            <BizInput
              label="Credit Limit ($)"
              type="number"
              min="0"
              value={custCreditLimit}
              onChange={(e) => setCustCreditLimit(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <BizButton variant="outline" onClick={() => setQuickCustOpen(false)}>
              Cancel
            </BizButton>
            <BizButton type="submit">Save &amp; Select</BizButton>
          </div>
        </form>
      </ModalDialog>

      {/* Payment / Cash Tender Calculator Modal */}
      <ModalDialog
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Complete Payment"
        subtitle={`Order ${nextInvoiceNumber} · ${totalItemsQty} item(s)`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/40 p-3.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Payable</span>
            <span className="text-xl font-extrabold tabular text-foreground">{fm(totalPayable)}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`h-9 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    method === m.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {method !== 'credit' && (
            <div className="space-y-2">
              <BizInput
                label="Amount Received"
                type="number"
                min={0}
                step="0.01"
                value={tenderedInput}
                onChange={(e) => setTenderedInput(e.target.value)}
              />
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-muted-foreground font-medium">Change Due</span>
                <span className="font-bold text-emerald-600 tabular">{fm(changeDue)}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <BizButton variant="outline" onClick={() => setPaymentModalOpen(false)}>
              Cancel
            </BizButton>
            <BizButton onClick={handlePlaceOrder}>
              Confirm &amp; Print Receipt
            </BizButton>
          </div>
        </div>
      </ModalDialog>

      {/* Recent POS Orders Modal */}
      <ModalDialog
        open={viewOrdersOpen}
        onClose={() => setViewOrdersOpen(false)}
        title="Recent POS Orders"
        subtitle="Print a compact thermal receipt or open full invoice details."
        maxWidth="max-w-2xl"
      >
        <div className="max-h-[380px] overflow-y-auto divide-y divide-border">
          {recentPosSales.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">No orders recorded yet.</div>
          ) : (
            recentPosSales.map((sale) => (
              <div key={sale.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground tabular">{sale.number}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-muted font-medium text-muted-foreground capitalize">
                      {sale.status}
                    </span>
                  </div>
                  <div className="text-[11.5px] text-muted-foreground truncate mt-0.5">
                    {sale.customerName} · {sale.items.length} item(s) · {(sale.date || '').slice(0, 10)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold tabular text-foreground">{fm(sale.total)}</span>
                  <BizButton
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setViewOrdersOpen(false);
                      navigate(`/business/record/pos-receipt/${sale.id}`);
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Receipt View
                  </BizButton>
                  <BizButton
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setViewOrdersOpen(false);
                      setReceiptSale(sale);
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Small Receipt
                  </BizButton>
                </div>
              </div>
            ))
          )}
        </div>
      </ModalDialog>

      {/* Cash Register / Transactions Quick Modal */}
      <ModalDialog
        open={transactionsOpen}
        onClose={() => setTransactionsOpen(false)}
        title="POS Shift & Transactions"
        subtitle="Live register summary and recent payment entries."
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <div className="text-[11px] text-muted-foreground font-semibold uppercase">Cash Register</div>
              <div className="text-sm font-bold text-foreground mt-0.5">
                {openCashRegisterSession ? `Open (${openCashRegisterSession.code})` : 'No Open Shift'}
              </div>
              {openCashRegisterSession && (
                <div className="text-xs text-emerald-600 font-semibold tabular mt-0.5">
                  Expected: {fm(openCashRegisterSession.expectedCash)}
                </div>
              )}
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <div className="text-[11px] text-muted-foreground font-semibold uppercase">Today&apos;s Orders</div>
              <div className="text-sm font-bold text-foreground mt-0.5 tabular">
                {recentPosSales.length} recent orders
              </div>
              <div className="text-xs text-muted-foreground tabular mt-0.5">
                {fm(recentPosSales.reduce((sum, x) => sum + x.total, 0))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <BizButton variant="outline" onClick={() => setTransactionsOpen(false)}>
              Close
            </BizButton>
            <BizButton onClick={() => navigate('/business/sales/cash-register')}>
              Open Cash Register
            </BizButton>
          </div>
        </div>
      </ModalDialog>

      {/* Thermal Printer Settings Modal */}
      <ModalDialog
        open={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
        title="Thermal Receipt Printer"
        subtitle="Connect a Bluetooth 58mm/80mm thermal printer or choose paper roll width."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">Receipt Paper Size</label>
            <div className="grid grid-cols-2 gap-2">
              {(['58mm', '80mm'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setReceiptWidth(sz)}
                  className={`h-9 rounded-lg border text-xs font-bold cursor-pointer ${
                    receiptWidth === sz
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-foreground'
                  }`}
                >
                  {sz} Compact Roll
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground">Bluetooth Thermal Printer</div>
              <div className="text-[11px] text-muted-foreground truncate">
                {connectedPrinter ? `Connected: ${connectedPrinter}` : isWebBluetoothSupported() ? 'Not connected' : 'Use Chrome/Edge for BLE printing'}
              </div>
            </div>
            {connectedPrinter ? (
              <BizButton
                size="sm"
                variant="outline"
                onClick={() => {
                  disconnectBluetoothPrinter();
                  setConnectedPrinter(null);
                  toast.info('Printer disconnected');
                }}
              >
                Disconnect
              </BizButton>
            ) : (
              <BizButton
                size="sm"
                onClick={async () => {
                  const res = await connectBluetoothPrinter();
                  if (res.ok) {
                    setConnectedPrinter(res.deviceName || 'Thermal Printer');
                    toast.success(`Connected to ${res.deviceName}`);
                  } else {
                    toast.error(res.error || 'Could not pair Bluetooth printer');
                  }
                }}
              >
                <Bluetooth className="h-3.5 w-3.5" />
                Connect
              </BizButton>
            )}
          </div>

          <div className="flex justify-end">
            <BizButton variant="outline" onClick={() => setPrinterModalOpen(false)}>
              Done
            </BizButton>
          </div>
        </div>
      </ModalDialog>

      {/* Compact Small Thermal Receipt Modal (58mm / 80mm) */}
      <ModalDialog
        open={Boolean(receiptSale)}
        onClose={() => setReceiptSale(null)}
        title={`Compact Receipt · ${receiptSale?.number || ''}`}
        subtitle="Small thermal receipt ready for 58mm / 80mm printing."
        maxWidth="max-w-md"
      >
        {receiptSale && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                {(['58mm', '80mm'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setReceiptWidth(sz)}
                    className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                      receiptWidth === sz ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              {receiptSale.id !== 'draft-preview' && (
                <button
                  type="button"
                  onClick={() => navigate(`/business/sales/detail/${receiptSale.id}`)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Open Full Invoice
                </button>
              )}
            </div>

            <div className="max-h-[420px] overflow-y-auto py-2 bg-muted/20 rounded-xl border border-border">
              <div id="pos-thermal-print-area" className="mx-auto w-fit">
                <DocumentTemplatePreview
                  mode="receipt"
                  receiptWidth={receiptWidth}
                  business={s.business}
                  template={resolveDocumentTemplate(s.business)}
                  sale={receiptSale}
                  branchName={
                    s.branches.find((b) => b.id === receiptSale.branchId)?.name || branchLabel || 'Main Branch'
                  }
                  formatMoney={fm}
                  formatDate={(iso) => (iso ? new Date(iso).toLocaleString() : '')}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <BizButton variant="outline" onClick={triggerThermalBrowserPrint}>
                <Printer className="h-4 w-4" />
                Print ({receiptWidth})
              </BizButton>
              <BizButton
                disabled={btPrinting}
                onClick={() => handleBluetoothThermalPrint(receiptSale)}
              >
                <Bluetooth className="h-4 w-4" />
                {btPrinting ? 'Printing...' : 'Thermal BLE'}
              </BizButton>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
