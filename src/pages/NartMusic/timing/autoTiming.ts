/**
 * Yapay zekâ ile zamanlamanın saf mantığı (React yok): istek metni, yanıtın okunması, duyulanların söz sırasına oturtulması.
 * Model yalnız "hangi satır ne zaman söyleniyor" der; sıra, tekrar ve boşluk kararı burada verilir.
 * Deneme betiği: tools/nartmusic-zamanlama/astra.py. Kontrol: `node scripts/check-auto-timing.ts`.
 */
import type { LineMark, Marks } from './timingModel.ts';

/** `prior`: satırın bilinen zamanı (ms). Kayda birebir uymasa da olur, duyulan satırlara göre kaydırılır. */
export interface AutoRow { text: string; latn?: string | null; orig?: string | null; pron?: string | null; prior: number | null }
export type Confidence = 'high' | 'medium' | 'low';
/** `line` 1'den başlar, 0 hiçbir satıra uymayan ses; zamanlar saniye. */
export interface AutoSegment { line: number; start: number; end: number; confidence: Confidence; heard: string }

/**
 * heard: duyuldu · repeat: sözde yazılı olandan fazla söylenmiş · shifted: duyulmadı, eski zamanı komşularına göre uyarlandı
 * · empty: duyulmadı, tahmin edilmedi.
 */
export type PlacedHow = 'heard' | 'repeat' | 'shifted' | 'empty';
export interface PlacedRow { row: number; how: PlacedHow; start: number | null; end: number | null; conf: number; heard: string }
export interface Placement { rows: PlacedRow[]; loose: { start: number; heard: string }[]; dropped: number }

const CYRILLIC = /[Ѐ-ӿ]/;
const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

/** Sunucudaki AutoTimingService.PROMPT ile aynı metin; biri değişirse öbürü de değişir. */
export const AUTO_PROMPT = `You are timing the lyrics of a North Caucasian (mostly Circassian) song against its recording.
Below is the full list of lyric lines. The attached audio is the whole song.
List every sung line you hear, in order of time:
- line: number of the lyric line that best matches what is sung. Match by sound; you do not need to understand the language.
  If a line or chorus is sung again, list it again each time. Use 0 if something is sung that matches no line.
- start, end: seconds from the start of the audio where the first syllable begins and the last one ends, with one decimal.
- confidence: high, medium or low, for the match and the time together.
- heard: what you actually hear, written roughly in Latin letters. Do not copy the lyric line if it sounds different.
Do not list instrumental parts. Do not guess lines you did not hear: an empty list is a correct answer for an instrumental recording.

Lyric lines:
`;

export const promptLines = (rows: readonly AutoRow[]) =>
  rows.map((r, i) => `${i + 1}. ${[r.latn, r.orig].filter((t) => t?.trim()).join(' / ') || r.text}`).join('\n');

/** ChatGPT'ye elle yapıştırılacak metin; yanıtın biçimi de içinde istenir. */
export const chatPrompt = (rows: readonly AutoRow[]) => `${AUTO_PROMPT}${promptLines(rows)}

Listen to the audio itself; do not estimate times from the text length. If you cannot hear the audio, say so instead of answering.
Answer only with JSON in a code block: {"segments":[{"line":1,"start":0.0,"end":0.0,"confidence":"high","heard":""}]}
`;

/** Yanıttaki JSON'u bulur; önünde arkasında açıklama ya da kod bloğu işareti olabilir. */
export function parseAnswer(answer: string, lineCount: number): AutoSegment[] {
  const from = answer.search(/[[{]/);
  const to = Math.max(answer.lastIndexOf('}'), answer.lastIndexOf(']'));
  if (from < 0 || to <= from) throw new Error('Yanıtta zaman listesi yok. ChatGPT sesi dinleyememiş olabilir; yanıtını okuyun.');
  let data: unknown;
  try { data = JSON.parse(answer.slice(from, to + 1)); } catch {
    throw new Error('Yanıt eksik ya da bozuk. Kod kutusunun tamamını kopyalayıp yeniden yapıştırın.');
  }
  const list = Array.isArray(data) ? data : (data as { segments?: unknown })?.segments;
  if (!Array.isArray(list)) throw new Error('Yanıtta zaman listesi yok.');
  if (!list.length) throw new Error('Liste boş: hiçbir satır duyulmamış.');
  return list.map((raw, i) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    const line = Number(s.line);
    const start = Number(s.start);
    const end = Number(s.end);
    if (s.start == null || !Number.isInteger(line) || !Number.isFinite(start)) throw new Error(`Listenin ${i + 1}. kaydı okunamadı.`);
    if (line < 0 || line > lineCount) throw new Error(`Yanıtta ${line}. satır var ama söz ${lineCount} satır. Bu yanıt başka bir söze ait olabilir.`);
    return {
      line, start, end: Number.isFinite(end) ? end : start,
      confidence: s.confidence === 'high' || s.confidence === 'low' ? s.confidence : 'medium',
      heard: typeof s.heard === 'string' ? s.heard : '',
    };
  });
}

const plain = (t: string) => t.toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[^\p{L}]/gu, '');
const matchText = (r: AutoRow) => r.latn?.trim() || r.orig?.trim() || r.text;

/** 0..1: ortak harf dizisinin iki metne oranı. */
function likeness(a: string, b: string): number {
  if (!a || !b) return 0;
  let row = new Array<number>(b.length + 1).fill(0);
  for (const c of a) {
    const next = [0];
    for (let j = 0; j < b.length; j++) next.push(c === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]));
    row = next;
  }
  return (2 * row[b.length]) / (a.length + b.length);
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

interface Heard { line: number; start: number; end: number; conf: number; heard: string }

export function placeSegments(rows: readonly AutoRow[], segments: readonly AutoSegment[], durationMs?: number | null): Placement {
  const known = rows.map((r) => plain(matchText(r)));
  const classes = known.map((k, i) => k || `#${i}`);
  const limit = durationMs ?? Infinity;

  // Duyulan metin başka bir satıra belirgin biçimde daha yakınsa o satır sayılır; hiç benzemiyorsa güven düşer.
  const events: Heard[] = [];
  segments.forEach((s) => {
    const start = Math.round(s.start * 1000);
    if (start < 0 || start >= limit) return;
    let line = s.line - 1;
    let conf = RANK[s.confidence];
    const heard = plain(s.heard);
    if (heard.length >= 8 && !CYRILLIC.test(heard)) {
      const score = known.map((k) => likeness(heard, k));
      const best = score.reduce((b, v, i) => (v > score[b] ? i : b), 0);
      if (score[best] >= 0.7 && (line < 0 || score[best] > score[line] + 0.25)) { line = best; conf = 2; } else if (line >= 0 && !CYRILLIC.test(known[line]) && score[line] < 0.35) conf = 1;
    }
    events.push({ line, start, end: Math.min(Math.round(Math.max(s.end, s.start) * 1000), limit), conf, heard: s.heard });
  });
  events.sort((a, b) => a.start - b.start);

  const sung = events.filter((e) => e.line >= 0);
  const n = rows.length;
  const m = sung.length;
  // Eski zaman varsa kayma payı: emin olunan ve sözde bir kez geçen satırların ortancası. Sırası belirsiz nakaratta yakın olan seçilir.
  const shifts = sung.filter((e) => e.conf === 3 && rows[e.line].prior != null && classes.filter((c) => c === classes[e.line]).length === 1)
    .map((e) => e.start - rows[e.line].prior!);
  const offset = shifts.length ? median(shifts) : null;
  const gain = (i: number, e: Heard) => {
    if (classes[i] !== classes[e.line]) return 0;
    const prior = rows[i].prior;
    return e.conf + (offset != null && prior != null ? Math.max(0, 1 - Math.abs(e.start - prior - offset) / 15000) : 0);
  };

  // Sırayı bozmayan en iyi eşleme (satırlar x duyulanlar).
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const g = gain(i, sung[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], g ? g + best[i + 1][j + 1] : 0);
    }
  }
  const at = new Map<number, Heard>();
  const used = new Set<Heard>();
  for (let i = 0, j = 0; i < n && j < m;) {
    const g = gain(i, sung[j]);
    if (g && best[i][j] === g + best[i + 1][j + 1]) { at.set(i, sung[j]); used.add(sung[j]); i++; j++; } else if (best[i][j] === best[i + 1][j]) i++;
    else j++;
  }

  const placed: PlacedRow[] = rows.map((_, i) => {
    const e = at.get(i);
    return e ? { row: i, how: 'heard', start: e.start, end: e.end, conf: e.conf, heard: e.heard }
      : { row: i, how: 'empty', start: null, end: null, conf: 0, heard: '' };
  });

  // Duyulmayan satır: iki yanındaki duyulan satırların kaymasına göre uyarlanır; araya sığmıyorsa boş kalır.
  const anchors = placed.filter((p) => p.start != null && rows[p.row].prior != null).map((p) => ({ from: rows[p.row].prior!, to: p.start! }));
  let floor = -1;
  placed.forEach((p, i) => {
    const prior = rows[i].prior;
    if (p.start == null && prior != null && anchors.length) {
      const left = anchors.filter((a) => a.from < prior).pop();
      const right = anchors.find((a) => a.from > prior);
      const near = left ?? right;
      const guess = left && right ? left.to + ((prior - left.from) * (right.to - left.to)) / (right.from - left.from)
        : near ? prior + near.to - near.from : null;
      const ceiling = placed.slice(i + 1).find((x) => x.how === 'heard')?.start ?? limit;
      if (guess != null && guess > floor && guess >= 0 && guess < ceiling) { p.start = Math.round(guess); p.how = 'shifted'; }
    }
    if (p.start != null) floor = p.start;
  });

  // Fazladan söylenenler: zayıf eşleşme ya da başka satırla üst üste binen ses satır açmaz.
  const loose = events.filter((e) => e.line < 0);
  const repeats: PlacedRow[] = [];
  sung.filter((e) => !used.has(e)).forEach((e) => {
    const clash = [...placed.filter((p) => p.how === 'heard'), ...repeats].some((p) => Math.abs(p.start! - e.start) < 1000);
    if (e.conf >= 2 && !clash) repeats.push({ row: e.line, how: 'repeat', start: e.start, end: e.end, conf: e.conf, heard: e.heard });
    else loose.push(e);
  });

  // Zamana göre sıra; zamansız satır sözde kendinden önceki satırın arkasında kalır.
  const out = [...placed.filter((p) => p.start != null), ...repeats].sort((a, b) => a.start! - b.start!);
  placed.filter((p) => p.start == null).forEach((p) => {
    let k = out.length;
    while (k > 0 && !(out[k - 1].how !== 'repeat' && out[k - 1].row < p.row)) k--;
    out.splice(k, 0, p);
  });
  return {
    rows: out, dropped: segments.length - events.length,
    loose: loose.sort((a, b) => a.start - b.start).map((e) => ({ start: e.start, heard: e.heard })),
  };
}

/** Bundan uzun sessizlikte satır, sonraki satırı beklemeden kendi bitişinde kapanır. */
export const GAP_MS = 1500;
export interface FinalRow { row: number; repeat: boolean; start: number | null; end: number | null }

/** Seçilmeyen tekrarlar düşülür; aynı ana düşen satırlar ayrılır, ara müzikten önceki satıra bitiş yazılır. */
export function finalRows(rows: readonly PlacedRow[], keep: (p: PlacedRow) => boolean = () => true): FinalRow[] {
  const kept = rows.filter((p) => p.how !== 'repeat' || keep(p));
  let last = -100;
  const starts = kept.map((p) => {
    if (p.start == null) return null;
    last = Math.max(p.start, last + 100);
    return last;
  });
  return kept.map((p, i) => {
    const start = starts[i];
    const next = starts.slice(i + 1).find((s) => s != null);
    const end = start != null && p.end != null && p.end > start && (next == null || next - p.end >= GAP_MS) ? p.end : null;
    return { row: p.row, repeat: p.how === 'repeat', start, end };
  });
}

/** Yazılı söz kayda ait değilken söz yapılacak duyulan satır. */
export interface HeardLine { start: number; end: number; heard: string }

/** Duyulan her satır, söyleniş sırasıyla. Duyulanı yazılmamış kayıtta eşleştiği satırın metni kullanılır; metni hiç olmayan atlanır. */
export function heardLines(rows: readonly AutoRow[], segments: readonly AutoSegment[], durationMs?: number | null): HeardLine[] {
  const limit = durationMs ?? Infinity;
  const starts = new Set<number>();
  return segments.map((s) => ({
    start: Math.round(s.start * 1000), end: Math.min(Math.round(Math.max(s.end, s.start) * 1000), limit),
    heard: s.heard.trim() || (s.line > 0 ? matchText(rows[s.line - 1]).trim() : ''),
  })).sort((a, b) => a.start - b.start).filter((l) => {
    if (!l.heard || l.start < 0 || l.start >= limit || starts.has(l.start)) return false;
    starts.add(l.start);
    return true;
  });
}

/** Duyulanların çoğu hiçbir satıra uymuyorsa yazılı söz büyük olasılıkla başka bir şarkının ya da yorumun sözüdür. */
export const wrongLyrics = (p: Placement) => p.loose.length >= 4 && p.loose.length > 2 * p.rows.filter((r) => r.how === 'heard').length;

/** Duyulan satırların zamanları; `row` yeni sözdeki satır sırası. */
export const heardTimes = (lines: readonly HeardLine[]) =>
  finalRows(lines.map((l, row): PlacedRow => ({ row, how: 'heard', start: l.start, end: l.end, conf: 3, heard: l.heard })));

/** Bütün satırlar aynı yazıdaysa o yazı, karışıksa null. */
export function scriptOf(texts: readonly string[]): 'cyrl' | 'latn' | null {
  const cyrl = texts.filter((t) => CYRILLIC.test(t)).length;
  return cyrl === 0 ? 'latn' : cyrl === texts.length ? 'cyrl' : null;
}

/** Zamanları kendi satırlarına yazar. Eski kelime zamanları yeni satır zamanına uymayacağı için silinir. */
export function applyFinal(marks: Marks, ids: readonly string[], rows: readonly FinalRow[]): LineMark[] {
  const byId = new Map(ids.map((id, i) => [id, rows[i]]));
  return marks.map((m) => {
    const r = byId.get(m.lineId);
    return r ? { ...m, start: r.start, end: r.end, words: m.words.map(() => ({ s: null, e: null })) } : m;
  });
}

/** Ekrandaki zamanlarla karşılaştırma; iki yöntemi aynı ölçüyle tartmak için. Beşten az ortak satırda null. */
export function compareWith(marks: Marks, rows: readonly PlacedRow[]): { lines: number; near: number; medianMs: number } | null {
  const diffs = rows.filter((p) => p.how === 'heard' && marks[p.row]?.start != null).map((p) => Math.abs(p.start! - marks[p.row].start!));
  if (diffs.length < 5) return null;
  return { lines: diffs.length, near: diffs.filter((d) => d <= 500).length, medianMs: median(diffs) };
}

export const hasWordTimes = (marks: Marks) => marks.some((m) => m.words.some((w) => w.s != null));
