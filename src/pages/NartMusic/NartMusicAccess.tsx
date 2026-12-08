import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, LinearProgress,
  Link, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { PageContainer, PageHeader } from '../../components/Page';
import UserSearchAutocomplete from '../../components/UserSearchAutocomplete';
import type { UserDTO } from '../../types/users/userModel';
import {
  ACCESS_MODE_LABEL, musicError, musicService, type AccessMode, type MusicAccessState,
} from '../../services/musicService';
import { useMusicCaps, fmtDateTime } from './musicUi';

/**
 * NartMusic › Kapalı Deneme: uygulamada NartMusic'i kim görür ve dinler.
 * "Kapalı Deneme" kipinde yalnız buradaki liste ve müzik ekibi; "Herkese Açık" kipinde giriş yapan herkes.
 * Genel anahtar ayrıca Özellik Açma / Kapama sayfasındaki `music.enabled`; kapalıyken kimse görmez.
 * Altta son günlerin dinleme sayıları (kimin dinlediği saklanmaz).
 */
const userName = (u: UserDTO) => u.displayName?.trim() || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;

export default function NartMusicAccess() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canManage } = useMusicCaps();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [picked, setPicked] = useState<UserDTO | null>(null);
  const [note, setNote] = useState('');
  const [confirmMode, setConfirmMode] = useState<AccessMode | null>(null);

  const accessQ = useQuery({ queryKey: ['music', 'access'], queryFn: musicService.access });
  const playsQ = useQuery({ queryKey: ['music', 'plays', days], queryFn: () => musicService.plays(days) });

  const patch = (p: Partial<MusicAccessState>) =>
    qc.setQueryData<MusicAccessState>(['music', 'access'], (old) => (old ? { ...old, ...p } : old));

  const setMode = useMutation({
    mutationFn: musicService.setAccessMode,
    onSuccess: (r) => {
      patch({ mode: r.mode });
      enqueueSnackbar(`Erişim: ${ACCESS_MODE_LABEL[r.mode]}`, { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
    onSettled: () => setConfirmMode(null),
  });
  const add = useMutation({
    mutationFn: musicService.addPilotMember,
    onSuccess: (members) => {
      patch({ members });
      setPicked(null);
      setNote('');
      enqueueSnackbar('Listeye eklendi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: musicService.removePilotMember,
    onSuccess: (members) => patch({ members }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const submit = () => {
    if (!picked) return;
    // Sunucu oturumdaki giriş kimliğine bakar; NartGo kullanıcı numarası değil.
    const loginId = (picked as UserDTO & { keycloakUserId?: string }).keycloakUserId;
    if (!loginId) {
      enqueueSnackbar('Bu hesabın giriş kimliği bulunamadı; listeye eklenemez.', { variant: 'error' });
      return;
    }
    add.mutate({ userId: loginId, displayName: userName(picked), note: note.trim() || undefined });
  };

  const access = accessQ.data;
  const members = access?.members ?? [];
  const plays = playsQ.data ?? [];
  const total = plays.reduce((a, p) => ({ plays: a.plays + p.plays, completes: a.completes + p.completes, lyrics: a.lyrics + p.lyricsOnPlays }), { plays: 0, completes: 0, lyrics: 0 });

  return (
    <PageContainer>
      <PageHeader title="Kapalı Deneme" subtitle="Uygulamada NartMusic'i kimin göreceği ve son günlerin dinleme sayıları." />
      {accessQ.isLoading ? <LinearProgress /> : null}
      {accessQ.error ? <Alert severity="error">{musicError(accessQ.error, 'Erişim bilgisi alınamadı')}</Alert> : null}

      {access ? (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Box>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Typography variant="subtitle1" fontWeight={600}>Kim dinleyebilir</Typography>
                  <Chip size="small" variant="outlined" color={access.mode === 'open' ? 'success' : 'warning'} label={ACCESS_MODE_LABEL[access.mode]} />
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {access.mode === 'pilot'
                    ? `Yalnız aşağıdaki ${members.length} kişi ve müzik ekibi görür.`
                    : 'Giriş yapan herkes görür ve dinler.'}
                  {' '}NartMusic, <Link component={RouterLink} to="/feature-flags">Özellik Açma / Kapama</Link> sayfasında kapalıysa kimse görmez.
                </Typography>
              </Box>
              {canManage ? (
                <Button
                  variant="outlined"
                  sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  onClick={() => setConfirmMode(access.mode === 'pilot' ? 'open' : 'pilot')}
                  disabled={setMode.isPending}
                >
                  {access.mode === 'pilot' ? 'Herkese Aç' : 'Kapalı Denemeye Dön'}
                </Button>
              ) : null}
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction="row" spacing={1} alignItems="baseline" sx={{ mb: 1.5 }}>
              <Typography variant="subtitle1" fontWeight={600}>Deneme listesi</Typography>
              <Typography color="text.secondary">{members.length}</Typography>
            </Stack>
            {canManage ? (
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 2 }} alignItems={{ md: 'flex-start' }}>
                <Box sx={{ flex: 2, minWidth: 260 }}>
                  <UserSearchAutocomplete value={picked} onChange={setPicked} label="Kullanıcı" />
                </Box>
                <TextField
                  size="small"
                  label="Not (isteğe bağlı)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  inputProps={{ maxLength: 200 }}
                  sx={{ flex: 1 }}
                />
                <Button variant="contained" onClick={submit} disabled={!picked || add.isPending}>Listeye Ekle</Button>
              </Stack>
            ) : (
              <Alert severity="info" sx={{ mb: 2 }}>Listeyi yalnız müzik yöneticisi değiştirebilir.</Alert>
            )}
            {members.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Listede kimse yok.</Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Kişi</TableCell>
                    <TableCell>Not</TableCell>
                    <TableCell>Ekleyen</TableCell>
                    <TableCell>Eklenme</TableCell>
                    {canManage ? <TableCell /> : null}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {members.map((m) => (
                    <TableRow key={m.userId}>
                      <TableCell>{m.displayName || m.userId}</TableCell>
                      <TableCell>{m.note ?? ''}</TableCell>
                      <TableCell>{m.addedBy ?? ''}</TableCell>
                      <TableCell>{fmtDateTime(m.addedAt)}</TableCell>
                      {canManage ? (
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            aria-label={`${m.displayName || m.userId} listeden çıkar`}
                            onClick={() => { if (window.confirm(`${m.displayName || 'Bu kişi'} deneme listesinden çıkarılsın mı? NartMusic'i artık göremez.`)) remove.mutate(m.userId); }}
                            disabled={remove.isPending}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Paper>
        </Stack>
      ) : null}

      <Paper variant="outlined" sx={{ p: 2, mt: 2 }}>
        <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
          <Box>
            <Typography variant="subtitle1" fontWeight={600}>Dinleme Sayıları</Typography>
            <Typography variant="body2" color="text.secondary">
              10 saniyeden uzun dinleme sayılır; aynı kişinin aynı kaydı 10 dakika içinde yeniden açması bir kez sayılır. Kimin dinlediği saklanmaz.
            </Typography>
          </Box>
          <TextField select size="small" label="Dönem" value={days} onChange={(e) => setDays(Number(e.target.value))} sx={{ minWidth: 140 }}>
            <MenuItem value={7}>Son 7 Gün</MenuItem>
            <MenuItem value={30}>Son 30 Gün</MenuItem>
            <MenuItem value={90}>Son 90 Gün</MenuItem>
          </TextField>
        </Stack>
        {playsQ.isLoading ? <LinearProgress /> : null}
        {playsQ.error ? <Alert severity="error">{musicError(playsQ.error, 'Dinleme sayıları alınamadı')}</Alert> : null}
        {!playsQ.isLoading && !playsQ.error ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Şarkı</TableCell>
                <TableCell align="right">Dinleme</TableCell>
                <TableCell align="right">Sonuna Kadar</TableCell>
                <TableCell align="right">Sözle Birlikte</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {plays.length === 0 ? (
                <TableRow><TableCell colSpan={4}>Bu dönemde dinleme yok.</TableCell></TableRow>
              ) : plays.map((p) => (
                <TableRow key={p.workId} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/music/works/${p.workId}`)}>
                  <TableCell>{p.title}</TableCell>
                  <TableCell align="right">{p.plays}</TableCell>
                  <TableCell align="right">{p.completes}</TableCell>
                  <TableCell align="right">{p.lyricsOnPlays}</TableCell>
                </TableRow>
              ))}
              {plays.length > 0 ? (
                <TableRow>
                  <TableCell><strong>Toplam</strong></TableCell>
                  <TableCell align="right"><strong>{total.plays}</strong></TableCell>
                  <TableCell align="right"><strong>{total.completes}</strong></TableCell>
                  <TableCell align="right"><strong>{total.lyrics}</strong></TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        ) : null}
      </Paper>

      <Dialog open={confirmMode !== null} onClose={() => setConfirmMode(null)}>
        <DialogTitle>{confirmMode === 'open' ? 'NartMusic Herkese Açılsın mı?' : 'Kapalı Denemeye Dönülsün mü?'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmMode === 'open'
              ? 'Giriş yapan her kullanıcı NartMusic\'i görecek ve dinleyebilecek (Özellik Açma / Kapama sayfasında NartMusic açıksa). Deneme listesi silinmez.'
              : 'NartMusic yalnız deneme listesindekilere ve müzik ekibine görünecek. Diğer kullanıcılar dinleyemez.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmMode(null)}>Vazgeç</Button>
          <Button variant="contained" onClick={() => confirmMode && setMode.mutate(confirmMode)} disabled={setMode.isPending}>
            {confirmMode === 'open' ? 'Herkese Aç' : 'Kapalı Denemeye Dön'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}
