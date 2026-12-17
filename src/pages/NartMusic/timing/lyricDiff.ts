/**
 * Yazılı söz ile modelin duyduğu arasındaki farklar (React yok). Duyulan metin kaba bir Latin yazımı olduğu için harf harf değil
 * ses iskeleti karşılaştırılır: ünlüler ve birbirine yakın ünsüzler (q/k/g, ş/ç/c/j, t/d) fark sayılmaz. Sonuç yalnız öneridir.
 * Kontrol: `node scripts/check-auto-timing.ts`.
 */
import { convertLine, type ScriptTarget } from '../work/lyricScript.ts';
import type { AutoRow, PlacedRow } from './autoTiming.ts';

export interface HeardAt { start: number; heard: string; differs: boolean }
export interface LyricDiff {
  /** Söz ve tür değişmedikçe aynı kalır; "Böyle Kalsın" kararı bununla saklanır. */
  key: string;
  /** Bu dizenin geçtiği satırlar (aynı yazılmış olanlar birlikte). */
  rows: number[];
  /** Farklı duyulan kelimeler; `text` ana yazısındaki sırası. */
  words: number[];
  heard: HeardAt[];
  /** Kayıttaki okunuş satırı da duyulan gibi yazılmış: fark büyük olasılıkla gerçek. */
  pronAgrees: boolean;
}

/** Editörün düzelttiği dize. `base`: asıl söz düzelir · `own`: yalnız bu kayda bağlanacak yeni sürüme yazılır. */
export interface LyricEdit { rows: number[]; target: 'base' | 'own'; latn: string | null; orig: string | null; pron: string | null }

const GROUPS: [RegExp, string][] = [
  [/kx|xh|hh|kh/g, 'H'], [/qh|gh/g, 'K'], [/şh|sh|ch|jh|zh/g, 'Ş'], [/ts|dz/g, 'S'], [/lh/g, 'L'], [/[şçcj]/g, 'Ş'], [/[qkgğ]/g, 'K'],
  [/[xh]/g, 'H'], [/[sz]/g, 'S'], [/[td]/g, 'T'], [/[bp]/g, 'P'], [/f/g, 'F'], [/[vw]/g, 'W'], [/y/g, 'Y'], [/l/g, 'L'], [/r/g, 'R'], [/m/g, 'M'], [/n/g, 'N'],
];
/** Kelimenin ünsüz iskeleti: "Nısâşa" → "NSŞ". Uzatılan ses (şş, hh) tek sayılır. */
export const skeleton = (t: string) => GROUPS.reduce((s, [from, to]) => s.replace(from, to), t.toLocaleLowerCase('tr').normalize('NFC').replace(/(\p{L})\1+/gu, '$1')).replace(/[^A-ZŞ]/g, '');

const WEAK = 'HWY';
const NEAR = new Set(['KH', 'HK', 'SŞ', 'ŞS', 'MN', 'NM', 'WF', 'FW', 'WP', 'PW']);
const gap = (c: string) => (WEAK.includes(c) ? 0.3 : 1);
const swap = (a: string, b: string) => (a === b ? 0 : NEAR.has(a + b) ? 0.4 : WEAK.includes(a) && WEAK.includes(b) ? 0.4 : 2.1);

const splitWords = (t: string) => t.trim().split(/\s+/).filter(Boolean);

/** Yazılı her kelimeye düşen fark. Duyulanın kelime araları güvenilmez ("sinemağri"), bu yüzden bütün dize birlikte hizalanır. */
export function wordCosts(written: readonly string[], heard: string): number[] {
  const a = written.flatMap((w, k) => [...skeleton(w)].map((c) => ({ c, k })));
  const b = splitWords(heard).flatMap((w, k) => [...skeleton(w)].map((c) => ({ c, k })));
  const cost = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length; i >= 0; i--) {
    for (let j = b.length; j >= 0; j--) {
      if (i === a.length && j === b.length) continue;
      cost[i][j] = Math.min(
        i < a.length && j < b.length ? swap(a[i].c, b[j].c) + cost[i + 1][j + 1] : Infinity,
        i < a.length ? gap(a[i].c) + cost[i + 1][j] : Infinity,
        j < b.length ? gap(b[j].c) + cost[i][j + 1] : Infinity,
      );
    }
  }
  const out = written.map(() => 0);
  const pairs: { k: number; j: number }[] = [];
  const extra: { j: number; near: number }[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && cost[i][j] === swap(a[i].c, b[j].c) + cost[i + 1][j + 1]) {
      out[a[i].k] += swap(a[i].c, b[j].c);
      pairs.push({ k: a[i].k, j });
      i++; j++;
    } else if (i < a.length && cost[i][j] === gap(a[i].c) + cost[i + 1][j]) { out[a[i].k] += gap(a[i].c); i++; } else { extra.push({ j, near: i > 0 ? a[i - 1].k : 0 }); j++; }
  }
  // Fazladan duyulan ses, duyulan kelimenin geri kalanı hangi yazılı kelimeye denk geliyorsa ona yazılır ("Nısaşer" → "Nısâşa").
  extra.forEach((e) => {
    const peers = pairs.filter((p) => b[p.j].k === b[e.j].k).sort((x, y) => Math.abs(x.j - e.j) - Math.abs(y.j - e.j));
    const k = peers[0]?.k ?? e.near;
    if (out.length) out[k] += gap(b[e.j].c);
  });
  return out;
}

const CYRILLIC = /[Ѐ-ӿ]/;
/** Bir tam ünsüz farkı; yalnız zayıf sesler (h, w, y) birikince sayılmaz. */
const LIMIT = 0.99;

/** Bir dizedeki farklı kelimeler. Latin yazı ile Kiril'den çıkan okunuştan hangisi duyulana yakınsa o esas alınır. */
export function differingWords(row: AutoRow, heard: string): number[] {
  if (!heard.trim() || CYRILLIC.test(heard)) return [];
  const n = splitWords(row.text).length;
  const forms = [row.latn, row.orig ? convertLine(row.orig, 'pron') : null].filter((t): t is string => !!t?.trim() && !CYRILLIC.test(t))
    .map(splitWords).map((w) => ({ w, costs: wordCosts(w, heard) }));
  const same = forms.filter((f) => f.w.length === n);
  const pick = (same.length ? same : forms).sort((x, y) => x.costs.reduce((p, c) => p + c, 0) - y.costs.reduce((p, c) => p + c, 0))[0];
  if (!pick) return [];
  const hits = pick.costs.flatMap((c, i) => (c >= LIMIT ? [i] : []));
  // Kelime sayısı tutmuyorsa hangi kelime olduğu söylenemez; dize yine de listelenir.
  return pick.w.length === n ? hits : hits.length ? [-1] : [];
}

/** Aynı yazılmış dizeler birlikte; söylenişlerin en az yarısında farklı duyulan kelimeler. */
export function findDiffs(rows: readonly AutoRow[], placed: readonly PlacedRow[]): LyricDiff[] {
  const groups = new Map<string, LyricDiff & { hits: number[][] }>();
  const keyOf = (r: AutoRow) => `${r.latn ?? ''}|${r.orig ?? ''}|${r.text}`.toLocaleLowerCase('tr').replace(/[^\p{L}|]+/gu, ' ').trim();
  rows.forEach((r, i) => {
    const key = keyOf(r);
    const g = groups.get(key);
    if (g) g.rows.push(i); else groups.set(key, { key, rows: [i], words: [], heard: [], hits: [], pronAgrees: false });
  });
  placed.forEach((p) => {
    if (p.start == null || !p.heard.trim()) return;
    const g = groups.get(keyOf(rows[p.row]))!;
    const hit = differingWords(rows[p.row], p.heard);
    g.hits.push(hit);
    g.heard.push({ start: p.start, heard: p.heard, differs: hit.length > 0 });
  });
  return [...groups.values()].flatMap(({ hits, ...g }) => {
    const times = new Map<number, number>();
    hits.flat().forEach((w) => times.set(w, (times.get(w) ?? 0) + 1));
    const words = [...times].filter(([, c]) => c * 2 >= hits.length).map(([w]) => w).sort((a, b) => a - b);
    if (!words.length) return [];
    const pron = splitWords(rows[g.rows[0]].pron ?? '');
    const said = g.heard.find((h) => h.differs)!.heard;
    const costs = pron.length === splitWords(rows[g.rows[0]].text).length ? wordCosts(pron, said) : [];
    return [{ ...g, words, pronAgrees: words.some((w) => costs[w] != null && costs[w] < LIMIT) }];
  });
}

/**
 * Kiril satırda değişen kelimeleri Latin yazıya ya da okunuşa taşır; elle yazılmış öbür kelimeler korunur.
 * Kelime sayıları tutmuyorsa bütün satır yeniden çevrilir.
 */
export function carryWords(before: string, after: string, other: string, target: ScriptTarget): string {
  const [a, b, o] = [before, after, other].map(splitWords);
  if (a.length !== b.length || a.length !== o.length) return convertLine(after.trim(), target);
  return b.map((w, i) => (w === a[i] ? o[i] : convertLine(w, target))).join(' ');
}

/** Düzeltilen dizeler yerine yazılır; tekrar için çoğaltılan satır da düzeltilmiş hâliyle gelir. */
export function editLines<T extends { latn?: string | null; orig?: string | null; pron?: string | null }>(
  lines: readonly T[], edits: readonly LyricEdit[], target: LyricEdit['target'],
): T[] {
  const byRow = new Map(edits.filter((e) => e.target === target).flatMap((e) => e.rows.map((r) => [r, e] as const)));
  return lines.map((l, i) => {
    const e = byRow.get(i);
    return e ? { ...l, latn: e.latn, orig: e.orig, pron: e.pron } : l;
  });
}
