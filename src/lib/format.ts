import { CurrencyCode, Product, UserRole } from '@/src/types/store';

export const CURRENCY_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  SOS: 570,
  SLS: 8500,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.67,
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  SOS: 'SOS ',
  SLS: 'SLS ',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
};

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  USD: 'US Dollar',
  SOS: 'Somali Shilling',
  SLS: 'Somaliland Shilling',
  EUR: 'Euro',
  GBP: 'British Pound',
  AED: 'UAE Dirham',
};

export function isSupportedCurrency(val: unknown): val is CurrencyCode {
  return val === 'USD' || val === 'SOS' || val === 'SLS' || val === 'EUR' || val === 'GBP' || val === 'AED';
}

export function getStoredExchangeRates(): Record<CurrencyCode, number> {
  try {
    const raw = localStorage.getItem('ganacsipro.bizdata.v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.exchangeRates && typeof parsed.exchangeRates === 'object') {
        return { ...CURRENCY_RATES, ...parsed.exchangeRates };
      }
    }
  } catch {
    // ignore storage errors
  }
  return CURRENCY_RATES;
}

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode = 'USD',
  customRates?: Partial<Record<CurrencyCode, number>>
): string {
  const rate = customRates?.[currency] ?? CURRENCY_RATES[currency] ?? 1;
  const converted = (Number.isFinite(amountUsd) ? amountUsd : 0) * rate;
  const isZeroDec = currency === 'SOS' || currency === 'SLS';
  const absVal = Math.abs(converted);
  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: isZeroDec ? 0 : 2,
    maximumFractionDigits: isZeroDec ? 0 : 2,
  });
  const sign = converted < 0 ? '-' : '';
  return `${sign}${CURRENCY_SYMBOLS[currency] || '$'}${formatted}`;
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatLongHeaderDate(d = new Date()): string {
  return `${DAYS[d.getDay()]} ${d.getDate()} ${FULL_MONTHS[d.getMonth()]}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

export function timeAgo(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - d.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

export function getStockState(product: Pick<Product, 'stock' | 'reorderLevel'>): 'out' | 'low' | 'in' {
  if (product.stock <= 0) return 'out';
  if (product.stock <= product.reorderLevel) return 'low';
  return 'in';
}

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  owner: ['*'],
  admin: ['*'],
  manager: [
    'sales.view', 'sales.create', 'pos.use', 'products.view', 'products.edit',
    'inventory.view', 'inventory.adjust', 'purchases.view', 'customers.view',
    'debts.view', 'expenses.view', 'reports.view', 'employees.view', 'ai.use',
  ],
  cashier: ['sales.view', 'sales.create', 'pos.use', 'customers.view', 'products.view'],
  accountant: [
    'sales.view', 'purchases.view', 'debts.view', 'finance.view',
    'finance.approve', 'expenses.view', 'reports.view', 'payroll.view',
  ],
  inventory: [
    'products.view', 'products.edit', 'inventory.view', 'inventory.adjust',
    'purchases.view', 'suppliers.view',
  ],
  sales: ['sales.view', 'sales.create', 'pos.use', 'customers.view', 'products.view', 'debts.view'],
};

export function hasPermission(
  role: UserRole,
  permission: string,
  matrix: Record<UserRole, string[]> = DEFAULT_ROLE_PERMISSIONS
): boolean {
  const perms = matrix[role] || [];
  if (perms.includes('*')) return true;
  return perms.includes(permission);
}

export interface CsvExportMeta {
  businessName?: string;
  businessCity?: string;
  businessPhone?: string;
  reportTitle?: string;
  generatedBy?: string;
  periodLabel?: string;
  generatedAt?: string;
  summaryLines?: { label: string; value: string; hint?: string }[];
  totalsRow?: Record<string, string | number>;
}

const csvCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

function buildCsvHeaderLines(meta?: CsvExportMeta): string[] {
  if (!meta) return [];
  const hasAny =
    meta.businessName ||
    meta.businessCity ||
    meta.businessPhone ||
    meta.reportTitle ||
    meta.generatedBy ||
    meta.periodLabel ||
    (meta.summaryLines && meta.summaryLines.length > 0);
  if (!hasAny) return [];

  const nowStr =
    meta.generatedAt ||
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const contactMeta = [meta.businessCity, meta.businessPhone].filter(Boolean).join(' · ');
  const lines: string[] = [];

  lines.push([csvCell(meta.businessName || 'GanacsiPro'), csvCell(contactMeta), csvCell('Generated'), csvCell(nowStr)].join(','));
  lines.push(
    [
      csvCell((meta.reportTitle || 'REPORT EXPORT').toUpperCase()),
      csvCell(meta.generatedBy ? `Prepared by: ${meta.generatedBy}` : ''),
      csvCell('Period / Filter'),
      csvCell(meta.periodLabel || 'All time'),
    ].join(',')
  );

  if (meta.summaryLines && meta.summaryLines.length > 0) {
    lines.push('');
    lines.push(meta.summaryLines.map((s) => csvCell(s.label.toUpperCase())).join(','));
    lines.push(meta.summaryLines.map((s) => csvCell(s.hint ? `${s.value} (${s.hint})` : s.value)).join(','));
  }

  lines.push('');
  return lines;
}

export function exportCsv(
  filename: string,
  rows: Record<string, string | number>[],
  meta?: CsvExportMeta
) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const headerLines = buildCsvHeaderLines(meta);
  const bodyLines = [
    headers.map((h) => csvCell(h)).join(','),
    ...rows.map((r) => headers.map((h) => csvCell(r[h] ?? '')).join(',')),
  ];
  if (meta?.totalsRow) {
    bodyLines.push(headers.map((h) => csvCell(meta.totalsRow?.[h] ?? '')).join(','));
  }
  const csv = [...headerLines, ...bodyLines].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportMultiSectionCsv(
  filename: string,
  sections: {
    title: string;
    rows: Record<string, string | number>[];
    totalsRow?: Record<string, string | number>;
  }[],
  meta?: CsvExportMeta
) {
  const lines: string[] = [...buildCsvHeaderLines(meta)];
  sections.forEach((sec) => {
    if (!sec.rows.length) return;
    const headers = Object.keys(sec.rows[0]);
    lines.push(csvCell(sec.title.toUpperCase()));
    lines.push(headers.map((h) => csvCell(h)).join(','));
    sec.rows.forEach((r) => {
      lines.push(headers.map((h) => csvCell(r[h] ?? '')).join(','));
    });
    if (sec.totalsRow) {
      lines.push(headers.map((h) => csvCell(sec.totalsRow?.[h] ?? '')).join(','));
    }
    lines.push('');
  });
  if (!lines.length) return;
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const exportExcel = exportCsv;

export async function exportElementPdf(elementId: string, filename: string) {
  const el = document.getElementById(elementId);
  const { jsPDF } = await import('jspdf');
  if (!el) {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.text(filename.replace('.pdf', ''), 40, 50);
    doc.save(filename);
    return;
  }
  try {
    const html2canvas = (await import('html2canvas')).default;
    const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
    const imgData = canvas.toDataURL('image/png');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const imgWidth = pageWidth - 48;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    doc.addImage(imgData, 'PNG', 24, 24, imgWidth, imgHeight);
    doc.save(filename);
  } catch {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.text(el.innerText || filename, 40, 50);
    doc.save(filename);
  }
}

export {
  exportFullBusinessReportPdf,
  exportInventoryReportPdf,
  exportInvoicePdf,
  exportQuotationPdf,
  exportSalesReportPdf,
  exportTablePdf,
} from './pdfReports';

