/**
 * Sözü olmayan şarkı için yapay zekâdan gelen yanıtın söz kutularına ayrılması (React yok).
 * İstek metni sunucudadır (music-service `LyricFindService.PROMPT`); alan adları orayla aynı kalmalı.
 * Yanıt her dize için zaman, Latin, Kiril, Türkçe ve nereden geldiğini verir. Kontrol: `node scripts/check-lyric-answer.ts`.
 */
import type { PasteTexts } from './lyricPaste.ts';
import { BLANK_LINE, lrcTime } from './lyricTime.ts';

export interface LyricAnswer {
  texts: PasteTexts;
  /** Satır başı (ms) → satır sonu (ms); ara müzikten önceki satırın nerede bittiği buradan bilinir. */
  ends: Map<number, number>;
  lines: number;
  /** Yayımlanmış sözden değil, dinlenerek yazılan satırlar (1'den başlar). */
  heard: number[];
  sources: string[];
  /** Zaman geldiyse true; tek satırın bile zamanı yoksa hiçbiri alınmaz. */
  timed: boolean;
  /** Zamanlar kaydın süresini aştığı için alınmadı. */
  tooLong: boolean;
}

/** Yapıştırılan metin bu biçimde mi? Düz sözü ve LRC'yi yanlışlıkla yakalamasın diye alan adına bakılır. */
export const isLyricAnswer = (text: string) => /\{[^]*"lines"\s*:\s*\[/.test(text);

const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const sec = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 1000) : null);

export function parseLyricAnswer(answer: string, durationMs?: number | null): LyricAnswer {
  const from = answer.indexOf('{');
  const to = answer.lastIndexOf('}');
  if (from < 0 || to <= from) {
    throw new Error('Yanıtta söz listesi yok. ChatGPT sözü bulamamış olabilir; yanıtını okuyun. Düz metin ya da LRC verdiyse "Elimde Söz Var" ile yapıştırın.');
  }
  let data: { lines?: unknown; segments?: unknown; sources?: unknown };
  try { data = JSON.parse(answer.slice(from, to + 1)) as typeof data; } catch {
    throw new Error('Yanıt eksik ya da bozuk. Kod kutusunun tamamını kopyalayıp yeniden yapıştırın.');
  }
  if (Array.isArray(data.segments)) throw new Error('Bu bir zamanlama yanıtı, içinde söz yok. Önce buradaki metni gönderip sözü alın.');
  if (!Array.isArray(data.lines)) throw new Error('Yanıtta söz listesi yok.');
  const rows = data.lines.map((raw) => {
    const l = (raw ?? {}) as Record<string, unknown>;
    return { start: sec(l.start), end: sec(l.end), latn: str(l.latn), orig: str(l.orig), tr: str(l.tr), heard: l.from !== 'web' };
  }).filter((r) => r.latn || r.orig);
  if (!rows.length) throw new Error('Liste boş: ChatGPT söz bulamamış.');

  const complete = rows.every((r) => r.start != null);
  const tooLong = complete && durationMs != null && rows.some((r) => r.start! >= durationMs);
  const timed = complete && !tooLong;
  const ends = new Map<number, number>();
  if (timed) {
    rows.sort((a, b) => a.start! - b.start!);
    // Aynı ana düşen iki dize, söz kutularında tek dizenin iki yazısı sanılır; ayrılır.
    let last = -100;
    rows.forEach((r) => {
      r.start = last = Math.max(r.start!, last + 100);
      if (r.end != null && r.end > r.start) ends.set(r.start, r.end);
    });
  }
  const main = rows.some((r) => r.latn) ? 'latn' : 'orig';
  const column = (k: 'latn' | 'orig' | 'tr') => (rows.some((r) => r[k])
    ? rows.map((r) => `${timed && k === main ? `${lrcTime(r.start!)} ` : ''}${r[k] || BLANK_LINE}`).join('\n') : '');
  return {
    texts: { latn: column('latn'), orig: column('orig'), tr: column('tr'), pron: '', en: '' },
    ends, lines: rows.length, timed, tooLong,
    heard: rows.flatMap((r, i) => (r.heard ? [i + 1] : [])),
    sources: (Array.isArray(data.sources) ? data.sources : []).map(str).filter((s) => /^https?:\/\//.test(s)),
  };
}

/** 1,2,3,7 → "1-3, 7" */
export function lineRanges(lines: readonly number[]): string {
  const out: [number, number][] = [];
  lines.forEach((n) => { const last = out[out.length - 1]; if (last && last[1] === n - 1) last[1] = n; else out.push([n, n]); });
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
}
