/**
 * Kendi metninden paylaşım (docs/plan/nartgo-icerik-merkezi.md K4). Araştırma atlanır:
 * metin → NartGo Editorial kart planı → kart başına fotoğraf araması (önce açık lisanslı arşiv, sonra genel web) →
 * bulunamayanlar listelenir → editör aday seçer (görsel medya arşivine alınır) → önizleme → Instagram paketi.
 * Kartlar Desk'in kart motoruyla (slideEngine.ts) aynı ölçülerde tarayıcıda çizilir.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import axios from 'axios';
import { useSnackbar } from 'notistack';
import { api } from '../../services/api';
import { defaultBg, renderSlides } from './slideEngine';

const BASE = '/content/admin/center';

interface Candidate {
  url: string; thumbUrl: string; pageUrl: string; title?: string; credit?: string; license?: string | null;
  source: 'commons' | 'web'; needsPermission: boolean; width?: number; height?: number;
}
interface Chosen { assetId: string; url: string; pageUrl: string; credit: string; license: string; source: string; needsPermission: boolean }
interface ImageRow { slide: number; query: string; candidates?: Candidate[]; chosen?: Chosen }
interface Slide { type: string; title: string; body: string; num: string; quote: string; cite: string; items: string[]; imageNeeded: boolean; imageQuery: string }
interface Design { category: string; caption: string; hashtags: string[]; slides: Slide[] }
interface ComposeRun {
  id: string; state: 'RUNNING' | 'DONE' | 'FAILED'; design?: Design; images: ImageRow[]; notFound: number[];
  costUsd: number; error?: string; createdAt: string;
}
export interface CreatedPkg { id: string }

const TYPE_LABEL: Record<string, string> = { cover: 'Kapak', title: 'Başlık + metin', numeral: 'Rakam', quote: 'Alıntı', list: 'Liste', closing: 'Kapanış' };
const errorText = (e: unknown, fallback: string) =>
  (axios.isAxiosError(e) && (e.response?.data as { message?: string })?.message) || fallback;

interface Props { projectId: string; initialText: string; onPackage: (pkg: CreatedPkg) => void }

export default function ComposePanel({ projectId, initialText, onPackage }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const [runs, setRuns] = useState<ComposeRun[] | null>(null);
  const [text, setText] = useState(initialText);
  const [facts, setFacts] = useState('');
  const [count, setCount] = useState(6);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api.get(`${BASE}/projects/${projectId}/compose`);
    setRuns(r.data);
  }, [projectId]);
  useEffect(() => { load().catch(() => setRuns(null)); }, [load]);
  useEffect(() => { if (!text && initialText) setText(initialText); }, [initialText]); // eslint-disable-line react-hooks/exhaustive-deps

  const latest = runs?.[0];
  const running = latest?.state === 'RUNNING';
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => { load().catch(() => undefined); }, 5000);
    return () => window.clearInterval(t);
  }, [running, load]);

  if (runs === null) return null; // uçlar kapalı (araştırma bayrağı) ya da erişim yok

  const start = async () => {
    setBusy(true);
    try {
      await api.post(`${BASE}/projects/${projectId}/compose`, { text, facts, slideCount: count });
      await load();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Hazırlama başlatılamadı'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
      <Typography fontWeight={700}>Kendi Metninden Paylaşım</Typography>
      <Typography variant="body2" color="text.secondary" mb={1.5}>
        Elinizdeki metni ve verileri verin; araştırma yapılmaz. Metin NartGo kartlarına bölünür, her kart için önce açık lisanslı
        arşivde, sonra genel web'de fotoğraf aranır. Bulunamayanlar listelenir; seçtiğiniz fotoğraflarla önizleme hazırlanır.
      </Typography>
      <TextField fullWidth multiline minRows={5} maxRows={16} label="Metin" value={text} onChange={e => setText(e.target.value)}
        helperText={`${text.trim().length} karakter · yalnız bu metindeki bilgi kullanılır`} />
      <TextField fullWidth multiline minRows={2} label="Ek veriler (isteğe bağlı)" value={facts} onChange={e => setFacts(e.target.value)}
        placeholder="Rakamlar, tarihler, alıntılar, kaynak künyesi" sx={{ mt: 1.5 }} />
      <Stack direction="row" spacing={1.5} alignItems="center" mt={1.5}>
        <TextField select size="small" label="Kart sayısı" value={count} onChange={e => setCount(Number(e.target.value))} sx={{ width: 140 }}>
          {[4, 5, 6, 7, 8].map(n => <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <Button data-edit variant="contained" disabled={busy || running || text.trim().length < 40} onClick={start} sx={{ textTransform: 'none' }}>
          {running ? 'Hazırlanıyor' : 'Paylaşımı Hazırla'}
        </Button>
        <Typography variant="caption" color="text.secondary">En çok yaklaşık 1 USD</Typography>
      </Stack>
      {running && <><LinearProgress sx={{ mt: 2 }} /><Typography variant="caption" color="text.secondary">Kartlar yazılıyor, fotoğraflar aranıyor. Birkaç dakika sürebilir.</Typography></>}
      {latest?.state === 'FAILED' && <Alert severity="error" sx={{ mt: 2 }}>{latest.error ?? 'Hazırlanamadı'}</Alert>}
      {latest?.state === 'DONE' && latest.design && (
        <RunView key={latest.id} run={latest} onRun={r => setRuns([r, ...(runs.slice(1))])} projectId={projectId} onPackage={onPackage} />
      )}
    </Paper>
  );
}

function RunView({ run, onRun, projectId, onPackage }: { run: ComposeRun; onRun: (r: ComposeRun) => void; projectId: string; onPackage: (p: CreatedPkg) => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [design, setDesign] = useState<Design>(run.design!);
  const [dirty, setDirty] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [making, setMaking] = useState(false);
  const canvases = useRef<HTMLCanvasElement[]>([]);

  const rowOf = useCallback((i: number) => run.images.find(x => x.slide === i), [run.images]);
  const engineDesign = useMemo(() => ({
    size: '4:5',
    slides: design.slides.map((s, i) => {
      const ch = rowOf(i)?.chosen;
      return {
        type: s.type, bg: defaultBg(design.category), title: s.title, body: s.body, num: s.num, quote: s.quote, cite: s.cite,
        items: s.items, photo: ch ? { url: ch.url, credit: [ch.credit, ch.license].filter(Boolean).join(', ') } : undefined,
      };
    }),
  }), [design, rowOf]);

  useEffect(() => {
    let alive = true;
    setRendering(true);
    const t = window.setTimeout(async () => {
      try {
        const cs = await renderSlides(engineDesign, { cat: design.category });
        if (!alive) return;
        canvases.current = cs;
        setPreviews(cs.map(c => { try { return c.toDataURL('image/jpeg', 0.7); } catch { return ''; } }));
      } finally {
        if (alive) setRendering(false);
      }
    }, 400);
    return () => { alive = false; window.clearTimeout(t); };
  }, [engineDesign, design.category]);

  const update = (i: number, patch: Partial<Slide>) => {
    setDesign(d => ({ ...d, slides: d.slides.map((s, k) => (k === i ? { ...s, ...patch } : s)) }));
    setDirty(true);
  };

  const save = async () => {
    try {
      const r = await api.put(`${BASE}/compose/${run.id}/design`, design);
      onRun(r.data);
      setDirty(false);
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Kaydedilemedi'), { variant: 'error' });
    }
  };

  const chooseImage = async (slide: number, c: Candidate) => {
    try {
      const r = await api.post(`${BASE}/compose/${run.id}/slides/${slide}/import`, c);
      onRun(r.data);
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Görsel alınamadı. Başka bir aday deneyin.'), { variant: 'error' });
    }
  };

  const searchAgain = async (slide: number, query: string) => {
    try {
      const r = await api.post(`${BASE}/compose/${run.id}/slides/${slide}/search`, { query });
      onRun(r.data);
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Arama yapılamadı'), { variant: 'error' });
    }
  };

  const chosenAll = run.images.filter(x => x.chosen).map(x => x.chosen!);
  const needPermission = chosenAll.filter(c => c.needsPermission);
  const credits = chosenAll.map(c => `${c.credit}${c.license ? ` (${c.license})` : ''}`).filter(Boolean);

  const makePackage = async () => {
    if (dirty) { enqueueSnackbar('Önce kart metinlerini kaydedin.', { variant: 'warning' }); return; }
    setMaking(true);
    try {
      const ids: string[] = [];
      for (const [i, c] of canvases.current.entries()) {
        const blob = await new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.92));
        if (!blob) throw new Error(`Kart ${i + 1} görsele çevrilemedi`);
        const fd = new FormData();
        fd.append('file', blob, `kart-${i + 1}.jpg`);
        const up = await api.post('/content/admin/desk/assets', fd);
        ids.push(up.data.id);
      }
      const tags = design.hashtags.join(' ');
      const creditLine = credits.length ? `\n\nGörseller: ${[...new Set(credits)].join('; ')}` : '';
      const caption = `${design.caption.trim()}${creditLine}${tags ? `\n\n${tags}` : ''}`;
      const r = await api.post(`${BASE}/projects/${projectId}/packages`, { channel: 'INSTAGRAM', content: { caption, assets: ids } });
      enqueueSnackbar('Instagram paketi hazır. Onay ve zamanlama aşağıda.', { variant: 'success' });
      onPackage(r.data);
    } catch (e) {
      enqueueSnackbar(e instanceof Error && !axios.isAxiosError(e) ? e.message : errorText(e, 'Paket oluşturulamadı'), { variant: 'error' });
    } finally {
      setMaking(false);
    }
  };

  return (
    <Box mt={2.5}>
      {run.notFound.length > 0 ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {run.notFound.length} kart için uygun fotoğraf bulunamadı:{' '}
          {run.notFound.map(i => `Kart ${i + 1} ("${rowOf(i)?.query ?? ''}")`).join(', ')}.
          Bu kartlar fotoğrafsız çizilir; isterseniz başka bir arama ifadesiyle tekrar arayın.
        </Alert>
      ) : (
        <Alert severity="success" sx={{ mb: 2 }}>Fotoğraf isteyen her kart için en az bir aday bulundu.</Alert>
      )}

      <Typography variant="subtitle2" fontWeight={700} mb={1}>Önizleme</Typography>
      <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 1, mb: 2, opacity: rendering ? 0.6 : 1 }}>
        {previews.map((src, i) => (
          <Box key={i} component="img" src={src} alt={`Kart ${i + 1}`} sx={{ width: 216, height: 270, flexShrink: 0, borderRadius: 1, border: 1, borderColor: 'divider' }} />
        ))}
        {previews.length === 0 && <Typography variant="caption" color="text.secondary">Kartlar çiziliyor…</Typography>}
      </Box>

      <Stack spacing={1.5}>
        {design.slides.map((s, i) => (
          <SlideEditor key={i} index={i} slide={s} row={rowOf(i)} onChange={p => update(i, p)}
            onUse={c => chooseImage(i, c)} onSearch={q => searchAgain(i, q)} />
        ))}
      </Stack>

      <TextField fullWidth multiline minRows={4} label="Açıklama (Instagram)" value={design.caption} sx={{ mt: 2 }}
        onChange={e => { setDesign(d => ({ ...d, caption: e.target.value })); setDirty(true); }}
        helperText={`Etiketler: ${design.hashtags.join(' ') || 'yok'} · görsel künyeleri pakette açıklamanın sonuna eklenir`} />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} mt={2}>
        <Button data-edit variant="outlined" disabled={!dirty} onClick={save} sx={{ textTransform: 'none' }}>Kart Metinlerini Kaydet</Button>
        <Box flex={1} />
        {needPermission.length > 0 && (
          <FormControlLabel control={<Checkbox checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />}
            label={<Typography variant="body2">Web'den alınan {needPermission.length} görselin kullanım izni teyit edildi</Typography>} />
        )}
        <Button data-edit variant="contained" disabled={making || rendering || dirty || (needPermission.length > 0 && !confirmed)} onClick={makePackage}
          sx={{ textTransform: 'none' }}>
          {making ? 'Hazırlanıyor' : 'Instagram Paketi Oluştur'}
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" display="block" mt={1}>
        Bu hazırlamanın tutarı {run.costUsd.toFixed(2)} USD. Paket onaylanmadan hiçbir yere gönderilmez.
      </Typography>
    </Box>
  );
}

function SlideEditor({ index, slide, row, onChange, onUse, onSearch }: {
  index: number; slide: Slide; row?: ImageRow; onChange: (p: Partial<Slide>) => void;
  onUse: (c: Candidate) => void; onSearch: (q: string) => void;
}) {
  const [query, setQuery] = useState(row?.query ?? slide.imageQuery ?? '');
  const [searching, setSearching] = useState(false);
  const candidates = row?.candidates ?? [];
  const chosen = row?.chosen;
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="center" mb={1}>
        <Typography variant="body2" fontWeight={700}>Kart {index + 1}</Typography>
        <Chip size="small" label={TYPE_LABEL[slide.type] ?? slide.type} />
        {row && !chosen && candidates.length === 0 && <Chip size="small" color="warning" label="Fotoğraf Bulunamadı" />}
        {chosen && <Chip size="small" color="success" label="Fotoğraf Seçildi" />}
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        {slide.type === 'numeral' && <TextField size="small" label="Rakam" value={slide.num} onChange={e => onChange({ num: e.target.value })} sx={{ width: { md: 140 } }} />}
        <TextField size="small" fullWidth label="Başlık" value={slide.title} onChange={e => onChange({ title: e.target.value })} />
      </Stack>
      {slide.type === 'quote' ? (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} mt={1}>
          <TextField size="small" fullWidth multiline label="Alıntı" value={slide.quote} onChange={e => onChange({ quote: e.target.value })} />
          <TextField size="small" label="Söyleyen" value={slide.cite} onChange={e => onChange({ cite: e.target.value })} />
        </Stack>
      ) : slide.type === 'list' ? (
        <TextField size="small" fullWidth multiline label="Maddeler (her satıra bir madde)" value={slide.items.join('\n')} sx={{ mt: 1 }}
          onChange={e => onChange({ items: e.target.value.split('\n') })} />
      ) : (
        <TextField size="small" fullWidth multiline label="Metin" value={slide.body} onChange={e => onChange({ body: e.target.value })} sx={{ mt: 1 }} />
      )}

      {row && (
        <Box mt={1.5}>
          <Stack direction="row" spacing={1} alignItems="center" mb={1}>
            <TextField size="small" fullWidth label="Fotoğraf araması" value={query} onChange={e => setQuery(e.target.value)} />
            <Button size="small" disabled={searching || !query.trim()} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
              onClick={async () => { setSearching(true); try { await onSearch(query); } finally { setSearching(false); } }}>
              {searching ? 'Aranıyor' : 'Tekrar Ara'}
            </Button>
          </Stack>
          {candidates.length > 0 && (
            <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }}>
              {candidates.map(c => {
                const isChosen = chosen?.pageUrl === c.pageUrl && chosen?.credit === (c.credit ?? '');
                return (
                  <Box key={c.url} sx={{ width: 170, flexShrink: 0, border: 2, borderColor: isChosen ? 'success.main' : 'transparent', borderRadius: 1.5, p: 0.5 }}>
                    <Box component="img" src={c.thumbUrl || c.url} alt={c.title ?? ''} loading="lazy" referrerPolicy="no-referrer"
                      sx={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 1, bgcolor: '#F3F4F6' }} />
                    <Chip size="small" sx={{ mt: 0.5, maxWidth: '100%' }} color={c.needsPermission ? 'warning' : 'success'}
                      label={c.needsPermission ? 'İzin Teyidi Gerekli' : `Açık Lisans: ${c.license}`} />
                    <Typography variant="caption" display="block" noWrap title={c.credit}>{c.credit}</Typography>
                    <Stack direction="row" spacing={0.5}>
                      <Button data-edit size="small" onClick={() => onUse(c)} disabled={isChosen} sx={{ textTransform: 'none', minWidth: 0 }}>
                        {isChosen ? 'Seçili' : 'Kullan'}
                      </Button>
                      <Button size="small" component="a" href={c.pageUrl} target="_blank" rel="noreferrer" sx={{ textTransform: 'none', minWidth: 0 }}>Kaynak</Button>
                    </Stack>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
