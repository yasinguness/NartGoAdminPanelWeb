import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Box, Button, Chip, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { ConfirmDialog } from '../../../components/Actions';
import { fmtMinutes } from '../../../components/Data/UsageChart';
import { listeningService } from '../../../services/musicListeningService';
import { musicError } from '../../../services/musicService';
import { Empty, LoadError, Panel, n, when } from './parts';

/** Dönem özeti: dinleyicinin uygulamada gördüğü kişisel özet (sunucudaki adı "wrapped"). */

const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number);

function periodName(key: string) {
  const fixed: Record<string, string> = { last30: 'Son 30 gün', last90: 'Son 90 gün', all: 'Bütün zamanlar' };
  if (fixed[key]) return fixed[key];
  const [y, m] = key.split('-').map(Number);
  return m ? new Date(y, m - 1, 15).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }) : `${y} yılı`;
}
const OPTIONS = [
  String(year), String(year - 1), 'last30', 'last90', 'all',
  ...Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 15)).toISOString().slice(0, 7)),
];

function PeriodSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextField select size="small" label="Dönem" value={value} onChange={(e) => onChange(e.target.value)} sx={{ width: 180 }}>
      {OPTIONS.map((k) => <MenuItem key={k} value={k}>{periodName(k)}</MenuItem>)}
    </TextField>
  );
}

export function RecapsTab() {
  const [period, setPeriod] = useState(String(year));
  const [action, setAction] = useState<{ periodKey: string; published: boolean } | null>(null);
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const list = useQuery({ queryKey: ['music', 'recaps'], queryFn: listeningService.recaps });
  const save = useMutation({
    mutationFn: listeningService.publishRecap,
    onSuccess: (r, input) => {
      void qc.invalidateQueries({ queryKey: ['music', 'recaps'] });
      enqueueSnackbar(`${n(r.listeners)} dinleyicinin özeti ${input.published ? 'yayında' : 'yayından kaldırıldı'}`, { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
    onSettled: () => setAction(null),
  });
  if (list.error) return <LoadError error={list.error} retry={() => void list.refetch()} />;
  return (
    <Panel flush title="Dönem özetleri"
      note="Dinleyici, seçtiğiniz dönemde en çok ne dinlediğini uygulamada görür. Herkes yalnız kendi özetini görür."
      action={(
        <Stack direction="row" gap={1}>
          <PeriodSelect value={period} onChange={setPeriod} />
          <Button variant="contained" disabled={save.isPending} onClick={() => setAction({ periodKey: period, published: true })}>Özetleri Yayınla</Button>
        </Stack>
      )}>
      {list.isLoading ? <LinearProgress /> : null}
      {list.data?.length === 0 ? <Empty>Henüz özet yayınlanmadı. Bir kişinin özetini önceden görmek için dinleyici sayfasını açın.</Empty> : null}
      {list.data?.map((r) => (
        <Stack key={r.periodKey} direction="row" alignItems="center" gap={2} flexWrap="wrap" sx={{ px: 2.5, py: 1.75, borderTop: 1, borderColor: 'divider' }}>
          <Box sx={{ flex: 1, minWidth: 180 }}>
            <Typography fontWeight={600}>{periodName(r.periodKey)}</Typography>
            <Typography variant="body2" color="text.secondary">{n(r.listeners)} dinleyici, son güncelleme {when(r.updatedAt)}</Typography>
          </Box>
          <Chip size="small" variant="outlined" label={r.publishedListeners ? 'Yayında' : 'Yayında Değil'} color={r.publishedListeners ? 'success' : 'default'} />
          <Button size="small" variant="outlined" disabled={save.isPending} onClick={() => setAction({ periodKey: r.periodKey, published: !r.publishedListeners })}>
            {r.publishedListeners ? 'Yayından Kaldır' : 'Yeniden Yayınla'}
          </Button>
        </Stack>
      ))}
      <ConfirmDialog
        open={!!action} onClose={() => setAction(null)} onConfirm={() => action && save.mutate(action)} loading={save.isPending} severity="warning"
        title={action?.published ? 'Özetler Yayınlansın mı?' : 'Özetler Yayından Kaldırılsın mı?'}
        confirmText={action?.published ? 'Yayınla' : 'Yayından Kaldır'}
        message={action?.published
          ? `${periodName(action.periodKey)} içinde dinleme yapan herkesin özeti hesaplanır ve uygulamada görünür. Bu dönemin eski özeti varsa yerini alır.`
          : `${action ? periodName(action.periodKey) : ''} özeti uygulamada artık görünmez.`}
      />
    </Panel>
  );
}

/** Dinleyicinin özeti uygulamada nasıl görünecek. */
export function RecapPreview({ userId }: { userId: string }) {
  const [period, setPeriod] = useState(String(year));
  const { data: r, error, refetch } = useQuery({ queryKey: ['music', 'recap', userId, period], queryFn: () => listeningService.recap(userId, period) });
  const groups = r ? [
    { title: 'Şarkılar', rows: r.topWorks.map((w) => ({ label: w.title, count: w.plays })) },
    { title: 'Sanatçılar', rows: r.topArtists },
    { title: 'Türler', rows: r.topGenres },
  ].filter((g) => g.rows.length) : [];
  return (
    <Panel title="Dönem özeti önizlemesi" note={r?.published ? 'Yayında, dinleyici uygulamada görüyor.' : 'Dinleyici yayınlanana kadar görmez.'}
      action={<PeriodSelect value={period} onChange={setPeriod} />}>
      {error ? <LoadError error={error} retry={() => void refetch()} /> : null}
      {r && !r.totalPlays ? <Typography variant="body2" color="text.secondary">Bu dönemde dinleme yok.</Typography> : null}
      {r?.totalPlays ? (
        <>
          <Typography variant="body2">
            <strong>{r.persona}</strong>, {fmtMinutes(r.estimatedMinutes)} ve {n(r.totalPlays)} dinleme. Üst üste en çok {r.longestStreakDays} gün dinledi.
          </Typography>
          <Box sx={{ display: 'grid', gap: 2, mt: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            {groups.map((g) => (
              <Box key={g.title}>
                <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>{g.title}</Typography>
                {g.rows.slice(0, 5).map((x, i) => <Typography key={i} variant="body2" color="text.secondary">{i + 1}. {x.label} ({n(x.count)})</Typography>)}
              </Box>
            ))}
          </Box>
        </>
      ) : null}
    </Panel>
  );
}
