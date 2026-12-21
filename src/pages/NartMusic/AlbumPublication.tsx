import { useQuery } from '@tanstack/react-query';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import { musicService, type CollectionItem } from '../../services/musicService';
import { PublicationActions, PublicationHistory } from './PublicationJobs';

export function missingDetails(item: Partial<CollectionItem>) {
  return [
    item.hasArtist === false && 'sanatçı', item.hasCover === false && 'kapak',
    item.hasDuration === false && 'süre', item.audioRightsOk === false && 'hak bilgisi',
    !item.processing && item.hasAudio === false && 'ses',
  ].filter(Boolean).join(', ');
}

export default function AlbumPublication({ id, visible, unsaved }: { id: string; visible: boolean; unsaved: boolean }) {
  const { data } = useQuery({
    queryKey: ['music', 'collection', id],
    queryFn: () => musicService.collection(id),
  });
  if (!data) return null;
  const live = data.items.filter(i => (i.publishedRecordings ?? 0) > 0);
  const drafts = data.items.filter(i => i.status !== 'archived' && i.draftRecordings === 1 && !i.publishedRecordings);
  const total = data.items.length;
  const published = data.items.filter(i => i.status === 'published').length;
  const percent = total ? Math.round(100 * live.length / total) : 0;
  return <Stack spacing={1.5} sx={{ mb: 2 }}>
    <Alert severity={visible && !live.length ? 'warning' : 'info'}>
      {published}/{total} eser yayında. <strong>{live.length}/{total} şarkının sesi yayında (%{percent}).</strong>{' '}
      {!visible ? 'Albüm gizli. Şarkılar ayrı olarak yayımlanabilir.'
        : !live.length ? 'Albümde yayında ses kaydı yok.'
          : 'Ses ve söz yayınları ayrı yönetilir.'}
    </Alert>
    <LinearProgress variant="determinate" value={percent} aria-label="Yayındaki ses oranı" />
    <Typography variant="body2">
      {data.items.filter(i => i.processing).length} işleniyor · {data.items.filter(i => i.audioRightsOk === false).length} hak bilgisi eksik · {data.items.filter(i => i.lyricsPublished).length} söz yayında
    </Typography>
    {unsaved && <Typography>Önce değişiklikleri kaydedin veya geri alın.</Typography>}
    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
      <PublicationActions publish={drafts} unpublish={live} albumId={id} disabled={unsaved} enableAlbum={!visible} />
    </Stack>
    <PublicationHistory albumId={id} />
  </Stack>;
}
