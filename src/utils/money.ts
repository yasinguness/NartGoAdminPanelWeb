/** "1.250 ₺", "20 EUR". Kuruş varsa yazılır. */
export const formatMoney = (amount: number, currency = 'TRY') =>
  `${amount.toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })} ${currency === 'TRY' ? '₺' : currency}`;
