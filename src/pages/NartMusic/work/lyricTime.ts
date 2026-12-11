import type { Timing } from '../../../services/musicService.ts';
import { emptyMarks, marksFrom, toSaveLines, validate } from '../timing/timingModel.ts';

export function lrcTime(ms: number) {
  const minutes = String(Math.floor(ms / 60000)).padStart(2, '0');
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const fraction = String(ms % 1000).padStart(3, '0');
  return `[${minutes}:${seconds}.${fraction.endsWith('0') ? fraction.slice(0, 2) : fraction}]`;
}

export function parseTime(value: string) {
  const m = /^\[?(\d+):([0-5]\d)(?:[.,](\d{1,3}))?\]?$/.exec(value.trim());
  return m ? Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number((m[3] ?? '').padEnd(3, '0')) : NaN;
}

/** Tabloda düz LRC yapıştırma. Ayrıntılı kelime zamanları dosya aktarıcısında işlenir. */
export function readStampedLyrics(input: string) {
  const lines = input.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.some(l => /^\[\d+:/.test(l))) return null;
  const result: { ms: number; text: string }[] = [];
  for (const line of lines) {
    if (/^\[(ar|al|ti|au|by|re|ve|length):[^\]]*\]$/i.test(line)) continue;
    const tags = line.match(/^(?:\[\d+:[0-5]\d(?:[.,]\d{1,3})?\])+/)?.[0];
    if (!tags || /<\d+:/.test(line)) throw new Error('Bu LRC için “LRC / TTML / CSV Aktar” seçeneğini kullanın.');
    const text = line.slice(tags.length).trim();
    if (text) for (const tag of tags.match(/\[[^\]]+\]/g)!) result.push({ ms: parseTime(tag), text });
  }
  return result.sort((a, b) => a.ms - b.ms);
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

export function buildTimes(timing: Timing, rows: TimeRow[], edits: Record<string, string>) {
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
