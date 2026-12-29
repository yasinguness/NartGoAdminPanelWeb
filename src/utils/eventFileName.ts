/** "Yılbaşı Gecesi - Katılımcılar - 26.12.2026.csv"; dosya adında kullanılamayan karakterler atılır. */
export const eventFileName = (eventName: string | undefined, list: string, extension = 'csv') => {
  const name = (eventName ?? '').replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Etkinlik';
  return `${name} - ${list} - ${new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })}.${extension}`;
};
