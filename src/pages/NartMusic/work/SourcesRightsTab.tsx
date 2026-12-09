import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  FormGroup, IconButton, Link, Menu, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreVert';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/UploadFile';
import LinkIcon from '@mui/icons-material/LinkOutlined';
import {
  musicError, musicService, RIGHTS_SCOPE_LABEL, RIGHTS_STATUS_LABEL, RIGHTS_SUBJECT_LABEL, SOURCE_ASPECT_LABEL, SOURCE_KIND_LABEL,
  type Recording, type Rights, type RightsInput, type RightsScope, type RightsStatus, type RightsSubject, type Source,
  type SourceAspect, type SourceInput, type SourceKind, type SourceLink, type Work,
} from '../../../services/musicService';
import { fmtDate, recordingLabel, RightsStatusChip, useMusicCaps } from '../musicUi';

/**
 * Kaynak ve Hak. Kaynağın bulunması yayın izni demek değildir; izin hak kaydındadır.
 * Hukuki görüş değildir: izin metinleri yayından önce avukata onaylatılır.
 */
export default function SourcesRightsTab({ work }: { work: Work }) {
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  const { data: rights = [] } = useQuery({ queryKey: ['music', 'rights', work.id], queryFn: () => musicService.workRights(work.id) });
  const { data: sources = [] } = useQuery({ queryKey: ['music', 'sources', work.id], queryFn: () => musicService.workSources(work.id) });

  const recLabel = (r: Recording) => recordingLabel(r);
  const subjects: { type: RightsSubject; id: string; label: string; instrumental?: boolean }[] = [
    ...recordings.map((r) => ({ type: 'recording_audio' as const, id: r.id, label: `${RIGHTS_SUBJECT_LABEL.recording_audio}: ${recLabel(r)}`, instrumental: r.kind === 'instrumental' })),
    ...(work.lyricVersionId ? (['lyric_orig', 'lyric_pron', 'translation'] as const).map((t) => ({ type: t, id: work.lyricVersionId!, label: RIGHTS_SUBJECT_LABEL[t] })) : []),
  ];
  const linkTargets = [
    { subjectType: 'work' as const, subjectId: work.id, label: 'Şarkı' },
    ...recordings.map((r) => ({ subjectType: 'recording' as const, subjectId: r.id, label: recLabel(r) })),
  ];

  return (
    <Stack spacing={3}>
      <Alert severity="info">
        Kaynağın bulunması yayın izni demek değildir. Yayın için her kaydın sesine ve sözüne ayrı hak kaydı girilir.
        Bu kayıtlar hukuki görüş yerine geçmez.
      </Alert>

      <Box>
        <Typography variant="h6" sx={{ mb: 1.5 }}>Hak Kayıtları</Typography>
        {subjects.length === 0 ? <Typography color="text.secondary">Önce kayıt ekleyin ya da söz sürümü seçin.</Typography> : null}
        <Stack spacing={2}>
          {subjects.map((s) => (
            <RightsCard key={`${s.type}-${s.id}`} subject={s}
              current={rights.find((x) => x.subjectType === s.type && x.subjectId === s.id)} />
          ))}
        </Stack>
        {!work.lyricVersionId ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            Söz hakları, söz sürümü eklendikten sonra burada görünür.
          </Typography>
        ) : null}
      </Box>

      <SourcesSection workId={work.id} sources={sources} targets={linkTargets} />
    </Stack>
  );
}

const emptyRightsForm = (current?: Rights): RightsInput => ({
  status: current?.status ?? 'unknown',
  holder: current?.holder ?? '',
  scope: current?.scope ?? ['app_stream'],
  region: current?.region ?? '',
  validUntil: current?.validUntil ?? '',
  publicDomainReason: current?.publicDomainReason ?? '',
  evidenceAssetId: current?.evidenceAssetId ?? null,
  note: current?.note ?? '',
});

function RightsCard({ subject, current }: {
  subject: { type: RightsSubject; id: string; label: string; instrumental?: boolean }; current?: Rights;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canRights } = useMusicCaps();
  const [open, setOpen] = useState(false);
  const [dispute, setDispute] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [f, setF] = useState<RightsInput>(() => emptyRightsForm(current));
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (open) setF(emptyRightsForm(current));
  }, [open, current]);

  const save = useMutation({
    mutationFn: () => musicService.putRights(subject.type, subject.id, {
      ...f,
      holder: f.holder || null,
      region: f.region || null,
      validUntil: f.validUntil || null,
      publicDomainReason: f.publicDomainReason || null,
      note: f.note || null,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Hak kaydı kaydedildi', { variant: 'success' });
      setOpen(false);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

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
  const openEvidence = async (id: string) => {
    try { window.open(await musicService.mediaUrl(id), '_blank', 'noopener'); } catch (e) { enqueueSnackbar(musicError(e), { variant: 'error' }); }
  };
  const toggleScope = (s: RightsScope) => setF((p) => ({ ...p, scope: p.scope.includes(s) ? p.scope.filter((x) => x !== s) : [...p.scope, s] }));

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={600}>{subject.label}</Typography>
            <RightsStatusChip status={current?.status ?? 'unknown'} />
            {current && !current.usable && ['granted', 'public_domain', 'own_production'].includes(current.status) ? (
              <Chip size="small" color="error" label="Süresi Dolmuş" />
            ) : null}
          </Stack>
          {current ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {[current.scope.length ? `Kapsam: ${current.scope.map((x) => RIGHTS_SCOPE_LABEL[x]).join(', ')}` : null,
                current.holder && `Hak sahibi: ${current.holder}`, current.validUntil && `Geçerlilik: ${fmtDate(current.validUntil)}`,
                current.checkedAt && `Son kontrol: ${fmtDate(current.checkedAt)}`].filter(Boolean).join(' · ')}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Hak kaydı girilmedi; bu haliyle yayına alınamaz.</Typography>
          )}
          {current?.publicDomainReason ? <Typography variant="body2" sx={{ mt: 0.5 }}>Kamu malı gerekçesi: {current.publicDomainReason}</Typography> : null}
          {current?.note ? <Typography variant="body2" sx={{ mt: 0.5 }}>{current.note}</Typography> : null}
          {current?.evidenceAssetId ? <Link component="button" variant="body2" onClick={() => openEvidence(current.evidenceAssetId!)}>Belgeyi aç</Link> : null}
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
          {canRights ? <Button size="small" variant="outlined" onClick={() => setOpen(true)}>{current ? 'Düzenle' : 'Hak Kaydı Gir'}</Button> : null}
          <IconButton size="small" aria-label="Diğer işlemler" onClick={(e) => setMenu(e.currentTarget)}><MoreIcon fontSize="small" /></IconButton>
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
            <MenuItem onClick={() => { setMenu(null); setDispute(true); }}>İtiraz Kaydet</MenuItem>
          </Menu>
        </Stack>
      </Stack>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{subject.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Durum" value={f.status} onChange={(e) => setF((p) => ({ ...p, status: e.target.value as RightsStatus }))}>
              {(Object.keys(RIGHTS_STATUS_LABEL) as RightsStatus[]).map((s) => <MenuItem key={s} value={s}>{RIGHTS_STATUS_LABEL[s]}</MenuItem>)}
            </TextField>
            <TextField label="Hak sahibi" required={f.status === 'granted'} value={f.holder ?? ''} onChange={(e) => setF((p) => ({ ...p, holder: e.target.value }))} />
            {f.status === 'public_domain' ? (
              <TextField label="Kamu malı gerekçesi" required multiline minRows={2} value={f.publicDomainReason ?? ''}
                helperText="Örnek: anonim halk şarkısı, derleme yılı ve derleyen"
                onChange={(e) => setF((p) => ({ ...p, publicDomainReason: e.target.value }))} />
            ) : null}
            <Box>
              <Typography variant="body2" fontWeight={600}>İzin kapsamı</Typography>
              <FormGroup>
                {(Object.keys(RIGHTS_SCOPE_LABEL) as RightsScope[]).map((s) => (
                  <FormControlLabel key={s} control={<Checkbox size="small" checked={f.scope.includes(s)} onChange={() => toggleScope(s)} />}
                    label={RIGHTS_SCOPE_LABEL[s]} />
                ))}
              </FormGroup>
              <Typography variant="caption" color="text.secondary">
                Uygulamada dinleme için "Uygulamada dinleme" şart{subject.instrumental ? '; enstrümantal kayıt için "Karaoke" da' : ''}.
              </Typography>
            </Box>
            <TextField label="Bölge" helperText="Boşsa her yer" value={f.region ?? ''} onChange={(e) => setF((p) => ({ ...p, region: e.target.value }))} />
            <TextField label="Geçerlilik bitişi" type="date" InputLabelProps={{ shrink: true }} helperText="Boşsa süresiz"
              value={f.validUntil ?? ''} onChange={(e) => setF((p) => ({ ...p, validUntil: e.target.value }))} />
            <Box>
              <Button component="label" variant="outlined" size="small" startIcon={<UploadIcon />} disabled={uploading}>
                {f.evidenceAssetId ? 'Belgeyi Değiştir' : 'İzin Belgesi Yükle'}
                <input hidden type="file" accept="application/pdf,image/*" onChange={(e) => evidence(e.target.files?.[0])} />
              </Button>
              {f.evidenceAssetId ? <Typography variant="caption" color="success.main" sx={{ ml: 1 }}>Belge ekli</Typography> : null}
            </Box>
            <TextField label="Not" multiline minRows={2} value={f.note ?? ''} onChange={(e) => setF((p) => ({ ...p, note: e.target.value }))} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Vazgeç</Button>
          <Button variant="contained" disabled={save.isPending || uploading} onClick={() => save.mutate()}>Kaydet</Button>
        </DialogActions>
      </Dialog>

      {dispute ? <DisputeDialog subjectType={subject.type} subjectId={subject.id} onClose={() => setDispute(false)} /> : null}
    </Paper>
  );
}

function DisputeDialog({ subjectType, subjectId, onClose }: { subjectType: RightsSubject; subjectId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [complainant, setComplainant] = useState('');
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: () => musicService.openDispute({ subjectType, subjectId, complainant: complainant.trim(), reason: reason.trim() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('İtiraz kaydedildi. Karar Hak Kontrolü sayfasında verilir.', { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>İtiraz Kaydet</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Alert severity="warning">İtiraz kaydı yayını kendiliğinden kaldırmaz. Gerekirse Yayın sekmesinden kaydı yayından kaldırın.</Alert>
          <TextField label="İtiraz eden" required value={complainant} onChange={(e) => setComplainant(e.target.value)} />
          <TextField label="İtiraz gerekçesi" required multiline minRows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!complainant.trim() || !reason.trim() || save.isPending} onClick={() => save.mutate()}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}

function SourcesSection({ workId, sources, targets }: {
  workId: string; sources: Source[]; targets: { subjectType: 'work' | 'recording'; subjectId: string; label: string }[];
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [editing, setEditing] = useState<Source | 'new' | null>(null);
  const [reuseOpen, setReuseOpen] = useState(false);

  const targetLabel = (l: SourceLink) => targets.find((t) => t.subjectType === l.subjectType && t.subjectId === l.subjectId)?.label ?? l.subjectType;
  const unlink = useMutation({
    mutationFn: ({ id, link }: { id: string; link: SourceLink }) => musicService.unlinkSource(id, link),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['music', 'sources', workId] }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const openEvidence = async (id: string) => {
    try { window.open(await musicService.mediaUrl(id), '_blank', 'noopener'); } catch (e) { enqueueSnackbar(musicError(e), { variant: 'error' }); }
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1.5 }}>
        <Typography variant="h6">Kaynaklar</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<LinkIcon />} onClick={() => setReuseOpen(true)}>Mevcut Kaynaktan Bağla</Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Yeni Kaynak Ekle</Button>
        </Stack>
      </Stack>

      {sources.length === 0 ? <Typography color="text.secondary">Bu şarkıya bağlı kaynak yok. Söz yayını için en az bir söz kaynağı gerekir.</Typography> : null}
      <Stack spacing={2}>
        {sources.map((s) => (
          <Paper key={s.id} variant="outlined" sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" spacing={2}>
              <Box>
                <Typography fontWeight={600}>{s.citation}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {[SOURCE_KIND_LABEL[s.kind], s.rightsHolder && `Hak sahibi: ${s.rightsHolder}`, s.license].filter(Boolean).join(' · ')}
                </Typography>
                {s.url ? <Link href={s.url} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-block', mr: 2 }}>{s.url}</Link> : null}
                {s.evidenceAssetId ? <Link component="button" variant="body2" onClick={() => openEvidence(s.evidenceAssetId!)}>Belgeyi aç</Link> : null}
              </Box>
              <Button size="small" onClick={() => setEditing(s)}>Düzenle</Button>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
              {s.links.filter((l) => targets.some((t) => t.subjectId === l.subjectId)).map((l) => (
                <Chip key={`${l.subjectId}-${l.aspect}`} size="small" label={`${targetLabel(l)}: ${SOURCE_ASPECT_LABEL[l.aspect]}`}
                  onDelete={() => unlink.mutate({ id: s.id, link: l })} />
              ))}
            </Stack>
          </Paper>
        ))}
      </Stack>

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
      <DialogTitle>Mevcut Kaynaktan Bağla</DialogTitle>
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
            <TextField select fullWidth label="Konu" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((t) => <MenuItem key={t.subjectId} value={`${t.subjectType}:${t.subjectId}`}>{t.label}</MenuItem>)}
            </TextField>
            <TextField select fullWidth label="Yön" value={aspect} onChange={(e) => setAspect(e.target.value as SourceAspect)}>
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
      <DialogTitle>{source ? 'Kaynağı Düzenle' : 'Yeni Kaynak Ekle'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Kaynak türü" value={f.kind} onChange={(e) => setF((p) => ({ ...p, kind: e.target.value as SourceKind }))}>
            {(Object.keys(SOURCE_KIND_LABEL) as SourceKind[]).map((k) => <MenuItem key={k} value={k}>{SOURCE_KIND_LABEL[k]}</MenuItem>)}
          </TextField>
          <TextField label="Künye" required multiline minRows={2} helperText="Kitap adı, yayın yeri ve yılı, sayfa; arşiv numarası; derleyen ve tarih"
            value={f.citation} onChange={(e) => setF((p) => ({ ...p, citation: e.target.value }))} />
          <TextField label="Bağlantı" value={f.url ?? ''} onChange={(e) => setF((p) => ({ ...p, url: e.target.value }))} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField fullWidth label="Hak sahibi" value={f.rightsHolder ?? ''} onChange={(e) => setF((p) => ({ ...p, rightsHolder: e.target.value }))} />
            <TextField fullWidth label="Lisans" value={f.license ?? ''} onChange={(e) => setF((p) => ({ ...p, license: e.target.value }))} />
          </Stack>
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
              label="Bu kaynağa yeni bir bağlantı daha ekle"
            />
          ) : (
            <Typography variant="body2" fontWeight={600}>Neye kaynak?</Typography>
          )}
          {addLink ? (
            <Stack direction="row" spacing={2}>
              <TextField select fullWidth label="Konu" value={target} onChange={(e) => setTarget(e.target.value)}>
                {targets.map((t) => <MenuItem key={t.subjectId} value={`${t.subjectType}:${t.subjectId}`}>{t.label}</MenuItem>)}
              </TextField>
              <TextField select fullWidth label="Yön" value={aspect} onChange={(e) => setAspect(e.target.value as SourceAspect)}>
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
