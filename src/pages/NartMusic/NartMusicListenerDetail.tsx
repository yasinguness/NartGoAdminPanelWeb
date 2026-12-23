import { Link as RouterLink, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { ShareBars, fmtMinutes } from '../../components/Data/UsageChart';
import { useRole } from '../../hooks/useRole';
import { listeningService } from '../../services/musicListeningService';
import HistoryTable from './listening/HistoryTable';
import { RecapPreview } from './listening/Recaps';
import {
  Empty, Figures, ListeningCharts, LoadError, Loading, Panel, PeriodPicker, PersonAvatar, SongCell, listenerName, n, percent, usePeriod, versus, when,
} from './listening/parts';

/** NartMusic › Dinleme › tek dinleyici: ne kadar, neyi, ne zaman dinliyor. */
export default function NartMusicListenerDetail() {
  const { userId = '' } = useParams();
  const [days] = usePeriod();
  const { canAccess } = useRole();
  const { data: d, error, refetch } = useQuery({ queryKey: ['music', 'listener', userId, days], queryFn: () => listeningService.listener(userId, days) });
  const o = d?.overview;
  const tastes = d ? [{ title: 'Sanatçılar', rows: d.topArtists }, { title: 'Türler', rows: d.topGenres }].filter((g) => g.rows.length) : [];
  const name = d ? listenerName(d.displayName) : 'Dinleyici';
  return (
    <PageContainer>
      <PageHeader
        title={name}
        subtitle={d?.lastPlayedAt ? `Son dinleme: ${when(d.lastPlayedAt)}` : undefined}
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Dinleme', href: `/music/listening?gun=${days}` },
          { label: 'Dinleyiciler', href: `/music/listening?sekme=dinleyiciler&gun=${days}` }, { label: name }]}
        actions={<PeriodPicker />}
      />
      {error ? <LoadError error={error} retry={() => void refetch()} /> : !d || !o ? <Loading /> : (
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} alignItems="center">
            <PersonAvatar name={d.displayName} photoUrl={d.photoUrl} size={64} />
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {o.plays
                  ? `Son ${days} günde ${o.activeDays} gün dinledi, ${n(d.uniqueWorks)} farklı şarkı ve ${n(d.uniqueArtists)} sanatçı açtı.`
                  : `Son ${days} günde dinleme yapmadı.`}
              </Typography>
              {d.accountId && canAccess('/users')
                ? <Button size="small" component={RouterLink} to={`/users/${d.accountId}`} sx={{ ml: -0.75 }}>Kullanıcı Sayfasını Aç</Button> : null}
            </Box>
          </Stack>
          {o.plays || o.minutes ? (
            <>
              <Figures items={[
                { label: 'Dinleme süresi', value: fmtMinutes(o.minutes), note: versus(o.minutes, o.previousMinutes, days) },
                { label: 'Dinleme', value: o.plays, note: versus(o.plays, o.previousPlays, days) },
                { label: 'Sonuna kadar dinlenen', value: `%${percent(o.completes, o.plays)}`, note: `${n(o.completes)} dinleme` },
                { label: 'Sözlerle dinlenen', value: `%${percent(o.lyricsOnPlays, o.plays)}`, note: `${n(o.lyricsOnPlays)} dinlemede söz açıktı` },
              ]} />
              <ListeningCharts o={o} single />
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(0, 2fr)' }, alignItems: 'start' }}>
                <Panel flush title="En çok dinlediği şarkılar">
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Şarkı</TableCell><TableCell align="right">Dinleme</TableCell><TableCell align="right">Süre</TableCell></TableRow></TableHead>
                    <TableBody>
                      {d.topSongs.map((s) => (
                        <TableRow key={s.workId} hover>
                          <TableCell sx={{ maxWidth: 280 }}><SongCell {...s} days={days} /></TableCell>
                          <TableCell align="right">{n(s.plays)}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{fmtMinutes(s.minutes)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Panel>
                <Stack spacing={2}>
                  {tastes.map((g) => (
                    <Panel key={g.title} title={g.title}>
                      <ShareBars rows={g.rows.slice(0, 5).map((r) => ({ key: r.key, label: r.label, value: r.count, text: `${n(r.count)} dinleme` }))} />
                    </Panel>
                  ))}
                </Stack>
              </Box>
            </>
          ) : <Panel title="Bu dönemde dinleme yok"><Empty>Daha uzun bir dönem seçerek eski dinlemelerine bakabilirsiniz.</Empty></Panel>}
          <RecapPreview userId={userId} />
          <HistoryTable userId={userId} />
        </Stack>
      )}
    </PageContainer>
  );
}
