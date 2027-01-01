/**
 * Araştırma ve yazı: Claude ve GPT-6.3 Astra aynı konuyu ayrı araştırıp yazar, taslaklar yan yana durur.
 * Editör birini seçer (projenin taslağına sürümlü yazılır, bekleyen onaylar geri çekilir) ya da iki taslaktan
 * parça kopyalayıp proje taslağında elle birleştirir. Anahtar değerleri panele hiç gelmez; yalnız tanımlı olup olmadığı.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, LinearProgress, Paper, Stack, TextField, Typography } from '@mui/material';
import axios from 'axios';
import { useSnackbar } from 'notistack';
import { api } from '../../services/api';

const BASE = '/content/admin/center';

interface ModelInfo { key: string; label: string; modelId: string; configured: boolean; maxRunUsd: number }
interface ResearchStatus { enabled: boolean; monthlyCapUsd: number; monthSpentUsd: number; models: ModelInfo[] }
interface Source { url: string; title: string }
export interface ResearchRun {
  id: string; batchId: string; modelKey: string; label: string; state: 'RUNNING' | 'DONE' | 'FAILED' | 'SKIPPED';
  text?: string; sources: Source[]; searches: number; costUsd: number; note?: string; error?: string;
  createdBy: string; createdAt: string; finishedAt?: string;
}

const RUN_STATE: Record<ResearchRun['state'], { label: string; color: 'info' | 'success' | 'error' | 'default' }> = {
  RUNNING: { label: 'Araştırıyor', color: 'info' },
  DONE: { label: 'Hazır', color: 'success' },
  FAILED: { label: 'Başarısız', color: 'error' },
  SKIPPED: { label: 'Çalışmadı', color: 'default' },
};

const usd = (v: number) => `${v.toFixed(2)} USD`;
const errorText = (e: unknown, fallback: string) =>
  (axios.isAxiosError(e) && (e.response?.data as { message?: string })?.message) || fallback;

interface Props {
  projectId: string;
  projectTitle: string;
  notes: string;
  projectVersion: number;
  chosenRunId?: string;
  /** Projede kaydedilmemiş değişiklik varsa seçim kapalı (üzerine yazmasın). */
  unsaved: boolean;
  onChosen: () => void;
}

export default function ResearchPanel({ projectId, projectTitle, notes, projectVersion, chosenRunId, unsaved, onChosen }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const [status, setStatus] = useState<ResearchStatus | null>(null);
  const [runs, setRuns] = useState<ResearchRun[]>([]);
  const [direction, setDirection] = useState('');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([api.get(`${BASE}/research/status`), api.get(`${BASE}/projects/${projectId}/research`)]);
    setStatus(s.data);
    setRuns(r.data);
  }, [projectId]);
  useEffect(() => { load().catch(() => setStatus(null)); }, [load]);

  const running = runs.some(r => r.state === 'RUNNING');
  // Süren çalıştırma varken 10 sn'de bir yenile.
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => { load().catch(() => undefined); }, 10_000);
    return () => window.clearInterval(t);
  }, [running, load]);

  // En son başlatılan çalıştırma grubu yan yana; eskiler altta kısa liste.
  const latest = useMemo(() => {
    if (runs.length === 0) return [];
    return runs.filter(r => r.batchId === runs[0].batchId).sort((a, b) => a.label.localeCompare(b.label));
  }, [runs]);
  const older = useMemo(() => runs.filter(r => r.state === 'DONE' && !latest.includes(r)), [runs, latest]);

  if (!status) return null;

  const worst = status.models.filter(m => m.configured).reduce((s, m) => s + m.maxRunUsd, 0);
  const anyConfigured = status.models.some(m => m.configured);

  const start = async () => {
    setStarting(true);
    try {
      await api.post(`${BASE}/projects/${projectId}/research`, { title: projectTitle, notes, direction });
      await load();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Araştırma başlatılamadı'), { variant: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const choose = async (run: ResearchRun) => {
    if (unsaved) {
      enqueueSnackbar('Önce projedeki değişikliği kaydedin; seçim taslağın üzerine yazar.', { variant: 'warning' });
      return;
    }
    try {
      await api.post(`${BASE}/research/${run.id}/choose`, null, { headers: { 'If-Match': `"${projectVersion}"` } });
      enqueueSnackbar(`${run.label} taslağı projeye yazıldı. Bekleyen onaylar varsa geri çekildi.`, { variant: 'success' });
      onChosen();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        enqueueSnackbar('Proje bu arada değişti. Sayfa güncellendi, tekrar seçin.', { variant: 'warning' });
        onChosen();
      } else enqueueSnackbar(errorText(e, 'Taslak seçilemedi'), { variant: 'error' });
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
      <Stack direction="row" alignItems="baseline" spacing={1} mb={0.5} flexWrap="wrap">
        <Typography fontWeight={700}>Araştırma ve Yazı</Typography>
        <Typography variant="caption" color="text.secondary">
          Bu ay {usd(status.monthSpentUsd)} / {usd(status.monthlyCapUsd)}
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" mb={1.5}>
        {status.models.map(m => m.label).join(' ve ')} konuyu ayrı ayrı araştırıp yazar. İkisini yan yana okuyup birini seçin
        ya da parçalarını proje taslağında birleştirin. Başlık ve notlar talimata eklenir.
      </Typography>

      {!status.enabled && <Alert severity="info" sx={{ mb: 1.5 }}>Araştırma bu sunucuda kapalı (CONTENT_RESEARCH_ENABLED).</Alert>}
      {status.enabled && status.models.filter(m => !m.configured).map(m => (
        <Alert key={m.key} severity="warning" sx={{ mb: 1 }}>{m.label} için sunucuda API anahtarı tanımlı değil; bu model çalışmaz.</Alert>
      ))}

      {status.enabled && (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'flex-start' }} mb={2}>
          <TextField fullWidth size="small" label="Araştırma yönü (isteğe bağlı)" value={direction} onChange={e => setDirection(e.target.value)}
            placeholder="Örn. 1864 sonrası göç yolları, köyün kuruluş anlatıları" />
          <Box sx={{ flexShrink: 0 }}>
            <Button data-edit variant="contained" disabled={running || starting || !anyConfigured} onClick={start} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
              {running ? 'Araştırma sürüyor' : 'Araştır ve Yaz'}
            </Button>
            <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>En çok {usd(worst)}</Typography>
          </Box>
        </Stack>
      )}

      {running && <LinearProgress sx={{ mb: 1.5 }} />}

      {latest.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: `repeat(${latest.length}, minmax(0, 1fr))` }, gap: 1.5 }}>
          {latest.map(r => <DraftCard key={r.id} run={r} chosen={r.id === chosenRunId} onChoose={() => choose(r)} />)}
        </Box>
      )}

      {older.length > 0 && (
        <Box mt={2}>
          <Typography variant="caption" color="text.secondary">Önceki taslaklar</Typography>
          <Stack spacing={0.5} mt={0.5}>
            {older.slice(0, 6).map(r => (
              <Stack key={r.id} direction="row" spacing={1} alignItems="center">
                <Typography variant="body2" sx={{ minWidth: 0, flex: 1 }} noWrap>
                  {r.label} · {new Date(r.createdAt).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  {r.id === chosenRunId ? ' · Seçili' : ''}
                </Typography>
                <Button data-edit size="small" onClick={() => choose(r)} disabled={r.id === chosenRunId}>Bunu seç</Button>
              </Stack>
            ))}
          </Stack>
        </Box>
      )}
    </Paper>
  );
}

function DraftCard({ run, chosen, onChoose }: { run: ResearchRun; chosen: boolean; onChoose: () => void }) {
  const s = RUN_STATE[run.state];
  return (
    <Box sx={{ border: 1, borderColor: chosen ? 'success.main' : 'divider', borderRadius: 2, p: 1.5, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <Stack direction="row" spacing={1} alignItems="center" mb={1} flexWrap="wrap">
        <Typography fontWeight={700} variant="body2">{run.label}</Typography>
        <Chip size="small" color={s.color} label={chosen ? 'Seçili' : s.label} />
        <Box flex={1} />
        {run.state !== 'SKIPPED' && run.state !== 'RUNNING' && (
          <Typography variant="caption" color="text.secondary">{run.searches} arama · {usd(run.costUsd)}</Typography>
        )}
      </Stack>
      {run.state === 'RUNNING' && <Typography variant="body2" color="text.secondary">Kaynakları arıyor ve yazıyor. Birkaç dakika sürebilir.</Typography>}
      {run.error && <Typography variant="body2" color={run.state === 'FAILED' ? 'error' : 'text.secondary'}>{run.error}</Typography>}
      {run.note && <Alert severity="warning" sx={{ mb: 1 }}>{run.note}</Alert>}
      {run.text && (
        <Box sx={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, maxHeight: 520, overflow: 'auto', bgcolor: '#F9FAFB', p: 1.5, borderRadius: 1.5, userSelect: 'text' }}>
          {run.text}
        </Box>
      )}
      {run.sources.length > 0 && (
        <Box mt={1}>
          <Typography variant="caption" color="text.secondary">Kaynaklar ({run.sources.length})</Typography>
          <Stack spacing={0.25}>
            {run.sources.map(src => (
              <Typography key={src.url} variant="caption" component="a" href={src.url} target="_blank" rel="noreferrer" noWrap
                sx={{ display: 'block', color: 'primary.main' }}>{src.title || src.url}</Typography>
            ))}
          </Stack>
        </Box>
      )}
      {run.state === 'DONE' && (
        <Stack direction="row" spacing={1} mt={1.5}>
          <Button data-edit size="small" variant={chosen ? 'outlined' : 'contained'} disabled={chosen} onClick={onChoose} sx={{ textTransform: 'none' }}>
            {chosen ? 'Proje taslağında' : 'Bu taslağı seç'}
          </Button>
          <Button size="small" onClick={() => navigator.clipboard?.writeText(run.text ?? '')} sx={{ textTransform: 'none' }}>Metni kopyala</Button>
        </Stack>
      )}
    </Box>
  );
}
