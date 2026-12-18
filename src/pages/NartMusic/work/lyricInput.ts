export const JSON_LYRIC_ERROR = 'Söz alanına yalnızca dizeleri veya LRC metnini girin. Zamanlama JSON’unu “Otomatik Zamanla” ekranındaki “Zamanlama yanıtı” alanına yapıştırın.';

// Çok satırlı yanıt eski kayıtlarda ayrı dizelere bölünmüş olabilir.
export const containsLyricJson = (text?: string | null) =>
  !!text && /(?:^\s*(?:\{\s*(?:"|\}|$)|\[\s*(?:\{|"|\]|$)|\x60{3}json\b)|"(?:segments|lines)"\s*:|^\s*"[^"\n]+"\s*:)/im.test(text);

export function detectScript(text: string) {
  const cyrillic = text.match(/[\u0400-\u04ff]/g)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return cyrillic > latin ? 'orig' : 'latn';
}

export function conflictingTimes(tracks: number[][]) {
  if (tracks.length < 2) return false;
  const [first, ...others] = tracks;
  return others.some((times) => times.length !== first.length || times.some((ms, i) => ms !== first[i]));
}
