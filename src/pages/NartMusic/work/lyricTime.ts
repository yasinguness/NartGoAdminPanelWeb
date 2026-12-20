import type { Timing } from '../../../services/musicService.ts';
import { emptyMarks, marksFrom, toSaveLines, validate, type LineMark } from '../timing/timingModel.ts';

export function lrcTime(ms: number) {
  const minutes = String(Math.floor(ms / 60000)).padStart(2, '0');
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const fraction = String(ms % 1000).padStart(3, '0');
  return `[${minutes}:${seconds}.${fraction.endsWith('0') ? fraction.slice(0, 2) : fraction}]`;
}

export function parseTime(value: string) {
  const m = /^\[?(\d+):([0-5]?\d)(?:[.,:](\d{1,3}))?\]?$/.exec(value.trim());
  return m ? Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number((m[3] ?? '').padEnd(3, '0')) : NaN;
}

export interface StampedLine {
  ms: number;
  text: string;
  source: number;
  end?: number;
  words?: { s: number; e: number | null }[];
}

/** Aynı okuyucu yapıştırma, dosya ve stüdyo için kullanılır. Boş zaman etiketi önceki dizenin bitişidir. */
export function readStampedLyrics(input: string): StampedLine[] | null {
  const lines = input.split(/\r?\n/);
  if (!lines.some(l => /^\s*\[\d+:/.test(l))) return null;
  const result: StampedLine[] = [];
  const offset = Number(input.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$/im)?.[1] ?? 0);
  lines.forEach((raw, source) => {
    const line = raw.trim();
    if (!line || /^\[[a-z#][\w#-]*:.*\]$/i.test(line) || /^```(?:lrc)?$/i.test(line)) return;
    const fail = (reason: string) => new Error(`${source + 1}. satır: ${reason}`);
    const tags = line.match(/^(?:\[\d+:[0-5]?\d(?:[.,:]\d{1,3})?\]\s*)+/)?.[0];
    if (!tags) throw fail('Satırın başına [00:12.40] biçiminde zaman yazın.');
    const starts = [...tags.matchAll(/\[([^\]]+)\]/g)].map(t => parseTime(t[1]));
    const body = line.slice(tags.length).trim();
    const points = [...body.matchAll(/<(\d+:[0-5]?\d(?:[.,:]\d{1,3})?)>/g)];
    if (/<\d+:/.test(body.replace(/<\d+:[0-5]?\d(?:[.,:]\d{1,3})?>/g, ''))) throw fail('Kelime zamanı <00:12.40> biçiminde olmalı.');
    const lead = body.slice(0, points[0]?.index ?? body.length).trim();
    const pieces = points.map((point, i) => ({
      time: parseTime(point[1]),
      word: body.slice(point.index! + point[0].length, points[i + 1]?.index).trim(),
    }));
    const text = [lead, ...pieces.map(p => p.word)].filter(Boolean).join(' ');
    const marked = pieces.filter(p => p.word);
    for (const start of starts) {
      const ms = start + offset;
      if (ms < 0) throw fail('Zaman kaydın başlangıcından önce.');
      const entry: StampedLine = { ms, text, source };
      const delta = ms - starts[0];
      if (marked.length && !lead && marked.every(p => !/\s/.test(p.word))) {
        entry.words = pieces.flatMap((p, i) => {
          if (!p.word) return [];
          const s = p.time + delta;
          const e = pieces[i + 1] ? pieces[i + 1].time + delta : null;
          if (s < ms || (e != null && e <= s)) throw fail('Kelime zamanlarını ve sırasını kontrol edin.');
          return [{ s, e }];
        });
      }
      const last = pieces[pieces.length - 1];
      if (last && !last.word && text) entry.end = last.time + delta;
      result.push(entry);
    }
  });
  result.sort((a, b) => a.ms - b.ms);
  return result.filter((row, i) => {
    if (!row.text) return false;
    const next = result[i + 1];
    if (next && !next.text && next.ms > row.ms && row.end == null) row.end = next.ms;
    return true;
  });
}

/** Kelimeleri yalnız metin ve kelime sayısı uyuştuğunda zamanla. */
export function stampedMark(mark: LineMark, line: StampedLine, text: string): LineMark {
  const same = line.text.trim() === text.trim() && line.words?.length === mark.words.length;
  return {
    ...mark, start: line.ms, end: line.end ?? null,
    words: mark.words.map((_, i) => same ? { ...line.words![i] } : { s: null, e: null }),
  };
}

/** Bir yazıda karşılığı olmayan satırın yerini tutar; kaydedilirken o yazı boş kalır. */
export const BLANK_LINE = '-';
export interface LayeredLyrics { latn: string; orig: string; tr: string; en: string; skipped: number }
const CYRILLIC = /[\u0400-\u04FF]/;

/**
 * Tek LRC'de birden çok yazı: aynı zamanı paylaşan satırlar bir dizedir. Kiril harfli satır Kiril'e; Latin harfliler
 * sırayla Latin, Türkçe çeviri ve İngilizce çeviriye gider. Aynı zamanda tek satır varsa (sıradan LRC) null döner.
 * Zaman etiketi ana sütunda kalır, böylece kaydedilirken kullanılabilir.
 */
export function splitLayeredLrc(input: string): LayeredLyrics | null {
  let timed: ReturnType<typeof readStampedLyrics>;
  try { timed = readStampedLyrics(input); } catch { return null; }
  if (!timed) return null;
  const groups = new Map<number, string[]>();
  for (const l of timed) groups.set(l.ms, [...(groups.get(l.ms) ?? []), l.text]);
  if (groups.size === timed.length) return null;
  let skipped = 0;
  const rows = [...groups].map(([ms, texts]) => {
    const cyrl = texts.filter((t) => CYRILLIC.test(t));
    const latin = texts.filter((t) => !CYRILLIC.test(t));
    skipped += Math.max(0, cyrl.length - 1) + Math.max(0, latin.length - 3);
    return { ms, orig: cyrl[0], latn: latin[0], tr: latin[1], en: latin[2] };
  });
  const main = rows.some((r) => r.latn) ? 'latn' : 'orig';
  const column = (k: 'latn' | 'orig' | 'tr' | 'en') => (rows.some((r) => r[k])
    ? rows.map((r) => `${k === main ? `${lrcTime(r.ms)} ` : ''}${r[k] ?? BLANK_LINE}`).join('\n') : '');
  return { latn: column('latn'), orig: column('orig'), tr: column('tr'), en: column('en'), skipped };
}

interface TimeRow { key: string; id?: string; latn: string; orig: string }

/** Kayıtlı zamanlaması olan satırların sırası, metni ya da zamanı değiştiyse zamanlama da birlikte kaydedilmeli. */
export function needsTimingSync(timing: Timing, rows: TimeRow[], edits: Record<string, string>) {
  if (Object.keys(edits).length > 0) return true;
  const timedLines = timing.lines.filter(l => l.startMs != null);
  if (!timedLines.length) return false;
  const byId = new Map(timedLines.map((l, order) => [l.lineId, { line: l, order }]));
  let lastOrder = -1;
  for (const r of rows) {
    const prev = r.id ? byId.get(r.id) : undefined;
    if (!prev) continue;
    if (prev.order < lastOrder) return true;
    lastOrder = prev.order;
    const text = (timing.baseScript === 'cyrl' ? r.orig : r.latn).trim();
    if (prev.line.words.length > 0 && prev.line.text.trim() !== text) return true;
  }
  return false;
}

export function buildTimes(timing: Timing, rows: TimeRow[], edits: Record<string, string>, imported: Record<string, StampedLine> = {}) {
  const original = marksFrom(timing.lines.map(l => ({ ...l, wordCount: l.words.length })));
  const byId = new Map(timing.lines.map((l, i) => [l.lineId, { line: l, mark: original[i] }]));
  const marks = rows.map(r => {
    const old = r.id ? byId.get(r.id) : undefined;
    const text = (timing.baseScript === 'cyrl' ? r.orig : r.latn).trim();
    const blank = emptyMarks([{ lineId: r.key, wordCount: text.split(/\s+/).filter(Boolean).length }])[0];
    const source = old?.mark ?? blank;
    const input = edits[r.key];
    const start = input === undefined ? source.start : input.trim() ? parseTime(input) : null;
    if (start !== null && !Number.isFinite(start)) throw new Error('Zamanı [00:15.00] biçiminde girin.');
    if (start == null) return blank;
    const lrc = imported[r.key];
    if (lrc && start === lrc.ms) return stampedMark(blank, lrc, text);
    const delta = start - (source.start ?? start);
    const words = old?.line.text.trim() === text ? source.words : blank.words;
    return { lineId: r.key, start, end: source.end == null ? null : source.end + delta,
      words: words.map(w => ({ s: w.s == null ? null : w.s + delta, e: w.e == null ? null : w.e + delta })) };
  });
  const issue = validate(marks, timing.durationMs).find(i => i.level === 'error');
  if (issue) throw new Error(issue.message);
  const positions = new Map(rows.map((r, i) => [r.key, i]));
  return toSaveLines(marks, timing.durationMs).map(({ lineId, ...time }) => ({ row: positions.get(lineId)!, ...time }));
}
