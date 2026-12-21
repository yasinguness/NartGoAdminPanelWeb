import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import PersonIcon from '@mui/icons-material/PersonOutline';
import { PageContainer, PageHeader } from '../../components/Page';
import { DataTable } from '../../components/Data';
import { ConfirmDialog } from '../../components/Actions';
import { musicError, musicService, type Person, type PersonInput } from '../../services/musicService';
import { useMusicCaps } from './musicUi';
import { ImageSlot } from './ImageSlot';

/** NartMusic › Sanatçılar & Emeği Geçenler: ozan, derleyen, seslendiren, çevirmen ve dil danışmanları. */
export default function NartMusicPersons() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Person | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['music', 'persons', 'list', q, page],
    queryFn: () => musicService.persons(q || undefined, page - 1, 20),
  });

  const remove = useMutation({
    mutationFn: (id: string) => musicService.deletePerson(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'persons'] });
      enqueueSnackbar('Kişi silindi', { variant: 'success' });
      setDeleting(null);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Sanatçılar & Emeği Geçenler"
        subtitle="Ozanlar, derleyenler, seslendirenler, çevirmenler ve dil danışmanları. Şarkı kartlarında ve paylaşımlarda görünür."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Sanatçılar' }]}
        actions={canEdit ? (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
            Yeni Kişi
          </Button>
        ) : undefined}
      />

      {error ? <Alert severity="error" sx={{ mb: 2 }}>{musicError(error, 'Liste alınamadı')}</Alert> : null}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Kişi ara"
          placeholder="Görünen ad, Kiril veya Latin yazım"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          sx={{ minWidth: 320 }}
        />
      </Stack>

      <DataTable<Person>
        columns={[
          {
            id: 'name',
            label: 'Kişi',
            render: (p) => (
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar src={p.photoUrl} alt="" sx={{ width: 40, height: 40, bgcolor: 'action.hover', color: 'text.secondary' }}>
                  <PersonIcon fontSize="small" />
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography fontWeight={600} noWrap>{p.displayName}</Typography>
                  {(p.nameCyrl || p.nameLatn) ? (
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {[p.nameCyrl, p.nameLatn].filter(Boolean).join(' · ')}
                    </Typography>
                  ) : null}
                </Box>
              </Stack>
            ),
          },
          {
            id: 'bio',
            label: 'Biyografi',
            hideOnMobile: true,
            render: (p) => (
              <Typography variant="body2" color={p.bioTr ? 'text.secondary' : 'text.disabled'} noWrap sx={{ maxWidth: 340 }}>
                {p.bioTr || 'Biyografi girilmedi'}
              </Typography>
            ),
          },
          {
            id: 'credits',
            label: 'Katkı',
            render: (p) => (
              <Chip
                size="small"
                variant="outlined"
                color={p.creditCount > 0 ? 'primary' : 'default'}
                label={`${p.creditCount} kayıt`}
              />
            ),
          },
          ...(canEdit ? [{
            id: 'actions',
            label: '',
            align: 'right' as const,
            render: (p: Person) => (
              <Stack direction="row" spacing={0.5} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
                <Tooltip title="Düzenle">
                  <IconButton size="small" onClick={() => setEditing(p)} aria-label="Düzenle">
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={p.creditCount > 0 ? 'Şarkılarda geçtiği için silinemez' : 'Sil'}>
                  <span>
                    <IconButton
                      size="small"
                      color="error"
                      disabled={p.creditCount > 0}
                      onClick={() => setDeleting(p)}
                      aria-label="Sil"
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            ),
          }] : []),
        ]}
        data={data?.items ?? []}
        loading={isLoading}
        getRowKey={(p) => p.id}
        onRowClick={canEdit ? (p) => setEditing(p) : undefined}
        pagination={data && data.total > 20 ? { page, pageSize: 20, total: data.total, onPageChange: setPage } : undefined}
        emptyState={{
          title: 'Kişi bulunamadı',
          description: q ? 'Aramanıza uyan sanatçı veya emek veren yok.' : 'İlk sanatçı veya derleyeni ekleyerek başlayın.',
        }}
      />

      {editing ? (
        <PersonDialog
          person={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Kişiyi Sil"
        message={`"${deleting?.displayName ?? ''}" kalıcı olarak silinecek. Devam edilsin mi?`}
        confirmText="Sil"
        severity="error"
        loading={remove.isPending}
      />
    </PageContainer>
  );
}

function PersonDialog({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [f, setF] = useState<PersonInput>(() => ({
    displayName: person?.displayName ?? '',
    nameCyrl: person?.nameCyrl ?? '',
    nameLatn: person?.nameLatn ?? '',
    bioTr: person?.bioTr ?? '',
    bioEn: person?.bioEn ?? '',
    photoAssetId: person?.photoAssetId ?? null,
  }));
  const [photoUrl, setPhotoUrl] = useState<string | null>(person?.photoUrl ?? null);

  const save = useMutation({
    mutationFn: () => {
      const payload: PersonInput = {
        displayName: f.displayName.trim(),
        nameCyrl: f.nameCyrl?.trim() || null,
        nameLatn: f.nameLatn?.trim() || null,
        bioTr: f.bioTr?.trim() || null,
        bioEn: f.bioEn?.trim() || null,
        photoAssetId: f.photoAssetId ?? null,
      };
      return person ? musicService.updatePerson(person.id, payload) : musicService.createPerson(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'persons'] });
      qc.invalidateQueries({ queryKey: ['music', 'work'] });
      enqueueSnackbar(person ? 'Kişi güncellendi' : 'Kişi eklendi', { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{person ? 'Kişiyi Düzenle' : 'Yeni Sanatçı / Emek Veren'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <ImageSlot
            label="Fotoğraf (isteğe bağlı)"
            hint="Uygulamada sanatçı sayfasının başında görünür. Yüzün ortada olduğu yatay ya da kare fotoğraf (en az 1000 piksel)."
            url={photoUrl}
            assetId={f.photoAssetId}
            ratio="1 / 1"
            width={120}
            round
            disabled={save.isPending}
            onChange={(id, url) => { setF((p) => ({ ...p, photoAssetId: id })); setPhotoUrl(url); }}
          />
          <TextField
            label="Görünen Ad"
            required
            autoFocus
            value={f.displayName}
            onChange={(e) => setF((p) => ({ ...p, displayName: e.target.value }))}
            helperText="Uygulamada ve şarkı künyesinde görünen ad"
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              fullWidth
              label="Kiril Adı"
              value={f.nameCyrl ?? ''}
              onChange={(e) => setF((p) => ({ ...p, nameCyrl: e.target.value }))}
            />
            <TextField
              fullWidth
              label="Latin Adı"
              value={f.nameLatn ?? ''}
              onChange={(e) => setF((p) => ({ ...p, nameLatn: e.target.value }))}
            />
          </Stack>
          <TextField
            label="Biyografi (Türkçe)"
            multiline
            minRows={3}
            value={f.bioTr ?? ''}
            onChange={(e) => setF((p) => ({ ...p, bioTr: e.target.value }))}
          />
          <TextField
            label="Biyografi (İngilizce)"
            multiline
            minRows={3}
            value={f.bioEn ?? ''}
            onChange={(e) => setF((p) => ({ ...p, bioEn: e.target.value }))}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button
          variant="contained"
          disabled={!f.displayName.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          {person ? 'Kaydet' : 'Ekle'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
