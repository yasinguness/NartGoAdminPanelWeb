import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Box, InputAdornment, LinearProgress, Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { fmtMinutes } from '../../../components/Data/UsageChart';
import { listeningService } from '../../../services/musicListeningService';
import { Empty, LoadError, Panel, PersonCell, listenerPath, n, usePeriod, when } from './parts';

/** Dinleyenler; [workId] verilirse yalnız o şarkıyı dinleyenler ve o şarkıya ait sayılar. */
export default function ListenersTable({ workId }: { workId?: string }) {
  const [days] = usePeriod();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'minutes' | 'recent'>('minutes');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => { setQ(text.trim()); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => setPage(0), [days]);
  const query = useQuery({
    queryKey: ['music', 'listeners', workId, q, sort, days, page],
    queryFn: () => listeningService.listeners({ q: q || undefined, workId, sort, days, page }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  if (query.error) return <LoadError error={query.error} retry={() => void query.refetch()} />;
  return (
    <Panel flush title={workId ? 'Kimler dinledi' : 'Dinleyiciler'} note={data ? `${n(data.total)} kişi` : ' '}
      action={(
        <Stack direction="row" gap={1} flexWrap="wrap">
          <TextField size="small" placeholder="Dinleyici adı ara" value={text} onChange={(e) => setText(e.target.value)}
            inputProps={{ 'aria-label': 'Dinleyici adı ara' }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <ToggleButtonGroup size="small" exclusive value={sort} aria-label="Sıralama"
            onChange={(_, v: 'minutes' | 'recent' | null) => { if (v) { setSort(v); setPage(0); } }}>
            <ToggleButton value="minutes" sx={{ px: 1.5 }}>En çok dinleyen</ToggleButton>
            <ToggleButton value="recent" sx={{ px: 1.5 }}>Son dinleyen</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      )}>
      <Box sx={{ height: 2 }}>{query.isFetching ? <LinearProgress sx={{ height: 2 }} /> : null}</Box>
      <TableContainer>
        <Table size="small" sx={{ minWidth: 680 }}>
          <TableHead><TableRow>
            <TableCell>Dinleyici</TableCell>
            <TableCell align="right">Süre</TableCell><TableCell align="right">Dinleme</TableCell>
            {workId ? <TableCell align="right">Sonuna kadar</TableCell> : <><TableCell align="right">Farklı şarkı</TableCell><TableCell>En çok dinlediği</TableCell></>}
            <TableCell>Son dinleme</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {data?.items.map((r) => (
              <TableRow key={r.userId} hover sx={{ cursor: 'pointer', '& td': { fontVariantNumeric: 'tabular-nums' } }} onClick={() => navigate(listenerPath(r.userId, days))}>
                <TableCell sx={{ maxWidth: 280 }} onClick={(e) => e.stopPropagation()}>
                  <PersonCell userId={r.userId} name={r.displayName} photoUrl={r.photoUrl} days={days} sub={`${r.activeDays} gün dinledi`} />
                </TableCell>
                <TableCell align="right">{fmtMinutes(r.estimatedMinutes)}</TableCell>
                <TableCell align="right">{n(r.plays)}</TableCell>
                {workId ? <TableCell align="right">{n(r.completes)}</TableCell>
                  : <><TableCell align="right">{n(r.uniqueWorks)}</TableCell><TableCell>{r.topArtist || r.topGenre || <Box component="span" color="text.secondary">Henüz belli değil</Box>}</TableCell></>}
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{when(r.lastPlayedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {data?.total === 0 ? <Empty>{q ? `"${q}" adında bir dinleyici bulunamadı.` : 'Bu dönemde dinleyen olmamış.'}</Empty> : null}
      {data && data.total > data.size
        ? <Stack alignItems="center" sx={{ p: 1.5 }}><Pagination count={Math.ceil(data.total / data.size)} page={page + 1} onChange={(_, p) => setPage(p - 1)} /></Stack> : null}
    </Panel>
  );
}
