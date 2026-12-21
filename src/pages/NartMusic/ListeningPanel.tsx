import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Pagination,
  Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { fmtMinutes } from '../../components/Data/UsageChart';
import { PLAY_EVENT_LABEL, musicError, musicService, playSourceLabel, type ListenerStats } from '../../services/musicService';
import UserSearchAutocomplete from '../../components/UserSearchAutocomplete';
import type { UserDTO } from '../../types/users/userModel';
import { fmtDateTime } from './musicUi';

const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Istanbul' }).format(new Date());
const periodHints = ['last30', 'last90', 'all'];
const periodLabel = (key: string) => ({ last30: 'Son 30 gün', last90: 'Son 90 gün', all: 'Tüm zamanlar' }[key] ?? key);
const validPeriod = (key: string) => periodHints.includes(key) || /^20\d\d(-(?:0[1-9]|1[0-2]))?$/.test(key);

function Period({ value, change }: { value: string; change: (v: string) => void }) {
  return <TextField size="small" label="Yıl veya ay" value={value} onChange={(e) => change(e.target.value)}
    helperText={`Örnek  ${year} veya ${year}-06`} error={!validPeriod(value)} />;
}

function Feedback({ loading, error }: { loading: boolean; error: unknown }) {
  if (loading) return <LinearProgress />;
  return error ? <Alert severity="error">{musicError(error)}</Alert> : null;
}

function Wrapped() {
  const [period, setPeriod] = useState(year);
  const [action, setAction] = useState<{ periodKey: string; published: boolean } | null>(null);
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const list = useQuery({ queryKey: ['music', 'wrapped'], queryFn: musicService.wrappedPeriods });
  const save = useMutation({
    mutationFn: musicService.publishWrapped,
    onSuccess: (r, input) => {
      void qc.invalidateQueries({ queryKey: ['music', 'wrapped'] });
      enqueueSnackbar(`${r.listeners} kişilik özet ${input.published ? 'yayınlandı' : 'yayından kaldırıldı'}`, { variant: 'success' });
      setAction(null);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return <Stack spacing={2}>
    <Typography>Her dinleyici yalnızca kendi özetini görür. Önizleme için Dinleyiciler sekmesinden bir kişi seçin.</Typography>
    <Stack direction="row" gap={1} alignItems="start" flexWrap="wrap">
      <Period value={period} change={setPeriod} />
      <Button variant="contained" disabled={!validPeriod(period) || save.isPending}
        onClick={() => setAction({ periodKey: period, published: true })}>Özetleri yayınla</Button>
    </Stack>
    <Feedback loading={list.isLoading} error={list.error} />
    {list.data?.length === 0 && <Alert severity="info">Henüz dönem özeti oluşturulmadı.</Alert>}
    {list.data?.map((r) => <Paper variant="outlined" sx={{ p: 2 }} key={r.periodKey}>
      <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
        <Box sx={{ flex: 1 }}><Typography fontWeight={700}>{periodLabel(r.periodKey)} · {r.listeners} dinleyici</Typography>
          <Typography variant="body2">{fmtDateTime(r.updatedAt)}</Typography></Box>
        <Chip label={r.publishedListeners ? 'Yayında' : 'Kapalı'} color={r.publishedListeners ? 'success' : 'default'} />
        <Button disabled={save.isPending} onClick={() => setAction({ periodKey: r.periodKey, published: !r.publishedListeners })}>
          {r.publishedListeners ? 'Yayından kaldır' : 'Yeniden yayınla'}
        </Button>
      </Stack>
    </Paper>)}
    <Dialog open={!!action} onClose={() => !save.isPending && setAction(null)}>
      <DialogTitle>{action && periodLabel(action.periodKey)} özetleri {action?.published ? 'yayınlansın mı?' : 'kaldırılsın mı?'}</DialogTitle>
      <DialogContent>{action?.published ? 'Bu dönemde dinleme kaydı olan herkesin özeti hesaplanacak ve varsa eski özetinin yerini alacak.' : 'Bu dönem artık dinleyicilere gösterilmeyecek.'}</DialogContent>
      <DialogActions><Button disabled={save.isPending} onClick={() => setAction(null)}>Vazgeç</Button>
        <Button disabled={save.isPending} onClick={() => action && save.mutate(action)}>{action?.published ? 'Yayınla' : 'Kaldır'}</Button></DialogActions>
    </Dialog>
  </Stack>;
}

function Ranking({ data }: { data: Pick<ListenerStats, 'topWorks' | 'topArtists' | 'topGenres'> }) {
  const groups = [
    { title: 'Şarkılar', rows: data.topWorks.map((w) => ({ label: w.title, count: w.plays })) },
    { title: 'Sanatçılar', rows: data.topArtists }, { title: 'Türler', rows: data.topGenres },
  ];
  return <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))', gap: 2 }}>
    {groups.map((g) => <Box key={g.title}><Typography fontWeight={700}>{g.title}</Typography>
      {g.rows.slice(0, 5).map((r, i) => <Typography key={i} variant="body2">{r.label} · {r.count}</Typography>)}
      {!g.rows.length && '—'}</Box>)}
  </Box>;
}

function Detail({ user, days }: { user: string; days: number }) {
  const [period, setPeriod] = useState(year);
  const stats = useQuery({ queryKey: ['music', 'listener', user, days], queryFn: () => musicService.listener(user, days) });
  const preview = useQuery({ queryKey: ['music', 'wrapped', user, period], queryFn: () => musicService.previewWrapped(user, period), enabled: validPeriod(period) });
  const s = stats.data;
  const w = preview.data;
  return <Stack spacing={2}>
    <Feedback loading={stats.isLoading} error={stats.error} />
    {s && <>
      <Typography>Son {days} gün · {fmtMinutes(s.estimatedMinutes)} · {s.plays} dinleme · {s.completes} tamamlama · {s.lyricsOnPlays} sözler açık · {s.activeDays} aktif gün</Typography>
      <Ranking data={s} />
    </>}
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Typography fontWeight={700}>Wrapped önizlemesi</Typography>
        <Period value={period} change={setPeriod} />
        <Feedback loading={preview.isLoading} error={preview.error} />
        {w && (w.totalPlays ? <>
          <Typography>{w.published ? 'Yayında' : 'Taslak'} · {w.persona} · {w.totalPlays} dinleme · {fmtMinutes(w.estimatedMinutes)} · {w.longestStreakDays} gün üst üste</Typography>
          <Ranking data={w} />
        </> : <Typography>Bu dönemde dinleme yok.</Typography>)}
      </Stack>
    </Paper>
    <Logs user={user} days={days} />
  </Stack>;
}

function Logs({ user, days }: { user?: string; days: number }) {
  const [page, setPage] = useState(0);
  const [event, setEvent] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [now] = useState(Date.now);
  const query = useQuery({
    queryKey: ['music', 'play-logs', user, days, event, lyrics, page],
    queryFn: () => musicService.playLogs({ userId: user, eventType: event || undefined,
      lyricsOn: lyrics ? lyrics === 'on' : undefined, from: new Date(now - days * 86400000).toISOString(), page }),
  });
  return <Stack spacing={1.5}>
    <Stack direction="row" gap={1} flexWrap="wrap">
      <TextField size="small" select sx={{ minWidth: 140 }} label="Olay" value={event} onChange={(e) => { setEvent(e.target.value); setPage(0); }}>
        <MenuItem value="">Tümü</MenuItem><MenuItem value="play">Dinleme</MenuItem><MenuItem value="complete">Tamamlama</MenuItem><MenuItem value="repeat">Tekrar</MenuItem>
      </TextField>
      <TextField size="small" select sx={{ minWidth: 125 }} label="Sözler" value={lyrics} onChange={(e) => { setLyrics(e.target.value); setPage(0); }}>
        <MenuItem value="">Tümü</MenuItem><MenuItem value="on">Açık</MenuItem><MenuItem value="off">Kapalı</MenuItem>
      </TextField>
      <Button onClick={() => void query.refetch()}>Yenile</Button>
    </Stack>
    <Feedback loading={query.isFetching} error={query.error} />
    <TableContainer component={Paper} variant="outlined"><Table size="small">
      <TableHead><TableRow><TableCell>Zaman</TableCell>{!user && <TableCell>Dinleyici</TableCell>}<TableCell>Şarkı</TableCell><TableCell>Olay</TableCell><TableCell>Süre</TableCell><TableCell>Sözler</TableCell><TableCell>Nereden</TableCell></TableRow></TableHead>
      <TableBody>{query.data?.items.map((r) => <TableRow key={r.id}>
        <TableCell>{fmtDateTime(r.playedAt)}</TableCell>{!user && <TableCell>{r.displayName || r.userId}</TableCell>}
        <TableCell>{r.workTitle}</TableCell><TableCell>{PLAY_EVENT_LABEL[r.eventType] ?? r.eventType}</TableCell>
        <TableCell>{r.durationMs ? `${Math.floor(r.durationMs / 60000)}:${String(Math.floor(r.durationMs / 1000) % 60).padStart(2, '0')}` : '—'}</TableCell>
        <TableCell>{r.lyricsOn ? 'Açık' : 'Kapalı'}</TableCell><TableCell>{playSourceLabel(r.source)}</TableCell>
      </TableRow>)}</TableBody>
    </Table></TableContainer>
    {query.data?.total === 0 && <Typography>Kayıt bulunamadı.</Typography>}
    {query.data && query.data.total > query.data.size && <Pagination count={Math.ceil(query.data.total / query.data.size)} page={page + 1} onChange={(_, n) => setPage(n - 1)} />}
  </Stack>;
}

export function ListeningPanel({ section }: { section: 'dinleyiciler' | 'loglar' | 'wrapped' }) {
  const [q, setQ] = useState('');
  const [account, setAccount] = useState<UserDTO | null>(null);
  const loginId = (account as (UserDTO & { keycloakUserId?: string }) | null)?.keycloakUserId;
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(0);
  const [user, setUser] = useState('');
  const [userName, setUserName] = useState('');
  const people = section === 'dinleyiciler';
  const query = useQuery({ queryKey: ['music', 'listeners', q, days, page], queryFn: () => musicService.listeners(q.trim(), days, page), enabled: people });
  if (section === 'wrapped') return <Wrapped />;
  return <Stack spacing={2}>
    <Stack direction="row" gap={2} flexWrap="wrap">
      <TextField size="small" select label="Dönem" value={days} onChange={(e) => { setDays(+e.target.value); setPage(0); }}>
        {[7, 30, 90, 365].map((d) => <MenuItem key={d} value={d}>Son {d} gün</MenuItem>)}
      </TextField>
      <Box sx={{ flex: '1 1 260px', maxWidth: 400 }}>
        <UserSearchAutocomplete size="small" value={account} label="Ad veya e-posta ile ara" onChange={(v) => {
          setAccount(v);
          setQ((v as (UserDTO & { keycloakUserId?: string }) | null)?.keycloakUserId ?? '');
          setPage(0);
        }} />
      </Box>
      {people && !account && <TextField size="small" label="Deneme listesi adı veya kullanıcı kimliği" sx={{ minWidth: 285 }} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />}
    </Stack>
    {account && !loginId ? <Alert severity="warning">Bu hesabın giriş kimliği bulunamadı.</Alert>
      : !people ? <Logs key={days + (loginId ?? '')} days={days} user={loginId} /> : <>
      <Typography variant="body2" color="text.secondary">Dinleme süresi, kişinin gerçekten dinlediği süredir. Eski uygulama sürümlerinde yalnız sonuna kadar dinlenen şarkılar sayılır. Ayrıntılar için dinleyiciye tıklayın.</Typography>
      <Feedback loading={query.isFetching} error={query.error} />
      <TableContainer component={Paper} variant="outlined"><Table>
        <TableHead><TableRow>{['Dinleyici', 'Dinleme', 'Tamamlama', 'Dinleme Süresi', 'Şarkı', 'Favori tür', 'Son dinleme'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{query.data?.items.map((r) => <TableRow key={r.userId} hover>
          <TableCell><Button sx={{ textTransform: 'none', overflowWrap: 'anywhere' }} onClick={() => { setUser(r.userId); setUserName(r.displayName || r.userId); }}>{r.displayName || r.userId}</Button></TableCell>
          <TableCell>{r.plays}</TableCell><TableCell>{r.completes}</TableCell><TableCell>{fmtMinutes(r.estimatedMinutes)}</TableCell>
          <TableCell>{r.uniqueWorks}</TableCell><TableCell>{r.topGenre || '—'}</TableCell><TableCell>{fmtDateTime(r.lastPlayedAt)}</TableCell>
        </TableRow>)}</TableBody>
      </Table></TableContainer>
      {query.data?.total === 0 && <Alert severity="info">Bu aralıkta dinleyici bulunamadı.</Alert>}
      {query.data && query.data.total > query.data.size && <Pagination count={Math.ceil(query.data.total / query.data.size)} page={page + 1} onChange={(_, n) => setPage(n - 1)} />}
      <Dialog open={!!user} onClose={() => setUser('')} maxWidth="md" fullWidth>
        <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{userName}</DialogTitle>
        <DialogContent>{user && <Detail user={user} days={days} />}</DialogContent>
        <DialogActions><Button onClick={() => setUser('')}>Kapat</Button></DialogActions>
      </Dialog>
    </>}
  </Stack>;
}
