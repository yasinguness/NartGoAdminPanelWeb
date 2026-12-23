import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Slider, Stack, Typography,
} from '@mui/material';
import { imageBands, type Bands } from './coverBands';

/** Görselin kullanılacağı yer: kare kapak, yatay liste kapağı, dikey oynatıcı arka planı, yuvarlak kişi fotoğrafı. */
export type ImageShape = 'cover' | 'wide' | 'tall' | 'round';

/** Çıktının en büyük eni ve boyu; `view` penceredeki genişlik. */
const SHAPES: Record<ImageShape, { w: number; h: number; view: number }> = {
  cover: { w: 1600, h: 1600, view: 340 },
  round: { w: 1600, h: 1600, view: 340 },
  wide: { w: 1920, h: 1080, view: 440 },
  tall: { w: 1080, h: 1920, view: 230 },
};
/** Uygulamadaki liste kartının oranı (Mobile, music_lists.dart: 164×96). Kapağın bu oran dışındaki kısmı kartta kesilir. */
const CARD = 164 / 96;
const MAX_ZOOM = 5;

/** Kadraj: `zoom` 1 iken görsel çerçeveyi tam doldurur; `x`, `y` merkezden kayma, çerçeve eninin ve boyunun oranı. */
interface Frame { zoom: number; x: number; y: number }

const fillScale = (img: HTMLImageElement, w: number, h: number) => Math.max(w / img.naturalWidth, h / img.naturalHeight);
const fitZoom = (img: HTMLImageElement, w: number, h: number) =>
  Math.min(w / img.naturalWidth, h / img.naturalHeight) / fillScale(img, w, h);

function clamp(f: Frame, img: HTMLImageElement, w: number, h: number): Frame {
  const zoom = Math.min(MAX_ZOOM, Math.max(fitZoom(img, w, h), f.zoom));
  const s = fillScale(img, w, h) * zoom;
  // Görsel çerçeveden büyükse boşluk açılmaz, küçükse çerçevenin dışına taşmaz.
  const limit = (size: number, frame: number) => Math.abs(size - frame) / 2 / frame;
  const mx = limit(img.naturalWidth * s, w), my = limit(img.naturalHeight * s, h);
  return { zoom, x: Math.min(mx, Math.max(-mx, f.x)), y: Math.min(my, Math.max(-my, f.y)) };
}

/** Siyah bantları dışarıda bırakıp çerçeveyi dolduran kadraj. Geçiş satırı da dışarıda kalsın diye pay bırakılır. */
function bandless(b: Bands, img: HTMLImageElement, w: number, h: number): Frame {
  const pad = (v: number) => (v ? v + 0.005 : 0);
  const [t, bt, l, r] = [pad(b.top), pad(b.bottom), pad(b.left), pad(b.right)];
  const s = Math.max(w / (img.naturalWidth * (1 - l - r)), h / (img.naturalHeight * (1 - t - bt)));
  return clamp({
    zoom: s / fillScale(img, w, h),
    x: (((r - l) / 2) * img.naturalWidth * s) / w,
    y: (((bt - t) / 2) * img.naturalHeight * s) / h,
  }, img, w, h);
}

function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, f: Frame, w: number, h: number) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0F1A14';
  ctx.fillRect(0, 0, w, h);
  if (f.zoom < 0.999) {
    // Görselin sığmadığı kenarlar kendi renkleriyle dolar: önce çok küçültülür, sonra büyütülür.
    const tiny = document.createElement('canvas');
    tiny.width = 12;
    tiny.height = Math.max(4, Math.round((12 * h) / w));
    const t = tiny.getContext('2d')!;
    const c = fillScale(img, tiny.width, tiny.height);
    t.imageSmoothingQuality = 'high';
    t.drawImage(img, (tiny.width - img.naturalWidth * c) / 2, (tiny.height - img.naturalHeight * c) / 2, img.naturalWidth * c, img.naturalHeight * c);
    ctx.drawImage(tiny, 0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, w, h);
  }
  const s = fillScale(img, w, h) * f.zoom;
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.drawImage(img, (w - dw) / 2 + f.x * w, (h - dh) / 2 + f.y * h, dw, dh);
}

/**
 * Görseli yüklemeden önce kadrajlama. Kesim panelde yapılır ve sonuç yeni bir görsel olarak yüklenir;
 * uygulama görseli hep ortadan gösterdiği için telefonda ek bir güncelleme gerekmez.
 */
export default function ImageCropDialog({ source, shape, onClose, onDone }: {
  source: Blob; shape: ImageShape; onClose: () => void; onDone: (file: File) => void;
}) {
  const { w: outW, h: outH, view: viewW } = SHAPES[shape];
  const viewH = Math.round((viewW * outH) / outW);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [bands, setBands] = useState<Bands | null>(null);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<Frame>({ zoom: 1, x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const main = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLCanvasElement>(null);
  const square = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; px: number; py: number; start: Frame } | null>(null);
  const hasCard = shape === 'cover' || shape === 'wide';

  useEffect(() => {
    const url = URL.createObjectURL(source);
    const el = new Image();
    el.onload = () => {
      const found = imageBands(el);
      setBands(found);
      if (found) setFrame(bandless(found, el, viewW, viewH));
      setImg(el);
    };
    el.onerror = () => setFailed(true);
    el.src = url;
    return () => { el.onload = null; el.onerror = null; URL.revokeObjectURL(url); };
  }, [source, viewW, viewH]);

  const draw = useCallback(() => {
    if (!img || !main.current) return;
    paint(main.current, img, frame, viewW * 2, viewH * 2);
    if (square.current) paint(square.current, img, frame, 192, 192);
    if (card.current) {
      const c = card.current;
      c.width = 328;
      c.height = 192;
      const ratio = outW / outH;
      const cw = main.current.width, ch = main.current.height;
      const sw = ratio > CARD ? ch * CARD : cw, sh = ratio > CARD ? ch : cw / CARD;
      c.getContext('2d')!.drawImage(main.current, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    }
  }, [img, frame, viewW, viewH, outW, outH]);
  // Pencere içeriği açılış geçişinde bağlanır; çizim her karede güncel kalsın.
  useEffect(() => { const id = requestAnimationFrame(draw); return () => cancelAnimationFrame(id); }, [draw]);

  const change = (next: Partial<Frame>) => { if (img) setFrame((f) => clamp({ ...f, ...next }, img, viewW, viewH)); };
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, px: e.clientX, py: e.clientY, start: frame };
  };
  const moveTo = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    change({ x: d.start.x + (e.clientX - d.px) / box.width, y: d.start.y + (e.clientY - d.py) / box.height });
  };
  const nudge = (e: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };
    const by = step[e.key];
    if (!by) return;
    e.preventDefault();
    change({ x: frame.x + by[0], y: frame.y + by[1] });
  };

  const save = () => {
    if (!img) return;
    setSaving(true);
    // Kaynakta olmayan ayrıntı büyütülerek uydurulmaz; çıktı görselin kendi çözünürlüğünü aşmaz.
    const native = 1 / (fillScale(img, outW, outH) * Math.max(frame.zoom, fitZoom(img, outW, outH)));
    const k = Math.min(1, Math.max(native, 600 / Math.min(outW, outH)));
    const canvas = document.createElement('canvas');
    paint(canvas, img, frame, Math.round(outW * k), Math.round(outH * k));
    canvas.toBlob((blob) => {
      setSaving(false);
      if (!blob) { setFailed(true); return; }
      const name = source instanceof File ? source.name.replace(/\.[^.]+$/, '') : 'gorsel';
      onDone(new File([blob], `${name}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  };

  const min = img ? fitZoom(img, viewW, viewH) : 1;
  const small = !!img && Math.min(img.naturalWidth, img.naturalHeight) < 600;
  const band = shape === 'cover' ? (1 - 1 / CARD) / 2 : 0;

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>Kadrajı Düzenle</DialogTitle>
      <DialogContent dividers>
        {failed ? <Alert severity="error">Görsel açılamadı. JPEG, PNG ya da WebP biçiminde başka bir dosya deneyin.</Alert> : null}
        {!img && !failed ? <LinearProgress /> : null}
        {img && !failed ? (
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={4} alignItems={{ xs: 'center', md: 'flex-start' }}>
            <Box sx={{ width: viewW, maxWidth: '100%' }}>
              <Box role="application" tabIndex={0} aria-label="Kadraj alanı. Ok tuşlarıyla kaydırın."
                onPointerDown={down} onPointerMove={moveTo} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onKeyDown={nudge}
                sx={{
                  position: 'relative', width: '100%', aspectRatio: `${outW} / ${outH}`, borderRadius: shape === 'round' ? '50%' : 2, overflow: 'hidden',
                  cursor: 'grab', touchAction: 'none', '&:active': { cursor: 'grabbing' }, '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
                }}>
                <Box component="canvas" ref={main} sx={{ width: '100%', height: '100%', display: 'block' }} />
                {band ? [0, 1].map((i) => (
                  <Box key={i} sx={{
                    position: 'absolute', left: 0, right: 0, height: `${band * 100}%`, pointerEvents: 'none', bgcolor: 'rgba(0,0,0,0.28)',
                    ...(i ? { bottom: 0, borderTop: '1px dashed rgba(255,255,255,0.8)' } : { top: 0, borderBottom: '1px dashed rgba(255,255,255,0.8)' }),
                  }} />
                )) : null}
              </Box>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ mt: 2 }}>
                <Typography variant="body2">Yakınlık</Typography>
                <Slider size="small" aria-label="Yakınlık" min={min} max={MAX_ZOOM} step={0.01} value={frame.zoom} onChange={(_, v) => change({ zoom: v as number })} />
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button size="small" variant="outlined" onClick={() => setFrame({ zoom: 1, x: 0, y: 0 })}>Çerçeveyi Doldur</Button>
                <Button size="small" variant="outlined" onClick={() => setFrame({ zoom: min, x: 0, y: 0 })}>Tamamını Sığdır</Button>
              </Stack>
            </Box>
            <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary">
                Görseli sürükleyip yakınlaştırın.{band ? ' Liste kartında yalnız iki çizginin arası görünür; yüzleri ve yazıları oraya alın.' : ''}
              </Typography>
              {bands && img ? (
                <Alert severity="info" action={(
                  <Stack direction="row">
                    <Button size="small" color="inherit" onClick={() => setFrame(bandless(bands, img, viewW, viewH))}>Kırp</Button>
                    <Button size="small" color="inherit" onClick={() => setFrame({ zoom: 1, x: 0, y: 0 })}>Olduğu Gibi Bırak</Button>
                  </Stack>
                )}>
                  Görselde siyah bant var, dışarıda bırakıldı.
                </Alert>
              ) : null}
              {small ? <Alert severity="warning">Bu görsel küçük ({img.naturalWidth}×{img.naturalHeight}). Telefonda bulanık görünebilir.</Alert> : null}
              {hasCard ? (
                <Box>
                  <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>Liste Kartında</Typography>
                  <Box sx={{ position: 'relative', width: 164, height: 96, borderRadius: 2, overflow: 'hidden' }}>
                    <Box component="canvas" ref={card} sx={{ width: '100%', height: '100%', display: 'block' }} />
                    <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.6) 100%)' }} />
                    <Typography variant="body2" sx={{ position: 'absolute', left: 10, bottom: 8, color: '#fff', fontWeight: 600 }}>Liste adı</Typography>
                  </Box>
                </Box>
              ) : null}
              {shape === 'cover' ? (
                <Box>
                  <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>Şarkıda ve Oynatıcıda</Typography>
                  <Box component="canvas" ref={square} sx={{ width: 96, height: 96, borderRadius: 2, display: 'block' }} />
                </Box>
              ) : null}
            </Stack>
          </Stack>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!img || failed || saving} onClick={save}>Bu Kadrajı Kullan</Button>
      </DialogActions>
    </Dialog>
  );
}
