/**
 * Sözü olmayan şarkı için ChatGPT'den söz isteme: istek metni ve yanıtın söz kutularına ayrılması (React yok).
 * Yanıt her dize için zaman, Latin, Kiril, Türkçe ve nereden geldiğini verir. Kontrol: `node scripts/check-lyric-answer.ts`.
 */
import type { PasteTexts } from './lyricPaste.ts';
import { BLANK_LINE, lrcTime } from './lyricTime.ts';

export interface LyricRequest { title: string; titleCyrl?: string | null; performers: string[]; language: string }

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

export const lyricPrompt = (r: LyricRequest) => `You are preparing the lyrics of a North Caucasian song for an editor who will check every line.
The attached audio is the whole song.
Song: ${[r.title, r.titleCyrl].filter((t) => t?.trim()).join(' / ')}
${r.performers.length ? `Performer: ${r.performers.join(', ')}\n` : ''}Language: ${r.language}

1. Search the web for published lyrics of this song, by title, by performer and by the words you hear.
2. Compare them with the audio. Write the lines in the order they are sung in this recording, one line for each sung phrase.
   When a line or chorus is sung again, write it out again. Leave out published lines that are not sung.
3. If there are no published lyrics, write down what you hear. Do not invent lines: leave out what you cannot make out.

For every sung line give:
- start, end: seconds from the start of the audio where the first syllable begins and the last one ends, with one decimal.
  Listen to the audio itself; do not estimate. If you cannot hear the audio, use null.
- latn: the words in the original language in Latin letters, with Turkish letters where they fit (ş, ç, ğ, ı). Always fill this in. Never put a translation here.
- orig: the same line in Cyrillic, in the standard spelling of the language. Use "" if you are not sure.
- tr: the meaning in Turkish. Use "" if you are not sure.
- from: "web" if the line comes from published lyrics, "heard" if you wrote it down from the audio.
sources: addresses of the pages you took lyrics from, or an empty list.

Answer only with JSON in a code block:
{"sources":[""],"lines":[{"start":0.0,"end":0.0,"latn":"","orig":"","tr":"","from":"web"}]}
`;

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
