import ListeningOverview from './ListeningOverview';
import { ListeningPanel } from './ListeningPanel';
import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, LinearProgress,
  Link, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { ConfirmDialog } from '../../components/Actions';
import { PageContainer, PageHeader } from '../../components/Page';
import { StatCard } from '../../components/Data';
import UserSearchAutocomplete from '../../components/UserSearchAutocomplete';
import type { UserDTO } from '../../types/users/userModel';
import {
  ACCESS_MODE_LABEL, musicError, musicService, type AccessMode, type MusicAccessState, type PilotMember, type Script,
} from '../../services/musicService';
import { useMusicCaps, fmtDateTime } from './musicUi';

/**
 * NartMusic › Erişim & Dinleme Analitiği:
 * Sekme 1: Kapalı Deneme / Herkese Açık erişim kipi, uygulamada önce görünen yazı (Latin/Kiril) ve deneme listesi.
 * Sekme 2: Dinleme sayıları, tamamlama oranı ve söz açık dinleme istatistikleri.
 */
const userName = (u: UserDTO) => u.displayName?.trim() || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;

export default function NartMusicAccess() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canManage, canEdit } = useMusicCaps();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const section = params.get('sekme');
  const tab = section === 'istatistik' || (canManage && (section === 'dinleyiciler' || section === 'loglar' || section === 'wrapped')) ? section : 'erisim';

  const [days, setDays] = useState(30);
  const [picked, setPicked] = useState<UserDTO | null>(null);
  const [note, setNote] = useState('');
  const [confirmMode, setConfirmMode] = useState<AccessMode | null>(null);
  const [removingMember, setRemovingMember] = useState<PilotMember | null>(null);

  const accessQ = useQuery({ queryKey: ['music', 'access'], queryFn: musicService.access });
  const settingsQ = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings });
  const setScript = useMutation({
    mutationFn: (primaryScript: Script) => musicService.setSettings({ primaryScript }),
    onSuccess: (r) => {
      qc.setQueryData(['music', 'settings'], r);
      enqueueSnackbar(r.primaryScript === 'latn' ? 'Uygulamada önce Latin yazı görünecek' : 'Uygulamada önce Kiril yazı görünecek', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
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
    onSuccess: (members) => {
      patch({ members });
      setRemovingMember(null);
      enqueueSnackbar('Kişi listeden çıkarıldı', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const submit = () => {
    if (!picked) return;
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
  const total = plays.reduce(
    (a, p) => ({ plays: a.plays + p.plays, completes: a.completes + p.completes, lyrics: a.lyrics + p.lyricsOnPlays }),
    { plays: 0, completes: 0, lyrics: 0 },
  );
  const completeRate = total.plays ? Math.round((total.completes / total.plays) * 100) : 0;
  const lyricsRate = total.plays ? Math.round((total.lyrics / total.plays) * 100) : 0;

  return (
    <PageContainer>
      <PageHeader
        title="Erişim, Ayarlar & Dinleme"
        subtitle="Uygulamada NartMusic erişim kipi, önce görünen yazı, deneme listesi ve son günlerin dinleme performansı."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Erişim & Analitik' }]}
      />

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs variant="scrollable" scrollButtons="auto" value={tab} onChange={(_, v) => setParams({ sekme: v }, { replace: true })}>
          <Tab value="erisim" label={`Erişim & Deneme Listesi (${members.length})`} />
          <Tab value="istatistik" label="Dinleme İstatistikleri" />
          {canManage && <Tab value="dinleyiciler" label="Dinleyiciler" />}
          {canManage && <Tab value="loglar" label="Dinleme kayıtları" />}
          {canManage && <Tab value="wrapped" label="Wrapped" />}
        </Tabs>
      </Box>

      {tab === 'dinleyiciler' || tab === 'loglar' || tab === 'wrapped' ? (
        <ListeningPanel key={tab} section={tab} />
      ) : tab === 'erisim' ? (
        <>
          {accessQ.isLoading ? <LinearProgress /> : null}
          {accessQ.error ? <Alert severity="error">{musicError(accessQ.error, 'Erişim bilgisi alınamadı')}</Alert> : null}

          {access ? (
            <Stack spacing={2}>
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                  <Box>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Typography variant="subtitle1" fontWeight={700}>Kim dinleyebilir</Typography>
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

              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                  <Box>
                    <Typography variant="subtitle1" fontWeight={700}>Önce görünen yazı</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      Şarkı adları ve sözler uygulamada önce bu yazıyla görünür; dinleyici sözlerde öbürüne geçebilir.
                      Yalnız bir yazısı girilmiş şarkı o yazıyla görünür.
                    </Typography>
                  </Box>
                  <ToggleButtonGroup size="small" exclusive value={settingsQ.data?.primaryScript ?? null}
                    disabled={!canEdit || !settingsQ.data || setScript.isPending}
                    onChange={(_, v: Script | null) => v && v !== settingsQ.data?.primaryScript && setScript.mutate(v)}
                    sx={{ flexShrink: 0 }}>
                    <ToggleButton value="latn">Latin</ToggleButton>
                    <ToggleButton value="cyrl">Kiril</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Stack direction="row" spacing={1} alignItems="baseline" sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1" fontWeight={700}>Deneme listesi</Typography>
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
                                onClick={() => setRemovingMember(m)}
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
        </>
      ) : (
        <Stack spacing={2.5}>
          <Box>
              <TextField select size="small" label="Dönem" value={days} onChange={(e) => setDays(Number(e.target.value))} sx={{ minWidth: 140 }}>
                <MenuItem value={7}>Son 7 Gün</MenuItem>
                <MenuItem value={30}>Son 30 Gün</MenuItem>
                <MenuItem value={90}>Son 90 Gün</MenuItem>
              </TextField>
          </Box>
          <ListeningOverview days={days} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
            <StatCard title="Toplam Dinleme" value={total.plays} subtitle={`Son ${days} gün`} loading={playsQ.isLoading} />
            <StatCard title="Sonuna Kadar Dinleme" value={`%${completeRate}`} subtitle={`${total.completes} tamamlanan`} color="success" loading={playsQ.isLoading} />
            <StatCard title="Sözle Birlikte Dinleme" value={`%${lyricsRate}`} subtitle={`${total.lyrics} dinlemede söz açıktı`} color="info" loading={playsQ.isLoading} />
          </Box>

          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>Şarkı Bazında Dinleme Sayıları</Typography>
                <Typography variant="body2" color="text.secondary">
                  10 saniyeden uzun dinleme sayılır; aynı kişinin aynı kaydı 10 dakika içinde yeniden açması bir kez sayılır. Kişi bazlı kayıtları yalnızca yöneticiler görebilir.
                </Typography>
              </Box>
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
                  ) : [...plays].sort((a, b) => b.plays - a.plays).map((p) => {
                    const compPct = p.plays ? Math.round((p.completes / p.plays) * 100) : 0;
                    const lyrPct = p.plays ? Math.round((p.lyricsOnPlays / p.plays) * 100) : 0;
                    return (
                      <TableRow key={p.workId} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/music/works/${p.workId}`)}>
                        <TableCell sx={{ fontWeight: 600 }}>{p.title}</TableCell>
                        <TableCell align="right">{p.plays}</TableCell>
                        <TableCell align="right">{p.completes} (%{compPct})</TableCell>
                        <TableCell align="right">{p.lyricsOnPlays} (%{lyrPct})</TableCell>
                      </TableRow>
                    );
                  })}
                  {plays.length > 0 ? (
                    <TableRow>
                      <TableCell><strong>Toplam</strong></TableCell>
                      <TableCell align="right"><strong>{total.plays}</strong></TableCell>
                      <TableCell align="right"><strong>{total.completes} (%{completeRate})</strong></TableCell>
                      <TableCell align="right"><strong>{total.lyrics} (%{lyricsRate})</strong></TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            ) : null}
          </Paper>
        </Stack>
      )}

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

      <ConfirmDialog
        open={!!removingMember}
        onClose={() => setRemovingMember(null)}
        onConfirm={() => removingMember && remove.mutate(removingMember.userId)}
        title="Deneme Listesinden Çıkar"
        message={`"${removingMember?.displayName || removingMember?.userId || ''}" deneme listesinden çıkarılsın mı? NartMusic'i artık göremez.`}
        confirmText="Listeden Çıkar"
        severity="warning"
        loading={remove.isPending}
      />
    </PageContainer>
  );
}
