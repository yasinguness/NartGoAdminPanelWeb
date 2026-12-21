import { useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, LinearProgress, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import DownloadIcon from '@mui/icons-material/CloudDownload';
import { musicError, musicService, type CollectionInfo, type CollectionTrack } from '../../services/musicService';
import { licenseLabel } from './linkRights';

const clock = (ms?: number | null) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : '');

/** İndirmesi başlayan parça; Albüm Yükle bunları satır olarak alır. */
export interface ImportedTrack { url: string; assetId: string; title: string; uploader: string | null; durationMs: number | null }

/**
 * Albüm Yükle › SoundCloud bağlantısından.
 *
 * Çalma listesi ya da sanatçı profilinin bağlantısı verilir; parçalar listelenir, seçilir ve
 * hepsi tek seferde inmeye başlar. Her parça sunucuda tek parça akışının kurallarından geçer:
 * yükleyen indirmeyi kapattıysa, SoundCloud yalnız önizleme veriyorsa ya da 30 dakikayı aşıyorsa
 * alınmaz ve nedeni yanında yazar. Daha önce alınmış parçalar işaretlenir ve varsayılan olarak
 * seçilmez; aynı şarkı iki kez inmesin.
 */
export default function SoundCloudImport({ disabled, onStarted }: {
  disabled?: boolean;
  onStarted: (tracks: ImportedTrack[], meta: { title: string; uploader: string | null }) => void;
}) {
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState<CollectionInfo | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [starting, setStarting] = useState(false);
  const [skipped, setSkipped] = useState<{ title: string; reason: string }[]>([]);

  const read = async () => {
    setReading(true); setReadError(null); setInfo(null); setSkipped([]);
    try {
      const i = await musicService.collectionInfo(url.trim());
      setInfo(i);
      // Alınabilen ve daha önce alınmamış parçalar baştan seçili.
      setSelected(new Set(i.tracks.filter((t) => !t.blocked && !t.existingAssetId).map((t) => t.url)));
    } catch (e) {
      setReadError(musicError(e, 'Liste okunamadı'));
    } finally {
      setReading(false);
    }
  };

  const counts = useMemo(() => {
    const t = info?.tracks ?? [];
    return {
      open: t.filter((x) => !x.blocked).length,
      blocked: t.filter((x) => !!x.blocked).length,
      existing: t.filter((x) => !!x.existingAssetId).length,
    };
  }, [info]);

  const selectable = (t: CollectionTrack) => !t.blocked;
  const toggle = (t: CollectionTrack) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(t.url)) n.delete(t.url); else n.add(t.url);
    return n;
  });
  const setAll = (on: boolean) => setSelected(new Set(on ? (info?.tracks ?? []).filter(selectable).map((t) => t.url) : []));

  const start = async () => {
    if (!info) return;
    setStarting(true); setReadError(null);
    try {
      // Sıra listedeki gibi kalsın: seçim kümesi değil, listenin sırası esas.
      const ordered = info.tracks.filter((t) => selected.has(t.url));
      const res = await musicService.fromCollection({ url: info.url, trackUrls: ordered.map((t) => t.url) });
      const byUrl = new Map(info.tracks.map((t) => [t.url, t]));
      const startedByUrl = new Map(res.started.map((s) => [s.url, s.assetId]));
      const rows: ImportedTrack[] = ordered.flatMap((t) => {
        const assetId = startedByUrl.get(t.url);
        return assetId ? [{ url: t.url, assetId, title: t.title ?? '', uploader: t.uploader, durationMs: t.durationMs }] : [];
      });
      setSkipped(res.skipped.map((s) => ({ title: byUrl.get(s.url)?.title ?? s.url, reason: s.reason })));
      if (rows.length) {
        onStarted(rows, { title: info.title, uploader: info.uploader });
        setInfo(null); setUrl(''); setSelected(new Set());
      }
    } catch (e) {
      setReadError(musicError(e, 'İndirme başlatılamadı'));
    } finally {
      setStarting(false);
    }
  };

  const busy = disabled || reading || starting;
  const canStart = !!info && selected.size > 0 && !busy;

  return (
    <Stack spacing={1.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'flex-start' }}>
        <TextField size="small" fullWidth label="SoundCloud çalma listesi ya da sanatçı profili"
          placeholder="https://soundcloud.com/sanatci/sets/album" value={url} disabled={busy}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && url.trim()) void read(); }}
          helperText="Profil bağlantısında sanatçının kendi yüklediği parçalar gelir; beğeniler ve yeniden paylaşımlar alınmaz." />
        <Button variant="outlined" startIcon={<LinkIcon />} disabled={busy || !url.trim()} onClick={() => void read()} sx={{ flexShrink: 0, mt: { sm: '1px' } }}>
          Listeyi Oku
        </Button>
      </Stack>
      {reading ? (
        <Box>
          <LinearProgress sx={{ borderRadius: 1 }} />
          <Typography variant="caption" color="text.secondary">Parçalar okunuyor; uzun listede yarım dakika sürebilir. Ses inmiyor.</Typography>
        </Box>
      ) : null}
      {readError ? <Alert severity="error">{readError}</Alert> : null}
      {skipped.length ? (
        <Alert severity="warning" onClose={() => setSkipped([])}>
          <Typography variant="body2" fontWeight={600}>{skipped.length} parça alınamadı:</Typography>
          {skipped.slice(0, 6).map((s) => <Typography key={s.title} variant="caption" display="block">{s.title} — {s.reason}</Typography>)}
          {skipped.length > 6 ? <Typography variant="caption">ve {skipped.length - 6} parça daha.</Typography> : null}
        </Alert>
      ) : null}

      {info ? (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <Box sx={{ p: 1.5, bgcolor: 'action.hover' }}>
            <Typography fontWeight={700}>{info.title}</Typography>
            <Typography variant="caption" color="text.secondary">
              {[info.kind === 'profile' ? 'Sanatçı profili' : 'Çalma listesi', info.uploader, `${info.total} parça`,
                `${counts.open} alınabilir`, counts.existing ? `${counts.existing} daha önce alınmış` : null,
                counts.blocked ? `${counts.blocked} alınamaz` : null].filter(Boolean).join(' · ')}
            </Typography>
            {info.truncated ? (
              <Alert severity="info" sx={{ mt: 1, py: 0 }}>Liste uzun; ilk {info.total} parça gösteriliyor. Kalanı için listeyi bölerek ekleyin.</Alert>
            ) : null}
          </Box>
          <Stack direction="row" spacing={1} sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Button size="small" onClick={() => setAll(true)} disabled={busy}>Alınabilenlerin hepsi</Button>
            <Button size="small" onClick={() => setAll(false)} disabled={busy}>Hiçbiri</Button>
            <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', ml: 'auto' }}>{selected.size} seçili</Typography>
          </Stack>
          <Box sx={{ maxHeight: 360, overflowY: 'auto' }}>
            {info.tracks.map((t, i) => (
              <Stack key={t.url} direction="row" spacing={1} alignItems="center"
                sx={{ px: 1, py: 0.5, borderTop: 1, borderColor: 'divider', opacity: t.blocked ? 0.6 : 1 }}>
                <Checkbox size="small" checked={selected.has(t.url)} disabled={busy || !selectable(t)} onChange={() => toggle(t)}
                  inputProps={{ 'aria-label': `${t.title ?? t.url} seç` }} />
                <Typography variant="body2" color="text.secondary" sx={{ width: 22, textAlign: 'right' }}>{i + 1}</Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap>{t.title || t.url}</Typography>
                  <Typography variant="caption" color={t.blocked ? 'error' : 'text.secondary'} noWrap display="block">
                    {t.blocked ?? [t.uploader, `Lisans: ${licenseLabel(t.license)}`].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                {t.existingAssetId ? (
                  <Tooltip title="Bu parça daha önce bağlantıdan alınmış. Yine de seçebilirsiniz; ikinci kez iner.">
                    <Chip size="small" label="Daha önce alındı" color="warning" variant="outlined" />
                  </Tooltip>
                ) : null}
                <Typography variant="caption" color="text.secondary" sx={{ width: 40, textAlign: 'right' }}>{clock(t.durationMs)}</Typography>
              </Stack>
            ))}
          </Box>
          <Box sx={{ p: 1.5, borderTop: 1, borderColor: 'divider' }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Button variant="contained" startIcon={<DownloadIcon />} disabled={!canStart} onClick={() => void start()}>
                {starting ? 'Başlatılıyor…' : `Seçilen ${selected.size} parçayı indir`}
              </Button>
              <Typography variant="caption" color="text.secondary">
                Parçalar sırayla iner; aşağıdaki listeye eklenir, inerken adlarını düzenleyebilirsiniz.
              </Typography>
            </Stack>
          </Box>
        </Paper>
      ) : null}
    </Stack>
  );
}
