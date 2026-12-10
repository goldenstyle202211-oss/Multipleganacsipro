import type { SupabaseClient } from '@supabase/supabase-js';
import type { BusinessWorkspaceRecord } from './types';

type EntityRow = Record<string, unknown>;

interface CollectionTableSpec {
  source: 'appState' | 'bizData';
  key: string;
  table: string;
  toRow: (
    item: Record<string, unknown>,
    ownerId: string,
    businessId: string | null,
    updatedAt: string
  ) => EntityRow;
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : v == null ? fallback : String(v));
const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);

const COLLECTION_SPECS: CollectionTableSpec[] = [
  // Core AppState collections (shared between /mobile and /business)
  {
    source: 'appState',
    key: 'branches',
    table: 'erp_branches',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      location: str(item.location),
      phone: str(item.phone),
      manager: str(item.manager),
      warehouse_id: str(item.warehouseId),
      is_main: bool(item.isMain, false),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'warehouses',
    table: 'erp_warehouses',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      name: str(item.name),
      location: str(item.location),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'categories',
    table: 'erp_categories',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      image: str(item.image),
      parent_id: str(item.parentId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'brands',
    table: 'erp_brands',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      country: str(item.country),
      status: str(item.status, 'active'),
      notes: str(item.notes),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'units',
    table: 'erp_units',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      short: str(item.short),
      factor: num(item.factor, 1),
      unit_category: str(item.unitCategory, 'Count'),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'wholesalePackUnits',
    table: 'erp_wholesale_pack_units',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      short: str(item.short),
      unit_category: str(item.unitCategory, 'Wholesale Packaging'),
      base_unit_short: str(item.baseUnitShort, 'pc'),
      factor: num(item.factor, 1),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'products',
    table: 'erp_products',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.storeId || item.branchId),
      warehouse_id: str(item.warehouseId),
      sku: str(item.sku),
      barcode: str(item.barcode),
      barcode_symbology: str(item.barcodeSymbology, 'Code 128'),
      name: str(item.name),
      category_id: str(item.categoryId),
      sub_category: str(item.subCategory),
      brand: str(item.brand),
      unit: str(item.unit, 'pc'),
      unit_category: str(item.unitCategory, 'Count'),
      purchase_unit: str(item.purchaseUnit, str(item.unit, 'pc')),
      purchase_unit_cost: num(item.purchaseUnitCost, num(item.purchasePrice)),
      purchase_conversion_rate: num(item.purchaseConversionRate, 1),
      retail_unit: str(item.retailUnit, str(item.unit, 'pc')),
      retail_conversion_rate: num(item.retailConversionRate, 1),
      wholesale_unit: str(item.wholesaleUnit),
      units_per_pack: num(item.unitsPerPack, 1),
      selling_type: str(item.sellingType || item.salesChannel, 'both'),
      product_type: str(item.productType, 'single'),
      purchase_price: num(item.purchasePrice),
      price: num(item.price),
      wholesale_price: num(item.wholesalePrice),
      min_price: num(item.minPrice),
      min_wholesale_price: num(item.minWholesalePrice),
      min_wholesale_qty: num(item.minWholesaleQty, 1),
      allow_quantity_pricing: bool(item.allowQuantityPricing, false),
      tax_type: str(item.taxType, 'exclusive'),
      tax_rate: num(item.taxRate),
      apply_tax: bool(item.applyTax, num(item.taxRate) > 0),
      discount_type: str(item.discountType, 'none'),
      discount_value: num(item.discountValue),
      stock: num(item.stock),
      opening_stock: num(item.openingStock),
      opening_stock_unit: str(item.openingStockUnit, str(item.unit, 'pc')),
      min_stock: num(item.minStock),
      max_stock: num(item.maxStock),
      stock_location: str(item.stockLocation),
      track_inventory: bool(item.trackInventory, true),
      reserved: num(item.reserved),
      reorder_level: num(item.reorderLevel),
      supplier_id: str(item.supplierId),
      warehouse: str(item.warehouseId || item.warehouse),
      sales_channel: str(item.sellingType || item.salesChannel, 'both'),
      description: str(item.description),
      image: str(item.image),
      warranty: str(item.warranty),
      manufacturer: str(item.manufacturer),
      weight: str(item.weight),
      dimensions: str(item.dimensions),
      manufactured_date: str(item.manufacturedDate),
      expiry_date: str(item.expiryDate),
      expiry: bool(item.expiry, false),
      batch: bool(item.batch, false),
      batch_no: str(item.batchNo),
      batch_info: str(item.batchInfo),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'customerGroups',
    table: 'erp_customer_groups',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      discount: num(item.discount),
      color: str(item.color),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'customers',
    table: 'erp_customers',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      group_id: str(item.groupId),
      name: str(item.name),
      phone: str(item.phone),
      email: str(item.email),
      address: str(item.address),
      credit_limit: num(item.creditLimit),
      balance: num(item.balance),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'suppliers',
    table: 'erp_suppliers',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      code: str(item.code),
      name: str(item.name),
      company: str(item.company),
      phone: str(item.phone),
      email: str(item.email),
      address: str(item.address),
      payment_terms: str(item.paymentTerms),
      currency: str(item.currency, 'USD'),
      balance: num(item.balance),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'sales',
    table: 'erp_sales',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      number: str(item.number),
      customer_id: str(item.customerId),
      customer_name: str(item.customerName),
      branch_id: str(item.branchId),
      sale_mode: str(item.saleMode, 'retail'),
      subtotal: num(item.subtotal),
      discount: num(item.discount),
      tax: num(item.tax),
      shipping: num(item.shipping),
      total: num(item.total),
      paid: num(item.paid),
      status: str(item.status, 'paid'),
      sale_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'saleReturns',
    table: 'erp_sale_returns',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      sale_id: str(item.saleId),
      invoice_number: str(item.invoiceNumber),
      product_id: str(item.productId),
      branch_id: str(item.branchId),
      amount: num(item.amount),
      return_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'purchases',
    table: 'erp_purchases',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      number: str(item.number),
      reference: str(item.reference),
      purchase_reference: str(item.purchaseReference),
      supplier_id: str(item.supplierId),
      supplier_name: str(item.supplierName),
      warehouse_id: str(item.warehouseId),
      branch_id: str(item.branchId),
      created_by: str(item.createdBy || item.purchaser),
      received_by: str(item.receivedBy),
      currency: str(item.currency, 'USD'),
      exchange_rate: num(item.exchangeRate, 1),
      subtotal: num(item.subtotal),
      discount: num(item.discount),
      tax: num(item.tax),
      shipping: num(item.shipping),
      customs_duty: num(item.customsDuty),
      handling_charges: num(item.handlingCharges),
      other_expenses: num(item.otherExpenses),
      landed_cost_method: str(item.landedCostMethod, 'by_value'),
      total: num(item.total),
      paid: num(item.paid),
      po_status: str(item.poStatus, 'ordered'),
      receiving_status: str(item.receivingStatus, 'pending_delivery'),
      payment_status: str(item.paymentStatus, 'unpaid'),
      inspection_status: str(item.inspectionStatus, 'pending'),
      stock_posted: bool(item.stockPosted, false),
      status: str(item.status, 'ordered'),
      purchase_date: str(item.date),
      expected_delivery_date: str(item.expectedDeliveryDate),
      received_date: str(item.receivedDate),
      due_date: str(item.dueDate),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'goodsReceivedNotes',
    table: 'erp_goods_received_notes',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      grn_number: str(item.grnNumber),
      purchase_id: str(item.purchaseId),
      po_number: str(item.poNumber),
      supplier_id: str(item.supplierId),
      warehouse_id: str(item.warehouseId),
      branch_id: str(item.branchId),
      received_date: str(item.receivedDate),
      received_by: str(item.receivedBy),
      receiving_status: str(item.receivingStatus, 'received'),
      inspection_status: str(item.inspectionStatus, 'passed'),
      stock_posted: bool(item.stockPosted, false),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'supplierLedger',
    table: 'erp_supplier_ledger',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      supplier_id: str(item.supplierId),
      purchase_id: str(item.purchaseId),
      branch_id: str(item.branchId),
      entry_date: str(item.date),
      entry_type: str(item.type),
      reference: str(item.reference),
      debit: num(item.debit),
      credit: num(item.credit),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'debts',
    table: 'erp_debts',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      type: str(item.type, 'receivable'),
      party_id: str(item.partyId),
      party_name: str(item.partyName),
      reference: str(item.reference),
      original: num(item.original),
      paid: num(item.paid),
      due_date: str(item.dueDate),
      branch_id: str(item.branchId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'expenseCategories',
    table: 'erp_expense_categories',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      image: str(item.image),
      budget: num(item.budget),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'expenses',
    table: 'erp_expenses',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      category_id: str(item.categoryId),
      amount: num(item.amount),
      expense_date: str(item.date),
      branch_id: str(item.branchId),
      account_id: str(item.accountId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'accounts',
    table: 'erp_accounts',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      type: str(item.type),
      opening_balance: num(item.openingBalance),
      branch_id: str(item.branchId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'transactions',
    table: 'erp_transactions',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      account_id: str(item.accountId),
      branch_id: str(item.branchId),
      type: str(item.type),
      amount: num(item.amount),
      reference: str(item.reference),
      tx_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'journalEntries',
    table: 'erp_journal_entries',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      reference: str(item.reference),
      entry_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'stockMovements',
    table: 'erp_stock_movements',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      branch_id: str(item.branchId),
      type: str(item.type),
      qty: num(item.qty),
      reference: str(item.reference),
      move_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'stockTransfers',
    table: 'erp_stock_transfers',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      reference: str(item.reference),
      product_id: str(item.productId),
      qty: num(item.qty),
      status: str(item.status),
      transfer_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'stockAdjustments',
    table: 'erp_stock_adjustments',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      reference: str(item.reference),
      product_id: str(item.productId),
      type: str(item.type),
      qty: num(item.qty),
      adj_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'batches',
    table: 'erp_batches',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      batch_no: str(item.batchNo),
      product_id: str(item.productId),
      qty: num(item.qty),
      expiry: str(item.expiry),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'employees',
    table: 'erp_employees',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      job_title: str(item.jobTitle),
      branch_id: str(item.branchId),
      phone: str(item.phone),
      email: str(item.email),
      salary: num(item.salary),
      role: str(item.role, 'cashier'),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'attendance',
    table: 'erp_attendance',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      employee_id: str(item.employeeId),
      attendance_date: str(item.date),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'shifts',
    table: 'erp_shifts',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      employee_id: str(item.employeeId),
      day: str(item.day),
      branch_id: str(item.branchId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'payrollRuns',
    table: 'erp_payroll_runs',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      period: str(item.period),
      net: num(item.net),
      status: str(item.status),
      run_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'advances',
    table: 'erp_advances',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      employee_id: str(item.employeeId),
      amount: num(item.amount),
      advance_date: str(item.date),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'commissions',
    table: 'erp_commissions',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      period: str(item.period),
      employee_id: str(item.employeeId),
      amount: num(item.amount),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'assets',
    table: 'erp_assets',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      code: str(item.code),
      name: str(item.name),
      category: str(item.category),
      branch_id: str(item.branchId),
      condition: str(item.condition),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'maintenance',
    table: 'erp_maintenance',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      asset_id: str(item.assetId),
      type: str(item.type),
      cost: num(item.cost),
      maintenance_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'services',
    table: 'erp_services',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      name: str(item.name),
      category: str(item.category),
      price: num(item.price),
      employee_id: str(item.employeeId),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'bookings',
    table: 'erp_bookings',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      customer_id: str(item.customerId),
      service_id: str(item.serviceId),
      booking_date: str(item.date),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'tasks',
    table: 'erp_tasks',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      title: str(item.title),
      assignee: str(item.assignee),
      priority: str(item.priority),
      due_date: str(item.dueDate),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'reminders',
    table: 'erp_reminders',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      title: str(item.title),
      completed: bool(item.completed),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'notifications',
    table: 'erp_notifications',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      type: str(item.type),
      title: str(item.title),
      read: bool(item.read),
      notif_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'tickets',
    table: 'erp_support_tickets',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      subject: str(item.subject),
      status: str(item.status),
      ticket_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'activity',
    table: 'erp_activity',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      actor: str(item.actor),
      action: str(item.action),
      type: str(item.type),
      activity_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'aiMessages',
    table: 'erp_ai_messages',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      role: str(item.role, 'user'),
      msg_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },

  // Business Portal operational collections (StoredBizData)
  {
    source: 'bizData',
    key: 'orgs',
    table: 'biz_orgs',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      city: str(item.city),
      plan: str(item.plan),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'users',
    table: 'biz_users',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      name: str(item.name),
      email: str(item.email),
      phone: str(item.phone),
      role: str(item.role),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'brands',
    table: 'biz_brands',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      country: str(item.country),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'quotations',
    table: 'biz_quotations',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      number: str(item.number),
      customer: str(item.customer),
      customer_id: str(item.customerId),
      branch_id: str(item.branchId),
      sale_mode: str(item.saleMode, 'retail'),
      valid_until: str(item.validUntil),
      subtotal: num(item.subtotal),
      discount: num(item.discount),
      tax: num(item.tax),
      shipping: num(item.shipping),
      total: num(item.total),
      status: str(item.status),
      quote_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'priceLists',
    table: 'biz_price_lists',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      channel: str(item.channel),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'stockCounts',
    table: 'biz_stock_counts',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      reference: str(item.reference),
      warehouse: str(item.warehouse),
      status: str(item.status),
      count_date: str(item.date),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'cashSessions',
    table: 'biz_cash_sessions',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      code: str(item.code),
      branch: str(item.branch),
      cashier: str(item.cashier),
      expected_cash: num(item.expectedCash),
      counted_cash: num(item.countedCash),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'leaveRequests',
    table: 'biz_leave_requests',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      employee: str(item.employee),
      type: str(item.type),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'financialPeriods',
    table: 'biz_financial_periods',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'expenseApprovals',
    table: 'biz_expense_approvals',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      reference: str(item.reference),
      payee: str(item.payee),
      amount: num(item.amount),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'serviceOrders',
    table: 'biz_service_orders',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      number: str(item.number),
      customer: str(item.customer),
      amount: num(item.amount),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'invitations',
    table: 'biz_invitations',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      email: str(item.email),
      role: str(item.role),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'departments',
    table: 'biz_departments',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      name: str(item.name),
      head: str(item.head),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'auditLogs',
    table: 'biz_audit_logs',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      actor: str(item.actor),
      action: str(item.action),
      module: str(item.module),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'purchaseReturns',
    table: 'biz_purchase_returns',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      branch_id: str(item.branchId),
      number: str(item.number),
      supplier: str(item.supplier),
      amount: num(item.amount),
      status: str(item.status),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'supplierGroups',
    table: 'biz_supplier_groups',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'bizData',
    key: 'roleMatrix',
    table: 'biz_role_definitions',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      name: str(item.name),
      updated_at: updatedAt,
      data: item,
    }),
  },
];

function isMissingTableError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('could not find the table') ||
    m.includes('relation') && m.includes('does not exist')
  );
}

function isMissingColumnError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('could not find the') && m.includes('column') ||
    m.includes('column') && m.includes('does not exist') ||
    m.includes('schema cache')
  );
}

function getItemsArray(
  ws: BusinessWorkspaceRecord | undefined,
  source: 'appState' | 'bizData',
  key: string
): Record<string, unknown>[] {
  if (!ws) return [];
  const bag = ws[source];
  if (!bag || typeof bag !== 'object') return [];
  const val = (bag as Record<string, unknown>)[key];
  if (!Array.isArray(val)) return [];
  return val.filter(
    (item): item is Record<string, unknown> =>
      typeof item === 'object' && item !== null && typeof (item as Record<string, unknown>).id === 'string'
  );
}

async function syncSingleCollection(
  client: SupabaseClient,
  spec: CollectionTableSpec,
  ownerId: string,
  businessId: string | null,
  updatedAt: string,
  prevItems: Record<string, unknown>[],
  nextItems: Record<string, unknown>[]
): Promise<boolean> {
  const prevMap = new Map<string, string>();
  for (const it of prevItems) {
    prevMap.set(str(it.id), JSON.stringify(it));
  }

  const nextIds = new Set<string>();
  const rowsToUpsert: EntityRow[] = [];
  for (const it of nextItems) {
    const itemId = str(it.id);
    if (!itemId) continue;
    nextIds.add(itemId);
    if (prevMap.get(itemId) !== JSON.stringify(it)) {
      rowsToUpsert.push(spec.toRow(it, ownerId, businessId, updatedAt));
    }
  }

  const idsToDelete: string[] = [];
  for (const it of prevItems) {
    const itemId = str(it.id);
    if (itemId && !nextIds.has(itemId)) {
      idsToDelete.push(itemId);
    }
  }

  const batchSize = 200;
  for (let i = 0; i < rowsToUpsert.length; i += batchSize) {
    const chunk = rowsToUpsert.slice(i, i + batchSize);
    const { error } = await client.from(spec.table).upsert(chunk, { onConflict: 'owner_id,id' });
    if (error) {
      if (isMissingTableError(error.message)) return false;
      if (isMissingColumnError(error.message)) {
        const baseChunk = chunk.map((row) => ({
          id: row.id,
          owner_id: row.owner_id,
          business_id: row.business_id,
          updated_at: row.updated_at,
          data: row.data,
        }));
        const retry = await client.from(spec.table).upsert(baseChunk, { onConflict: 'owner_id,id' });
        if (retry.error) {
          if (isMissingTableError(retry.error.message)) return false;
          throw new Error(`Supabase upsert fallback failed (${spec.table}): ${retry.error.message}`);
        }
        continue;
      }
      throw new Error(`Supabase upsert failed (${spec.table}): ${error.message}`);
    }
  }

  for (let i = 0; i < idsToDelete.length; i += batchSize) {
    const chunk = idsToDelete.slice(i, i + batchSize);
    const { error } = await client
      .from(spec.table)
      .delete()
      .eq('owner_id', ownerId)
      .in('id', chunk);
    if (error) {
      if (isMissingTableError(error.message)) return false;
      throw new Error(`Supabase delete failed (${spec.table}): ${error.message}`);
    }
  }

  return true;
}

export async function checkErpTablesReady(client: SupabaseClient): Promise<boolean> {
  const checks = await Promise.all([
    client.from('erp_sales').select('id').limit(1),
    client.from('biz_cash_sessions').select('id').limit(1),
    client.from('erp_brands').select('id').limit(1),
    client.from('erp_wholesale_pack_units').select('id').limit(1),
  ]);
  for (const res of checks) {
    if (res.error) return false;
  }
  return true;
}

function extractProductChildCollections(
  ws: BusinessWorkspaceRecord | undefined,
  childKey: 'packaging' | 'images' | 'variants' | 'wholesaleTiers' | 'prices' | 'stocks'
): Record<string, unknown>[] {
  const products = getItemsArray(ws, 'appState', 'products');
  const out: Record<string, unknown>[] = [];
  for (const prod of products) {
    const productId = str(prod.id);
    if (!productId) continue;

    if (childKey === 'prices') {
      out.push({
        id: `${productId}-price`,
        productId,
        productName: str(prod.name),
        sellingType: str(prod.sellingType, 'both'),
        purchaseUnitCost: num(prod.purchaseUnitCost, num(prod.purchasePrice)),
        purchasePrice: num(prod.purchasePrice),
        retailPrice: num(prod.price),
        minRetailPrice: num(prod.minPrice),
        retailUnit: str(prod.retailUnit, str(prod.unit, 'pc')),
        wholesalePrice: num(prod.wholesalePrice),
        minWholesalePrice: num(prod.minWholesalePrice),
        minWholesaleQty: num(prod.minWholesaleQty, 1),
        wholesaleUnit: str(prod.wholesaleUnit, str(prod.unit, 'pc')),
        allowQuantityPricing: bool(prod.allowQuantityPricing, false),
        taxType: str(prod.taxType, 'exclusive'),
        taxRate: num(prod.taxRate),
        applyTax: bool(prod.applyTax, num(prod.taxRate) > 0),
      });
      continue;
    }

    if (childKey === 'stocks') {
      out.push({
        id: `${productId}-stock`,
        productId,
        productName: str(prod.name),
        branchId: str(prod.storeId || prod.branchId),
        warehouseId: str(prod.warehouseId || prod.warehouse),
        baseUnit: str(prod.unit, 'pc'),
        stock: num(prod.stock),
        openingStock: num(prod.openingStock),
        minStock: num(prod.minStock),
        reorderLevel: num(prod.reorderLevel),
        maxStock: num(prod.maxStock),
        stockLocation: str(prod.stockLocation),
        trackInventory: bool(prod.trackInventory, true),
        trackBatch: bool(prod.batch, false),
        trackExpiry: bool(prod.expiry, false),
      });
      continue;
    }

    if (childKey === 'packaging') {
      const legacy = Array.isArray(prod.packaging) ? prod.packaging : [];
      const conversions = Array.isArray(prod.unitConversions) ? prod.unitConversions : [];
      const combined = [...legacy];
      conversions.forEach((conv, idx) => {
        if (typeof conv !== 'object' || conv === null) return;
        const c = conv as Record<string, unknown>;
        combined.push({
          id: str(c.id, `${productId}-conv-${idx}`),
          packageName: str(c.unitName || c.unitShort),
          packageSku: str(c.unitShort),
          conversionQuantity: num(c.conversionRate, 1),
          purpose: str(c.purpose, 'additional'),
          status: 'active',
        });
      });
      combined.forEach((child) => {
        if (typeof child === 'object' && child !== null && typeof (child as Record<string, unknown>).id === 'string') {
          out.push({ ...(child as Record<string, unknown>), productId, productName: str(prod.name) });
        }
      });
      continue;
    }

    const children = prod[childKey];
    if (!Array.isArray(children)) continue;
    children.forEach((child, idx) => {
      if (typeof child === 'string' && childKey === 'images' && child.trim()) {
        out.push({
          id: `${productId}-img-${idx}`,
          url: child,
          isPrimary: idx === 0,
          sortOrder: idx,
          productId,
          productName: str(prod.name),
        });
      } else if (typeof child === 'object' && child !== null && typeof (child as Record<string, unknown>).id === 'string') {
        out.push({
          ...(child as Record<string, unknown>),
          productId,
          productName: str(prod.name),
          sortOrder: idx,
        });
      }
    });
  }
  return out;
}

function extractTaxRates(ws: BusinessWorkspaceRecord | undefined): Record<string, unknown>[] {
  const products = getItemsArray(ws, 'appState', 'products');
  const seen = new Map<string, Record<string, unknown>>();
  for (const prod of products) {
    const taxType = str(prod.taxType, 'exclusive');
    const rate = num(prod.taxRate, 0);
    const key = `${taxType}-${rate}`;
    if (!seen.has(key)) {
      seen.set(key, {
        id: `tax-${key}`,
        name: rate === 0 ? 'Tax Exempt' : `${rate}% ${taxType === 'inclusive' ? 'Inclusive' : 'Exclusive'}`,
        taxType,
        rate,
        isActive: true,
      });
    }
  }
  return Array.from(seen.values());
}

const PRODUCT_CHILD_SPECS: CollectionTableSpec[] = [
  {
    source: 'appState',
    key: 'packaging',
    table: 'erp_product_packaging',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      package_name: str(item.packageName),
      package_sku: str(item.packageSku),
      conversion_quantity: num(item.conversionQuantity, 1),
      package_purchase_cost: num(item.packagePurchaseCost),
      package_selling_price: num(item.packageSellingPrice),
      status: str(item.status, 'active'),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'images',
    table: 'erp_product_images',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      is_primary: bool(item.isPrimary, false),
      sort_order: num(item.sortOrder, 0),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'variants',
    table: 'erp_product_variations',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      name: str(item.name),
      sku: str(item.sku),
      price: num(item.price),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'prices',
    table: 'erp_product_prices',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      selling_type: str(item.sellingType, 'both'),
      purchase_price: num(item.purchasePrice),
      retail_price: num(item.retailPrice),
      min_retail_price: num(item.minRetailPrice),
      wholesale_price: num(item.wholesalePrice),
      min_wholesale_price: num(item.minWholesalePrice),
      min_wholesale_qty: num(item.minWholesaleQty, 1),
      allow_quantity_pricing: bool(item.allowQuantityPricing, false),
      tax_type: str(item.taxType, 'exclusive'),
      tax_rate: num(item.taxRate),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'wholesaleTiers',
    table: 'erp_product_price_tiers',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      min_qty: num(item.minQty, 1),
      max_qty: item.maxQty == null ? null : num(item.maxQty),
      unit_price: num(item.unitPrice),
      sort_order: num(item.sortOrder, 0),
      updated_at: updatedAt,
      data: item,
    }),
  },
  {
    source: 'appState',
    key: 'stocks',
    table: 'erp_product_stocks',
    toRow: (item, ownerId, businessId, updatedAt) => ({
      id: str(item.id),
      owner_id: ownerId,
      business_id: businessId,
      product_id: str(item.productId),
      branch_id: str(item.branchId),
      warehouse_id: str(item.warehouseId),
      stock: num(item.stock),
      opening_stock: num(item.openingStock),
      min_stock: num(item.minStock),
      reorder_level: num(item.reorderLevel),
      max_stock: num(item.maxStock),
      stock_location: str(item.stockLocation),
      track_inventory: bool(item.trackInventory, true),
      updated_at: updatedAt,
      data: item,
    }),
  },
];

const TAX_RATES_SPEC: CollectionTableSpec = {
  source: 'appState',
  key: 'taxRates',
  table: 'erp_tax_rates',
  toRow: (item, ownerId, businessId, updatedAt) => ({
    id: str(item.id),
    owner_id: ownerId,
    business_id: businessId,
    name: str(item.name),
    tax_type: str(item.taxType, 'exclusive'),
    rate: num(item.rate),
    is_active: bool(item.isActive, true),
    updated_at: updatedAt,
    data: item,
  }),
};

function extractDocumentLineItems(
  ws: BusinessWorkspaceRecord | undefined,
  source: 'appState' | 'bizData',
  collectionKey: 'sales' | 'purchases' | 'quotations',
  parentIdField: 'saleId' | 'purchaseId' | 'quotationId'
): Record<string, unknown>[] {
  const parents = getItemsArray(ws, source, collectionKey);
  const out: Record<string, unknown>[] = [];
  for (const doc of parents) {
    const parentId = str(doc.id);
    const parentNumber = str(doc.number);
    const branchId = str(doc.branchId);
    const items = doc.items;
    if (!Array.isArray(items)) continue;
    items.forEach((it, idx) => {
      if (typeof it !== 'object' || it === null) return;
      const line = it as Record<string, unknown>;
      out.push({
        id: `${parentId}-line-${idx}`,
        [parentIdField]: parentId,
        documentNumber: parentNumber,
        branchId,
        productId: str(line.productId),
        productName: str(line.name),
        sku: str(line.sku),
        qty: num(line.qty),
        unit: str(line.purchaseUnit || line.unitShort || line.unit, 'pc'),
        baseUnit: str(line.baseUnit, 'pc'),
        unitFactor: num(line.conversionFactor ?? line.unitFactor, 1),
        baseQty: num(line.baseQty, num(line.qty) * num(line.conversionFactor ?? line.unitFactor, 1)),
        orderedQty: num(line.orderedQty ?? line.qty),
        receivedQty: num(line.receivedQty),
        remainingQty: num(line.remainingQty),
        bonusQty: num(line.bonusQty),
        damagedQty: num(line.damagedQty),
        shortageQty: num(line.shortageQty),
        cost: num(line.cost),
        catalogCost: num(line.catalogCost),
        allocatedLandedCost: num(line.allocatedLandedCost),
        finalCostPerBaseUnit: num(line.finalCostPerBaseUnit),
        price: num(line.price ?? line.cost),
        discount: num(line.discount),
        tax: num(line.tax),
        total: num(line.total, num(line.price ?? line.cost) * num(line.qty) - num(line.discount)),
      });
    });
  }
  return out;
}

function extractPurchaseChildCollections(
  ws: BusinessWorkspaceRecord | undefined,
  childKey: 'payments' | 'expenses' | 'grnItems' | 'returnItems'
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (childKey === 'payments' || childKey === 'expenses') {
    const purchases = getItemsArray(ws, 'appState', 'purchases');
    for (const po of purchases) {
      const purchaseId = str(po.id);
      const branchId = str(po.branchId);
      if (childKey === 'payments') {
        const pays = Array.isArray(po.payments) ? po.payments : [];
        pays.forEach((pm, idx) => {
          if (typeof pm !== 'object' || pm === null) return;
          const rec = pm as Record<string, unknown>;
          out.push({
            id: str(rec.id, `${purchaseId}-pay-${idx}`),
            purchaseId,
            poNumber: str(po.number),
            supplierId: str(po.supplierId),
            branchId,
            date: str(rec.date, str(po.date)),
            amount: num(rec.amount),
            method: str(rec.method, 'cash'),
            accountId: str(rec.accountId),
            reference: str(rec.reference),
          });
        });
      } else {
        const expDefs: Array<[string, number]> = [
          ['shipping', num(po.shipping)],
          ['customs_duty', num(po.customsDuty)],
          ['handling', num(po.handlingCharges)],
          ['other', num(po.otherExpenses)],
        ];
        expDefs.forEach(([expType, amt]) => {
          if (amt > 0) {
            out.push({
              id: `${purchaseId}-exp-${expType}`,
              purchaseId,
              branchId,
              expenseType: expType,
              amount: amt,
              allocationMethod: str(po.landedCostMethod, 'by_value'),
            });
          }
        });
      }
    }
    return out;
  }

  if (childKey === 'grnItems') {
    const grns = getItemsArray(ws, 'appState', 'goodsReceivedNotes');
    for (const grn of grns) {
      const grnId = str(grn.id);
      const purchaseId = str(grn.purchaseId);
      const branchId = str(grn.branchId);
      const items = Array.isArray(grn.items) ? grn.items : [];
      items.forEach((it, idx) => {
        if (typeof it !== 'object' || it === null) return;
        const row = it as Record<string, unknown>;
        out.push({
          id: `${grnId}-item-${idx}`,
          grnId,
          purchaseId,
          branchId,
          productId: str(row.productId),
          productName: str(row.productName),
          orderedQty: num(row.orderedQty),
          receivedQty: num(row.receivedQty),
          bonusQty: num(row.bonusQty),
          damagedQty: num(row.damagedQty),
          shortageQty: num(row.shortageQty),
          postedBaseQty: num(row.postedBaseQty),
          batchNumber: str(row.batchNumber),
          expiryDate: str(row.expiryDate),
        });
      });
    }
    return out;
  }

  const returns = getItemsArray(ws, 'bizData', 'purchaseReturns');
  returns.forEach((ret, idx) => {
    out.push({
      id: `${str(ret.id)}-item-${idx}`,
      returnId: str(ret.id),
      purchaseId: str(ret.purchaseId),
      branchId: str(ret.branchId),
      productId: str(ret.productId),
      productName: str(ret.product),
      qty: num(ret.qty),
      baseQty: num(ret.baseQty, num(ret.qty) * num(ret.unitFactor, 1)),
      amount: num(ret.amount),
    });
  });
  return out;
}

function extractRolePermissions(ws: BusinessWorkspaceRecord | undefined): Record<string, unknown>[] {
  const appState = ws?.appState as Record<string, unknown> | undefined;
  const rp = appState?.rolePermissions;
  if (!rp || typeof rp !== 'object' || Array.isArray(rp)) return [];
  return Object.entries(rp as Record<string, unknown>).map(([role, permissions]) => ({
    id: `rp-${role}`,
    role,
    permissions: Array.isArray(permissions) ? permissions : [],
  }));
}

function extractExchangeRates(ws: BusinessWorkspaceRecord | undefined): Record<string, unknown>[] {
  const bizData = ws?.bizData as Record<string, unknown> | undefined;
  const rates = bizData?.exchangeRates;
  if (!rates || typeof rates !== 'object' || Array.isArray(rates)) return [];
  return Object.entries(rates as Record<string, unknown>).map(([currency, rate]) => ({
    id: `rate-${currency}`,
    currency,
    rateToUsd: num(rate, 1),
  }));
}

function extractWorkspaceSubscriptions(ws: BusinessWorkspaceRecord | undefined): Record<string, unknown>[] {
  const appState = ws?.appState as Record<string, unknown> | undefined;
  const sub = appState?.subscription;
  if (!sub || typeof sub !== 'object' || Array.isArray(sub)) return [];
  const s = sub as Record<string, unknown>;
  return [
    {
      id: 'sub-current',
      plan: str(s.plan, 'Growth'),
      status: str(s.status, 'active'),
      renewalDate: str(s.renewalDate),
      invoices: Array.isArray(s.invoices) ? s.invoices : [],
    },
  ];
}

const LINE_ITEM_SPECS: Array<{
  source: 'appState' | 'bizData';
  collectionKey: 'sales' | 'purchases' | 'quotations';
  parentIdField: 'saleId' | 'purchaseId' | 'quotationId';
  spec: CollectionTableSpec;
}> = [
  {
    source: 'appState',
    collectionKey: 'sales',
    parentIdField: 'saleId',
    spec: {
      source: 'appState',
      key: 'saleItems',
      table: 'erp_sale_items',
      toRow: (item, ownerId, businessId, updatedAt) => ({
        id: str(item.id),
        owner_id: ownerId,
        business_id: businessId,
        sale_id: str(item.saleId),
        branch_id: str(item.branchId),
        product_id: str(item.productId),
        product_name: str(item.productName),
        sku: str(item.sku),
        qty: num(item.qty),
        unit: str(item.unit, 'pc'),
        unit_factor: num(item.unitFactor, 1),
        base_qty: num(item.baseQty),
        price: num(item.price),
        discount: num(item.discount),
        total: num(item.total),
        updated_at: updatedAt,
        data: item,
      }),
    },
  },
  {
    source: 'appState',
    collectionKey: 'purchases',
    parentIdField: 'purchaseId',
    spec: {
      source: 'appState',
      key: 'purchaseItems',
      table: 'erp_purchase_items',
      toRow: (item, ownerId, businessId, updatedAt) => ({
        id: str(item.id),
        owner_id: ownerId,
        business_id: businessId,
        purchase_id: str(item.purchaseId),
        branch_id: str(item.branchId),
        product_id: str(item.productId),
        product_name: str(item.productName),
        sku: str(item.sku),
        qty: num(item.qty),
        ordered_qty: num(item.orderedQty ?? item.qty),
        received_qty: num(item.receivedQty),
        remaining_qty: num(item.remainingQty),
        bonus_qty: num(item.bonusQty),
        damaged_qty: num(item.damagedQty),
        shortage_qty: num(item.shortageQty),
        unit: str(item.unit, 'pc'),
        base_unit: str(item.baseUnit, 'pc'),
        unit_factor: num(item.unitFactor, 1),
        base_qty: num(item.baseQty),
        price: num(item.price),
        catalog_cost: num(item.catalogCost),
        discount: num(item.discount),
        tax: num(item.tax),
        allocated_landed_cost: num(item.allocatedLandedCost),
        final_cost_per_base_unit: num(item.finalCostPerBaseUnit),
        total: num(item.total),
        updated_at: updatedAt,
        data: item,
      }),
    },
  },
  {
    source: 'bizData',
    collectionKey: 'quotations',
    parentIdField: 'quotationId',
    spec: {
      source: 'bizData',
      key: 'quotationItems',
      table: 'biz_quotation_items',
      toRow: (item, ownerId, businessId, updatedAt) => ({
        id: str(item.id),
        owner_id: ownerId,
        business_id: businessId,
        quotation_id: str(item.quotationId),
        branch_id: str(item.branchId),
        product_id: str(item.productId),
        product_name: str(item.productName),
        sku: str(item.sku),
        qty: num(item.qty),
        unit: str(item.unit, 'pc'),
        unit_factor: num(item.unitFactor, 1),
        base_qty: num(item.baseQty),
        price: num(item.price),
        discount: num(item.discount),
        total: num(item.total),
        updated_at: updatedAt,
        data: item,
      }),
    },
  },
];

const ROLE_PERM_SPEC: CollectionTableSpec = {
  source: 'appState',
  key: 'rolePermissions',
  table: 'erp_role_permissions',
  toRow: (item, ownerId, businessId, updatedAt) => ({
    id: str(item.id),
    owner_id: ownerId,
    business_id: businessId,
    role: str(item.role),
    updated_at: updatedAt,
    data: item,
  }),
};

const EXCHANGE_RATE_SPEC: CollectionTableSpec = {
  source: 'bizData',
  key: 'exchangeRates',
  table: 'biz_exchange_rates',
  toRow: (item, ownerId, businessId, updatedAt) => ({
    id: str(item.id),
    owner_id: ownerId,
    business_id: businessId,
    currency: str(item.currency),
    rate_to_usd: num(item.rateToUsd, 1),
    updated_at: updatedAt,
    data: item,
  }),
};

const WORKSPACE_SUB_SPEC: CollectionTableSpec = {
  source: 'appState',
  key: 'subscription',
  table: 'erp_subscriptions',
  toRow: (item, ownerId, businessId, updatedAt) => ({
    id: str(item.id),
    owner_id: ownerId,
    business_id: businessId,
    plan: str(item.plan, 'Growth'),
    status: str(item.status, 'active'),
    renewal_date: str(item.renewalDate),
    updated_at: updatedAt,
    data: item,
  }),
};

export async function syncWorkspaceEntitiesToSupabase(
  client: SupabaseClient,
  prevWorkspaces: BusinessWorkspaceRecord[],
  nextWorkspaces: BusinessWorkspaceRecord[]
): Promise<boolean> {
  const prevById = new Map<string, BusinessWorkspaceRecord>();
  for (const ws of prevWorkspaces) {
    prevById.set(ws.id, ws);
  }

  let tablesAvailable = true;

  for (const nextWs of nextWorkspaces) {
    const prevWs = prevById.get(nextWs.id);
    const ownerId = nextWs.ownerId;
    const businessId = nextWs.businessId ?? null;
    const updatedAt = nextWs.updatedAt || new Date().toISOString();

    // Sync business profile row if changed
    const prevBizProfile = (prevWs?.appState as Record<string, unknown> | undefined)?.business;
    const nextBizProfile = (nextWs.appState as Record<string, unknown> | undefined)?.business;
    if (
      nextBizProfile &&
      typeof nextBizProfile === 'object' &&
      JSON.stringify(prevBizProfile) !== JSON.stringify(nextBizProfile)
    ) {
      const bp = nextBizProfile as Record<string, unknown>;
      const { error } = await client.from('erp_business_profiles').upsert(
        {
          owner_id: ownerId,
          business_id: businessId,
          name: str(bp.name),
          category: str(bp.category),
          city: str(bp.city),
          country: str(bp.country),
          currency: str(bp.currency, 'USD'),
          brand_theme: (bp.brandTheme && typeof bp.brandTheme === 'object' ? bp.brandTheme : {}) as Record<string, unknown>,
          document_template: (bp.documentTemplate && typeof bp.documentTemplate === 'object' ? bp.documentTemplate : {}) as Record<string, unknown>,
          updated_at: updatedAt,
          data: bp,
        },
        { onConflict: 'owner_id' }
      );
      if (error) {
        if (isMissingTableError(error.message)) {
          tablesAvailable = false;
        } else {
          throw new Error(`Supabase upsert failed (erp_business_profiles): ${error.message}`);
        }
      }
    }

    // Sync only collections that actually changed for this workspace
    const tasks: Promise<boolean>[] = [];
    for (const spec of COLLECTION_SPECS) {
      const prevItems = getItemsArray(prevWs, spec.source, spec.key);
      const nextItems = getItemsArray(nextWs, spec.source, spec.key);
      if (prevItems.length === 0 && nextItems.length === 0) continue;
      if (JSON.stringify(prevItems) === JSON.stringify(nextItems)) continue;
      tasks.push(syncSingleCollection(client, spec, ownerId, businessId, updatedAt, prevItems, nextItems));
    }

    // Sync flattened product packaging, image, variation, pricing, tier, stock, and tax rate child tables
    const childTasks: Promise<boolean>[] = [];
    for (const cSpec of PRODUCT_CHILD_SPECS) {
      const key = cSpec.key as 'packaging' | 'images' | 'variants' | 'wholesaleTiers' | 'prices' | 'stocks';
      const prevChildren = extractProductChildCollections(prevWs, key);
      const nextChildren = extractProductChildCollections(nextWs, key);
      if (prevChildren.length === 0 && nextChildren.length === 0) continue;
      if (JSON.stringify(prevChildren) === JSON.stringify(nextChildren)) continue;
      childTasks.push(syncSingleCollection(client, cSpec, ownerId, businessId, updatedAt, prevChildren, nextChildren));
    }

    const prevTaxRates = extractTaxRates(prevWs);
    const nextTaxRates = extractTaxRates(nextWs);
    if ((prevTaxRates.length > 0 || nextTaxRates.length > 0) && JSON.stringify(prevTaxRates) !== JSON.stringify(nextTaxRates)) {
      childTasks.push(syncSingleCollection(client, TAX_RATES_SPEC, ownerId, businessId, updatedAt, prevTaxRates, nextTaxRates));
    }

    // Sync flattened line-item tables (sales, purchases, quotations) + config tables
    for (const lSpec of LINE_ITEM_SPECS) {
      const prevLines = extractDocumentLineItems(prevWs, lSpec.source, lSpec.collectionKey, lSpec.parentIdField);
      const nextLines = extractDocumentLineItems(nextWs, lSpec.source, lSpec.collectionKey, lSpec.parentIdField);
      if (prevLines.length === 0 && nextLines.length === 0) continue;
      if (JSON.stringify(prevLines) === JSON.stringify(nextLines)) continue;
      childTasks.push(syncSingleCollection(client, lSpec.spec, ownerId, businessId, updatedAt, prevLines, nextLines));
    }

    const prevPerms = extractRolePermissions(prevWs);
    const nextPerms = extractRolePermissions(nextWs);
    if ((prevPerms.length > 0 || nextPerms.length > 0) && JSON.stringify(prevPerms) !== JSON.stringify(nextPerms)) {
      childTasks.push(syncSingleCollection(client, ROLE_PERM_SPEC, ownerId, businessId, updatedAt, prevPerms, nextPerms));
    }

    const prevRates = extractExchangeRates(prevWs);
    const nextRates = extractExchangeRates(nextWs);
    if ((prevRates.length > 0 || nextRates.length > 0) && JSON.stringify(prevRates) !== JSON.stringify(nextRates)) {
      childTasks.push(syncSingleCollection(client, EXCHANGE_RATE_SPEC, ownerId, businessId, updatedAt, prevRates, nextRates));
    }

    const prevSub = extractWorkspaceSubscriptions(prevWs);
    const nextSub = extractWorkspaceSubscriptions(nextWs);
    if ((prevSub.length > 0 || nextSub.length > 0) && JSON.stringify(prevSub) !== JSON.stringify(nextSub)) {
      childTasks.push(syncSingleCollection(client, WORKSPACE_SUB_SPEC, ownerId, businessId, updatedAt, prevSub, nextSub));
    }

    // Sync flattened purchase payments, GRN items, landed cost expenses, and return items
    const purchaseChildSpecs: Array<{
      key: 'payments' | 'expenses' | 'grnItems' | 'returnItems';
      spec: CollectionTableSpec;
    }> = [
      {
        key: 'payments',
        spec: {
          source: 'appState',
          key: 'purchasePayments',
          table: 'erp_purchase_payments',
          toRow: (item, ownerId, businessId, updatedAt) => ({
            id: str(item.id),
            owner_id: ownerId,
            business_id: businessId,
            purchase_id: str(item.purchaseId),
            supplier_id: str(item.supplierId),
            branch_id: str(item.branchId),
            payment_date: str(item.date),
            amount: num(item.amount),
            method: str(item.method, 'cash'),
            account_id: str(item.accountId),
            reference: str(item.reference),
            updated_at: updatedAt,
            data: item,
          }),
        },
      },
      {
        key: 'expenses',
        spec: {
          source: 'appState',
          key: 'purchaseExpenses',
          table: 'erp_purchase_expenses',
          toRow: (item, ownerId, businessId, updatedAt) => ({
            id: str(item.id),
            owner_id: ownerId,
            business_id: businessId,
            purchase_id: str(item.purchaseId),
            branch_id: str(item.branchId),
            expense_type: str(item.expenseType),
            amount: num(item.amount),
            allocation_method: str(item.allocationMethod, 'by_value'),
            updated_at: updatedAt,
            data: item,
          }),
        },
      },
      {
        key: 'grnItems',
        spec: {
          source: 'appState',
          key: 'goodsReceivedItems',
          table: 'erp_goods_received_items',
          toRow: (item, ownerId, businessId, updatedAt) => ({
            id: str(item.id),
            owner_id: ownerId,
            business_id: businessId,
            grn_id: str(item.grnId),
            purchase_id: str(item.purchaseId),
            branch_id: str(item.branchId),
            product_id: str(item.productId),
            product_name: str(item.productName),
            ordered_qty: num(item.orderedQty),
            received_qty: num(item.receivedQty),
            bonus_qty: num(item.bonusQty),
            damaged_qty: num(item.damagedQty),
            shortage_qty: num(item.shortageQty),
            posted_base_qty: num(item.postedBaseQty),
            batch_number: str(item.batchNumber),
            expiry_date: str(item.expiryDate),
            updated_at: updatedAt,
            data: item,
          }),
        },
      },
      {
        key: 'returnItems',
        spec: {
          source: 'bizData',
          key: 'purchaseReturnItems',
          table: 'erp_purchase_return_items',
          toRow: (item, ownerId, businessId, updatedAt) => ({
            id: str(item.id),
            owner_id: ownerId,
            business_id: businessId,
            return_id: str(item.returnId),
            purchase_id: str(item.purchaseId),
            branch_id: str(item.branchId),
            product_id: str(item.productId),
            product_name: str(item.productName),
            qty: num(item.qty),
            base_qty: num(item.baseQty),
            amount: num(item.amount),
            updated_at: updatedAt,
            data: item,
          }),
        },
      },
    ];
    for (const pSpec of purchaseChildSpecs) {
      const prevRows = extractPurchaseChildCollections(prevWs, pSpec.key);
      const nextRows = extractPurchaseChildCollections(nextWs, pSpec.key);
      if (prevRows.length === 0 && nextRows.length === 0) continue;
      if (JSON.stringify(prevRows) === JSON.stringify(nextRows)) continue;
      childTasks.push(syncSingleCollection(client, pSpec.spec, ownerId, businessId, updatedAt, prevRows, nextRows));
    }

    if (tasks.length > 0) {
      const results = await Promise.all(tasks);
      if (results.some((ok) => !ok)) {
        tablesAvailable = false;
      }
    }
    if (childTasks.length > 0) {
      await Promise.all(childTasks);
    }
  }

  return tablesAvailable;
}
