/**
 * Söz denetimi: kaydı durdurmaz, editöre yalnız bakılması gereken satırları gösterir.
 * Yazı karşılaştırması (Kiril ile Latin) yalnız harf çevirisi kuralı olan metinde yapılır.
 */
import { convertLine, fixPalochka, hasWesternLetters } from './lyricScript.ts';
import { BLANK_LINE } from './lyricTime.ts';

export type AuditField = 'latn' | 'orig' | 'pron' | 'tr' | 'en';
export type AuditRow = Record<AuditField, string>;
export type AuditKind = 'alphabet' | 'shift' | 'mismatch' | 'words' | 'repeat' | 'missing' | 'translation';
export interface AuditFinding {
  kind: AuditKind; row: number; field: AuditField; message: string;
  /** Güvenle uygulanabilen düzeltme: satırın yeni metni. */
  fix?: string;
}

export const AUDIT_LABEL: Record<AuditKind, string> = {
  alphabet: 'Karışık Alfabe', shift: 'Kayan Satır', mismatch: 'Tutmayan Yazı', words: 'Kelime Sayısı', repeat: 'Farklı Yazılmış Tekrar',
  missing: 'Eksik Satır', translation: 'Çeviri',
};
const NAME: Record<AuditField, string> = { latn: 'Latin yazı', orig: 'Kiril söz', pron: 'Türkçe okunuş', tr: 'Türkçe çeviri', en: 'İngilizce çeviri' };

const CYRL = /[Ѐ-ӿ]/;
const LATN = /\p{Script=Latin}/u;
const TO_CYRL: Record<string, string> = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У' };
const TO_LATN = Object.fromEntries(Object.entries(TO_CYRL).map(([l, c]) => [c, l]));

const filled = (t: string) => !!t.trim() && t.trim() !== BLANK_LINE;
/** Yalnız tamamı Kiril olan dizeleri taşı. Farklı bir Kiril metnini asla ezme. */
export function moveCyrillic<T extends Pick<AuditRow, 'latn' | 'orig'>>(row: T): T {
  const text = row.latn.trim();
  if (!CYRL.test(text) || LATN.test(text) || (filled(row.orig) && row.orig.trim() !== text)) return row;
  return { ...row, orig: text, latn: '' };
}

const wordsOf = (t: string) => t.trim().split(/[\s,.\-–—]+/).filter((w) => /\p{L}/u.test(w));

/** Aynı kelimede iki alfabenin harfleri varsa görünüşü aynı olan harfleri kelimenin alfabesine çevirir. */
export function fixMixedWords(line: string, script: 'cyrl' | 'latn'): string {
  const base = script === 'cyrl' ? fixPalochka(line) : line;
  const map = script === 'cyrl' ? TO_CYRL : TO_LATN;
  return base.replace(/[\p{L}\p{M}]+/gu, (w) => {
    if (!CYRL.test(w) || !LATN.test(w)) return w;
    const fixed = [...w].map((c) => map[c] ?? c).join('');
    return CYRL.test(fixed) && LATN.test(fixed) ? w : fixed;
  });
}
const isMixed = (line: string) => (line.match(/[\p{L}\p{M}]+/gu) ?? []).some((w) => CYRL.test(w) && LATN.test(w));

/** Karşılaştırma biçimi: noktalama, kesme, şapka ve büyük harf farkı sayılmaz. */
const plain = (t: string) => t.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}]/gu, '').replace(/ı/g, 'i');

export function similarity(a: string, b: string): number {
  if (!a.length && !b.length) return 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (a[i] === b[j] ? 0 : 1)));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

const LOW = 0.5;
const CLEAR = 0.75;

export function auditLyrics(rows: AuditRow[], { compareScripts }: { compareScripts: boolean }): AuditFinding[] {
  const out: AuditFinding[] = [];
  const fields: AuditField[] = ['latn', 'orig', 'pron', 'tr', 'en'];

  rows.forEach((r, i) => {
    (['orig', 'latn', 'pron'] as const).forEach((f) => {
      if (!filled(r[f])) return;
      if (f === 'orig' && !CYRL.test(r[f]) && LATN.test(r[f])) {
        out.push({ kind: 'alphabet', row: i, field: f, message: 'Kiril kutusunda Latin yazı var.' });
        return;
      }
      const script = f === 'orig' ? 'cyrl' : 'latn';
      const fix = fixMixedWords(r[f], script);
      if (f === 'orig' ? fix !== r[f].replace(/ӏ/g, 'Ӏ') : isMixed(r[f])) {
        out.push({
          kind: 'alphabet', row: i, field: f, fix: fix !== r[f] && !isMixed(fix) ? fix : undefined,
          message: f === 'orig' ? 'Kiril sözün içinde Latin harf ya da rakam var; görünüşü aynı ama arama bulamaz.' : `${NAME[f]} içinde Kiril harf var.`,
        });
      } else if (f !== 'orig' && CYRL.test(r[f])) {
        out.push({ kind: 'alphabet', row: i, field: f, message: `${NAME[f]} kutusunda Kiril yazı var.` });
      }
    });
    (['tr', 'en'] as const).forEach((f) => {
      if (!filled(r[f])) return;
      if (CYRL.test(r[f])) out.push({ kind: 'translation', row: i, field: f, message: `${NAME[f]} kutusunda Kiril yazı var.` });
      else if (filled(r.latn) && wordsOf(r.latn).length > 1 && plain(r[f]) === plain(r.latn)) {
        out.push({ kind: 'translation', row: i, field: f, message: `${NAME[f]} Latin yazıyla aynı; çeviri yerine söz yapışmış olabilir.` });
      }
    });
    if (filled(r.orig) && filled(r.latn)) {
      const [a, b] = [wordsOf(r.orig).length, wordsOf(r.latn).length];
      if (a !== b) out.push({ kind: 'words', row: i, field: 'latn', message: `Kiril ${a} kelime, Latin ${b} kelime.` });
    }
  });

  // Yazının çoğu satırda dolu, birkaçında boş olması unutulmuş satırdır; hiç başlanmamış yazı uyarı vermez.
  fields.forEach((f) => {
    const empty = rows.map((r, i) => (r[f].trim() ? -1 : i)).filter((i) => i >= 0 && fields.some((o) => filled(rows[i][o])));
    const full = rows.filter((r) => filled(r[f])).length;
    if (full && empty.length && empty.length <= rows.length / 2) {
      out.push({
        kind: 'missing', row: empty[0], field: f,
        message: empty.length === 1 ? `${NAME[f]} bu satırda boş, öbür satırlarda dolu.`
          : `${NAME[f]} ${empty.length} satırda boş: ${empty.map((i) => i + 1).join(', ')}.`,
      });
    }
  });

  if (compareScripts) {
    const expected = rows.map((r) => (filled(r.orig) && !hasWesternLetters(r.orig) ? plain(convertLine(r.orig, 'latn')) : ''));
    const latn = rows.map((r) => (filled(r.latn) ? plain(r.latn) : ''));
    const low = rows.map((_, i) => i).filter((i) => expected[i].length >= 6 && latn[i].length >= 6 && similarity(expected[i], latn[i]) < LOW);
    low.forEach((i) => {
      const near = [i - 1, i + 1, i - 2, i + 2].find((j) => latn[j] && similarity(expected[i], latn[j]) >= CLEAR);
      out.push(near === undefined
        ? { kind: 'mismatch', row: i, field: 'latn', message: 'Latin yazı bu satırın Kiril sözüne benzemiyor.' }
        : { kind: 'shift', row: i, field: 'latn', message: `Bu satırın Latin karşılığı ${near + 1}. satırda görünüyor; satırlar kaymış olabilir.` });
    });
  }

  // Aynı dizenin bir iki harf farkla yazılmış hâli: çoğunlukla nakaratta yazım hatası. Sık geçen biçim esas alınır;
  // iki biçim de yinelenen dizeyse ("ar yi anem" / "ar yi adem") fark bilinçlidir, sorulmaz.
  const told = new Set<number>();
  (['orig', 'latn'] as const).forEach((f) => {
    const forms = new Map<string, number[]>();
    rows.forEach((r, i) => { const k = plain(r[f]); if (filled(r[f]) && k.length >= 12) forms.set(k, [...(forms.get(k) ?? []), i]); });
    const seen = new Set<string>();
    forms.forEach((ai, a) => forms.forEach((bi, b) => {
      if (a === b || seen.has(a) || ai.length > bi.length || ai.length > 1 || (bi.length === 1 && ai[0] < bi[0])) return;
      if (similarity(a, b) < 1 - 2.01 / Math.max(a.length, b.length)) return;
      seen.add(a);
      const [i, j] = [ai[0], bi[0]];
      if (told.has(i)) return;
      told.add(i);
      const sameOrig = f === 'latn' && filled(rows[i].orig) && plain(rows[i].orig) === plain(rows[j].orig);
      out.push({
        kind: 'repeat', row: i, field: f,
        message: sameOrig
          ? `Kiril söz ${j + 1}. satırla aynı ama Latin yazısı farklı: "${rows[j][f].trim()}"`
          : `${j + 1}. satıra çok benziyor, yazım hatası olabilir: "${rows[j][f].trim()}"`,
      });
    }));
  });

  return out.sort((x, y) => x.row - y.row);
}
