import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Avatar, Button, Chip, LinearProgress, Pagination, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import QueueMusicIcon from '@mui/icons-material/QueueMusic';
import { ConfirmDialog } from '../../components/Actions';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError } from '../../services/musicService';
import { musicPlaylistService, type ListenerPlaylist } from '../../services/musicPlaylistService';
import { fmtDateTime, useMusicCaps } from './musicUi';

const SIZE = 50;

/** NartMusic › Dinleyici Listeleri: adı ya da kapağı uygunsuz listeyi yayından kaldırma. Bildirilenler önce gelir. */
export default function NartMusicPlaylists() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [reported, setReported] = useState(false);
  const [page, setPage] = useState(0);
  const [hiding, setHiding] = useState<ListenerPlaylist | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['music', 'listener-playlists', reported, page],
    queryFn: () => musicPlaylistService.list(reported, page, SIZE),
  });

  const moderate = useMutation({
    mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) => musicPlaylistService.setHidden(id, hidden),
    onSuccess: (_, { hidden }) => {
      enqueueSnackbar(hidden ? 'Liste yayından kaldırıldı' : 'Liste herkese açık', { variant: 'success' });
      setHiding(null);
      qc.invalidateQueries({ queryKey: ['music', 'listener-playlists'] });
      qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const pages = Math.ceil((data?.total ?? 0) / SIZE);

  return (
    <PageContainer>
      <PageHeader
        title="Dinleyici Listeleri"
        subtitle="Dinleyicilerin herkese açık çalma listeleri. Yayından kaldırdığınız listeyi yalnız sahibi görür. Gizli listeler burada yer almaz."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Dinleyici Listeleri' }]}
      />
      <ToggleButtonGroup
        size="small" exclusive value={reported ? 'reported' : 'all'} sx={{ mb: 2 }}
        onChange={(_, v) => { if (v) { setReported(v === 'reported'); setPage(0); } }}
      >
        <ToggleButton value="all">Tümü</ToggleButton>
        <ToggleButton value="reported">Bildirilenler</ToggleButton>
      </ToggleButtonGroup>

      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Listeler alınamadı')}</Alert> : null}
      {data && data.items.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 2 }}>
          <Typography color="text.secondary">{reported ? 'İnceleme bekleyen bildirim yok.' : 'Henüz herkese açık çalma listesi yok.'}</Typography>
        </Paper>
      ) : null}

      {data && data.items.length > 0 ? (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Liste</TableCell>
                <TableCell>Kapak</TableCell>
                <TableCell>Son Değişiklik</TableCell>
                <TableCell>Durum</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Avatar variant="rounded" src={p.coverUrl} alt="" sx={{ width: 56, height: 56 }}><QueueMusicIcon /></Avatar>
                      <div>
                        <Typography fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>{p.name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {[p.ownerName, `${p.songCount} şarkı`].filter(Boolean).join(' · ')}
                        </Typography>
                      </div>
                    </Stack>
                  </TableCell>
                  <TableCell>{p.ownCover ? 'Dinleyici yükledi' : 'Şarkının kapağı'}</TableCell>
                  <TableCell>{fmtDateTime(p.updatedAt)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.75}>
                      {p.hidden ? <Chip size="small" color="error" variant="outlined" label="Yayından Kaldırıldı" /> : null}
                      {p.reports > 0 ? <Chip size="small" color="warning" label={`${p.reports} Bildirim`} /> : null}
                      {!p.hidden && p.reports === 0 ? <Chip size="small" color="success" variant="outlined" label="Herkese Açık" /> : null}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">
                    {canEdit ? (
                      <Stack direction="row" spacing={1} justifyContent="flex-end">
                        {p.hidden || p.reports > 0 ? (
                          <Button size="small" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: p.id, hidden: false })}>
                            {p.hidden ? 'Yeniden Aç' : 'Sorun Yok'}
                          </Button>
                        ) : null}
                        {!p.hidden ? <Button size="small" color="error" onClick={() => setHiding(p)}>Yayından Kaldır</Button> : null}
                      </Stack>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}
      {pages > 1 ? <Pagination sx={{ mt: 2 }} count={pages} page={page + 1} onChange={(_, v) => setPage(v - 1)} /> : null}

      <ConfirmDialog
        open={!!hiding}
        onClose={() => setHiding(null)}
        onConfirm={() => { if (hiding) moderate.mutate({ id: hiding.id, hidden: true }); }}
        title="Liste yayından kaldırılsın mı?"
        message={`"${hiding?.name ?? ''}" başkalarına görünmez. Sahibi listeyi görmeye devam eder ve kaldırıldığını okur. İstediğinizde yeniden açabilirsiniz.`}
        confirmText="Yayından Kaldır"
        cancelText="Vazgeç"
        severity="warning"
      />
    </PageContainer>
  );
}
