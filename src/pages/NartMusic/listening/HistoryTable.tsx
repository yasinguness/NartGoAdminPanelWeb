import { Fragment, useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Autocomplete, Box, Button, LinearProgress, MenuItem, Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import { listeningService, SOURCES, sourceLabel, type HistoryRow, type Listener } from '../../../services/musicListeningService';
import { fmtDuration } from '../../../services/musicService';
import { Empty, LoadError, Panel, PersonAvatar, PersonCell, SongCell, clock, dayOf, dayTitle, listenerName, n, percent, usePeriod } from './parts';

/** Kaç dakikasının dinlendiği: "2:10 / 3:40" ve altında çubuk. */
function Listened({ r }: { r: HistoryRow }) {
  if (r.listenedMs == null) return <Typography variant="body2" color="text.secondary">Süre bildirilmedi</Typography>;
  const pct = r.completed ? 100 : percent(r.listenedMs, r.songMs ?? 0);
  return (
    <Box sx={{ width: 150 }}>
      <Typography variant="body2" noWrap>
        {r.completed ? 'Sonuna kadar' : r.listenedMs < 1000 ? '1 saniyeden az' : fmtDuration(r.listenedMs)}
        {r.songMs ? <Box component="span" color="text.secondary"> {r.completed ? `(${fmtDuration(r.songMs)})` : `/ ${fmtDuration(r.songMs)}`}</Box> : null}
      </Typography>
      {r.songMs ? (
        <Box sx={{ height: 4, borderRadius: 1, bgcolor: 'action.hover', mt: 0.5 }}>
          <Box sx={{ height: 1, borderRadius: 1, width: `${pct}%`, bgcolor: 'primary.main' }} />
        </Box>
      ) : null}
    </Box>
  );
}

function ListenerPicker({ value, onChange, days }: { value: Listener | null; onChange: (l: Listener | null) => void; days: number }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const picked = !!value && listenerName(value.displayName) === q;
  const { data, isFetching } = useQuery({
    queryKey: ['music', 'listeners', undefined, picked ? '' : q, 'minutes', days, 0],
    queryFn: () => listeningService.listeners({ q: picked ? undefined : q || undefined, sort: 'minutes', days, page: 0 }),
    placeholderData: keepPreviousData,
  });
  return (
    <Autocomplete size="small" sx={{ width: 230 }} value={value} onChange={(_, v) => onChange(v)} inputValue={text} onInputChange={(_, v) => setText(v)}
      options={data?.items ?? []} loading={isFetching} filterOptions={(o) => o} noOptionsText="Dinleyici bulunamadı" loadingText="Aranıyor"
      getOptionLabel={(o) => listenerName(o.displayName)} isOptionEqualToValue={(a, b) => a.userId === b.userId}
      renderOption={(props, o) => (
        <li {...props} key={o.userId}><PersonAvatar name={o.displayName} photoUrl={o.photoUrl} size={28} /><Box sx={{ ml: 1.25 }}>{listenerName(o.displayName)}</Box></li>
      )}
      renderInput={(p) => <TextField {...p} label="Dinleyici" placeholder="Hepsi" />} />
  );
}

const YES_NO: Record<string, boolean | undefined> = { '': undefined, evet: true, hayir: false };

/** Dinlemeler, yeniden eskiye ve gün gün. [userId] ya da [workId] verilirse yalnız o kişi ya da şarkı. */
export default function HistoryTable({ userId, workId }: { userId?: string; workId?: string }) {
  const [days] = usePeriod();
  const [person, setPerson] = useState<Listener | null>(null);
  const [completed, setCompleted] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [source, setSource] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [days, person, completed, lyrics, source]);
  const filter = {
    userId: userId ?? person?.userId, workId, completed: YES_NO[completed], lyricsOn: YES_NO[lyrics], source: source || undefined, days, page,
  };
  const query = useQuery({ queryKey: ['music', 'history', filter], queryFn: () => listeningService.history(filter), placeholderData: keepPreviousData });
  const data = query.data;
  const filtered = !!(person || completed || lyrics || source);
  const columns = 4 + (userId ? 0 : 1) + (workId ? 0 : 1);
  if (query.error) return <LoadError error={query.error} retry={() => void query.refetch()} />;
  return (
    <Panel flush title="Dinleme geçmişi" note={data ? `${n(data.total)} dinleme, en yenisi üstte` : ' '}>
      <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" sx={{ px: 2.5, pb: 1.5 }}>
        {userId || workId ? null : <ListenerPicker value={person} onChange={setPerson} days={days} />}
        <TextField select size="small" label="Ne kadar dinlendi" value={completed} onChange={(e) => setCompleted(e.target.value)} sx={{ width: 180 }}>
          <MenuItem value="">Hepsi</MenuItem><MenuItem value="evet">Sonuna kadar</MenuItem><MenuItem value="hayir">Yarıda bırakıldı</MenuItem>
        </TextField>
        <TextField select size="small" label="Sözler" value={lyrics} onChange={(e) => setLyrics(e.target.value)} sx={{ width: 150 }}>
          <MenuItem value="">Hepsi</MenuItem><MenuItem value="evet">Söz açıktı</MenuItem><MenuItem value="hayir">Söz kapalıydı</MenuItem>
        </TextField>
        <TextField select size="small" label="Nereden açıldı" value={source} onChange={(e) => setSource(e.target.value)} sx={{ width: 210 }}>
          <MenuItem value="">Hepsi</MenuItem>
          {SOURCES.map(([k, label]) => <MenuItem key={k} value={k}>{label}</MenuItem>)}
        </TextField>
        {filtered ? <Button size="small" onClick={() => { setPerson(null); setCompleted(''); setLyrics(''); setSource(''); }}>Süzgeçleri Temizle</Button> : null}
      </Stack>
      <Box sx={{ height: 2 }}>{query.isFetching ? <LinearProgress sx={{ height: 2 }} /> : null}</Box>
      <TableContainer>
        <Table size="small" sx={{ minWidth: 760 }}>
          <TableHead><TableRow>
            <TableCell sx={{ width: 72 }}>Saat</TableCell>
            {userId ? null : <TableCell>Dinleyici</TableCell>}
            {workId ? null : <TableCell>Şarkı</TableCell>}
            <TableCell>Dinlenen süre</TableCell><TableCell>Sözler</TableCell><TableCell>Nereden açıldı</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {data?.items.map((r, i) => (
              <Fragment key={r.id}>
                {i === 0 || dayOf(data.items[i - 1].playedAt) !== dayOf(r.playedAt) ? (
                  <TableRow><TableCell colSpan={columns} sx={{ bgcolor: 'action.hover', py: 0.75, fontWeight: 600 }}>{dayTitle(r.playedAt)}</TableCell></TableRow>
                ) : null}
                <TableRow hover>
                  <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>{clock(r.playedAt)}</TableCell>
                  {userId ? null : <TableCell sx={{ maxWidth: 220 }}><PersonCell userId={r.userId} name={r.displayName} photoUrl={r.photoUrl} days={days} /></TableCell>}
                  {workId ? null : <TableCell sx={{ maxWidth: 280 }}>{r.song ? <SongCell {...r.song} days={days} /> : null}</TableCell>}
                  <TableCell><Listened r={r} /></TableCell>
                  <TableCell sx={{ color: r.lyricsOn ? 'text.primary' : 'text.secondary' }}>{r.lyricsOn ? 'Açık' : 'Kapalı'}</TableCell>
                  <TableCell>{sourceLabel(r.source ?? 'mobile')}</TableCell>
                </TableRow>
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {data?.total === 0 ? <Empty>{filtered ? 'Seçtiğiniz süzgeçlere uyan dinleme yok.' : 'Bu dönemde dinleme yok.'}</Empty> : null}
      {data && data.total > data.size
        ? <Stack alignItems="center" sx={{ p: 1.5 }}><Pagination count={Math.ceil(data.total / data.size)} page={page + 1} onChange={(_, p) => setPage(p - 1)} /></Stack> : null}
    </Panel>
  );
}
