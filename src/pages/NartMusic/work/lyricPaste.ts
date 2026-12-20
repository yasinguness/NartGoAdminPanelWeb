import { conflictingTimes, containsLyricJson, JSON_LYRIC_ERROR } from './lyricInput';
import { LAYER_LABEL, type LineInput, type Script } from '../../../services/musicService';
import { auditLyrics, fixMixedWords, type AuditFinding } from './lyricAudit';
import { convertLine, isWestern, type ScriptTarget } from './lyricScript';
import { BLANK_LINE, lrcTime, readStampedLyrics, splitLayeredLrc, type StampedLine } from './lyricTime';

/** Toplu söz yapıştırma: yazılar ve çeviriler ayrı sekmelerde, her satır bir dize. */
export const PASTE_FIELDS = ['latn', 'orig', 'tr', 'pron', 'en'] as const;
export type PasteField = (typeof PASTE_FIELDS)[number];
export type PasteTexts = Record<PasteField, string>;
export const EMPTY_PASTE: PasteTexts = { latn: '', orig: '', tr: '', pron: '', en: '' };

/** Tek dosyadaki yazıları kutularına dağıtır; `base` içindeki öbür kutular korunur. Sıradan metinde null. */
export function layeredPaste(content: string, base: PasteTexts = EMPTY_PASTE): { texts: PasteTexts; skipped: number } | null {
  const layered = splitLayeredLrc(content);
  if (!layered) return null;
  const { skipped, ...layers } = layered;
  const texts = { ...base };
  (Object.keys(layers) as (keyof typeof layers)[]).forEach((k) => { if (layers[k]) texts[k] = layers[k]; });
  return { texts, skipped };
}

/** Boş satırlar atlanır; LRC yapıştırılırsa baştaki zaman etiketleri metinden ayrılır. */
export function pasteLines(text: string): { lines: string[]; stamped: boolean; times?: number[]; error?: string } {
  try {
    const timed = readStampedLyrics(text);
    if (timed) return { lines: timed.map((l) => l.text), times: timed.map((l) => l.ms), stamped: true };
  } catch (e) {
    return { lines: [], stamped: false, error: (e as Error).message };
  }
  return { lines: text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), stamped: false };
}

export const hasPaste = (t: PasteTexts) => PASTE_FIELDS.some((f) => t[f].trim());

/**
 * Yapıştırılanların denetimi. `error` kaydı durdurur (sunucu Latin ya da Kiril metni olmayan satırı kabul etmez),
 * `warning` durdurmaz. `existing`: sözde zaten bulunan satır sayısı.
 */
export function checkPaste(t: PasteTexts, existing = 0): { error?: string; warning?: string; stamped: boolean } {
  if (PASTE_FIELDS.some((f) => containsLyricJson(t[f]))) return { error: JSON_LYRIC_ERROR, stamped: false };
  const parsed = PASTE_FIELDS.map((f) => ({ f, ...pasteLines(t[f]) }));
  const stamped = parsed.some((p) => p.stamped);
  const broken = parsed.find((p) => p.error);
  if (broken) return { error: `${LAYER_LABEL[broken.f]}: ${broken.error}`, stamped };
  if (parsed.some((p) => p.lines.some(containsLyricJson))) return { error: JSON_LYRIC_ERROR, stamped };
  if (conflictingTimes(parsed.flatMap((p) => p.times ? [p.times] : []))) {
    return { error: 'Metinlerin LRC zamanları farklı. Zaman etiketlerini tek bir sekmede bırakın veya tüm sekmelerde eşitleyin.', stamped };
  }
  const filled = parsed.filter((p) => p.lines.length);
  if (!filled.length) return { stamped };
  const count = (f: PasteField) => parsed.find((p) => p.f === f)!.lines.length;
  const base = Math.max(existing, count('latn'), count('orig'));
  if (!base) return { error: 'Önce Latin ya da Kiril sözü yapıştırın; çeviri ve okunuş bu satırlara eşlenir.', stamped };
  const long = filled.find((p) => p.lines.length > base);
  if (long) return { error: `${LAYER_LABEL[long.f]} ${long.lines.length} satır, söz ${base} satır. Fazla satırları silin ya da birleştirin.`, stamped };
  if (!existing) {
    const latn = parsed.find((p) => p.f === 'latn')!.lines;
    const orig = parsed.find((p) => p.f === 'orig')!.lines;
    const bare = Array.from({ length: base }, (_, i) => i).find((i) => !text(latn[i]) && !text(orig[i]));
    if (bare !== undefined) return { error: `${bare + 1}. satırda Latin ya da Kiril söz yok.`, stamped };
  }
  const short = filled.filter((p) => p.lines.length < base);
  return {
    stamped,
    warning: short.length
      ? `Satır sayıları aynı değil: söz ${base} satır, ${short.map((p) => `${LAYER_LABEL[p.f]} ${p.lines.length}`).join(', ')}. Satırlar baştan sırayla eşlenir; eksik bir dize varsa sonrakiler kayar.`
      : undefined,
  };
}

const text = (line?: string) => (!line || line === BLANK_LINE ? null : line);

/** LRC yapıştırıldıysa satır başına başlangıç zamanı (ms); zaman yoksa null. */
export function pasteTiming(t: PasteTexts, base?: Script): StampedLine[] | null {
  const first = base === 'cyrl' ? 'orig' : 'latn';
  for (const f of [first, ...PASTE_FIELDS.filter(key => key !== first)] as PasteField[]) {
    try {
      const timed = readStampedLyrics(t[f]);
      if (timed?.length) return timed;
    } catch { return null; }
  }
  return null;
}

export const pasteTimes = (t: PasteTexts) => pasteTiming(t)?.map(l => l.ms) ?? null;

/** Latin ile Türkçe çeviri metinlerini yer değiştirir; zaman etiketleri ana sütunda kalır. */
export function swapLatinTurkish(t: PasteTexts): PasteTexts {
  const times = pasteTimes(t);
  const latn = pasteLines(t.latn).lines;
  const tr = pasteLines(t.tr).lines;
  const orig = pasteLines(t.orig).lines;
  const stamp = (lines: string[]) => (times && lines.length === times.length
    ? lines.map((l, i) => `${lrcTime(times[i])} ${l}`) : lines).join('\n');
  return { ...t, latn: stamp(tr), tr: latn.join('\n'), orig: tr.length ? orig.join('\n') : stamp(orig) };
}

export function pasteToLines(t: PasteTexts): LineInput[] {
  const cols = Object.fromEntries(PASTE_FIELDS.map((f) => [f, pasteLines(t[f]).lines])) as Record<PasteField, string[]>;
  return Array.from({ length: Math.max(cols.latn.length, cols.orig.length) }, (_, i) => ({
    section: 'verse',
    latn: text(cols.latn[i]), orig: text(cols.orig[i]), pron: text(cols.pron[i]), tr: text(cols.tr[i]), en: text(cols.en[i]),
  }));
}

/** Kiril kutusundan Latin ya da Türkçe okunuş taslağı; satır sayısı ve boş dizeler korunur, zaman Kiril kutusunda kalır. */
export const fillFromCyrillic = (t: PasteTexts, target: ScriptTarget): PasteTexts => ({
  ...t, [target]: pasteLines(t.orig).lines.map((l) => convertLine(l, target)).join('\n'),
});

const WEST_DIALECT = 'circassian_west';
/** Harf çevirisi kuralı yalnız Doğu (Kabardey) yazımı için var. */
export const canConvert = (ethnosCode: string | undefined, dialectCode: string | undefined | null, cyrillic: string) =>
  ethnosCode === 'circassian' && dialectCode !== WEST_DIALECT && !isWestern(cyrillic);

export function auditPaste(t: PasteTexts, compareScripts: boolean): AuditFinding[] {
  const cols = Object.fromEntries(PASTE_FIELDS.map((f) => [f, pasteLines(t[f]).lines])) as Record<PasteField, string[]>;
  const rows = Array.from({ length: Math.max(...PASTE_FIELDS.map((f) => cols[f].length)) }, (_, i) => ({
    latn: cols.latn[i] ?? '', orig: cols.orig[i] ?? '', pron: cols.pron[i] ?? '', tr: cols.tr[i] ?? '', en: cols.en[i] ?? '',
  }));
  return auditLyrics(rows, { compareScripts });
}

/** Kutuların içindeki görünüşü aynı yabancı harfleri düzeltir; zaman etiketlerine dokunmaz. */
export const fixPasteAlphabet = (t: PasteTexts): PasteTexts => ({
  ...t, orig: fixMixedWords(t.orig, 'cyrl'), latn: fixMixedWords(t.latn, 'latn'), pron: fixMixedWords(t.pron, 'latn'),
});

/** Ana yazı: ayardaki yazı dolduysa o, değilse dolu olan. */
export const pasteBaseScript = (t: PasteTexts, preferred: Script = 'latn'): Script => {
  const full = { latn: !!t.latn.trim(), cyrl: !!t.orig.trim() };
  if (full[preferred]) return preferred;
  return full.cyrl ? 'cyrl' : 'latn';
};
