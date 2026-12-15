import { parseDate } from './dateUtils';

/**
 * Tarih seçici tarayıcının saat diliminde çalışır; etkinlik ise kendi yerinin
 * saatiyle yazılır (Berlin'deki 20:00, İstanbul'daki panelde de 20:00 görünmeli).
 * Bu iki yardımcı, aynı duvar saatini iki dilim arasında taşır.
 */
function zoneOffsetMs(utcMs: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** Sunucudaki an → seçicide gösterilecek, yerel alanları etkinlik saatini taşıyan tarih. */
export function toPickerDate(iso: string | null | undefined, zone?: string | null): Date | null {
  const date = parseDate(iso);
  if (!date || Number.isNaN(date.getTime())) return null;
  if (!zone) return date;
  const wall = new Date(date.getTime() + zoneOffsetMs(date.getTime(), zone));
  return new Date(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate(), wall.getUTCHours(), wall.getUTCMinutes());
}

/** Seçicideki tarih → sunucuya gidecek an (UTC). */
export function fromPickerDate(date: Date, zone?: string | null): string {
  if (!zone) return date.toISOString();
  const wall = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes());
  // İkinci geçiş yaz saati değişim gününde doğru farkı yakalar.
  const first = wall - zoneOffsetMs(wall, zone);
  return new Date(wall - zoneOffsetMs(first, zone)).toISOString();
}
