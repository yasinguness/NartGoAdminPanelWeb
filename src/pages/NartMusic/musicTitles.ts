export interface TitlePair { titleLatn: string; titleCyrl: string }
export const hasCyrillic = (s: string) => /\p{Script=Cyrillic}/u.test(s);
const hasLatin = (s: string) => /\p{Script=Latin}/u.test(s);

const noise = /(?:^|[\s|–—-])(?:official\s+(?:music\s+)?(?:video|audio|clip)|resmi\s+klip|lyrics?\s+video|full\s*hd|hd|4k|(?:128|192|256|320)\s*kbps)$/i;

function wordCase(word: string, locale: string) {
  if (/^(?:DJ|MC|HD|II|III|IV|VI|VII|VIII|IX|XI|XII|AC|DC)$/i.test(word)) return word.toUpperCase();
  // Preserve deliberate internal capitals and the Caucasian palochka.
  const plain = word.replace(/[Ӏӏ]/g, '');
  const lower = plain === plain.toUpperCase() ? word.toLocaleLowerCase(locale) : word;
  return (lower.charAt(0).toLocaleUpperCase(locale) + lower.slice(1)).replace(/ӏ/g, 'Ӏ');
}

/** Normalize imported labels only. Never rewrite an editor's corrections on save. */
export function formatLabel(raw: string) {
  const text = raw.normalize('NFC').replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\p{Extended_Pictographic}|\ufe0f/gu, ' ').replace(/_+/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^[|•★~]+|[|•★~]+$/g, '').trim()
    .replace(/([!?])\1+/g, '$1').replace(/\s+([,!?])/g, '$1').trim();
  const locale = /[şŞğĞıİçÇöÖüÜ]|\b(?:ADI|DANSI|ŞARKI)\b/.test(text) ? 'tr' : 'en';
  return text.replace(/\p{L}[\p{L}\p{M}'’]*/gu, (word) => wordCase(word, locale));
}

export function parseSong(raw: string, taggedArtist?: string) {
  const clean = raw.normalize('NFC').replace(/\p{Extended_Pictographic}|\ufe0f/gu, ' ').replace(/_+/g, ' ').trim()
    .replace(/^(?:track\s*)?\d{1,2}(?:\s*[.)-]\s*|\s+)(?=\p{L})/iu, '')
    .replace(/\s*[([]\s*(?:official\s+(?:music\s+)?(?:audio|video|clip)|hd|4k|320\s*kbps)\s*[)\]]/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  let stripped = clean;
  while (noise.test(stripped)) stripped = stripped.replace(noise, '').replace(/[\s|–—-]+$/, '');
  const text = (stripped || clean).split(/\s+[-–—]+\s+/).map(formatLabel).join(' - ');
  const artist = formatLabel(taggedArtist ?? '');
  const parts = text.split(/\s+[-–—]+\s+/);
  const split = parts.length > 1 && (!artist || artist.toLowerCase() === parts[0].toLowerCase());
  const title = split ? parts.slice(1).join(' - ') : text;
  const pair = title.split(/\s+[|/]\s+/);
  const dual = pair.length === 2 && pair.some(hasCyrillic) && pair.some(hasLatin)
    && pair.every((part) => hasLatin(part) !== hasCyrillic(part));
  return {
    artist: artist || (split ? parts[0] : ''),
    titleLatn: dual ? pair.find(hasLatin)! : hasCyrillic(title) ? '' : title,
    titleCyrl: dual ? pair.find(hasCyrillic)! : hasCyrillic(title) ? title : '',
  };
}

/** Dosyada ad yokken yazılan "Unknown Title", "Track 6" gibi başlıklar: çevrilmez, editöre gösterilir. */
export const isGenericTitle = (s: string) =>
  /^(?:unknown|untitled|adsız|isimsiz|bilinmeyen|track|audio ?track|parça|şarkı|title)(?:\s+(?:title|track|song|parça|şarkı|ad))?\s*[-_#.]?\s*\d*$/iu.test(s.trim());

export function missingTitle({ titleCyrl, titleLatn }: TitlePair) {
  const cyrl = titleCyrl.trim(), latn = titleLatn.trim();
  if (isGenericTitle(cyrl || latn)) return null;
  if (cyrl && !latn && hasCyrillic(cyrl)) return { title: cyrl, target: 'latn' as const };
  if (latn && !cyrl && hasLatin(latn)) return { title: latn, target: 'cyrl' as const };
  return null;
}
