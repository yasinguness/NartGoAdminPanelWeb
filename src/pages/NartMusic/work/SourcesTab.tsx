import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Link, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/UploadFile';
import LinkIcon from '@mui/icons-material/LinkOutlined';
import {
  musicError, musicService, SOURCE_ASPECT_LABEL, SOURCE_KIND_LABEL, type Source, type SourceAspect, type SourceInput, type SourceKind, type SourceLink, type Work,
} from '../../../services/musicService';
import { recordingLabel, useMusicCaps } from '../musicUi';
import { Panel } from '../listening/parts';

/** Kaynak: şarkının hangi kitaptan, arşivden ya da kişiden geldiği. İzin kaydı 2026-12-21'de panelden kaldırıldı. */
export default function SourcesTab({ work }: { work: Work }) {
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  const { data: sources = [] } = useQuery({ queryKey: ['music', 'sources', work.id], queryFn: () => musicService.workSources(work.id) });

  const linkTargets = [
    { subjectType: 'work' as const, subjectId: work.id, label: 'Şarkı' },
    ...recordings.map((r) => ({ subjectType: 'recording' as const, subjectId: r.id, label: recordingLabel(r) })),
  ];

  return <SourcesSection workId={work.id} sources={sources} targets={linkTargets} />;
}

function SourcesSection({ workId, sources, targets }: {
  workId: string; sources: Source[]; targets: { subjectType: 'work' | 'recording'; subjectId: string; label: string }[];
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [editing, setEditing] = useState<Source | 'new' | null>(null);
  const [reuseOpen, setReuseOpen] = useState(false);
  const { canSources: canEdit } = useMusicCaps();

  const targetLabel = (l: SourceLink) => targets.find((t) => t.subjectType === l.subjectType && t.subjectId === l.subjectId)?.label ?? l.subjectType;
  const unlink = useMutation({
    mutationFn: ({ id, link }: { id: string; link: SourceLink }) => musicService.unlinkSource(id, link),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['music', 'sources', workId] }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const openEvidence = async (id: string) => {
    try { window.open(await musicService.mediaUrl(id), '_blank', 'noopener'); } catch (e) { enqueueSnackbar(musicError(e), { variant: 'error' }); }
  };

  const addButtons = canEdit ? (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
      <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Kaynak Ekle</Button>
      <Button size="small" startIcon={<LinkIcon />} onClick={() => setReuseOpen(true)}>Kayıtlı Kaynaktan Seç</Button>
    </Stack>
  ) : null;

  return (
    <Box sx={{ maxWidth: 1100 }}>
      <Panel title="Kaynaklar" note="Şarkının hangi kitaptan, arşivden ya da kişiden geldiği. İsteğe bağlı; yayını durdurmaz."
        action={sources.length ? addButtons : undefined} flush>
        {sources.length === 0 ? (
          <Stack alignItems="center" spacing={2} sx={{ px: 2.5, pt: 3, pb: 4 }}>
            <Typography variant="body2" color="text.secondary">Bu şarkıya henüz kaynak eklenmedi.</Typography>
            {addButtons}
          </Stack>
        ) : sources.map((s) => (
          <Box key={s.id} sx={{ px: 2.5, py: 2, borderTop: 1, borderColor: 'divider' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
              <Box sx={{ minWidth: 0 }}>
                <Typography fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>{s.citation}</Typography>
                <Stack direction="row" columnGap={2} flexWrap="wrap">
                  <Typography variant="body2" color="text.secondary">{SOURCE_KIND_LABEL[s.kind]}</Typography>
                  {s.url ? <Link href={s.url} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ overflowWrap: 'anywhere' }}>{s.url}</Link> : null}
                  {s.evidenceAssetId ? <Link component="button" variant="body2" onClick={() => openEvidence(s.evidenceAssetId!)}>Belgeyi Aç</Link> : null}
                </Stack>
              </Box>
              {canEdit ? <Button size="small" onClick={() => setEditing(s)}>Düzenle</Button> : null}
            </Stack>
            <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
              {s.links.filter((l) => targets.some((t) => t.subjectId === l.subjectId)).map((l) => (
                <Chip key={`${l.subjectId}-${l.aspect}`} size="small" label={`${targetLabel(l)}: ${SOURCE_ASPECT_LABEL[l.aspect]}`}
                  onDelete={canEdit ? () => unlink.mutate({ id: s.id, link: l }) : undefined} />
              ))}
            </Stack>
          </Box>
        ))}
      </Panel>

      {editing ? <SourceDialog workId={workId} source={editing === 'new' ? null : editing} targets={targets} onClose={() => setEditing(null)} /> : null}
      {reuseOpen ? <LinkExistingSourceDialog workId={workId} targets={targets} onClose={() => setReuseOpen(false)} /> : null}
    </Box>
  );
}

function LinkExistingSourceDialog({ workId, targets, onClose }: {
  workId: string; targets: { subjectType: 'work' | 'recording'; subjectId: string; label: string }[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Source | null>(null);
  const [target, setTarget] = useState(`${targets[0].subjectType}:${targets[0].subjectId}`);
  const [aspect, setAspect] = useState<SourceAspect>('lyric');

  const { data: list = [] } = useQuery({
    queryKey: ['music', 'all-sources', q],
    queryFn: () => musicService.sources(q || undefined),
  });

  const link = useMutation({
    mutationFn: () => {
      const [subjectType, subjectId] = target.split(':') as ['work' | 'recording', string];
      return musicService.linkSource(picked!.id, { subjectType, subjectId, aspect });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'sources', workId] });
      enqueueSnackbar('Kaynak bağlandı', { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Kayıtlı Kaynaktan Seç</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Autocomplete<Source>
            options={list}
            value={picked}
            inputValue={q}
            onInputChange={(_, v) => setQ(v)}
            onChange={(_, v) => setPicked(v)}
            getOptionLabel={(s) => `${SOURCE_KIND_LABEL[s.kind]}: ${s.citation}`}
            filterOptions={(x) => x}
            renderInput={(p) => <TextField {...p} label="Kayıtlı kaynaklarda ara" placeholder="Kitap, arşiv, derleyen..." />}
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select fullWidth label="Hangisi için" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((t) => <MenuItem key={t.subjectId} value={`${t.subjectType}:${t.subjectId}`}>{t.label}</MenuItem>)}
            </TextField>
            <TextField select fullWidth label="Neyin kaynağı" value={aspect} onChange={(e) => setAspect(e.target.value as SourceAspect)}>
              {(Object.keys(SOURCE_ASPECT_LABEL) as SourceAspect[]).map((a) => <MenuItem key={a} value={a}>{SOURCE_ASPECT_LABEL[a]}</MenuItem>)}
            </TextField>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!picked || link.isPending} onClick={() => link.mutate()}>Bağla</Button>
      </DialogActions>
    </Dialog>
  );
}

function SourceDialog({ workId, source, targets, onClose }: {
  workId: string; source: Source | null; targets: { subjectType: 'work' | 'recording'; subjectId: string; label: string }[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [f, setF] = useState<SourceInput>(() => ({
    kind: source?.kind ?? 'book', citation: source?.citation ?? '', url: source?.url ?? '', rightsHolder: source?.rightsHolder ?? '',
    license: source?.license ?? '', evidenceAssetId: source?.evidenceAssetId ?? null, note: source?.note ?? '',
  }));
  const [target, setTarget] = useState(`${targets[0].subjectType}:${targets[0].subjectId}`);
  const [aspect, setAspect] = useState<SourceAspect>('lyric');
  const [addLink, setAddLink] = useState(!source);
  const [uploading, setUploading] = useState(false);

  const evidence = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const a = await musicService.upload(file, 'evidence');
      setF((p) => ({ ...p, evidenceAssetId: a.id }));
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Belge yüklenemedi'), { variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      const input = { ...f, url: f.url || null, rightsHolder: f.rightsHolder || null, license: f.license || null, note: f.note || null };
      const s = source ? await musicService.updateSource(source.id, input) : await musicService.createSource(input);
      if (addLink) {
        const [subjectType, subjectId] = target.split(':') as ['work' | 'recording', string];
        await musicService.linkSource(s.id, { subjectType, subjectId, aspect });
      }
      return s;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'sources', workId] });
      enqueueSnackbar('Kaynak kaydedildi', { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{source ? 'Kaynağı Düzenle' : 'Kaynak Ekle'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Kaynak türü" value={f.kind} onChange={(e) => setF((p) => ({ ...p, kind: e.target.value as SourceKind }))}>
            {(Object.keys(SOURCE_KIND_LABEL) as SourceKind[]).map((k) => <MenuItem key={k} value={k}>{SOURCE_KIND_LABEL[k]}</MenuItem>)}
          </TextField>
          <TextField label="Künye" required multiline minRows={2} helperText="Kitap adı, yayın yeri ve yılı, sayfa; arşiv numarası; derleyen ve tarih"
            value={f.citation} onChange={(e) => setF((p) => ({ ...p, citation: e.target.value }))} />
          <TextField label="Bağlantı" value={f.url ?? ''} onChange={(e) => setF((p) => ({ ...p, url: e.target.value }))} />
          <Box>
            <Button component="label" variant="outlined" size="small" startIcon={<UploadIcon />} disabled={uploading}>
              {f.evidenceAssetId ? 'Kanıt Belgesini Değiştir' : 'Kanıt Belgesi Yükle'}
              <input hidden type="file" accept="application/pdf,image/*" onChange={(e) => void evidence(e.target.files?.[0])} />
            </Button>
            {f.evidenceAssetId ? <Typography variant="caption" color="success.main" sx={{ ml: 1 }}>Belge ekli</Typography> : null}
          </Box>
          <TextField label="Not" multiline minRows={2} value={f.note ?? ''} onChange={(e) => setF((p) => ({ ...p, note: e.target.value }))} />

          {source ? (
            <FormControlLabel
              control={<Checkbox checked={addLink} onChange={(e) => setAddLink(e.target.checked)} />}
              label="Bu kaynağı başka bir şey için de kullan"
            />
          ) : (
            <Typography variant="body2" fontWeight={600}>Neye kaynak?</Typography>
          )}
          {addLink ? (
            <Stack direction="row" spacing={2}>
              <TextField select fullWidth label="Hangisi için" value={target} onChange={(e) => setTarget(e.target.value)}>
                {targets.map((t) => <MenuItem key={t.subjectId} value={`${t.subjectType}:${t.subjectId}`}>{t.label}</MenuItem>)}
              </TextField>
              <TextField select fullWidth label="Neyin kaynağı" value={aspect} onChange={(e) => setAspect(e.target.value as SourceAspect)}>
                {(Object.keys(SOURCE_ASPECT_LABEL) as SourceAspect[]).map((a) => <MenuItem key={a} value={a}>{SOURCE_ASPECT_LABEL[a]}</MenuItem>)}
              </TextField>
            </Stack>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!f.citation.trim() || save.isPending || uploading} onClick={() => save.mutate()}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}
