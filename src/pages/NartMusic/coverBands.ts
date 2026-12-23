/** Görselin kenarlarındaki siyah bant; her değer görselin enine ya da boyuna oranı (0,125 = sekizde biri). */
export interface Bands { top: number; bottom: number; left: number; right: number }

/** Bir satırın siyah sayılması için en parlak noktalarının (yüzde 2'si dışında) geçemeyeceği parlaklık. */
const BLACK = 24;
/** Bant bittiği yerde satırın bir kenarda en az `FILL`, öbüründe en az `HINT` kadarı aydınlanmalı; koyu zemindeki logo geçmez. */
const LIT = 24, FILL = 0.35, HINT = 0.05;
const MIN_SIDE = 0.04, MAX_DIFF = 0.03, MAX_TOTAL = 0.45;

/**
 * Yatay ya da dikey fotoğrafı kareye tamamlayan siyah bantları bulur; yoksa `null`. Bant yalnız karşılıklı iki
 * kenarda benzer kalınlıktaysa ve fotoğraf keskin başlıyorsa sayılır: bilerek koyu yapılmış kapaklara dokunulmaz.
 */
export function findBands(rgba: Uint8ClampedArray, w: number, h: number): Bands | null {
  const luma = new Uint8Array(w * h);
  for (let i = 0; i < luma.length; i++) luma[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;

  const pair = (count: number, length: number, at: (line: number, i: number) => number): [number, number] | null => {
    const share = (line: number, over: number) => {
      let n = 0;
      for (let i = 0; i < length; i++) if (at(line, i) > over) n++;
      return n / length;
    };
    const side = (line: (k: number) => number): [size: number, lit: number] => {
      let k = 0;
      while (k < count && share(line(k), BLACK) <= 0.02) k++;
      if (k / count < MIN_SIDE || k + 4 >= count) return [0, 0];
      // Geçiş satırı iki rengin karışımı olabilir; bir sonraki satırlara bakılır.
      return [k / count, Math.max(share(line(k + 1), LIT), share(line(k + 3), LIT))];
    };
    const [a, litA] = side((k) => k), [b, litB] = side((k) => count - 1 - k);
    const photo = Math.max(litA, litB) >= FILL && Math.min(litA, litB) >= HINT;
    return a && b && photo && Math.abs(a - b) <= MAX_DIFF && a + b <= MAX_TOTAL ? [a, b] : null;
  };

  const rows = pair(h, w, (y, x) => luma[y * w + x]);
  const cols = pair(w, h, (x, y) => luma[y * w + x]);
  if (!rows && !cols) return null;
  return { top: rows?.[0] ?? 0, bottom: rows?.[1] ?? 0, left: cols?.[0] ?? 0, right: cols?.[1] ?? 0 };
}

/** Görseli küçültüp bantlarını arar. */
export function imageBands(img: HTMLImageElement | ImageBitmap): Bands | null {
  const [iw, ih] = img instanceof HTMLImageElement ? [img.naturalWidth, img.naturalHeight] : [img.width, img.height];
  const k = Math.min(1, 400 / Math.max(iw, ih));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(iw * k));
  canvas.height = Math.max(1, Math.round(ih * k));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return findBands(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}
