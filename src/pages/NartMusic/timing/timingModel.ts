/**
 * Zamanlama editörünün saf mantığı (React yok, tarayıcı yok): işaretler, geri al / yinele, toplu kaydırma,
 * istemci doğrulaması ve önizleme için satır bulucu ile kelime dolgusu.
 *
 * Satır bulucu ve kelime dolgusu uygulamadaki oynatıcının (Flutter) kopyasıdır; ikisi aynı altın dosyadan geçer:
 * golden/lyrics-finder.golden.json, kontrol: `node scripts/check-music-timing.ts`.
 * Doğrulama kuralları sunucudaki TimingValidator ile aynıdır; son söz sunucunundur.
 */

// ── işaretler ──────────────────────────────────────────────

/** Kelime işareti. e boşsa kelime bir sonraki kelimenin başında (son kelimede satır sonunda) biter. */
export interface WordMark { s: number | null; e: number | null }
/** Satır işareti. end boşsa satır bir sonraki satırın başında biter (sonuncuda başlangıç + 4 sn ya da kayıt sonu). */
export interface LineMark { lineId: string; start: number | null; end: number | null; words: WordMark[] }
export type Marks = readonly LineMark[];

/** Editörün bildiği satır: kimlik ve Kiril kelime sayısı. */
export interface LineInfo { lineId: string; wordCount: number }

export const LAST_LINE_MS = 4000;

export function emptyMarks(lines: readonly LineInfo[]): LineMark[] {
  return lines.map((l) => ({ lineId: l.lineId, start: null, end: null, words: Array.from({ length: l.wordCount }, () => ({ s: null, e: null })) }));
}

/** Sunucudaki zamanlamadan işaret. Kelime zamanı sunucuda hep s/e çiftidir; bitiş bir sonraki kelimenin başıysa boş bırakılır. */
export function marksFrom(
  lines: readonly (LineInfo & { startMs?: number | null; endMs?: number | null; wordTimes?: { i: number; s: number; e: number }[] | null })[],
): LineMark[] {
  return lines.map((l, idx) => {
    const words: WordMark[] = Array.from({ length: l.wordCount }, () => ({ s: null, e: null }));
    (l.wordTimes ?? []).forEach((w) => { if (w.i >= 0 && w.i < words.length) words[w.i] = { s: w.s, e: w.e }; });
    words.forEach((w, k) => {
      const nextS = words[k + 1]?.s;
      if (w.e != null && ((nextS != null && w.e === nextS) || (k === words.length - 1 && w.e === l.endMs))) w.e = null;
    });
    const nextStart = lines[idx + 1]?.startMs;
    const end = l.endMs != null && nextStart != null && l.endMs === nextStart ? null : l.endMs ?? null;
    return { lineId: l.lineId, start: l.startMs ?? null, end, words };
  });
}

export function lineEnd(marks: Marks, i: number, durationMs?: number | null): number | null {
  const m = marks[i];
  if (!m || m.start == null) return null;
  if (m.end != null) return m.end;
  const next = marks.slice(i + 1).find((x) => x.start != null)?.start;
  if (next != null && next > m.start) return next;
  const fallback = m.start + LAST_LINE_MS;
  return durationMs ? Math.min(fallback, durationMs) : fallback;
}

export function wordEnd(marks: Marks, i: number, k: number, durationMs?: number | null): number | null {
  const w = marks[i]?.words[k];
  if (!w || w.s == null) return null;
  if (w.e != null) return w.e;
  const next = marks[i].words[k + 1]?.s;
  if (next != null) return next;
  return lineEnd(marks, i, durationMs);
}

const wordsComplete = (m: LineMark) => m.words.length > 0 && m.words.every((w) => w.s != null);

/** Sunucuya gidecek biçim: yalnız başlangıcı olan satırlar; kelime zamanı yalnız bütün kelimeler işaretliyse. */
export function toSaveLines(marks: Marks, durationMs?: number | null) {
  return marks.flatMap((m, i) => {
    if (m.start == null) return [];
    const end = lineEnd(marks, i, durationMs)!;
    const words = wordsComplete(m) ? m.words.map((w, k) => ({ i: k, s: w.s!, e: wordEnd(marks, i, k, durationMs)! })) : [];
    return [{ lineId: m.lineId, startMs: Math.round(m.start), endMs: Math.round(end), words: words.map((w) => ({ i: w.i, s: Math.round(w.s), e: Math.round(w.e) })) }];
  });
}

// ── düzenleme komutları (hepsi yeni dizi döndürür) ──────────

const clamp0 = (v: number) => Math.max(0, Math.round(v));
const withLine = (marks: Marks, i: number, fn: (m: LineMark) => LineMark): LineMark[] =>
  marks.map((m, k) => (k === i ? fn(m) : m));

/** Enter: satır başı. Önceki satırın bitişi yoksa ya da bu başlangıçtan sonraysa boşaltılır (bir sonraki satırın başında biter). */
export function markLineStart(marks: Marks, i: number, t: number): LineMark[] {
  const next = withLine(marks, i, (m) => ({ ...m, start: clamp0(t), end: m.end != null && m.end <= t ? null : m.end }));
  if (i > 0 && next[i - 1].end != null && next[i - 1].end! > t) next[i - 1] = { ...next[i - 1], end: null };
  return next;
}

/** E: satır sonu (ara müzikten önce satırı erken bitirmek için). */
export function markLineEnd(marks: Marks, i: number, t: number): LineMark[] {
  return withLine(marks, i, (m) => ({ ...m, end: clamp0(t) }));
}

/** K: kelime başı. Önceki kelimenin açık bitişi bu başlangıçtan sonraysa boşaltılır. */
export function markWord(marks: Marks, i: number, k: number, t: number): LineMark[] {
  return withLine(marks, i, (m) => ({
    ...m,
    words: m.words.map((w, j) => {
      if (j === k) return { s: clamp0(t), e: w.e != null && w.e <= t ? null : w.e };
      if (j === k - 1 && w.e != null && w.e > t) return { ...w, e: null };
      return w;
    }),
  }));
}

export type Target = { line: number; word: number | null; edge: 'start' | 'end' };

/** Ok tuşu: seçili işareti kaydır. Kelime kaydırılırken satır sınırı korunmaz; doğrulama uyarır. */
export function nudge(marks: Marks, target: Target, delta: number): LineMark[] {
  const { line, word, edge } = target;
  return withLine(marks, line, (m) => {
    if (word != null) {
      return { ...m, words: m.words.map((w, j) => (j === word && w.s != null ? { ...w, s: clamp0(w.s + delta) } : w)) };
    }
    if (edge === 'end') return m.end != null ? { ...m, end: clamp0(m.end + delta) } : m;
    return m.start != null ? { ...m, start: clamp0(m.start + delta) } : m;
  });
}

/** Toplu kaydırma: verilen satırların (boşsa hepsinin) satır ve kelime zamanları birlikte kayar. */
export function shift(marks: Marks, delta: number, lines?: readonly number[] | null): LineMark[] {
  const pick = lines ? new Set(lines) : null;
  const mv = (v: number | null) => (v == null ? null : clamp0(v + delta));
  return marks.map((m, i) => (pick && !pick.has(i) ? m : {
    ...m, start: mv(m.start), end: mv(m.end), words: m.words.map((w) => ({ s: mv(w.s), e: mv(w.e) })),
  }));
}

export function clearLine(marks: Marks, i: number): LineMark[] {
  return withLine(marks, i, (m) => ({ ...m, start: null, end: null, words: m.words.map(() => ({ s: null, e: null })) }));
}

/** R: bu satır ve ardından gelenlerin zamanları silinir; önceki satırlar olduğu gibi kalır. */
export function clearFrom(marks: Marks, from: number): LineMark[] {
  return marks.map((m, i) => (i < from ? m : clearLine([m], 0)[0]));
}

/** Dalga formuna tıklanınca seçilecek satır. Seçili satır henüz zamansızsa işaretlenmeyi bekliyordur, seçim değişmez. */
export function lineAtClick(marks: Marks, selected: number, t: number): number {
  if (marks[selected]?.start == null) return selected;
  let found = selected;
  let best = -1;
  marks.forEach((m, i) => { if (m.start != null && m.start <= t && m.start >= best) { best = m.start; found = i; } });
  return found;
}

export function clearWords(marks: Marks, i: number): LineMark[] {
  return withLine(marks, i, (m) => ({ ...m, words: m.words.map(() => ({ s: null, e: null })) }));
}

/** Satırın başlangıcı ve bitişi belli ise kelimelere karakter uzunluğuna göre başlangıç zamanı dağıtır (ince ayar için başlangıç noktası). */
export function distributeWordsEvenly(
  marks: Marks,
  i: number,
  wordsTexts: readonly string[],
  durationMs?: number | null,
): LineMark[] {
  const m = marks[i];
  if (!m || m.start == null || m.words.length === 0) return [...marks];
  const end = lineEnd(marks, i, durationMs);
  if (end == null || end <= m.start) return [...marks];
  const totalSpan = end - m.start;
  const weights = m.words.map((_, k) => Math.max(1, (wordsTexts[k] ?? '').length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalSpan < m.words.length) return [...marks];

  // Kapanış içinde daralma kaybolmasın diye sayı olarak tutulur.
  const lineStart: number = m.start;
  let cursor = lineStart;
  const nextWords: WordMark[] = m.words.map((_, k) => {
    const start = Math.round(cursor);
    cursor += (weights[k] / totalWeight) * totalSpan;
    // Ardışık kelimeler arasında en az 1 ms boşluk kalsın ki doğrulama sıfır süre hatası vermesin.
    const clamped = k === 0 ? lineStart : Math.min(end - (m.words.length - k), Math.max(start, lineStart + k));
    return { s: clamped, e: null };
  });
  // Monotonik artan olduğundan emin ol.
  for (let k = 1; k < nextWords.length; k++) {
    if (nextWords[k].s! <= nextWords[k - 1].s!) {
      nextWords[k] = { s: Math.min(end - (nextWords.length - k), nextWords[k - 1].s! + 1), e: null };
    }
  }
  return withLine(marks, i, (line) => ({ ...line, words: nextWords }));
}

export function sameMarks(a: Marks, b: Marks): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ── geri al / yinele ────────────────────────────────────────

export const HISTORY_LIMIT = 500;
/** Art arda aynı işarete yapılan ok tuşu kaydırmaları bu süre içinde tek adım sayılır. */
export const MERGE_WINDOW_MS = 1500;

export interface History { past: Marks[]; present: Marks; future: Marks[]; mergeKey: string | null; mergeAt: number }

export const historyOf = (present: Marks): History => ({ past: [], present, future: [], mergeKey: null, mergeAt: 0 });

/** Yeni durumu ekler. mergeKey aynıysa ve süre geçmediyse önceki adımla birleşir (geri al tek seferde döner). */
export function push(h: History, next: Marks, mergeKey: string | null = null, now = Date.now()): History {
  if (next === h.present || sameMarks(next, h.present)) return h;
  if (mergeKey && mergeKey === h.mergeKey && now - h.mergeAt <= MERGE_WINDOW_MS) {
    return { ...h, present: next, future: [], mergeAt: now };
  }
  const past = [...h.past, h.present];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, present: next, future: [], mergeKey, mergeAt: now };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], mergeKey: null, mergeAt: 0 };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), mergeKey: null, mergeAt: 0 };
}

// ── doğrulama (sunucudaki TimingValidator kuralları) ────────

export interface Issue { rule: string; line: number; word: number | null; level: 'error' | 'warning'; message: string }

export function validate(marks: Marks, durationMs?: number | null): Issue[] {
  const out: Issue[] = [];
  let prevStart = -1;
  let prevEnd = -1;
  marks.forEach((m, i) => {
    if (m.start == null) return;
    const at = `${i + 1}. satır`;
    const end = lineEnd(marks, i, durationMs)!;
    if (end <= m.start) out.push({ rule: 'range', line: i, word: null, level: 'error', message: `${at}: bitiş başlangıçtan sonra olmalı.` });
    if (durationMs && end > durationMs) out.push({ rule: 'range', line: i, word: null, level: 'error', message: `${at}: bitiş kaydın süresini aşıyor.` });
    if (m.start < prevStart) out.push({ rule: 'order', line: i, word: null, level: 'error', message: `${at} bir önceki satırdan önce başlıyor.` });
    else if (m.start < prevEnd) out.push({ rule: 'overlap', line: i, word: null, level: 'warning', message: `${at} bir önceki satırla çakışıyor.` });
    prevStart = m.start;
    prevEnd = end;

    const marked = m.words.filter((w) => w.s != null).length;
    if (marked > 0 && marked < m.words.length) {
      out.push({ rule: 'word_partial', line: i, word: null, level: 'warning', message: `${at}: ${m.words.length} kelimeden ${marked} tanesi işaretli; kelime zamanı kaydedilmez.` });
    }
    if (!wordsComplete(m)) return;
    let prevWordEnd = -1;
    m.words.forEach((w, k) => {
      const wat = `${at}, ${k + 1}. kelime`;
      const s = w.s!;
      const e = wordEnd(marks, i, k, durationMs)!;
      if (e <= s) out.push({ rule: 'word_duration', line: i, word: k, level: 'error', message: `${wat}: süresi sıfır ya da eksi.` });
      if (s < m.start! || e > end) out.push({ rule: 'word_outside', line: i, word: k, level: 'error', message: `${wat} satırın dışında.` });
      if (s < prevWordEnd) out.push({ rule: 'word_order', line: i, word: k, level: 'error', message: `${wat} öncekiyle çakışıyor.` });
      prevWordEnd = e;
    });
  });
  return out;
}

// ── önizleme: satır bulucu ve kelime dolgusu (oynatıcıyla ortak altın dosya) ──

export interface FinderWord { s: number; e: number }
export interface FinderLine { startMs: number; endMs: number; words: FinderWord[] }
export interface Found {
  /** Ekranda vurgulanan satır; ilk satırdan önce -1. */
  line: number;
  /** Satırın kendi süresi içinde mi (false: satırlar arası boşluk). */
  active: boolean;
  /** Bir sonraki satıra kalan süre (son satırdan sonra null). */
  nextInMs: number | null;
}

/** Başlangıca göre sıralı satırlarda ikili arama: başlangıcı t'den küçük ya da eşit son satır. */
export function findLine(lines: readonly FinderLine[], t: number): Found {
  let lo = 0;
  let hi = lines.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].startMs <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  const next = lines[idx + 1];
  return {
    line: idx,
    active: idx >= 0 && t < lines[idx].endMs,
    nextInMs: next ? next.startMs - t : null,
  };
}

const ratio = (t: number, s: number, e: number) => (t <= s ? 0 : t >= e ? 1 : (t - s) / (e - s));

/** Kelime başına dolgu oranı 0..1. Kelime zamanı yoksa satırın tamamı tek oranla dolar (dizi tek elemanlı). */
export function wordFills(line: FinderLine, t: number): number[] {
  if (!line.words.length) return [ratio(t, line.startMs, line.endMs)];
  return line.words.map((w) => ratio(t, w.s, w.e));
}

/** Editörün işaretlerinden önizleme satırları (başlangıcı olmayan satır atlanır; index eşlemesi döner). */
export function finderLines(marks: Marks, durationMs?: number | null): { lines: FinderLine[]; index: number[] } {
  const lines: FinderLine[] = [];
  const index: number[] = [];
  toSaveLines(marks, durationMs).forEach((l) => {
    index.push(marks.findIndex((m) => m.lineId === l.lineId));
    lines.push({ startMs: l.startMs, endMs: l.endMs, words: l.words.map((w) => ({ s: w.s, e: w.e })) });
  });
  const order = lines.map((_, k) => k).sort((a, b) => lines[a].startMs - lines[b].startMs);
  return { lines: order.map((k) => lines[k]), index: order.map((k) => index[k]) };
}
