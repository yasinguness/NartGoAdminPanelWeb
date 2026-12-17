/**
 * Kiril Çerkesçe sözden Latin yazı ve Türkçe okunuş taslağı. Kurallar Gup - Dajhu ve Wored kitapçıklarındaki
 * eşli satırlardan çıkarıldı (docs/plan/nartmusic-aktarim); ölçüm: scripts/check-lyric-script.ts.
 * Sonuç taslaktır: aynı kelimeyi kitaplar da iki türlü yazabiliyor, editör gözden geçirir.
 */
import { BLANK_LINE } from './lyricTime.ts';

export type ScriptTarget = 'latn' | 'pron';

/** Kuralların dayandığı metinler Doğu (Kabardey) yazımı; bu harfler Batı (Adige) yazımına özgü. */
const WESTERN = /жъ|шъ|чъ|шӏ/;

/** Palochka yerine yazılan benzer işaretler (I, l, 1, |) Kiril harfin yanındaysa düzeltilir; tek biçim Ӏ. */
export const fixPalochka = (t: string) => t
  .replace(/ӏ/g, 'Ӏ')
  .replace(/(?<=[Ѐ-ӿ])[Il|1ΙІі](?=[Ѐ-ӿ]|[^\p{L}\p{N}]|$)|(?<![\p{L}\p{N}])[Il|1ΙІі](?=[Ѐ-ӿ])/gu, 'Ӏ');

const normal = (t: string) => fixPalochka(t).toLowerCase();
export const hasWesternLetters = (t: string) => WESTERN.test(normal(t));
/** Sözün bütünü Batı yazımı mı? Tek bir kelime yetmez: Kabardey sözlerinde de "гушӀуагъо" gibi ödünç kelimeler geçer. */
export function isWestern(t: string): boolean {
  const text = normal(t);
  const west = text.match(new RegExp(WESTERN, 'g'))?.length ?? 0;
  const east = text.match(/щӏ|фӏ|кхъ/g)?.length ?? 0;
  return west >= 2 && west > east && west > text.split(/\s+/).length * 0.04;
}

const GROUPS: Record<ScriptTarget, Record<string, string>> = {
  latn: {
    кхъ: 'qh', къ: 'q', хъ: 'kx', хь: 'xh', лъ: 'lh', лӏ: 'l’', щӏ: 'şh’', кӏ: 'k’', тӏ: 't’', пӏ: 'p’', цӏ: 'ts’', фӏ: 'f’', гъ: 'ğ', жь: 'jh',
    дж: 'c', дз: 'dz', а: 'â', э: 'a', ы: 'ı', б: 'b', в: 'v', д: 'd', ж: 'j', з: 'z', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', п: 'p', р: 'r',
    с: 's', т: 't', ф: 'f', х: 'x', ц: 'ts', ч: 'ç', ш: 'ş', щ: 'şh', ъ: '', ь: '', ӏ: '’',
  },
  pron: {
    кхъ: 'k', къ: 'g', хъ: 'h', хь: 'h', лъ: 'lh', лӏ: 'l’', щӏ: 'şş’', кӏ: 'k’', тӏ: 't’', пӏ: 'p’', цӏ: 'ts’', фӏ: 'f’', гъ: 'ğ', жь: 'j',
    дж: 'c', дз: 'dz', а: 'a', э: 'e', ы: 'ı', б: 'b', в: 'v', д: 'd', ж: 'j', з: 'z', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', п: 'p', р: 'r',
    с: 's', т: 't', ф: 'f', х: 'h', ц: 'ts', ч: 'ç', ш: 'ş', щ: 'ş', ъ: '', ь: '', ӏ: '’',
  },
};
const KEYS = Object.keys(GROUPS.latn).sort((a, b) => b.length - a.length);
const VOWEL = new Set([...'аэыиеоуяюё']);

function word(source: string, target: ScriptTarget): string {
  const w = source.toLowerCase();
  const map = GROUPS[target];
  const letters: string[] = [];
  for (let i = 0; i < w.length;) {
    const g = KEYS.find((k) => w.startsWith(k, i)) ?? w[i];
    letters.push(g);
    i += g.length;
  }
  const vowel = (c?: string) => !!c && VOWEL.has(c);
  // Kelime başındaki ya da sesliden sonraki "у" sessizdir (w); sessizden sonraki "у" o sessizi yuvarlar.
  const glide = letters.map((c, i) => c === 'у' && (i === 0 || vowel(letters[i - 1])));
  const latn = target === 'latn';
  const a = map['а'];
  return letters.map((c, i) => {
    const prev = letters[i - 1];
    const next = letters[i + 1];
    const open = i === 0 || (vowel(prev) && !glide[i - 1] && prev !== 'у');
    const beforeConsonant = !!next && !vowel(next) && next !== 'й';
    switch (c) {
      case 'и': return open ? (latn && i === 0 ? 'yı' : 'yi') : 'i';
      case 'е': return open ? 'ye' : 'e';
      case 'я': return `y${a}`;
      case 'ю': return 'yu';
      case 'ё': return 'yo';
      case 'о': return i > 0 ? 'o' : !next ? 'wa' : next === 'р' && latn ? 'wa' : 'wo';
      case 'у':
        if (glide[i]) return i === 0 && beforeConsonant ? (latn ? 'wı' : 'wu') : 'w';
        return latn && beforeConsonant && (prev === 'г' || prev === 'гъ' || ((prev === 'к' || prev === 'кӏ') && 'рмн'.includes(next)))
          ? 'uı' : 'u';
      case 'э':
        // Okunuşta yuvarlanmış sessizden ve къ, хь seslerinden sonra "a" duyulur: гъуэ "ğua", къэ "ga".
        return !latn && ((prev === 'у' && !glide[i - 1]) || prev === 'къ' || prev === 'хь') ? 'a' : map['э'];
      case 'г': return latn && next && 'эыие'.includes(next) ? 'gh' : 'g';
      case 'ӏ': return i === 0 ? '' : '’';
      default: return map[c] ?? c;
    }
  }).join('');
}

const upperFirst = (t: string) => t.replace(/\p{L}/u, (c) => c.toLocaleUpperCase('tr'));

/** Tek dize. Kiril olmayan kelime ve noktalama olduğu gibi kalır; büyük harf korunur. */
export function convertLine(line: string, target: ScriptTarget): string {
  if (!line.trim() || line.trim() === BLANK_LINE) return line;
  return fixPalochka(line).replace(/[Ѐ-ӿ]+/g, (w) => {
    const out = word(w, target);
    const first = w[0] === 'Ӏ' ? w[1] ?? '' : w[0];
    const letters = w.replace(/Ӏ/g, '');
    if (letters.length > 1 && letters === letters.toUpperCase()) return out.toLocaleUpperCase('tr');
    return first !== first.toLowerCase() ? upperFirst(out) : out;
  });
}

