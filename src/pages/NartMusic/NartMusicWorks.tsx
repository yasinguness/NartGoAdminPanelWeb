import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { PageContainer, PageHeader } from '../../components/Page';
import { DataTable } from '../../components/Data';
import { musicError, musicService, WORK_STATUS_LABEL, type WorkStatus, type WorkSummary } from '../../services/musicService';
import { fmtDate, useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';

/** NartMusic › Şarkılar: arama, halk ve duruma göre süzme; satırdan şarkı düzenlemeye geçilir. */
export default function NartMusicWorks() {
  const navigate = useNavigate();
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const [q, setQ] = useState('');
  const [ethnos, setEthnos] = useState('');
  const [params] = useSearchParams();
  const [status, setStatus] = useState(() => params.get('durum') ?? '');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['music', 'works', q, ethnos, status, page],
    queryFn: () => musicService.works({ q: q || undefined, ethnos: ethnos || undefined, status: status || undefined, page: page - 1, size: 20 }),
  });
  const ethnosName = (code: string) => dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code;

  /** Yayına engel olan eksikler, düz metin. Hepsi tamamsa boş döner. */
  const gaps = (w: WorkSummary) => [
    !w.hasAudio && 'Ses yok',
    w.hasAudio && !w.audioRightsOk && 'Ses izni yok',
  ].filter(Boolean) as string[];

  return (
    <PageContainer>
      <PageHeader
        title="Şarkılar"
        subtitle="Her şarkının kayıtları, kaynağı ve hak durumu. Hakkı ve kaynağı girilmeyen kayıt yayına alınamaz."
        actions={canEdit ? <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)}>Yeni Şarkı</Button> : undefined}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField size="small" label="Ara" placeholder="Kiril ya da Latin harfle başlık" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} sx={{ minWidth: 280 }} />
        <TextField size="small" select label="Halk" value={ethnos} onChange={(e) => { setEthnos(e.target.value); setPage(1); }} sx={{ minWidth: 160 }}>
          <MenuItem value="">Hepsi</MenuItem>
          {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
        </TextField>
        <TextField size="small" select label="Durum" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 180 }}>
          <MenuItem value="">Hepsi</MenuItem>
          {(Object.keys(WORK_STATUS_LABEL) as WorkStatus[]).map((s) => <MenuItem key={s} value={s}>{WORK_STATUS_LABEL[s]}</MenuItem>)}
        </TextField>
      </Stack>
      <DataTable<WorkSummary>
        columns={[
          { id: 'title', label: 'Şarkı', render: (w) => (
            <Box>
              <Typography fontWeight={600}>{w.titleCyrl}</Typography>
              <Typography variant="caption" color="text.secondary">{ethnosName(w.ethnosCode)}</Typography>
            </Box>
          ) },
          { id: 'status', label: 'Durum', render: (w) => <WorkStatusChip status={w.status} /> },
          { id: 'recordings', label: 'Kayıt', render: (w) => (w.recordings
            ? <Typography variant="body2">{w.recordings} kayıt<Typography component="span" variant="body2" color="text.secondary">, {w.publishedRecordings} yayında</Typography></Typography>
            : <Typography variant="body2" color="text.secondary">Kayıt yok</Typography>) },
          { id: 'gaps', label: 'Eksik', render: (w) => {
            const g = gaps(w);
            return g.length
              ? <Typography variant="body2" color="warning.dark">{g.join(', ')}</Typography>
              : <Typography variant="body2" color="success.main">Tamam</Typography>;
          } },
          { id: 'lyrics', label: 'Söz', hideOnMobile: true, render: (w) => (
            <Typography variant="body2" color={w.lyricsPublished ? 'text.primary' : 'text.secondary'}>{w.lyricsPublished ? 'Yayında' : 'Yayında değil'}</Typography>
          ) },
          { id: 'updated', label: 'Son Değişiklik', hideOnMobile: true, render: (w) => fmtDate(w.updatedAt) },
        ]}
        data={data?.items ?? []}
        loading={isLoading}
        getRowKey={(w) => w.id}
        onRowClick={(w) => navigate(`/music/works/${w.id}`)}
        pagination={data && data.total > 20 ? { page, pageSize: 20, total: data.total, onPageChange: setPage } : undefined}
        emptyState={{ title: 'Şarkı yok', description: q || ethnos || status ? 'Bu süzgece uyan şarkı yok.' : 'İlk şarkıyı ekleyerek başlayın.' }}
      />
      {creating ? <CreateWorkDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`/music/works/${id}`)} /> : null}
    </PageContainer>
  );
}

function CreateWorkDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const [titleCyrl, setTitleCyrl] = useState('');
  const [titleLatn, setTitleLatn] = useState('');
  const [ethnosCode, setEthnosCode] = useState('circassian');
  const [dialectCode, setDialectCode] = useState('');
  const dialects = dict?.dialects.filter((d) => d.ethnos_code === ethnosCode) ?? [];

  const create = useMutation({
    mutationFn: () => musicService.createWork({
      titleCyrl: titleCyrl.trim(), ethnosCode, dialectCode: dialectCode || null,
      titles: titleLatn.trim() ? [{ script: 'latn', text: titleLatn.trim(), canonical: true }] : [],
    }),
    onSuccess: (w) => { enqueueSnackbar('Şarkı eklendi', { variant: 'success' }); onCreated(w.id); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Yeni Şarkı</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField label="Başlık (Kiril)" value={titleCyrl} onChange={(e) => setTitleCyrl(e.target.value)} required autoFocus />
          <TextField label="Başlık (Latin harfle)" helperText="Aramada ve bağlantı adresinde kullanılır" value={titleLatn} onChange={(e) => setTitleLatn(e.target.value)} />
          <TextField select label="Halk" value={ethnosCode} onChange={(e) => { setEthnosCode(e.target.value); setDialectCode(''); }}>
            {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
          </TextField>
          {dialects.length ? (
            <TextField select label="Lehçe" value={dialectCode} onChange={(e) => setDialectCode(e.target.value)}>
              <MenuItem value="">Belirtilmedi</MenuItem>
              {dialects.map((d) => <MenuItem key={d.code} value={d.code}>{d.name_tr}</MenuItem>)}
            </TextField>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!titleCyrl.trim() || create.isPending} onClick={() => create.mutate()}>Ekle</Button>
      </DialogActions>
    </Dialog>
  );
}
