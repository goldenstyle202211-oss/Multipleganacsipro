import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box, Boxes, Download, Edit3, ImagePlus, Layers, Package, Plus, Ruler, Search, SlidersHorizontal, Tag, Trash2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/src/components/layout/AppShell';
import { DetailButton, MetricStrip, SpecListCard } from '@/src/components/DetailKit';
import {
  Card, Chips, ConfirmDialog, EmptyState, Field, IconBubble, PageHeader,
  Pill, ProgressBar, Select, Sheet, StickyFooter, TextArea, TextInput, Toggle,
} from '@/src/components/ui-kit';
import { isProductInChannel, useAppStore } from '@/src/store/AppStore';
import { resolveBranchWarehouse, resolveTargetBranchId, scopeStateToBranch } from '@/src/lib/branchFilter';
import { exportCsv, formatShortDate, getStockState } from '@/src/lib/format';
import { readImageAsDataUrl } from '@/src/lib/imageUpload';
import { computeRetailMargin, convertToBaseUnits } from '@/src/lib/productPricing';
import {
  Brand, Product, ProductUnitConversion, ProductVariant, Unit, WholesalePackUnit, WholesalePriceTier,
} from '@/src/types/store';

const UNIT_CATEGORY_PRESETS = ['Count', 'Weight', 'Volume', 'Bulk', 'Length', 'Packaging'];

export function ProductsListScreen() {
  const navigate = useNavigate();
  const { state, money, workspaceChannel } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [query, setQuery] = useState('');
  const [catId, setCatId] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');

  const channelProducts = useMemo(
    () => scopedState.products.filter((p) => isProductInChannel(p, workspaceChannel)),
    [scopedState.products, workspaceChannel]
  );

  const totalCostValue = channelProducts.reduce((s, p) => s + p.purchasePrice * p.stock, 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channelProducts.filter((p) => {
      if (catId !== 'all' && p.categoryId !== catId) return false;
      const st = getStockState(p);
      if (stockFilter !== 'all' && st !== stockFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.barcode} ${p.brand} ${p.wholesaleUnit || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [channelProducts, query, catId, stockFilter]);

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('No products to export');
      return;
    }
    const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
    const whMap = new Map(state.warehouses.map((w) => [w.id, w.name]));
    exportCsv(
      `ganacsipro-products-${workspaceChannel}.csv`,
      filtered.map((p) => ({
        SKU: p.sku,
        Barcode: p.barcode || '',
        Name: p.name,
        Brand: p.brand || '',
        Category: catMap.get(p.categoryId) || 'General',
        Warehouse: whMap.get(p.warehouseId) || 'Main',
        Stock: p.stock,
        Unit: p.unit,
        'Cost Price': money(p.purchasePrice),
        'Retail Price': money(p.price),
        'Wholesale Price': money(p.wholesalePrice || p.price),
        State: getStockState(p).toUpperCase(),
      })),
      {
        businessName: state.business.name,
        businessCity: state.business.city,
        businessPhone: state.business.phone,
        reportTitle: `PRODUCTS CATALOG REPORT (${workspaceChannel.toUpperCase()})`,
        generatedBy: state.session.name,
        periodLabel: `${filtered.length} Products`,
      }
    );
    toast.success(`Exported ${filtered.length} products to CSV`);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-[21px] font-extrabold tracking-tight text-foreground">Products</h1>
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
              {channelProducts.length} products · {money(totalCostValue)} at cost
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
              onClick={() => navigate('/mobile/app/products/add')}
              className="px-3.5 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold flex items-center gap-1 shadow-float press"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1">
            <TextInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
              placeholder="Search name, SKU, brand or barcode"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate('/mobile/app/categories')}
            aria-label="Categories"
            className="w-10 h-10 rounded-xl border border-border bg-card flex items-center justify-center press"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        <Chips
          value={catId}
          onChange={setCatId}
          items={[
            { id: 'all', label: 'All' },
            ...state.categories.map((c) => ({ id: c.id, label: c.name })),
          ]}
        />

        <Chips
          value={stockFilter}
          onChange={setStockFilter}
          items={[
            { id: 'all', label: 'All' },
            { id: 'in', label: 'In stock' },
            { id: 'low', label: 'Low stock' },
            { id: 'out', label: 'Out of stock' },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Package className="w-5 h-5" />}
            title="No products found"
            description="Adjust your search or add a new product to your catalogue."
            actionLabel="Add Product"
            onAction={() => navigate('/mobile/app/products/add')}
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((p) => {
              const cat = state.categories.find((c) => c.id === p.categoryId)?.name || 'General';
              const st = getStockState(p);
              const packQty =
                p.wholesaleUnit && (p.unitsPerPack || 0) > 1
                  ? Math.floor(p.stock / (p.unitsPerPack || 1))
                  : 0;
              return (
                <Card
                  key={p.id}
                  onClick={() => navigate(`/mobile/app/products/detail/${p.id}`)}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-muted overflow-hidden flex items-center justify-center text-[22px] shrink-0">
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        p.emoji
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-foreground truncate">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {p.sku} · {cat}{p.brand ? ` · ${p.brand}` : ''}
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Pill status={st} />
                        <span className="tnum text-[11px] font-semibold text-muted-foreground">
                          {p.stock} {p.unit}
                          {p.wholesaleUnit && (p.unitsPerPack || 0) > 1
                            ? ` (${packQty} ${p.wholesaleUnit})`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="tnum font-heading text-[14px] font-extrabold text-foreground">
                      {workspaceChannel === 'wholesale'
                        ? money((p.wholesalePrice || p.price) * (p.wholesaleUnit ? Math.max(1, Number(p.unitsPerPack) || 1) : 1))
                        : money(p.price)}
                    </div>
                    <div className="tnum text-[10.5px] text-muted-foreground mt-0.5">
                      {workspaceChannel === 'wholesale'
                        ? `${(p.wholesaleUnit || p.unit).toUpperCase()} · Cost ${money(p.purchasePrice)}`
                        : `${p.unit.toUpperCase()} · Cost ${money(p.purchasePrice)}`}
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

export function ProductFormScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state, saveProductTransaction, workspaceChannel } = useAppStore();
  const { scopedState, isAllBranches } = scopeStateToBranch(state);
  const editing = state.products.find((p) => p.id === id);
  const isEdit = Boolean(editing);

  const activeWarehouses = useMemo(() => {
    const pool = !isAllBranches && scopedState.warehouses.length > 0 ? scopedState.warehouses : state.warehouses;
    const active = pool.filter((w) => w.status !== 'inactive');
    const base = active.length > 0 ? active : pool;
    if (editing?.warehouseId && !base.some((w) => w.id === editing.warehouseId)) {
      const edWh = state.warehouses.find((w) => w.id === editing.warehouseId);
      if (edWh) return [...base, edWh];
    }
    return base;
  }, [isAllBranches, scopedState.warehouses, state.warehouses, editing?.warehouseId]);

  const registeredBrands = useMemo(() => {
    const active = state.brands.filter((b) => b.status === 'active').map((b) => b.name);
    if (editing?.brand && !active.some((b) => b.toLowerCase() === editing.brand.toLowerCase())) {
      return [...active, editing.brand];
    }
    return active;
  }, [state.brands, editing?.brand]);

  const activeUnits = useMemo(() => {
    const list = state.units.filter((u) => u.status !== 'inactive');
    return list.length > 0
      ? list
      : [{ id: 'u-pc', name: 'Piece', short: 'pc', factor: 1, unitCategory: 'Count', status: 'active' as const }];
  }, [state.units]);

  const activePackUnits = useMemo(() => {
    const list = state.wholesalePackUnits.filter((w) => w.status !== 'inactive');
    return list.length > 0
      ? list
      : [{ id: 'wp-ctn', name: 'Carton', short: 'ctn', unitCategory: 'Wholesale Packaging', baseUnitShort: 'pc', factor: 24, status: 'active' as const }];
  }, [state.wholesalePackUnits]);

  const unitCategories = useMemo(
    () => Array.from(new Set([...UNIT_CATEGORY_PRESETS, ...activeUnits.map((u) => u.unitCategory || 'Count')])),
    [activeUnits]
  );

  const initialStoreId = resolveTargetBranchId(state, editing?.storeId);
  const [storeId, setStoreId] = useState(initialStoreId);
  const [warehouseId, setWarehouseId] = useState(
    () => resolveBranchWarehouse(state, initialStoreId, editing?.warehouseId)?.id || activeWarehouses[0]?.id || ''
  );

  const [name, setName] = useState(editing?.name || '');
  const [sku, setSku] = useState(editing?.sku || `SKU-${Math.floor(10000 + Math.random() * 89999)}`);
  const [barcode, setBarcode] = useState(editing?.barcode || '');
  const [sellingType, setSellingType] = useState<'both' | 'retail' | 'wholesale'>(editing?.sellingType || workspaceChannel);
  const [categoryId, setCategoryId] = useState(editing?.categoryId || state.categories[0]?.id || '');
  const [subCategory, setSubCategory] = useState(editing?.subCategory || '');
  const [brand, setBrand] = useState(editing?.brand || registeredBrands[0] || '');
  const [status, setStatus] = useState<'active' | 'inactive'>(editing?.status || 'active');
  const [description, setDescription] = useState(editing?.description || '');
  const [image, setImage] = useState(editing?.image || editing?.images?.[0] || '');
  const [images, setImages] = useState<string[]>(
    editing?.images && editing.images.length > 0 ? editing.images : editing?.image ? [editing.image] : []
  );

  // Units & Conversions
  const [unitCategory, setUnitCategory] = useState(
    editing?.unitCategory ||
      activeUnits.find((u) => u.short.toLowerCase() === (editing?.unit || '').toLowerCase())?.unitCategory ||
      'Count'
  );
  const [unit, setUnit] = useState(editing?.unit || activeUnits[0]?.short || 'pc');
  const [purchaseUnit, setPurchaseUnit] = useState(editing?.purchaseUnit || editing?.unit || activeUnits[0]?.short || 'pc');
  const [purchaseConversionRate, setPurchaseConversionRate] = useState(String(editing?.purchaseConversionRate || 1));
  const [retailUnit, setRetailUnit] = useState(editing?.retailUnit || editing?.unit || activeUnits[0]?.short || 'pc');
  const [retailConversionRate, setRetailConversionRate] = useState(String(editing?.retailConversionRate || 1));
  const [wholesaleUnit, setWholesaleUnit] = useState(editing?.wholesaleUnit || activePackUnits[0]?.short || 'ctn');
  const [unitsPerPack, setUnitsPerPack] = useState(String(editing?.unitsPerPack || activePackUnits[0]?.factor || 24));
  const [unitConversions, setUnitConversions] = useState<ProductUnitConversion[]>(editing?.unitConversions || []);

  // Pricing & Variants
  const [productType, setProductType] = useState<'single' | 'variable'>(editing?.productType || 'single');
  const [purchaseUnitCost, setPurchaseUnitCost] = useState(() => {
    if (editing?.purchaseUnitCost !== undefined) return String(editing.purchaseUnitCost);
    if (editing) {
      const rate = Math.max(0.0001, Number(editing.purchaseConversionRate) || 1);
      return String(+(editing.purchasePrice * rate).toFixed(2));
    }
    return '5.00';
  });
  const [retailSellingPrice, setRetailSellingPrice] = useState(() => {
    if (editing) {
      const rate = Math.max(0.0001, Number(editing.retailConversionRate) || 1);
      return String(+(editing.price * rate).toFixed(2));
    }
    return '8.00';
  });
  const [minPrice, setMinPrice] = useState(String(editing?.minPrice ?? 0));
  const [wholesalePrice, setWholesalePrice] = useState(String(editing?.wholesalePrice ?? 7));
  const [minWholesaleQty, setMinWholesaleQty] = useState(String(editing?.minWholesaleQty ?? 1));
  const [minWholesalePrice, setMinWholesalePrice] = useState(String(editing?.minWholesalePrice ?? 0));
  const [allowQuantityPricing, setAllowQuantityPricing] = useState(Boolean(editing?.allowQuantityPricing));
  const [wholesaleTiers, setWholesaleTiers] = useState<WholesalePriceTier[]>(() =>
    editing?.wholesaleTiers && editing.wholesaleTiers.length > 0
      ? editing.wholesaleTiers
      : [
          { id: 'tier-1', minQty: 1, maxQty: 11, unitPrice: 7.0 },
          { id: 'tier-2', minQty: 12, maxQty: 23, unitPrice: 6.5 },
          { id: 'tier-3', minQty: 24, maxQty: null, unitPrice: 6.0 },
        ]
  );
  const [variants, setVariants] = useState<ProductVariant[]>(editing?.variants || []);

  // Tax & Inventory
  const [applyTax, setApplyTax] = useState<boolean>(() => {
    if (editing?.applyTax !== undefined) return editing.applyTax;
    if (editing) return editing.taxType !== 'none' && (Number(editing.taxRate) || 0) > 0;
    return (Number(state.business.taxRate) || 0) > 0;
  });
  const [taxType, setTaxType] = useState<'exclusive' | 'inclusive' | 'none'>(editing?.taxType || 'exclusive');
  const [taxRate, setTaxRate] = useState(
    editing ? String(editing.taxRate ?? 0) : String(state.business.taxRate || 0)
  );
  const [openingStock, setOpeningStock] = useState(String(editing?.stock ?? 20));
  const [openingStockUnit, setOpeningStockUnit] = useState(editing?.openingStockUnit || editing?.unit || activeUnits[0]?.short || 'pc');
  const [minStock, setMinStock] = useState(String(editing?.minStock ?? editing?.reorderLevel ?? 5));
  const [reorderLevel, setReorderLevel] = useState(String(editing?.reorderLevel ?? 10));
  const [maxStock, setMaxStock] = useState(String(editing?.maxStock ?? 500));
  const [stockLocation, setStockLocation] = useState(editing?.stockLocation || '');
  const [trackInventory, setTrackInventory] = useState(editing?.trackInventory ?? true);
  const [expiry, setExpiry] = useState(Boolean(editing?.expiry || editing?.expiryDate || editing?.manufacturedDate));
  const [batch, setBatch] = useState(Boolean(editing?.batch));

  // Additional Information
  const [supplierId, setSupplierId] = useState(editing?.supplierId || state.suppliers[0]?.id || '');
  const [manufacturer, setManufacturer] = useState(editing?.manufacturer || '');
  const [warranty, setWarranty] = useState(editing?.warranty || '');
  const [weight, setWeight] = useState(editing?.weight || '');
  const [dimensions, setDimensions] = useState(editing?.dimensions || '');
  const [manufacturedDate, setManufacturedDate] = useState(editing?.manufacturedDate || '');
  const [expiryDate, setExpiryDate] = useState(editing?.expiryDate || '');
  const [batchNo, setBatchNo] = useState(editing?.batchNo || '');
  const [batchInfo, setBatchInfo] = useState(editing?.batchInfo || '');

  const unitsInSelectedCategory = useMemo(() => {
    const filtered = activeUnits.filter((u) => (u.unitCategory || 'Count') === unitCategory);
    return filtered.length > 0 ? filtered : activeUnits;
  }, [activeUnits, unitCategory]);

  const allSelectableUnits = useMemo(() => {
    const map = new Map<string, { short: string; label: string; factor: number }>();
    activeUnits.forEach((u) => {
      const k = u.short.toLowerCase();
      if (!map.has(k)) map.set(k, { short: u.short, label: `${u.name} (${u.short})`, factor: Math.max(1, u.factor || 1) });
    });
    activePackUnits.forEach((w) => {
      const k = w.short.toLowerCase();
      if (!map.has(k)) map.set(k, { short: w.short, label: `${w.name} (${w.short}) · ${w.factor}×`, factor: Math.max(1, w.factor || 1) });
    });
    unitConversions.forEach((c) => {
      const k = c.unitShort.trim().toLowerCase();
      if (k && !map.has(k)) map.set(k, { short: c.unitShort, label: `${c.unitName || c.unitShort} (${c.unitShort}) · ${c.conversionRate}×`, factor: Math.max(0.0001, c.conversionRate || 1) });
    });
    return Array.from(map.values());
  }, [activeUnits, activePackUnits, unitConversions]);

  const safePurchaseRate = Math.max(0.0001, Number(purchaseConversionRate) || 1);
  const safeRetailRate = Math.max(0.0001, Number(retailConversionRate) || 1);
  const safeWholesalePackFactor = Math.max(1, Number(unitsPerPack) || 1);
  const costPerBaseUnit = useMemo(() => +((Number(purchaseUnitCost) || 0) / safePurchaseRate).toFixed(4), [purchaseUnitCost, safePurchaseRate]);
  const retailBaseUnitPrice = useMemo(() => +((Number(retailSellingPrice) || 0) / safeRetailRate).toFixed(4), [retailSellingPrice, safeRetailRate]);
  const retailMargin = useMemo(
    () => computeRetailMargin(Number(retailSellingPrice) || 0, costPerBaseUnit, safeRetailRate),
    [retailSellingPrice, costPerBaseUnit, safeRetailRate]
  );

  const openingUnitFactor = useMemo(() => {
    if (openingStockUnit.toLowerCase() === unit.toLowerCase()) return 1;
    if (openingStockUnit.toLowerCase() === purchaseUnit.toLowerCase()) return safePurchaseRate;
    if (openingStockUnit.toLowerCase() === wholesaleUnit.toLowerCase()) return safeWholesalePackFactor;
    if (openingStockUnit.toLowerCase() === retailUnit.toLowerCase()) return safeRetailRate;
    const conv = unitConversions.find((c) => c.unitShort.toLowerCase() === openingStockUnit.toLowerCase());
    if (conv) return Math.max(0.0001, Number(conv.conversionRate) || 1);
    const catU = allSelectableUnits.find((u) => u.short.toLowerCase() === openingStockUnit.toLowerCase());
    return catU?.factor || 1;
  }, [openingStockUnit, unit, purchaseUnit, safePurchaseRate, wholesaleUnit, safeWholesalePackFactor, retailUnit, safeRetailRate, unitConversions, allSelectableUnits]);

  const convertedBaseStock = useMemo(
    () => convertToBaseUnits(Math.max(0, Number(openingStock) || 0), isEdit ? 1 : openingUnitFactor),
    [openingStock, isEdit, openingUnitFactor]
  );

  const handleSave = () => {
    if (!name.trim()) {
      toast.error('Product name is required');
      return;
    }
    if (!sku.trim()) {
      toast.error('SKU is required');
      return;
    }
    if (!brand.trim()) {
      toast.error('Select a registered Brand first');
      return;
    }

    const totalVarStock = variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    const finalBaseStock = productType === 'variable' ? totalVarStock : convertedBaseStock;
    if (finalBaseStock < 0) {
      toast.error('Stock cannot be negative');
      return;
    }

    const cleanPurchaseCost = Math.max(0, Number(purchaseUnitCost) || 0);
    const effectiveCost =
      productType === 'variable'
        ? Math.max(0, Number(variants[0]?.purchasePrice) || costPerBaseUnit)
        : costPerBaseUnit;

    const effectiveRetail =
      productType === 'variable'
        ? Math.max(0, Number(variants[0]?.price) || retailBaseUnitPrice)
        : sellingType === 'wholesale'
        ? Math.max(0, Number(wholesalePrice) || retailBaseUnitPrice)
        : retailBaseUnitPrice;

    const effectiveWholesale =
      productType === 'variable'
        ? Math.max(0, Number(variants[0]?.wholesalePrice) || Number(wholesalePrice) || effectiveRetail)
        : sellingType === 'retail'
        ? effectiveRetail
        : Math.max(0, Number(wholesalePrice) || 0);

    const sanitizedTiers =
      sellingType !== 'retail' && allowQuantityPricing
        ? wholesaleTiers
            .map((t, i) => ({
              id: t.id || `tier-${i + 1}`,
              minQty: Math.max(1, Math.floor(Number(t.minQty) || 1)),
              maxQty: t.maxQty === null || t.maxQty === undefined ? null : Math.max(1, Math.floor(Number(t.maxQty))),
              unitPrice: Math.max(0, Number(t.unitPrice) || 0),
            }))
            .sort((a, b) => a.minQty - b.minQty)
        : [];

    const effectiveTaxType: Product['taxType'] = !applyTax || taxType === 'none' ? 'none' : taxType;
    const effectiveTaxRate = effectiveTaxType === 'none' ? 0 : Math.max(0, Number(taxRate) || 0);

    const sanitizedConversions = unitConversions
      .filter((c) => c.unitShort.trim() || c.unitName.trim())
      .map((c, idx) => ({
        ...c,
        id: c.id || `uc-${idx + 1}`,
        unitName: (c.unitName || c.unitShort).trim(),
        unitShort: (c.unitShort || c.unitName).trim().toLowerCase(),
        conversionRate: Math.max(0.0001, Number(c.conversionRate) || 1),
      }));

    const result = saveProductTransaction({
      product: {
        id: editing?.id,
        name: name.trim(),
        slug: editing?.slug || name.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-'),
        sku: sku.trim(),
        barcode: barcode.trim(),
        barcodeSymbology: editing?.barcodeSymbology || 'Code 128',
        storeId: resolveTargetBranchId(state, storeId),
        warehouseId: warehouseId || resolveBranchWarehouse(state, storeId)?.id || '',
        sellingType,
        categoryId,
        subCategory: subCategory.trim() || undefined,
        brand: brand.trim(),
        unitCategory,
        unit,
        purchaseUnit: purchaseUnit || unit,
        purchaseUnitCost: cleanPurchaseCost,
        purchaseConversionRate: safePurchaseRate,
        retailUnit: retailUnit || unit,
        retailConversionRate: safeRetailRate,
        wholesaleUnit: sellingType === 'retail' ? editing?.wholesaleUnit : wholesaleUnit,
        unitsPerPack: sellingType === 'retail' ? editing?.unitsPerPack : safeWholesalePackFactor,
        unitConversions: sanitizedConversions,
        description: description.trim() || undefined,
        productType,
        purchasePrice: effectiveCost,
        price: effectiveRetail,
        wholesalePrice: effectiveWholesale,
        minPrice: Math.max(0, Number(minPrice) || 0),
        minWholesalePrice: Math.max(0, Number(minWholesalePrice) || 0),
        minWholesaleQty: Math.max(1, Math.floor(Number(minWholesaleQty) || 1)),
        allowQuantityPricing: sellingType !== 'retail' && allowQuantityPricing,
        wholesaleTiers: sanitizedTiers,
        applyTax,
        taxType: effectiveTaxType,
        taxRate: effectiveTaxRate,
        discountType: 'none',
        discountValue: 0,
        stock: finalBaseStock,
        openingStock: editing?.openingStock ?? (Number(openingStock) || 0),
        openingStockUnit: editing?.openingStockUnit ?? openingStockUnit,
        minStock: Math.max(0, Number(minStock) || 0),
        reorderLevel: Math.max(0, Number(reorderLevel) || 0),
        maxStock: Math.max(0, Number(maxStock) || 0),
        stockLocation: stockLocation.trim() || undefined,
        trackInventory,
        reserved: editing?.reserved ?? 0,
        supplierId: supplierId || '',
        status,
        emoji: editing?.emoji || '📦',
        image: images[0] || image || undefined,
        images: images.length > 0 ? images : image ? [image] : [],
        warranty: warranty.trim() || undefined,
        manufacturer: manufacturer.trim() || undefined,
        weight: weight.trim() || undefined,
        dimensions: dimensions.trim() || undefined,
        manufacturedDate: expiry ? manufacturedDate : undefined,
        expiryDate: expiry ? expiryDate : undefined,
        expiry,
        batch,
        batchNo: batch ? batchNo.trim() || undefined : undefined,
        batchInfo: batch ? batchInfo.trim() || undefined : undefined,
        variants: productType === 'variable' ? variants : [],
        createdBy: editing?.createdBy || state.session.name || 'Owner',
        createdAt: editing?.createdAt,
      },
      openingStockBaseQty: !isEdit && trackInventory ? finalBaseStock : undefined,
      openingStockNote:
        !isEdit && openingStockUnit.toLowerCase() !== unit.toLowerCase()
          ? `${openingStock} ${openingStockUnit}`
          : undefined,
      initialBatch:
        !isEdit && batch && batchNo.trim()
          ? { batchNo: batchNo.trim(), expiry: expiry ? expiryDate : '', notes: batchInfo.trim() }
          : undefined,
    });

    if (result.ok === false) {
      toast.error(result.error);
      return;
    }

    toast.success(isEdit ? 'Product updated' : 'Product added');
    navigate(`/mobile/app/products/detail/${result.product.id}`);
  };

  return (
    <AppShell hideBottomNav>
      <div className="px-4 pt-3 pb-28 space-y-4">
        <PageHeader title={isEdit ? 'Edit Product' : 'Add Product'} backTo={-1} />

        {/* 1. Product Information */}
        <Card className="space-y-3">
          <h3 className="font-heading text-[14px] font-bold text-foreground">1. Product Information</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Store / Branch *">
              <Select
                value={storeId}
                onChange={(e) => {
                  const nextStore = e.target.value;
                  setStoreId(nextStore);
                  const matchedWh = resolveBranchWarehouse(state, nextStore);
                  if (matchedWh) setWarehouseId(matchedWh.id);
                }}
              >
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Warehouse *">
              <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Product Photo">
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-border bg-muted/30 p-3">
                <div className="w-16 h-16 rounded-xl bg-background border border-border overflow-hidden flex items-center justify-center shrink-0">
                  {images[0] || image ? (
                    <img src={images[0] || image} alt={name || 'Product'} className="w-full h-full object-cover" />
                  ) : (
                    <ImagePlus className="w-6 h-6 text-muted-foreground" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold cursor-pointer press">
                    <ImagePlus className="w-3.5 h-3.5" />
                    {images.length > 0 ? 'Add / Change Photo' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        if (!files.length) return;
                        const loaded: string[] = [];
                        for (const f of files) {
                          if (!f.type.startsWith('image/')) continue;
                          try {
                            loaded.push(await readImageAsDataUrl(f));
                          } catch {
                            // skip invalid file
                          }
                        }
                        if (loaded.length > 0) {
                          setImages((prev) => {
                            const next = [...prev, ...loaded];
                            setImage(next[0] || '');
                            return next;
                          });
                          toast.success(`Added ${loaded.length} photo(s)`);
                        } else {
                          toast.error('No valid images selected');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {(images.length > 0 || image) && (
                    <button
                      type="button"
                      onClick={() => {
                        setImages([]);
                        setImage('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-border bg-card text-[12px] font-semibold text-destructive press"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {images.map((imgUrl, idx) => (
                    <div key={idx} className="relative w-12 h-12 rounded-xl border border-border overflow-hidden shrink-0">
                      <img src={imgUrl} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            setImage(next[0] || '');
                            return next;
                          })
                        }
                        aria-label="Remove photo"
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Field>

          <Field label="Product name" required>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Basmati Rice 25kg" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU *">
              <div className="flex gap-1.5">
                <TextInput value={sku} onChange={(e) => setSku(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setSku(`SKU-${Math.floor(10000 + Math.random() * 89999)}`)}
                  className="px-2 rounded-xl border border-border bg-muted text-[10.5px] font-bold shrink-0"
                >
                  Gen
                </button>
              </div>
            </Field>
            <Field label="Barcode">
              <div className="flex gap-1.5">
                <TextInput value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="629104..." />
                <button
                  type="button"
                  onClick={() => setBarcode(`629${Math.floor(1000000000 + Math.random() * 8999999999)}`.slice(0, 13))}
                  className="px-2 rounded-xl border border-border bg-muted text-[10.5px] font-bold shrink-0"
                >
                  Gen
                </button>
              </div>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category *">
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {state.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Sub-Category">
              <TextInput value={subCategory} onChange={(e) => setSubCategory(e.target.value)} placeholder="Optional sub-group" />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Selling Type">
              <Select value={sellingType} onChange={(e) => setSellingType(e.target.value as 'both' | 'retail' | 'wholesale')}>
                <option value="both">Both Wholesale &amp; Retail</option>
                <option value="retail">Retail Only</option>
                <option value="wholesale">Wholesale Only</option>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-foreground">Brand *</span>
              <button
                type="button"
                onClick={() => navigate('/mobile/app/products/brands')}
                className="text-[11px] font-bold text-primary"
              >
                Manage Brands
              </button>
            </div>
            <Select value={brand} onChange={(e) => setBrand(e.target.value)}>
              <option value="">Select Brand</option>
              {registeredBrands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </Select>
          </div>

          <Field label="Description">
            <TextArea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </Card>

        {/* 2. Units & Packaging */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">2. Units &amp; Packaging</h3>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => navigate('/mobile/app/products/units')} className="text-[11px] font-bold text-primary">
                Units
              </button>
              <button type="button" onClick={() => navigate('/mobile/app/products/pack-units')} className="text-[11px] font-bold text-primary">
                Pack Units
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category Unit *">
              <Select
                value={unitCategory}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setUnitCategory(nextCat);
                  const first = activeUnits.find((u) => (u.unitCategory || 'Count') === nextCat);
                  if (first) {
                    setUnit(first.short);
                    setRetailUnit(first.short);
                    setOpeningStockUnit(first.short);
                  }
                }}
              >
                {unitCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>
            </Field>
            <Field label="Base Unit *">
              <Select
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value);
                  if (!isEdit) setOpeningStockUnit(e.target.value);
                }}
              >
                {unitsInSelectedCategory.map((u) => (
                  <option key={u.id} value={u.short}>{u.name} ({u.short})</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Purchase Unit">
              <Select
                value={purchaseUnit}
                onChange={(e) => {
                  const short = e.target.value;
                  setPurchaseUnit(short);
                  const hit = allSelectableUnits.find((u) => u.short.toLowerCase() === short.toLowerCase());
                  if (hit) setPurchaseConversionRate(String(hit.factor));
                }}
              >
                {allSelectableUnits.map((u) => (
                  <option key={`pu-${u.short}`} value={u.short}>{u.label}</option>
                ))}
              </Select>
            </Field>
            <Field label={`Base Units / ${purchaseUnit.toUpperCase()}`}>
              <TextInput type="number" step="0.01" min="0.01" value={purchaseConversionRate} onChange={(e) => setPurchaseConversionRate(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Retail Sale Unit">
              <Select
                value={retailUnit}
                onChange={(e) => {
                  const short = e.target.value;
                  setRetailUnit(short);
                  const hit = allSelectableUnits.find((u) => u.short.toLowerCase() === short.toLowerCase());
                  if (hit) setRetailConversionRate(String(hit.factor));
                }}
              >
                {allSelectableUnits.map((u) => (
                  <option key={`ru-${u.short}`} value={u.short}>{u.label}</option>
                ))}
              </Select>
            </Field>
            <Field label={`Base Units / ${retailUnit.toUpperCase()}`}>
              <TextInput type="number" step="0.01" min="0.01" value={retailConversionRate} onChange={(e) => setRetailConversionRate(e.target.value)} />
            </Field>
          </div>

          {sellingType !== 'retail' && (
            <div className="rounded-xl bg-muted/40 border border-border p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Wholesale Pack Unit">
                  <Select
                    value={wholesaleUnit}
                    onChange={(e) => {
                      const short = e.target.value;
                      setWholesaleUnit(short);
                      const matched = activePackUnits.find((w) => w.short === short);
                      if (matched) setUnitsPerPack(String(matched.factor));
                    }}
                  >
                    {activePackUnits.map((w) => (
                      <option key={w.id} value={w.short}>
                        {w.name} ({w.short.toUpperCase()}) · {w.factor}×
                      </option>
                    ))}
                    {wholesaleUnit && !activePackUnits.some((w) => w.short.toLowerCase() === wholesaleUnit.toLowerCase()) && (
                      <option value={wholesaleUnit}>{wholesaleUnit.toUpperCase()}</option>
                    )}
                  </Select>
                </Field>
                <Field label={`Units Per ${wholesaleUnit.toUpperCase()}`}>
                  <TextInput type="number" min={1} value={unitsPerPack} onChange={(e) => setUnitsPerPack(e.target.value)} />
                </Field>
              </div>
              <div className="text-[11px] font-semibold text-muted-foreground tnum">
                1 <strong className="uppercase text-foreground">{wholesaleUnit}</strong> ={' '}
                <strong className="text-primary">{safeWholesalePackFactor}</strong> {unit}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-1 border-t border-border/60">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-foreground">Additional Unit Conversions</span>
              <button
                type="button"
                onClick={() =>
                  setUnitConversions((prev) => [
                    ...prev,
                    { id: `uc-${Date.now().toString(36)}`, unitName: '', unitShort: '', purpose: 'additional', conversionRate: 1 },
                  ])
                }
                className="text-[11.5px] font-bold text-primary"
              >
                + Add Unit
              </button>
            </div>
            {unitConversions.map((uc, idx) => (
              <div key={uc.id} className="grid grid-cols-[1.2fr_0.8fr_0.9fr_auto] gap-1.5 items-center">
                <TextInput
                  value={uc.unitName}
                  placeholder="Box"
                  onChange={(e) =>
                    setUnitConversions((prev) => prev.map((x, i) => (i === idx ? { ...x, unitName: e.target.value } : x)))
                  }
                />
                <TextInput
                  value={uc.unitShort}
                  placeholder="box"
                  onChange={(e) =>
                    setUnitConversions((prev) => prev.map((x, i) => (i === idx ? { ...x, unitShort: e.target.value } : x)))
                  }
                />
                <TextInput
                  type="number"
                  step="0.01"
                  value={uc.conversionRate}
                  placeholder="12"
                  onChange={(e) =>
                    setUnitConversions((prev) => prev.map((x, i) => (i === idx ? { ...x, conversionRate: Number(e.target.value) || 1 } : x)))
                  }
                />
                <button
                  type="button"
                  onClick={() => setUnitConversions((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-destructive p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        {/* 3. Pricing & Tiers */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">3. Pricing &amp; Product Type</h3>
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-bold">
              {(['single', 'variable'] as const).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setProductType(pt)}
                  className={`px-2.5 py-1 rounded-md capitalize ${
                    productType === pt ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {pt}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label={`Purchase Cost / ${purchaseUnit.toUpperCase()}`}>
              <TextInput type="number" step="0.01" value={purchaseUnitCost} onChange={(e) => setPurchaseUnitCost(e.target.value)} />
            </Field>
            <Field label={`Retail Price / ${retailUnit.toUpperCase()}`} required>
              <TextInput type="number" step="0.01" value={retailSellingPrice} onChange={(e) => setRetailSellingPrice(e.target.value)} />
            </Field>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground bg-muted/35 rounded-xl px-3 py-2 tnum">
            <span>Cost/{unit}: <strong className="text-foreground">${costPerBaseUnit.toFixed(2)}</strong></span>
            <span>Margin: <strong className={retailMargin.marginPct >= 0 ? 'text-success' : 'text-destructive'}>{retailMargin.marginPct}%</strong></span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Min Retail Price">
              <TextInput type="number" step="0.01" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
            </Field>
            <Field label={`Wholesale Price / ${unit}`}>
              <TextInput type="number" step="0.01" value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} />
            </Field>
          </div>

          {sellingType !== 'retail' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Min Wholesale Qty">
                  <TextInput type="number" min={1} value={minWholesaleQty} onChange={(e) => setMinWholesaleQty(e.target.value)} />
                </Field>
                <Field label="Min Wholesale Price">
                  <TextInput type="number" step="0.01" value={minWholesalePrice} onChange={(e) => setMinWholesalePrice(e.target.value)} />
                </Field>
              </div>
              <Toggle
                title="Quantity-tiered wholesale pricing"
                checked={allowQuantityPricing}
                onCheckedChange={setAllowQuantityPricing}
              />
              {allowQuantityPricing && (
                <div className="space-y-2 rounded-xl border border-border p-2.5 bg-muted/25">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold">Wholesale Price Tiers (Base Unit)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setWholesaleTiers((prev) => [
                          ...prev,
                          { id: `tier-${Date.now().toString(36)}`, minQty: (prev[prev.length - 1]?.maxQty || 24) + 1, maxQty: null, unitPrice: Number(wholesalePrice) || 0 },
                        ])
                      }
                      className="text-[11px] font-bold text-primary"
                    >
                      + Tier
                    </button>
                  </div>
                  {wholesaleTiers.map((t, idx) => (
                    <div key={t.id} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-center">
                      <TextInput
                        type="number"
                        value={t.minQty}
                        placeholder="Min"
                        onChange={(e) =>
                          setWholesaleTiers((prev) => prev.map((x, i) => (i === idx ? { ...x, minQty: Number(e.target.value) || 1 } : x)))
                        }
                      />
                      <TextInput
                        type="number"
                        value={t.maxQty ?? ''}
                        placeholder="Max"
                        onChange={(e) =>
                          setWholesaleTiers((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, maxQty: e.target.value === '' ? null : Number(e.target.value) } : x))
                          )
                        }
                      />
                      <TextInput
                        type="number"
                        step="0.01"
                        value={t.unitPrice}
                        placeholder="Price"
                        onChange={(e) =>
                          setWholesaleTiers((prev) => prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setWholesaleTiers((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-destructive p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Card>

        {/* 4. Tax & Inventory */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">4. Tax &amp; Inventory</h3>
            <button type="button" onClick={() => navigate('/mobile/app/inventory/warehouses')} className="text-[11px] font-bold text-primary">
              Warehouses
            </button>
          </div>

          <Toggle title="Apply product tax" checked={applyTax} onCheckedChange={setApplyTax} />
          {applyTax && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tax Type">
                <Select value={taxType} onChange={(e) => setTaxType(e.target.value as 'exclusive' | 'inclusive' | 'none')}>
                  <option value="exclusive">Exclusive</option>
                  <option value="inclusive">Inclusive</option>
                  <option value="none">Exempt (None)</option>
                </Select>
              </Field>
              <Field label="Tax Rate (%)">
                <TextInput type="number" step="0.1" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label={isEdit ? `Current Stock (${unit})` : 'Opening Stock'}>
              <TextInput type="number" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} />
            </Field>
            <Field label="Opening Unit">
              <Select value={openingStockUnit} onChange={(e) => setOpeningStockUnit(e.target.value)}>
                {allSelectableUnits.map((u) => (
                  <option key={`os-${u.short}`} value={u.short}>{u.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          {!isEdit && (
            <div className="text-[11px] text-muted-foreground tnum">
              Converted base stock: <strong className="text-foreground">{convertedBaseStock} {unit}</strong>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Field label="Min Stock"><TextInput type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)} /></Field>
            <Field label="Reorder"><TextInput type="number" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} /></Field>
            <Field label="Max Stock"><TextInput type="number" value={maxStock} onChange={(e) => setMaxStock(e.target.value)} /></Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company || s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Shelf / Bin Location">
              <TextInput value={stockLocation} onChange={(e) => setStockLocation(e.target.value)} placeholder="Aisle A-3" />
            </Field>
          </div>

          <Toggle title="Track inventory levels" checked={trackInventory} onCheckedChange={setTrackInventory} />
          <Toggle title="Track batch numbers" checked={batch} onCheckedChange={setBatch} />
          <Toggle title="Track expiry dates" checked={expiry} onCheckedChange={setExpiry} />

          {batch && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Initial Batch #"><TextInput value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="BAT-001" /></Field>
              <Field label="Batch Info"><TextInput value={batchInfo} onChange={(e) => setBatchInfo(e.target.value)} placeholder="Lot notes" /></Field>
            </div>
          )}
          {expiry && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Manufactured Date"><TextInput type="date" value={manufacturedDate} onChange={(e) => setManufacturedDate(e.target.value)} /></Field>
              <Field label="Expiry Date"><TextInput type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></Field>
            </div>
          )}
        </Card>

        {/* 5. Additional Information & Variants */}
        <Card className="space-y-3">
          <h3 className="font-heading text-[14px] font-bold text-foreground">5. Specs &amp; Variants</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Manufacturer"><TextInput value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} /></Field>
            <Field label="Warranty"><TextInput value={warranty} onChange={(e) => setWarranty(e.target.value)} placeholder="e.g. 1 Year" /></Field>
            <Field label="Weight"><TextInput value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="e.g. 5 kg" /></Field>
            <Field label="Dimensions"><TextInput value={dimensions} onChange={(e) => setDimensions(e.target.value)} placeholder="e.g. 30×20×15 cm" /></Field>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/60">
            <span className="text-[12.5px] font-bold text-foreground">Variants ({variants.length})</span>
            <button
              type="button"
              onClick={() =>
                setVariants([
                  ...variants,
                  {
                    id: `v-${Date.now()}`,
                    name: 'Standard Pack',
                    sku: `${sku}-V${variants.length + 1}`,
                    purchasePrice: costPerBaseUnit,
                    price: retailBaseUnitPrice,
                    wholesalePrice: Number(wholesalePrice) || retailBaseUnitPrice,
                    stock: 0,
                  },
                ])
              }
              className="text-[12px] font-bold text-primary"
            >
              + Add variant
            </button>
          </div>
          {variants.map((v, i) => (
            <div key={v.id} className="rounded-xl border border-border p-2.5 space-y-2 bg-muted/20">
              <div className="flex items-center gap-2">
                <TextInput
                  value={v.name}
                  onChange={(e) =>
                    setVariants(variants.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))
                  }
                  placeholder="Variant name"
                />
                <TextInput
                  value={v.sku || ''}
                  onChange={(e) =>
                    setVariants(variants.map((x, idx) => (idx === i ? { ...x, sku: e.target.value } : x)))
                  }
                  placeholder="SKU"
                />
                <button
                  type="button"
                  onClick={() => setVariants(variants.filter((_, idx) => idx !== i))}
                  className="text-destructive p-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <Field label="Cost">
                  <TextInput
                    type="number"
                    step="0.01"
                    value={v.purchasePrice ?? 0}
                    onChange={(e) =>
                      setVariants(variants.map((x, idx) => (idx === i ? { ...x, purchasePrice: Number(e.target.value) || 0 } : x)))
                    }
                  />
                </Field>
                <Field label="Retail">
                  <TextInput
                    type="number"
                    step="0.01"
                    value={v.price}
                    onChange={(e) =>
                      setVariants(variants.map((x, idx) => (idx === i ? { ...x, price: Number(e.target.value) || 0 } : x)))
                    }
                  />
                </Field>
                <Field label="Stock">
                  <TextInput
                    type="number"
                    value={v.stock ?? 0}
                    onChange={(e) =>
                      setVariants(variants.map((x, idx) => (idx === i ? { ...x, stock: Number(e.target.value) || 0 } : x)))
                    }
                  />
                </Field>
              </div>
            </div>
          ))}
        </Card>
      </div>

      <StickyFooter>
        <button
          type="button"
          onClick={handleSave}
          className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-heading text-[14px] font-bold shadow-float press"
        >
          {isEdit ? 'Update Product' : 'Save Product'}
        </button>
      </StickyFooter>
    </AppShell>
  );
}

export function ProductDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state, money, deleteProduct } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [confirmDel, setConfirmDel] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);

  const product = state.products.find((p) => p.id === id);
  if (!product) {
    return (
      <AppShell>
        <div className="p-4">
          <EmptyState
            icon={<Package className="w-5 h-5" />}
            title="Product not found"
            description="Select or add a product from your catalog."
            actionLabel="Back to Products"
            onAction={() => navigate('/mobile/app/products')}
          />
        </div>
      </AppShell>
    );
  }

  const st = getStockState(product);
  const margin = product.price > 0 ? ((product.price - product.purchasePrice) / product.price) * 100 : 0;
  const cat = state.categories.find((c) => c.id === product.categoryId)?.name || 'General';
  const sup = state.suppliers.find((s) => s.id === product.supplierId)?.company || 'Supplier';
  const wh = state.warehouses.find((w) => w.id === product.warehouseId)?.name || 'Main Warehouse';
  const movements = scopedState.stockMovements.filter((m) => m.productId === product.id);
  const packFactor = Math.max(1, Number(product.unitsPerPack) || 1);
  const availablePacks = product.wholesaleUnit ? Math.floor(product.stock / packFactor) : 0;
  const gallery = product.images && product.images.length > 0 ? product.images : product.image ? [product.image] : [];
  const activePhoto = gallery[photoIdx] || gallery[0];

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title={product.name}
          subtitle={`${product.sku} · ${cat}${product.brand ? ` · ${product.brand}` : ''}`}
          backTo="/mobile/app/products"
          right={<Pill status={st} />}
        />

        <Card className="space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-18 h-18 rounded-2xl bg-muted border border-border/70 overflow-hidden flex items-center justify-center text-[36px] shrink-0">
              {activePhoto ? (
                <img src={activePhoto} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                product.emoji
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                RETAIL / WHOLESALE
              </div>
              <div className="tnum font-heading text-[22px] font-extrabold text-primary leading-tight mt-0.5">
                {money(product.price)}
                <span className="text-[13px] font-bold text-foreground ml-1.5">
                  / W: {money(product.wholesalePrice || product.price)}
                </span>
              </div>
              <div className="text-[11.5px] text-muted-foreground tnum mt-1">
                Cost {money(product.purchasePrice)} · {margin.toFixed(0)}% margin · Unit: {product.unit}
              </div>
            </div>
          </div>

          {gallery.length > 1 && (
            <div className="flex items-center gap-2 pt-2 border-t border-border/70 overflow-x-auto no-scrollbar">
              {gallery.map((g, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  className={`w-12 h-12 rounded-xl border overflow-hidden shrink-0 ${
                    photoIdx === idx ? 'border-primary ring-2 ring-primary/25' : 'border-border opacity-70'
                  }`}
                >
                  <img src={g} alt={`${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </Card>

        <MetricStrip
          items={[
            { label: 'Available', value: `${product.stock} ${product.unit}`, tone: st === 'out' ? 'danger' : st === 'low' ? 'warning' : 'success' },
            { label: 'Reorder Min', value: `${product.reorderLevel} ${product.unit}` },
            { label: 'Margin', value: `${margin.toFixed(0)}%`, tone: 'primary' },
            { label: 'Min Price', value: money(product.minPrice) },
          ]}
        />

        {product.wholesaleUnit && (
          <Card className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Wholesale Pack Rule</div>
              <div className="font-heading text-[14px] font-extrabold text-foreground uppercase mt-0.5">
                1 {product.wholesaleUnit} = {packFactor} {product.unit}
              </div>
              <div className="text-[11.5px] text-muted-foreground tnum mt-0.5">
                {availablePacks} {product.wholesaleUnit} ready in stock
              </div>
            </div>
            <div className="text-right tnum shrink-0">
              <div className="font-heading text-[16px] font-extrabold text-primary">
                {money((product.wholesalePrice || product.price) * packFactor)}
              </div>
              <div className="text-[10.5px] text-muted-foreground uppercase">per {product.wholesaleUnit}</div>
            </div>
          </Card>
        )}

        <Card className="space-y-2.5">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="font-bold text-foreground">Inventory Health</span>
            <span className="tnum font-extrabold text-foreground">
              {product.stock} / {Math.max(product.reorderLevel * 3, product.stock, 1)} {product.unit}
            </span>
          </div>
          <ProgressBar
            value={product.stock}
            max={Math.max(product.reorderLevel * 3, product.stock, 1)}
            tone={st === 'out' ? 'danger' : st === 'low' ? 'warning' : 'success'}
          />
        </Card>

        <SpecListCard
          title="Product Specifications"
          rows={[
            { label: 'SKU Code', value: product.sku, mono: true },
            { label: 'Barcode', value: product.barcode || '—', mono: Boolean(product.barcode) },
            { label: 'Category', value: cat },
            { label: 'Brand', value: product.brand || '—' },
            { label: 'Warehouse', value: wh },
            { label: 'Supplier', value: sup },
            ...(product.warranty ? [{ label: 'Warranty', value: product.warranty }] : []),
            ...(product.expiryDate ? [{ label: 'Expiry Date', value: formatShortDate(product.expiryDate) }] : []),
          ]}
          note={product.description}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <DetailButton
            icon={<Edit3 className="w-4 h-4" />}
            label="Edit Product"
            onClick={() => navigate(`/mobile/app/products/edit/${product.id}`)}
          />
          <DetailButton
            variant="primary"
            icon={<Layers className="w-4 h-4" />}
            label="Adjust Stock"
            onClick={() => navigate('/mobile/app/inventory/adjustments')}
          />
        </div>

        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between">
            <h3 className="font-heading text-[14px] font-bold text-foreground">Movement History</h3>
            <span className="text-[11px] font-semibold text-muted-foreground">{movements.length} logs</span>
          </div>
          {movements.length === 0 ? (
            <p className="p-4 text-[12px] text-muted-foreground">No recent stock movements for this product.</p>
          ) : (
            <div className="divide-y divide-border/70 px-4">
              {movements.map((m) => (
                <div key={m.id} className="min-h-[48px] py-2.5 flex items-center justify-between text-[12.5px]">
                  <div>
                    <div className="font-bold text-foreground capitalize">
                      {m.type} · <span className="font-mono">{m.reference}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatShortDate(m.date)} · {m.warehouse}
                    </div>
                  </div>
                  <span className={`tnum font-extrabold ${m.qty >= 0 ? 'text-success' : 'text-destructive'}`}>
                    {m.qty >= 0 ? `+${m.qty}` : m.qty}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <DetailButton
          variant="danger"
          fullWidth
          icon={<Trash2 className="w-4 h-4" />}
          label="Delete Product"
          onClick={() => setConfirmDel(true)}
        />
      </div>

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        title="Delete product?"
        description={`Remove ${product.name} from your product catalogue?`}
        confirmLabel="Delete"
        onConfirm={() => {
          deleteProduct(product.id);
          toast.success('Product deleted');
          navigate('/mobile/app/products');
        }}
      />
    </AppShell>
  );
}

export function VariantsScreen() {
  const { state, money } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [open, setOpen] = useState(false);
  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Product Variants"
          subtitle="Pack sizes and price tiers"
          backTo={-1}
          right={
            <button type="button" onClick={() => setOpen(true)} className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold">
              + Add
            </button>
          }
        />
        <div className="space-y-2.5">
          {scopedState.products.length === 0 ? (
            <EmptyState icon={<Box className="w-5 h-5" />} title="No products yet" description="Add products first to configure variants and pricing tiers." />
          ) : scopedState.products.slice(0, 6).map((p) => (
            <Card key={p.id} className="p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-[22px]">{p.emoji}</span>
                <div>
                  <div className="text-[13px] font-bold text-foreground">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Retail {money(p.price)} · Wholesale {money(p.wholesalePrice)}
                  </div>
                </div>
              </div>
              <Pill status="active" label={`${Math.max(1, p.variants.length)} tier`} />
            </Card>
          ))}
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Add Variant">
        <p className="text-[12.5px] text-muted-foreground">Open any product → Edit product to manage custom pack sizes and prices.</p>
      </Sheet>
    </AppShell>
  );
}

export function CategoriesScreen() {
  const { state, upsertCategory, deleteCategory } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [image, setImage] = useState('');

  const openAdd = () => {
    setEditId(undefined);
    setName('');
    setParentId('');
    setImage('');
    setOpen(true);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Categories"
          subtitle={`${state.categories.length} product groups`}
          backTo={-1}
          right={
            <button
              type="button"
              onClick={openAdd}
              className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold press"
            >
              + Add
            </button>
          }
        />

        {state.categories.length === 0 ? (
          <EmptyState icon={<Tag className="w-5 h-5" />} title="No categories yet" description="Group your products by adding categories." actionLabel="+ Add Category" onAction={openAdd} />
        ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {state.categories.map((c) => {
            const count = scopedState.products.filter((p) => p.categoryId === c.id).length;
            const parentName = c.parentId ? state.categories.find((p) => p.id === c.parentId)?.name : undefined;
            return (
              <Card
                key={c.id}
                onClick={() => {
                  setEditId(c.id);
                  setName(c.name);
                  setParentId(c.parentId || '');
                  setImage(c.image || '');
                  setOpen(true);
                }}
                className="p-3.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  {c.image ? (
                    <img src={c.image} alt={c.name} className="w-11 h-11 rounded-xl object-cover border border-border" />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-muted border border-border flex items-center justify-center text-[15px] font-extrabold text-muted-foreground">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="text-[13px] font-bold text-foreground mt-2 truncate">{c.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {count} products{parentName ? ` · ${parentName}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteCategory(c.id);
                    toast.success('Category removed');
                  }}
                  className="text-muted-foreground hover:text-destructive p-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </Card>
            );
          })}
        </div>
        )}
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={editId ? 'Edit Category' : 'New Category'}
        footer={
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) return;
              const orig = editId ? state.categories.find((c) => c.id === editId) : undefined;
              upsertCategory({
                id: editId,
                name: name.trim(),
                emoji: orig?.emoji || '📦',
                image: image || undefined,
                parentId: parentId || null,
              });
              setEditId(undefined);
              setName('');
              setParentId('');
              setImage('');
              setOpen(false);
              toast.success(editId ? 'Category updated' : 'Category saved');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold"
          >
            {editId ? 'Update Category' : 'Save Category'}
          </button>
        }
      >
        <div className="space-y-3">
          <Field label="Category name" required>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cosmetics" />
          </Field>
          <Field label="Parent Category (optional)">
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">None (Top-level)</option>
              {state.categories.filter((c) => c.id !== editId).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Category Image">
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-border bg-muted/30 p-3">
              <div className="w-14 h-14 rounded-xl bg-background border border-border overflow-hidden flex items-center justify-center shrink-0">
                {image ? (
                  <img src={image} alt="Category" className="w-full h-full object-cover" />
                ) : (
                  <ImagePlus className="w-5 h-5 text-muted-foreground" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-[12px] font-bold cursor-pointer press">
                  <ImagePlus className="w-3.5 h-3.5" />
                  {image ? 'Change Image' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith('image/')) {
                        toast.error('Please select an image file');
                        return;
                      }
                      try {
                        setImage(await readImageAsDataUrl(file));
                      } catch {
                        toast.error('Unable to load image');
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
                {image && (
                  <button
                    type="button"
                    onClick={() => setImage('')}
                    className="px-2.5 py-2 rounded-xl border border-border bg-card text-[12px] font-semibold text-destructive press"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </Field>
        </div>
      </Sheet>
    </AppShell>
  );
}

export function UnitsScreen() {
  const { state, upsertUnit, deleteUnit } = useAppStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Unit | null>(null);
  const [unitCategory, setUnitCategory] = useState('Count');
  const [customCategory, setCustomCategory] = useState('');
  const [name, setName] = useState('');
  const [short, setShort] = useState('');
  const [factor, setFactor] = useState('1');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const categoryOptions = useMemo(() => {
    const existing = state.units.map((u) => u.unitCategory).filter(Boolean);
    return Array.from(new Set([...UNIT_CATEGORY_PRESETS, ...existing]));
  }, [state.units]);

  const openCreate = () => {
    setEditing(null);
    setUnitCategory('Count');
    setCustomCategory('');
    setName('');
    setShort('');
    setFactor('1');
    setStatus('active');
    setOpen(true);
  };

  const openEdit = (u: Unit) => {
    setEditing(u);
    const cat = u.unitCategory || 'Count';
    if (categoryOptions.includes(cat)) {
      setUnitCategory(cat);
      setCustomCategory('');
    } else {
      setUnitCategory('__custom__');
      setCustomCategory(cat);
    }
    setName(u.name);
    setShort(u.short);
    setFactor(String(u.factor || 1));
    setStatus(u.status || 'active');
    setOpen(true);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Category & Base Units"
          subtitle={`${state.units.length} registered units`}
          backTo={-1}
          right={
            <button type="button" onClick={openCreate} className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold">
              + Add
            </button>
          }
        />
        <div className="space-y-2.5">
          {state.units.length === 0 ? (
            <EmptyState icon={<Ruler className="w-5 h-5" />} title="No units configured" description="Register Category Units paired with Base Units." actionLabel="+ Add Unit" onAction={openCreate} />
          ) : state.units.map((u) => (
            <Card key={u.id} onClick={() => openEdit(u)} className="p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <IconBubble icon={<Ruler className="w-4 h-4" />} tone="primary" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-foreground truncate">{u.name} ({u.short})</div>
                  <div className="text-[11px] text-muted-foreground">Category: {u.unitCategory || 'Count'} · ×{u.factor}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Pill status={u.status || 'active'} />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteUnit(u.id);
                    toast.success(`${u.name} removed`);
                  }}
                  className="text-muted-foreground hover:text-destructive p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Category & Base Unit'}
        footer={
          <button
            type="button"
            onClick={() => {
              const resolvedCat = (unitCategory === '__custom__' ? customCategory : unitCategory).trim() || 'Count';
              if (!name.trim() || !short.trim()) {
                toast.error('Unit name and short code are required');
                return;
              }
              upsertUnit({
                id: editing?.id,
                unitCategory: resolvedCat,
                name: name.trim(),
                short: short.trim().toLowerCase(),
                factor: Math.max(1, Number(factor) || 1),
                status,
              });
              setOpen(false);
              toast.success(editing ? 'Unit updated' : 'Unit saved');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold"
          >
            Save Unit
          </button>
        }
      >
        <Field label="Category Unit" required>
          <Select value={unitCategory} onChange={(e) => setUnitCategory(e.target.value)}>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
            <option value="__custom__">+ Custom Category Unit...</option>
          </Select>
        </Field>
        {unitCategory === '__custom__' && (
          <Field label="Custom Category Unit" required>
            <TextInput value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="e.g. Dry Goods" />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Base Unit Name" required>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Piece" />
          </Field>
          <Field label="Short Code" required>
            <TextInput value={short} onChange={(e) => setShort(e.target.value)} placeholder="pc" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Base Factor">
            <TextInput type="number" min="1" value={factor} onChange={(e) => setFactor(e.target.value)} />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
      </Sheet>
    </AppShell>
  );
}

export function BrandsScreen() {
  const { state, upsertBrand, deleteBrand } = useAppStore();
  const { scopedState } = scopeStateToBranch(state);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('Somaliland');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCountry(state.business.country || 'Somaliland');
    setStatus('active');
    setOpen(true);
  };

  const openEdit = (b: Brand) => {
    setEditing(b);
    setName(b.name);
    setCountry(b.country);
    setStatus(b.status);
    setOpen(true);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Brands"
          subtitle={`${state.brands.length} registered brands`}
          backTo={-1}
          right={
            <button type="button" onClick={openCreate} className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold">
              + Add
            </button>
          }
        />
        <div className="space-y-2.5">
          {state.brands.length === 0 ? (
            <EmptyState icon={<Tag className="w-5 h-5" />} title="No brands registered" description="Register brands for product selection." actionLabel="+ Add Brand" onAction={openCreate} />
          ) : state.brands.map((b) => {
            const count = scopedState.products.filter((p) => (p.brand || '').toLowerCase() === b.name.toLowerCase()).length;
            return (
              <Card key={b.id} onClick={() => openEdit(b)} className="p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBubble icon={<Tag className="w-4 h-4" />} tone="primary" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-foreground truncate">{b.name}</div>
                    <div className="text-[11px] text-muted-foreground">{b.country} · {count} products</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Pill status={b.status} />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteBrand(b.id);
                      toast.success(`${b.name} removed`);
                    }}
                    className="text-muted-foreground hover:text-destructive p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Brand'}
        footer={
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) {
                toast.error('Brand name is required');
                return;
              }
              upsertBrand({ id: editing?.id, name: name.trim(), country: country.trim() || 'Somaliland', status });
              setOpen(false);
              toast.success(editing ? 'Brand updated' : 'Brand registered');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold"
          >
            Save Brand
          </button>
        }
      >
        <Field label="Brand Name" required>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Royal Pearl" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Country">
            <TextInput value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Somaliland" />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
      </Sheet>
    </AppShell>
  );
}

export function WholesalePackUnitsScreen() {
  const { state, upsertWholesalePackUnit, deleteWholesalePackUnit } = useAppStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WholesalePackUnit | null>(null);
  const [name, setName] = useState('');
  const [short, setShort] = useState('');
  const [unitCategory, setUnitCategory] = useState('Wholesale Packaging');
  const [baseUnitShort, setBaseUnitShort] = useState(state.units[0]?.short || 'pc');
  const [factor, setFactor] = useState('24');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setShort('');
    setUnitCategory('Wholesale Packaging');
    setBaseUnitShort(state.units[0]?.short || 'pc');
    setFactor('24');
    setStatus('active');
    setOpen(true);
  };

  const openEdit = (w: WholesalePackUnit) => {
    setEditing(w);
    setName(w.name);
    setShort(w.short);
    setUnitCategory(w.unitCategory || 'Wholesale Packaging');
    setBaseUnitShort(w.baseUnitShort || state.units[0]?.short || 'pc');
    setFactor(String(w.factor || 1));
    setStatus(w.status);
    setOpen(true);
  };

  return (
    <AppShell>
      <div className="px-4 pt-3 space-y-4">
        <PageHeader
          title="Wholesale Pack Units"
          subtitle={`${state.wholesalePackUnits.length} pack containers`}
          backTo={-1}
          right={
            <button type="button" onClick={openCreate} className="px-3 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold">
              + Add
            </button>
          }
        />
        <div className="space-y-2.5">
          {state.wholesalePackUnits.length === 0 ? (
            <EmptyState icon={<Boxes className="w-5 h-5" />} title="No pack units" description="Create wholesale pack units like Carton, Box, or Dozen." actionLabel="+ Add Pack Unit" onAction={openCreate} />
          ) : state.wholesalePackUnits.map((w) => (
            <Card key={w.id} onClick={() => openEdit(w)} className="p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <IconBubble icon={<Boxes className="w-4 h-4" />} tone="primary" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-foreground truncate">
                    {w.name} ({w.short.toUpperCase()})
                  </div>
                  <div className="text-[11px] text-muted-foreground tnum">
                    1 {w.short.toUpperCase()} = {w.factor} {w.baseUnitShort}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Pill status={w.status} />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteWholesalePackUnit(w.id);
                    toast.success(`${w.name} removed`);
                  }}
                  className="text-muted-foreground hover:text-destructive p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Wholesale Pack Unit'}
        footer={
          <button
            type="button"
            onClick={() => {
              if (!name.trim() || !short.trim()) {
                toast.error('Pack unit name and short code are required');
                return;
              }
              upsertWholesalePackUnit({
                id: editing?.id,
                name: name.trim(),
                short: short.trim().toLowerCase(),
                unitCategory,
                baseUnitShort,
                factor: Math.max(1, Math.floor(Number(factor) || 1)),
                status,
              });
              setOpen(false);
              toast.success(editing ? 'Pack unit updated' : 'Pack unit added');
            }}
            className="w-full py-3 rounded-2xl bg-primary text-primary-foreground text-[13px] font-bold"
          >
            Save Pack Unit
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pack Unit Name" required>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Carton" />
          </Field>
          <Field label="Short Code" required>
            <TextInput value={short} onChange={(e) => setShort(e.target.value)} placeholder="ctn" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={unitCategory} onChange={(e) => setUnitCategory(e.target.value)}>
              <option value="Wholesale Packaging">Wholesale Packaging</option>
              <option value="Packaging">Packaging</option>
              <option value="Bulk">Bulk</option>
            </Select>
          </Field>
          <Field label="Base Unit">
            <Select value={baseUnitShort} onChange={(e) => setBaseUnitShort(e.target.value)}>
              {state.units.map((u) => (
                <option key={u.id} value={u.short}>{u.name} ({u.short})</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Default Factor" required>
            <TextInput type="number" min="1" value={factor} onChange={(e) => setFactor(e.target.value)} />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
      </Sheet>
    </AppShell>
  );
}
