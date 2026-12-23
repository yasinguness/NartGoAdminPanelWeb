import { Link as RouterLink, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Stack, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { fmtMinutes } from '../../components/Data/UsageChart';
import { listeningService } from '../../services/musicListeningService';
import { useMusicCaps } from './musicUi';
import HistoryTable from './listening/HistoryTable';
import ListenersTable from './listening/ListenersTable';
import { Cover, Figures, ListeningCharts, LoadError, Loading, PeriodPicker, n, percent, usePeriod, versus } from './listening/parts';

/** NartMusic › Dinleme › tek şarkı: ne kadar dinlendi, kimler dinledi. */
export default function NartMusicSongListening() {
  const { workId = '' } = useParams();
  const [days] = usePeriod();
  const { canManage } = useMusicCaps();
  const { data: d, error, refetch } = useQuery({ queryKey: ['music', 'song-listening', workId, days], queryFn: () => listeningService.song(workId, days) });
  const o = d?.overview;
  const title = d?.song.title ?? 'Şarkı';
  return (
    <PageContainer>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Dinleme', href: `/music/listening?gun=${days}` }, { label: title }]}
        actions={<PeriodPicker />}
      />
      {error ? <LoadError error={error} retry={() => void refetch()} /> : !d || !o ? <Loading /> : (
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} alignItems="center">
            <Cover url={d.song.coverUrl} size={72} />
            <Box>
              <Typography>{d.song.artistName || 'Sanatçı girilmemiş'}</Typography>
              <Button size="small" component={RouterLink} to={`/music/works/${workId}`} sx={{ ml: -0.75 }}>Şarkı Bilgisini Aç</Button>
            </Box>
          </Stack>
          <Figures items={[
            { label: 'Dinleyen kişi', value: o.listeners, note: versus(o.listeners, o.previousListeners, days) },
            { label: 'Dinleme', value: o.plays, note: versus(o.plays, o.previousPlays, days) },
            { label: 'Dinleme süresi', value: fmtMinutes(o.minutes), note: `Kişi başı ${fmtMinutes(o.minutesPerListener)}` },
            { label: 'Sonuna kadar dinlenen', value: `%${percent(o.completes, o.plays)}`, note: `${n(o.completes)} dinleme` },
            { label: 'Sözlerle dinlenen', value: `%${percent(o.lyricsOnPlays, o.plays)}`, note: `${n(o.lyricsOnPlays)} dinlemede söz açıktı` },
          ]} />
          {o.plays ? <ListeningCharts o={o} /> : null}
          {canManage ? <><ListenersTable workId={workId} /><HistoryTable workId={workId} /></> : null}
        </Stack>
      )}
    </PageContainer>
  );
}
