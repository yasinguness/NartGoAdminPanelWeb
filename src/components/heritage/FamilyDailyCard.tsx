import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, LinearProgress, Paper, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import type { SxProps } from '@mui/material';
import { useSnackbar } from 'notistack';
import { familyAtlasService, type FamilyDailyChoice, type FamilyDailyItem, type MergeSide } from '../../services/familyAtlasService';
import { errorText } from '../../services/heritageReviewService';

/**
 * Günün sülale soruları: iki ad yan yana, üç düğme. Kontrol Paneli'nde ve Sülale Atlası'nda aynı kart.
 * Soru sayısı ve sırası sunucudan gelir. Bkz. docs/plan/nartgo-sulale-atlasi.md
 */
const KEY = ['heritage', 'family-daily'];
const ADVICE: Record<string, string> = { SAME: 'Aynı görünüyor.', MAYBE: 'Aynı olabilir.', UNSURE: 'Emin değiliz, bilen biri karar vermeli.', DIFFERENT: 'Farklı görünüyor.' };
const pair = (i: FamilyDailyItem) => `${i.a.id}-${i.b.id}`;

interface Progress { items: FamilyDailyItem[]; at: number; done: number }

export default function FamilyDailyCard({ sx }: { sx?: SxProps }) {
  const { enqueueSnackbar } = useSnackbar();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => familyAtlasService.daily(false, { skipAuthRedirect: true }),
    // Cevaplanan soru önbellekten geri gelmesin diye kart her açılışta yeniden sorar.
    gcTime: 0, refetchOnWindowFocus: false,
    // Uç sunucuda henüz yoksa (404) kart hiç çizilmez.
    retry: (n, e) => (e as { response?: { status?: number } })?.response?.status !== 404 && n < 1,
  });
  const [name, setName] = useState<{ pair: string; value: string } | null>(null);
  const [last, setLast] = useState<{ text: string; decisionId?: string; before: Progress } | null>(null);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<Progress | null>(null);

  if (query.isPending) return <Paper variant="outlined" sx={{ p: 2.5, ...sx } as SxProps}><Skeleton height={32} /><Skeleton height={90} /></Paper>;
  if (query.isError) {
    if ((query.error as { response?: { status?: number } })?.response?.status === 404) return null;
    return <Alert severity="warning" sx={sx} action={<Button size="small" color="inherit" onClick={() => void query.refetch()}>Tekrar Dene</Button>}>Sülale soruları alınamadı.</Alert>;
  }

  const { goal } = query.data;
  const now: Progress = local ?? { items: query.data.items, at: 0, done: query.data.done };
  const item = now.items[now.at];
  const chosen = item && name?.pair === pair(item) ? name.value : item?.names[0];

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };
  const answer = (choice: FamilyDailyChoice) => run(async () => {
    try {
      const r = await familyAtlasService.answerDaily(item.a.id, item.b.id, choice, choice === 'SAME' ? chosen : undefined);
      setLocal({ ...now, at: now.at + 1, done: r.done });
      setLast({
        decisionId: r.decisionId, before: now,
        text: choice === 'SAME' ? `Birleştirildi: ${chosen}` : choice === 'DIFFERENT' ? `Ayrı kaldı: ${item.a.name} ve ${item.b.name}` : 'Sonraya bırakıldı.',
      });
    } catch (e) {
      // Başkası az önce karara bağlamış olabilir: liste tazelenir, kart takılıp kalmaz.
      if ((e as { response?: { status?: number } })?.response?.status === 409) { setLast(null); setLocal(null); await client.invalidateQueries({ queryKey: KEY }); }
      throw e;
    }
  });
  const undo = () => run(async () => {
    if (!last?.decisionId) return;
    await familyAtlasService.undo(last.decisionId);
    setLocal({ ...last.before, done: Math.max(0, now.done - 1) });
    setLast(null);
  });
  const more = () => run(async () => {
    const r = await familyAtlasService.daily(true);
    if (r.items.length === 0) enqueueSnackbar('Bekleyen soru kalmadı.', { variant: 'info' });
    setLast(null);
    setLocal({ items: r.items, at: 0, done: r.done });
  });

  const total = Math.max(goal, now.done + (now.items.length - now.at));
  return (
    <Paper variant="outlined" component="section" aria-label="Günün sülale soruları" sx={{ p: 2.5, ...sx } as SxProps}>
      <Stack direction="row" alignItems="baseline" spacing={2}>
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>{item ? 'Aynı sülale mi?' : 'Sülale Soruları'}</Typography>
        <Typography variant="body2" color="text.secondary">Bugün {now.done} / {item ? total : goal}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={Math.min(100, (now.done / (item ? total : goal)) * 100)} aria-label="Bugünkü ilerleme" sx={{ mt: 1, mb: 2, borderRadius: 1 }} />

      {item ? (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <Family side={item.a} /><Family side={item.b} />
          </Box>
          <Typography variant="body2" sx={{ mt: 1.5 }}>{item.advice && <b>{ADVICE[item.advice]} </b>}{item.reason}</Typography>
          {item.names.length > 1 && (
            <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
              <Typography variant="body2" color="text.secondary">Aynıysa kalacak ad</Typography>
              <ToggleButtonGroup exclusive size="small" value={chosen} disabled={busy} aria-label="Kalacak ad"
                onChange={(_, v: string | null) => v && setName({ pair: pair(item), value: v })}>
                {item.names.map((n) => <ToggleButton key={n} value={n} sx={{ textTransform: 'none', py: 0.25 }}>{n}</ToggleButton>)}
              </ToggleButtonGroup>
            </Stack>
          )}
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
            <Button variant="contained" disabled={busy} onClick={() => void answer('SAME')}>Aynı, Birleştir</Button>
            <Button variant="outlined" disabled={busy} onClick={() => void answer('DIFFERENT')}>Farklı</Button>
            <Button color="inherit" disabled={busy} onClick={() => void answer('UNSURE')}>Emin Değilim</Button>
          </Stack>
        </>
      ) : (
        <Stack direction="row" alignItems="center" spacing={2} flexWrap="wrap" useFlexGap>
          <Typography color="text.secondary" sx={{ flex: 1 }}>{now.done >= goal ? 'Bugünkü sorular bitti. Yarın yenileri gelir.' : 'Şu an bekleyen soru yok.'}</Typography>
          {now.done >= goal && <Button size="small" disabled={busy} onClick={() => void more()}>10 Soru Daha</Button>}
        </Stack>
      )}
      {last && (
        <Stack direction="row" alignItems="center" spacing={1} role="status" sx={{ mt: 1.5, pt: 1, borderTop: 1, borderColor: 'divider' }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{last.text}</Typography>
          {last.decisionId && <Button size="small" disabled={busy} onClick={() => void undo()}>Geri Al</Button>}
        </Stack>
      )}
    </Paper>
  );
}

function Family({ side }: { side: MergeSide }) {
  const more = side.villageCount - 2;
  return (
    <Box sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, minWidth: 0 }}>
      <Typography sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{side.name}</Typography>
      <Typography variant="body2" color="text.secondary">
        {side.villageCount === 0 ? 'Köyü kayıtlı değil'
          : side.villages.slice(0, 2).map((v) => (v.province ? `${v.name} (${v.province})` : v.name)).join(', ') + (more > 0 ? ` ve ${more} köy daha` : '')}
      </Typography>
      {side.tribes.length > 0 && <Typography variant="body2" color="text.secondary">{side.tribes.join(', ')}</Typography>}
    </Box>
  );
}
