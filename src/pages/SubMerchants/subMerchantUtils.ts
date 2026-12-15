import { IyzicoSubMerchantType, SubMerchantOwnerType, SubMerchantStatus } from '../../types/subMerchant';

export const onlyDigits = (value: string) => value.replace(/\D/g, '');

/** "0555 111 22 33", "555 111 22 33" ve "+90 555 111 22 33" aynı numaraya çevrilir: +905551112233 */
export const normalizePhone = (value: string) => {
  const digits = onlyDigits(value).replace(/^00/, '').replace(/^900(?=\d{10}$)/, '90');
  if (!digits) {
    return '';
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `+9${digits}`;
  }
  if (digits.length === 10 && !value.trim().startsWith('+')) {
    return `+90${digits}`;
  }
  return `+${digits}`;
};

export const isValidPhone = (value: string) => {
  const phone = normalizePhone(value);
  return phone.startsWith('+90') ? /^\+90[2-9]\d{9}$/.test(phone) : /^\+[1-9]\d{9,14}$/.test(phone);
};

export const normalizeIban = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 26)
    .replace(/(.{4})/g, '$1 ')
    .trim();

export const normalizeTaxLikeNumber = (value: string, maxLength = 11) =>
  onlyDigits(value).slice(0, maxLength);

export const cleanIban = (value: string) => value.replace(/\s+/g, '');

/** Türkiye IBAN'ı: uzunluk ve kontrol basamağı. */
export const isValidTrIban = (value: string) => {
  const iban = cleanIban(value).toUpperCase();
  if (!/^TR\d{24}$/.test(iban)) {
    return false;
  }
  const numeric = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of numeric) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
};

/** T.C. kimlik numarası: uzunluk ve kontrol basamakları. */
export const isValidIdentityNumber = (value: string) => {
  if (!/^[1-9]\d{10}$/.test(value)) {
    return false;
  }
  const d = value.split('').map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  const eleventh = d.slice(0, 10).reduce((sum, n) => sum + n, 0) % 10;
  return tenth === d[9] && eleventh === d[10];
};

export const OWNER_TYPE_LABELS: Record<SubMerchantOwnerType, string> = {
  ASSOCIATION: 'Dernek',
  BUSINESS: 'İşletme',
  INDIVIDUAL: 'Kişi',
};

export const STATUS_LABELS: Record<SubMerchantStatus, string> = {
  ACTIVE: 'Aktif',
  DISABLED: 'Kapalı',
};

export const ACCOUNT_TYPE_LABELS: Record<IyzicoSubMerchantType, string> = {
  PERSONAL: 'Şahıs',
  PRIVATE_COMPANY: 'Şahıs Şirketi',
  LIMITED_OR_JOINT_STOCK_COMPANY: 'Şirket veya Dernek',
};

/** Sunucunun açıklaması varsa onu, yoksa verilen metni gösterir. */
export const apiErrorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export const formatDateTime = (value?: string) => {
  if (!value) {
    return '-';
  }
  return new Date(value).toLocaleString('tr-TR');
};

export const formatDate = (value?: string) => {
  if (!value) {
    return '-';
  }
  return new Date(value).toLocaleDateString('tr-TR');
};
