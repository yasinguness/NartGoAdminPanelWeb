import { useEffect, useRef } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Chip, IconButton, Tooltip, LinearProgress, Link, Stack, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { musicError, musicService, type AlbumImportRow } from '../../services/musicService';
import { useMusicCaps } from './musicUi';

const STATE: Record<AlbumImportRow['state'], { label: string; color: 'default' | 'info' | 'success' | 'error' }> = {
  queued: { label: 'Sırada', color: 'default' },
  running: { label: 'Alınıyor', color: 'info' },
  done: { label: 'Eklendi', color: 'success' },
  reused: { label: 'Var Olan Kullanıldı', color: 'success' },
  failed: { label: 'Alınamadı', color: 'error' },
};
const waiting = (r: AlbumImportRow) => r.state === 'queued' || r.state === 'running';

/** Albümün sunucuda süren ya da yarım kalan aktarımı. Sorunsuz bitmiş aktarım albüm sayfasında yer kaplamaz. */
export default function AlbumImportStatus({ albumId, showFinished }: { albumId: string; showFinished?: boolean }) {
  const { canAlbumUpload: canEdit } = useMusicCaps();
  const qc = useQueryClient();
  const queryKey = ['music', 'album-import', albumId];
  const { data: rows = [], error } = useQuery({
    queryKey, enabled: canEdit, queryFn: () => musicService.albumImports(albumId),
    refetchInterval: (q) => (q.state.data?.some(waiting) ? 2500 : false), staleTime: 0, retry: 1,
  });
  const retry = useMutation({
    mutationFn: async () => {
      for (const batch of new Set(rows.filter((r) => r.state === 'failed').map((r) => r.batch))) await musicService.retryAlbumImport(albumId, batch);
    },
    onSettled: () => qc.invalidateQueries({ queryKey }),
  });

  const remove = useMutation({
    mutationFn: (r: AlbumImportRow) => musicService.removeAlbumImportTrack(albumId, r.batch, r.position),
    onSettled: () => qc.invalidateQueries({ queryKey }),
  });

  const finished = rows.filter((r) => !waiting(r)).length;
  const active = rows.some(waiting);
  const progress = `${finished}/${rows.length}/${active}`;
  const last = useRef(progress);
  useEffect(() => {
    if (last.current === progress) return;
    last.current = progress;
    ['collection', 'collections', 'works', 'overview'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
  }, [progress, qc]);

  if (!canEdit) return null;
  if (error) return <Alert severity="warning" sx={{ mb: 2 }}>{musicError(error, 'Aktarım durumu alınamadı')}</Alert>;
  const failed = rows.filter((r) => r.state === 'failed').length;
  if (!rows.length || (!active && !failed && !showFinished)) return null;
  const count = (state: AlbumImportRow['state']) => rows.filter((r) => r.state === state).length;

  return (
    <Stack spacing={1} sx={{ mb: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography fontWeight={600} sx={{ flex: 1 }} aria-live="polite">
          {active ? `Parçalar aktarılıyor · ${finished}/${rows.length}` : failed ? `${failed} parça alınamadı` : 'Aktarım tamamlandı'}
        </Typography>
        {failed && !active ? (
          <Button size="small" variant="outlined" disabled={retry.isPending} onClick={() => retry.mutate()}>Alınamayanları Yeniden Dene</Button>
        ) : null}
      </Stack>
      {active ? <LinearProgress variant="determinate" value={(100 * finished) / rows.length} aria-label="Aktarım ilerlemesi" sx={{ borderRadius: 1 }} /> : null}
      <Typography variant="body2" color="text.secondary">
        {count('done')} yeni şarkı, {count('reused')} var olan şarkı{failed ? `, ${failed} hata` : ''}.
        {active ? ' Aktarım sunucuda sürer; bu sayfayı kapatabilirsiniz.' : ''}
      </Typography>
      {remove.isError ? <Alert severity="error">{musicError(remove.error)}</Alert> : null}
      {retry.isError ? <Alert severity="error">{musicError(retry.error)}</Alert> : null}
      {rows.filter((r) => showFinished || active || r.state === 'failed').map((r) => (
        <Stack key={`${r.batch}-${r.position}`} direction="row" spacing={1} alignItems="center" sx={{ borderTop: 1, borderColor: 'divider', pt: 0.75 }}>
          <Typography variant="body2" color="text.secondary" sx={{ width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.position + 1}</Typography>
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            {r.workId
              ? <Link component={RouterLink} to={`/music/works/${r.workId}`} color="inherit" underline="hover" variant="body2" noWrap>{r.title || 'Adsız'}</Link>
              : <Typography variant="body2" noWrap>{r.title || 'Adsız'}</Typography>}
            {r.message ? <Typography variant="caption" color="error">{r.message}</Typography> : null}
          </Stack>
          <Chip size="small" variant="outlined" label={STATE[r.state].label} color={STATE[r.state].color} />
          {r.state === 'failed' || r.state === 'queued' ? (
            <Tooltip title="Bu Parçadan Vazgeç">
              <span>
                <IconButton size="small" color="error" aria-label={`${r.title || 'Adsız'}: bu parçadan vazgeç`} disabled={remove.isPending} onClick={() => remove.mutate(r)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          ) : null}
        </Stack>
      ))}
    </Stack>
  );
}
