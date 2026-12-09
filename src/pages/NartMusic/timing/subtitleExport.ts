import { lineEnd, wordEnd, type Marks } from './timingModel';
import type { LyricVersion, Timing, Work } from '../../../services/musicService';

/** [mm:ss.xx] biçimi (LRC için). */
export function fmtLrcTime(ms: number): string {
  const cs = Math.max(0, Math.round(ms / 10));
  const m = Math.floor(cs / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** HH:MM:SS,mmm biçimi (SRT için). */
export function fmtSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1000);
  const rem = safe % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

/** Zamanlanmış satırlardan LRC üretir (kelime zamanı varsa enhanced `<mm:ss.xx>` destekli). */
export function exportTimingLrc(timing: Timing, marks: Marks, durationMs?: number | null, enhanced = true, title?: string): string {
  const out: string[] = [];
  if (title) out.push(`[ti:${title}]`);
  timing.lines.forEach((l, i) => {
    const m = marks[i];
    if (!m || m.start == null) return;
    const head = `[${fmtLrcTime(m.start)}]`;
    const allWordsTimed = enhanced && m.words.length > 0 && m.words.every((w) => w.s != null);
    if (allWordsTimed) {
      const body = l.words.map((w, k) => `<${fmtLrcTime(m.words[k].s!)}>${w}`).join(' ');
      out.push(`${head}${body}`);
    } else {
      out.push(`${head}${l.text}`);
    }
    const end = lineEnd(marks, i, durationMs);
    const nextStart = marks.slice(i + 1).find((x) => x.start != null)?.start;
    if (end != null && (nextStart == null || end < nextStart)) {
      out.push(`[${fmtLrcTime(end)}]`);
    }
  });
  return out.join('\n');
}

/** Zamanlanmış satırlardan SRT altyazı dosyası üretir. */
export function exportTimingSrt(timing: Timing, marks: Marks, durationMs?: number | null, includePron = true): string {
  const blocks: string[] = [];
  let seq = 1;
  timing.lines.forEach((l, i) => {
    const m = marks[i];
    if (!m || m.start == null) return;
    const end = lineEnd(marks, i, durationMs);
    if (end == null || end <= m.start) return;
    const text = includePron && l.pron ? `${l.text}\n${l.pron}` : l.text;
    blocks.push(`${seq++}\n${fmtSrtTime(m.start)} --> ${fmtSrtTime(end)}\n${text}`);
  });
  return blocks.join('\n\n');
}

/** NartGo Wered yapısal JSON dışa aktarımı (oynatıcı ve yedekleme ile uyumlu). */
export function exportTimingJson(
  timing: Timing,
  marks: Marks,
  durationMs?: number | null,
  work?: Work,
  version?: LyricVersion,
): string {
  const byId = new Map((version?.lines ?? []).map((l) => [l.id, l]));
  const lines = timing.lines.map((l, i) => {
    const m = marks[i];
    const startMs = m?.start ?? null;
    const endMs = startMs != null ? lineEnd(marks, i, durationMs) : null;
    const allWords = m && m.words.length > 0 && m.words.every((w) => w.s != null);
    const vLine = byId.get(l.lineId);
    return {
      id: l.lineId,
      seq: l.seq,
      section: l.section ?? 'verse',
      startMs,
      endMs,
      text: l.text,
      latn: l.latn ?? null,
      orig: l.orig ?? null,
      pron: l.pron ?? null,
      tr: vLine?.tr?.text ?? null,
      en: vLine?.en?.text ?? null,
      words: allWords
        ? l.words.map((w, k) => ({
          i: k,
          text: w,
          pron: l.pronWords[k] ?? null,
          s: m.words[k].s!,
          e: wordEnd(marks, i, k, durationMs)!,
        }))
        : [],
    };
  });
  return JSON.stringify(
    {
      schema: 1,
      workId: work?.id ?? null,
      title: work?.titleCyrl ?? null,
      recordingId: timing.recordingId,
      lyricVersionId: timing.lyricVersionId,
      durationMs: durationMs ?? null,
      sync: timing.sync,
      lines,
    },
    null,
    2,
  );
}

/** Söz sürümünü CSV olarak dışa aktarır (ImportDialog ile birebir uyumlu). */
export function exportLyricsCsv(version: LyricVersion): string {
  const esc = (v?: string | null) => {
    const s = (v ?? '').replace(/"/g, '""');
    return /[;"\n\r]/.test(s) ? `"${s}"` : s;
  };
  // "metin" sürümün ana yazısıdır; içe aktarmada bu sütun okunur, öbür yazı bilgi içindir.
  const cyrl = version.baseScript === 'cyrl';
  const header = `metin;${cyrl ? 'latin' : 'kiril'};okunus;tr;en;bolum`;
  const rows = version.lines.map((l) => {
    const [base, other] = cyrl ? [l.orig, l.latn] : [l.latn, l.orig];
    return [esc(base?.text), esc(other?.text), esc(l.pron?.text), esc(l.tr?.text), esc(l.en?.text), esc(l.section ?? 'verse')].join(';');
  });
  return [header, ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
