import { Account, BusinessProfile } from '@/src/types/store';
import { BizCurrency, bizMoney } from '@/src/Business/lib/format';

export type WhatsAppEntityType = 'invoice' | 'quotation' | 'debt' | 'customer';
export type WhatsAppLanguage = 'en' | 'so';

export interface WhatsAppTarget {
  entityType: WhatsAppEntityType;
  entityId: string;
  recordCode: string;
  customerName: string;
  customerPhone?: string;
  amount: number;
  statusLabel?: string;
  dueDateLabel?: string;
}

export interface WhatsAppLogRecord {
  id: string;
  entityType: WhatsAppEntityType;
  entityId: string;
  recordCode: string;
  customerName: string;
  phone: string;
  language: WhatsAppLanguage;
  message: string;
  timestamp: string;
  sentBy: string;
  branchId?: string;
}

export interface ResolvedWhatsAppSender {
  name: string;
  phone: string;
  zaadNumber: string;
  edahabNumber: string;
  currency: BizCurrency;
}

function extractMerchantNumber(text?: string): string {
  if (!text) return '';
  const match = text.match(/(\+?\d[\d\s-]{5,}\d)/);
  return match ? match[1].replace(/\s+/g, '') : '';
}

export function resolveActiveBusinessSender(opts: {
  activeOrgName?: string;
  business: BusinessProfile;
  accounts: Account[];
  currency: BizCurrency;
}): ResolvedWhatsAppSender {
  const { activeOrgName, business, accounts, currency } = opts;
  const zaadAcc = accounts.find((a) => a.type === 'zaad');
  const edahabAcc = accounts.find((a) => a.type === 'edahab');

  const fallbackPhone = business.phone?.trim() || '';
  const zaadNumber =
    business.zaadNumber?.trim() ||
    extractMerchantNumber(zaadAcc?.name) ||
    fallbackPhone ||
    'ZAAD';
  const edahabNumber =
    business.edahabNumber?.trim() ||
    extractMerchantNumber(edahabAcc?.name) ||
    fallbackPhone ||
    'eDahab';

  return {
    name: activeOrgName?.trim() || business.name?.trim() || 'Our Business',
    phone: fallbackPhone,
    zaadNumber,
    edahabNumber,
    currency: currency || business.currency || 'USD',
  };
}

export function cleanWhatsAppPhone(raw: string): string {
  let digits = (raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    digits = `252${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith('6')) {
    digits = `252${digits}`;
  }
  return digits;
}

export function buildWhatsAppMessage(opts: {
  target: WhatsAppTarget;
  sender: ResolvedWhatsAppSender;
  language: WhatsAppLanguage;
  exchangeRates?: Partial<Record<BizCurrency, number>>;
}): string {
  const { target, sender, language, exchangeRates } = opts;
  const amountFormatted = bizMoney(target.amount, sender.currency, exchangeRates);
  const customer = target.customerName || (language === 'so' ? 'Macmiil' : 'Customer');
  const bizName = sender.name;
  const zaad = sender.zaadNumber;
  const edahab = sender.edahabNumber;
  const status = (target.statusLabel || 'OPEN').toUpperCase();
  const dateStr = target.dueDateLabel || (language === 'so' ? 'dhawaan' : 'soon');

  if (target.entityType === 'invoice') {
    if (language === 'so') {
      return `Assalamu Alaikum ${customer}, waa tan rasiidhkaaga/biilkaaga #${target.recordCode} ee ka socda ${bizName}. Wadarta: ${amountFormatted} (Xaaladda: ${status}). Ku bixi ZAAD (${zaad}) / eDahab (${edahab}) ama Kaash. Mahadsanid!`;
    }
    return `Assalamu Alaikum ${customer}, here is your Invoice #${target.recordCode} from ${bizName}. Total: ${amountFormatted} (Status: ${status}). Pay via ZAAD (${zaad}) / eDahab (${edahab}) or Cash. Thank you!`;
  }

  if (target.entityType === 'quotation') {
    if (language === 'so') {
      return `Assalamu Alaikum ${customer}, waa tan qiime-sheeggaaga #${target.recordCode} ee ka socda ${bizName} oo dhan ${amountFormatted}, wuxuuna shaqaynayaa ilaa ${dateStr}. Nala soo socodsii haddii aad rabto inaan kuu xaqiijino dalabkan.`;
    }
    return `Assalamu Alaikum ${customer}, here is your Quotation #${target.recordCode} from ${bizName} for ${amountFormatted}, valid until ${dateStr}. Let us know if you would like us to confirm this order.`;
  }

  if (target.entityType === 'debt') {
    if (language === 'so') {
      return `Assalamu Alaikum ${customer}, xasuusin saaxiibtinimo oo ka socota ${bizName} kuna saabsan deynta kugu maqan ee ${amountFormatted} (Tixraac: #${target.recordCode}, Xilliga: ${dateStr}). Waxaad ku bixin kartaa ZAAD (${zaad}) / eDahab (${edahab}) ama Kaash. Mahadsanid!`;
    }
    return `Assalamu Alaikum ${customer}, friendly reminder from ${bizName} regarding your outstanding balance of ${amountFormatted} (Ref: #${target.recordCode}, Due: ${dateStr}). You can settle via ZAAD (${zaad}) / eDahab (${edahab}) or Cash. Thank you!`;
  }

  // customer profile
  if (target.amount > 0.01) {
    if (language === 'so') {
      return `Assalamu Alaikum ${customer}, waa tan xisaab-celintaada ka socota ${bizName}. Hadhaaga kugu maqan waa ${amountFormatted}. Waxaad ku bixin kartaa ZAAD (${zaad}) / eDahab (${edahab}) ama Kaash. Mahadsanid!`;
    }
    return `Assalamu Alaikum ${customer}, here is your account statement from ${bizName}. Outstanding balance: ${amountFormatted}. You can settle via ZAAD (${zaad}) / eDahab (${edahab}) or Cash. Thank you!`;
  }

  if (language === 'so') {
    return `Assalamu Alaikum ${customer}, waad ku mahadsan tahay la macaamilka ${bizName}! Nagala soo xidhiidh${sender.phone ? ` ${sender.phone}` : ''} ama ku bixi ZAAD (${zaad}) / eDahab (${edahab}) ama Kaash.`;
  }
  return `Assalamu Alaikum ${customer}, thank you for shopping with ${bizName}! Contact us anytime${sender.phone ? ` on ${sender.phone}` : ''} or pay conveniently via ZAAD (${zaad}) / eDahab (${edahab}) or Cash.`;
}

export function buildWhatsAppPdfCaption(opts: {
  target: WhatsAppTarget;
  sender: ResolvedWhatsAppSender;
  language: WhatsAppLanguage;
  pdfFilename: string;
  exchangeRates?: Partial<Record<BizCurrency, number>>;
}): string {
  const { target, sender, language, pdfFilename, exchangeRates } = opts;
  const amountFormatted = bizMoney(target.amount, sender.currency, exchangeRates);
  const customer = target.customerName || (language === 'so' ? 'Macmiil' : 'Customer');
  const bizName = sender.name;

  if (target.entityType === 'invoice') {
    return language === 'so'
      ? `Assalamu Alaikum ${customer}, fadlan eeg warqadda PDF ee Rasiidhka #${target.recordCode} (${pdfFilename}) ee ka socota ${bizName}. Wadarta: ${amountFormatted}. Ku bixi ZAAD (${sender.zaadNumber}) / eDahab (${sender.edahabNumber}).`
      : `Assalamu Alaikum ${customer}, please see your attached PDF Invoice #${target.recordCode} (${pdfFilename}) from ${bizName}. Total: ${amountFormatted}. Pay via ZAAD (${sender.zaadNumber}) / eDahab (${sender.edahabNumber}).`;
  }
  if (target.entityType === 'quotation') {
    return language === 'so'
      ? `Assalamu Alaikum ${customer}, fadlan eeg warqadda PDF ee Qiime-Sheegga #${target.recordCode} (${pdfFilename}) ee ka socota ${bizName} (${amountFormatted}).`
      : `Assalamu Alaikum ${customer}, please see your attached PDF Quotation #${target.recordCode} (${pdfFilename}) from ${bizName} (${amountFormatted}).`;
  }
  if (target.entityType === 'debt') {
    return language === 'so'
      ? `Assalamu Alaikum ${customer}, fadlan eeg warqadda PDF ee xisaabta deynta #${target.recordCode} (${pdfFilename}) ee ka socota ${bizName}. Hadhaaga: ${amountFormatted}. Ku bixi ZAAD (${sender.zaadNumber}) / eDahab (${sender.edahabNumber}).`
      : `Assalamu Alaikum ${customer}, please see your attached PDF Debt Statement #${target.recordCode} (${pdfFilename}) from ${bizName}. Balance due: ${amountFormatted}. Pay via ZAAD (${sender.zaadNumber}) / eDahab (${sender.edahabNumber}).`;
  }
  return language === 'so'
    ? `Assalamu Alaikum ${customer}, fadlan eeg warqadda PDF ee xisaab-celintaada (${pdfFilename}) ee ka socota ${bizName}.`
    : `Assalamu Alaikum ${customer}, please see your attached PDF Account Statement (${pdfFilename}) from ${bizName}.`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const clean = cleanWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
