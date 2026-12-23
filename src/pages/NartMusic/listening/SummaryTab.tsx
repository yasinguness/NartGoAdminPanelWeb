import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, InputAdornment, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { fmtMinutes } from '../../../components/Data/UsageChart';
import { listeningService } from '../../../services/musicListeningService';
import { Empty, Figures, ListeningCharts, LoadError, Loading, Panel, SongCell, n, percent, usePeriod, versus } from './parts';

const FIRST = 15;
const fold = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Şarkı başına dinlenme; satır şarkının dinlenme sayfasına gider. */
function Songs({ days }: { days: number }) {
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const query = useQuery({ queryKey: ['music', 'plays', days], queryFn: () => listeningService.songs(days) });
  const found = (query.data ?? []).filter((s) => !q.trim() || fold(`${s.title} ${s.artistName ?? ''}`).includes(fold(q.trim())));
  const shown = all || q.trim() ? found : found.slice(0, FIRST);
  if (query.error) return <LoadError error={query.error} retry={() => void query.refetch()} />;
  return (
    <Panel flush title="En çok dinlenen şarkılar" note="Kimlerin dinlediğini görmek için şarkıya tıklayın."
      action={<TextField size="small" placeholder="Şarkı ya da sanatçı ara" value={q} onChange={(e) => setQ(e.target.value)}
        inputProps={{ 'aria-label': 'Şarkı ya da sanatçı ara' }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />}>
      <TableContainer>
        <Table size="small" sx={{ minWidth: 680 }}>
          <TableHead><TableRow>
            <TableCell sx={{ width: 48 }} align="right">Sıra</TableCell><TableCell>Şarkı</TableCell>
            <TableCell align="right">Dinleyici</TableCell><TableCell align="right">Dinleme</TableCell>
            <TableCell align="right">Süre</TableCell><TableCell align="right">Sonuna kadar</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {shown.map((s) => (
              <TableRow key={s.workId} hover sx={{ '& td': { fontVariantNumeric: 'tabular-nums' } }}>
                <TableCell align="right" sx={{ color: 'text.secondary' }}>{query.data!.indexOf(s) + 1}</TableCell>
                <TableCell sx={{ maxWidth: 340 }}><SongCell {...s} days={days} /></TableCell>
                <TableCell align="right">{n(s.listeners ?? 0)}</TableCell>
                <TableCell align="right">{n(s.plays)}</TableCell>
                <TableCell align="right">{fmtMinutes(s.minutes ?? 0)}</TableCell>
                <TableCell align="right">%{percent(s.completes, s.plays)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {!query.isLoading && !found.length ? <Empty>{q.trim() ? 'Bu dönemde dinlenenler arasında böyle bir şarkı yok.' : 'Bu dönemde dinlenen şarkı yok.'}</Empty> : null}
      {found.length > shown.length ? <Box sx={{ p: 1.5, textAlign: 'center' }}><Button onClick={() => setAll(true)}>{found.length} Şarkının Hepsini Göster</Button></Box> : null}
    </Panel>
  );
}

export default function SummaryTab() {
  const [days] = usePeriod();
  const { data: o, error, refetch } = useQuery({ queryKey: ['music', 'listening', days], queryFn: () => listeningService.overview(days) });
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!o) return <Loading />;
  return (
    <Stack spacing={2}>
      <Figures items={[
        { label: 'Dinleme süresi', value: fmtMinutes(o.minutes), note: versus(o.minutes, o.previousMinutes, days) },
        { label: 'Dinleyen kişi', value: o.listeners, note: versus(o.listeners, o.previousListeners, days) },
        { label: 'Dinleme', value: o.plays, note: `Kişi başı ortalama ${fmtMinutes(o.minutesPerListener)}` },
        { label: 'Sonuna kadar dinlenen', value: `%${percent(o.completes, o.plays)}`, note: `${n(o.completes)} dinleme` },
        { label: 'Sözlerle dinlenen', value: `%${percent(o.lyricsOnPlays, o.plays)}`, note: `${n(o.lyricsOnPlays ?? 0)} dinlemede söz açıktı` },
      ]} />
      {o.plays ? <ListeningCharts o={o} /> : null}
      <Songs days={days} />
    </Stack>
  );
}
