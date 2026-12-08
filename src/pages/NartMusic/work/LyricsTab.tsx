import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, MenuItem, Paper,
  Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import UpIcon from '@mui/icons-material/KeyboardArrowUp';
import DownIcon from '@mui/icons-material/KeyboardArrowDown';
import CheckIcon from '@mui/icons-material/CheckCircle';
import PendingIcon from '@mui/icons-material/RadioButtonUnchecked';
import {
  LAYER_LABEL, layerKey, musicError, musicService, SECTION_LABEL,
  type LayerKind, type LineInput, type LyricLine, type LyricVersion, type Work,
} from '../../../services/musicService';
import { fmtDateTime, recordingLabel, useMusicCaps } from '../musicUi';
import ImportDialog from './ImportDialog';

/**
 * Sözler: söz sürümleri ve satırları. Katmanlar Kiril (asıl), Türkçe okunuş, Türkçe ve İngilizce çeviri (Faz 1).
 * Metni değişen katmanın onayı düşer; bu sürümü kullanan kayıtların zamanlaması yeniden önizleme ister (sunucu kuralı).
 */
const FIELDS = ['orig', 'pron', 'tr', 'en'] as const;
type Field = (typeof FIELDS)[number];

interface Row { key: string; id?: string; section: string; orig: string; pron: string; tr: string; en: string }

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
let rowSeq = 0;
const newKey = () => `r${++rowSeq}`;
const toRows = (lines: LyricLine[]): Row[] => lines.map((l) => ({
  key: l.id, id: l.id, section: l.section ?? 'verse',
  orig: l.orig?.text ?? '', pron: l.pron?.text ?? '', tr: l.tr?.text ?? '', en: l.en?.text ?? '',
}));

export default function LyricsTab({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [selected, setSelected] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ['music', 'lyric-versions', work.id], queryFn: () => musicService.lyricVersions(work.id),
  });
  const currentId = selected ?? versions.find((v) => v.workDefault)?.id ?? versions[0]?.id ?? null;
  const { data: version } = useQuery({
    queryKey: ['music', 'lyric-version', currentId], queryFn: () => musicService.lyricVersion(currentId!), enabled: !!currentId,
  });

  const refresh = (v?: LyricVersion) => {
    if (v) qc.setQueryData(['music', 'lyric-version', v.id], v);
    qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', work.id] });
    qc.invalidateQueries({ queryKey: ['music', 'work', work.id] });
  };
  const fail = (e: unknown) => enqueueSnackbar(musicError(e), { variant: 'error' });

  const makeDefault = useMutation({ mutationFn: (id: string) => musicService.makeDefaultLyricVersion(id), onSuccess: (v) => { refresh(v); enqueueSnackbar('Esas sürüm değişti', { variant: 'success' }); }, onError: fail });
  const remove = useMutation({
    mutationFn: (id: string) => musicService.deleteLyricVersion(id),
    onSuccess: () => { setSelected(null); refresh(); enqueueSnackbar('Sürüm silindi', { variant: 'success' }); },
    onError: fail,
  });
  const rename = useMutation({ mutationFn: ({ id, label }: { id: string; label: string }) => musicService.renameLyricVersion(id, label), onSuccess: (v) => refresh(v), onError: fail });

  if (isLoading) return <LinearProgress />;

  return (
    <Stack spacing={2.5}>
      {versions.length === 0 ? (
        <Alert severity="info" action={canEdit ? <Button color="inherit" onClick={() => setNewOpen(true)}>Söz Ekle</Button> : undefined}>
          Bu şarkının sözü henüz girilmedi.
        </Alert>
      ) : (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <TextField select size="small" label="Söz sürümü" value={currentId ?? ''} onChange={(e) => setSelected(e.target.value)} sx={{ minWidth: 280 }}>
            {versions.map((v) => (
              <MenuItem key={v.id} value={v.id}>
                {v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır{v.recordings ? ` · ${v.recordings} kayıt` : ''}
              </MenuItem>
            ))}
          </TextField>
          {canEdit ? (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button startIcon={<AddIcon />} onClick={() => setNewOpen(true)}>Yeni Sürüm</Button>
              {version && !version.workDefault ? <Button onClick={() => makeDefault.mutate(version.id)}>Esas Yap</Button> : null}
              {version ? (
                <Button onClick={() => { const label = window.prompt('Sürüm adı', version.label); if (label?.trim()) rename.mutate({ id: version.id, label: label.trim() }); }}>
                  Adını Değiştir
                </Button>
              ) : null}
              {version ? <Button onClick={() => setImportOpen(true)}>Dosyadan Aktar</Button> : null}
              {version && !version.workDefault && version.usedByRecordings.length === 0 ? (
                <Button color="error" onClick={() => { if (window.confirm(`"${version.label}" silinecek. Bu geri alınamaz.`)) remove.mutate(version.id); }}>Sil</Button>
              ) : null}
            </Stack>
          ) : null}
        </Stack>
      )}

      {version ? <VersionEditor key={`${version.id}:${version.updatedAt}`} version={version} onSaved={refresh} /> : null}

      {newOpen ? (
        <NewVersionDialog workId={work.id} basedOn={version ?? null} onClose={() => setNewOpen(false)}
          onCreated={(v) => { setSelected(v.id); refresh(v); setNewOpen(false); }} />
      ) : null}
      {importOpen && version ? (
        <ImportDialog workId={work.id} version={version} onClose={() => setImportOpen(false)} onApplied={() => {
          qc.invalidateQueries({ queryKey: ['music', 'lyric-version', version.id] });
          qc.invalidateQueries({ queryKey: ['music', 'timing'] });
          refresh();
        }} />
      ) : null}
    </Stack>
  );
}

function VersionEditor({ version, onSaved }: { version: LyricVersion; onSaved: (v: LyricVersion) => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [rows, setRows] = useState<Row[]>(() => toRows(version.lines));
  const [pasteOpen, setPasteOpen] = useState(false);
  const original = useMemo(() => JSON.stringify(toRows(version.lines).map(({ key: _k, ...r }) => r)), [version.lines]);
  const dirty = JSON.stringify(rows.map(({ key: _k, ...r }) => r)) !== original;
  const byId = useMemo(() => new Map(version.lines.map((l) => [l.id, l])), [version.lines]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useMutation({
    mutationFn: () => musicService.saveLyricLines(version.id, rows.map<LineInput>((r) => ({
      id: r.id, section: r.section, orig: r.orig.trim() || null, pron: r.pron.trim() || null, tr: r.tr.trim() || null, en: r.en.trim() || null,
    }))),
    onSuccess: (v) => { onSaved(v); enqueueSnackbar('Sözler kaydedildi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const approve = useMutation({
    mutationFn: ({ kind, lang, ok }: { kind: LayerKind; lang?: string; ok: boolean }) => musicService.approveLayerKind(version.id, kind, lang, ok),
    onSuccess: (v) => { onSaved(v); enqueueSnackbar('Onay durumu güncellendi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const approveOne = useMutation({
    mutationFn: ({ id, ok }: { id: string; ok: boolean }) => musicService.approveLayer(id, ok),
    onSuccess: (v) => onSaved(v),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const j = i + d;
    if (j < 0 || j >= rs.length) return rs;
    const next = [...rs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const add = (at: number) => setRows((rs) => [...rs.slice(0, at), { key: newKey(), section: rs[at - 1]?.section ?? 'verse', orig: '', pron: '', tr: '', en: '' }, ...rs.slice(at)]);
  const paste = (field: Field, text: string) => {
    const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
    setRows((rs) => {
      const next = [...rs];
      lines.forEach((t, i) => {
        if (i < next.length) next[i] = { ...next[i], [field]: t };
        else next.push({ key: newKey(), section: 'verse', orig: '', pron: '', tr: '', en: '', [field]: t });
      });
      return next;
    });
  };

  const summary = (k: string) => version.layers.find((l) => layerKey(l.kind, l.lang) === k);
  const kindOf = (f: Field): { kind: LayerKind; lang?: string } => (f === 'tr' || f === 'en' ? { kind: 'trans', lang: f } : { kind: f });
  const mismatches = rows.filter((r) => r.orig.trim() && r.pron.trim() && words(r.orig) !== words(r.pron)).length;

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={600}>{version.label}{version.workDefault ? ' (esas sürüm)' : ''}</Typography>
        <Typography variant="body2" color="text.secondary">
          Son değişiklik {fmtDateTime(version.updatedAt)}
          {version.usedByRecordings.length
            ? `. ${version.usedByRecordings.length} kayıt bu sürümü kullanıyor; metin değişirse o kayıtların zamanlaması yeniden önizleme ister.`
            : ''}
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.5, mt: 2 }}>
          {FIELDS.map((f) => {
            const s = summary(f);
            const { kind, lang } = kindOf(f);
            const all = !!s && s.filled > 0 && s.approved === s.filled;
            return (
              <Box key={f} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, px: 1.5, py: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                  <Typography variant="body2" color="text.secondary">{LAYER_LABEL[f]}</Typography>
                  <Typography variant="body2" fontWeight={600} color={all ? 'success.main' : 'text.primary'}>
                    {s?.filled ? `${s.approved}/${s.filled} onaylı` : 'Boş'}
                  </Typography>
                </Stack>
                <LinearProgress variant="determinate" color={all ? 'success' : 'primary'}
                  value={s?.filled ? (s.approved / s.filled) * 100 : 0} sx={{ mt: 1, height: 4, borderRadius: 2 }} />
                {canEdit && s?.filled ? (
                  <Button size="small" sx={{ px: 0, minWidth: 0, mt: 0.5 }} disabled={approve.isPending || dirty}
                    onClick={() => approve.mutate({ kind, lang, ok: !all })}>
                    {all ? 'Onayı Geri Al' : 'Tümünü Onayla'}
                  </Button>
                ) : null}
              </Box>
            );
          })}
        </Box>
        {dirty ? <Typography variant="caption" color="text.secondary">Onaylamadan önce değişiklikleri kaydedin.</Typography> : null}
      </Paper>

      {version.warnings.map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
      {mismatches ? (
        <Alert severity="warning">
          {mismatches} satırda Türkçe okunuşun kelime sayısı Kiril metinle tutmuyor. Kelime kelime zamanlama ve yayın için eşit olmalı.
        </Alert>
      ) : null}

      <Paper variant="outlined">
        <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: '110px repeat(4, 1fr) 96px', gap: 1, px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="caption" color="text.secondary">Bölüm</Typography>
          {FIELDS.map((f) => <Typography key={f} variant="caption" color="text.secondary">{LAYER_LABEL[f]}</Typography>)}
          <span />
        </Box>
        {rows.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 2 }}>Satır yok. Satır ekleyin, toplu yapıştırın ya da dosyadan aktarın.</Typography>
        ) : null}
        {rows.map((r, i) => {
          const server = r.id ? byId.get(r.id) : undefined;
          const bad = r.orig.trim() && r.pron.trim() && words(r.orig) !== words(r.pron);
          return (
            <Box key={r.key} sx={{
              display: 'grid', gridTemplateColumns: { xs: '1fr', md: '110px repeat(4, 1fr) 96px' }, gap: 1, px: 2, py: 1,
              borderBottom: 1, borderColor: 'divider', alignItems: 'start',
            }}>
              <TextField select size="small" value={r.section} disabled={!canEdit} onChange={(e) => set(i, { section: e.target.value })}>
                {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              {FIELDS.map((f) => {
                const layer = server?.[f];
                const unchanged = layer && layer.text === r[f];
                const approved = unchanged && layer.status === 'approved';
                return (
                  <TextField key={f} size="small" multiline minRows={1} value={r[f]} disabled={!canEdit}
                    placeholder={LAYER_LABEL[f]} onChange={(e) => set(i, { [f]: e.target.value })}
                    error={f === 'pron' && !!bad}
                    helperText={f === 'pron' && bad ? `${words(r.pron)} kelime, Kiril ${words(r.orig)}` : undefined}
                    inputProps={{ style: f === 'orig' ? { fontSize: 15 } : undefined }}
                    InputProps={{
                      endAdornment: unchanged && canEdit ? (
                        <Tooltip title={approved ? 'Onaylı; geri almak için tıklayın' : 'Bu satırı onayla'}>
                          <IconButton size="small" onClick={() => approveOne.mutate({ id: layer.id, ok: !approved })} disabled={dirty}>
                            {approved ? <CheckIcon fontSize="small" color="success" /> : <PendingIcon fontSize="small" color="disabled" />}
                          </IconButton>
                        </Tooltip>
                      ) : undefined,
                    }} />
                );
              })}
              {canEdit ? (
                <Stack direction="row" spacing={0}>
                  <IconButton size="small" aria-label="Yukarı" onClick={() => move(i, -1)} disabled={i === 0}><UpIcon fontSize="small" /></IconButton>
                  <IconButton size="small" aria-label="Aşağı" onClick={() => move(i, 1)} disabled={i === rows.length - 1}><DownIcon fontSize="small" /></IconButton>
                  <IconButton size="small" aria-label="Satırı sil" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}><DeleteIcon fontSize="small" /></IconButton>
                </Stack>
              ) : null}
            </Box>
          );
        })}
      </Paper>

      {canEdit ? (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center"
          sx={dirty ? { position: 'sticky', bottom: 0, zIndex: 2, bgcolor: 'background.default', py: 1.5, borderTop: 1, borderColor: 'divider' } : undefined}>
          <Button startIcon={<AddIcon />} onClick={() => add(rows.length)}>Satır Ekle</Button>
          <Button onClick={() => setPasteOpen(true)}>Toplu Yapıştır</Button>
          <Box sx={{ flex: 1 }} />
          {dirty ? <Typography variant="body2" color="text.secondary">Kaydedilmemiş değişiklik var</Typography> : null}
          {dirty ? <Button onClick={() => setRows(toRows(version.lines))}>Değişiklikleri Geri Al</Button> : null}
          <Button variant="contained" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Kaydet</Button>
        </Stack>
      ) : null}

      <RecordingsUsing version={version} />
      {pasteOpen ? <PasteDialog onClose={() => setPasteOpen(false)} onPaste={(f, t) => { paste(f, t); setPasteOpen(false); }} /> : null}
    </Stack>
  );
}

function RecordingsUsing({ version }: { version: LyricVersion }) {
  const { data: recordings = [] } = useQuery({
    queryKey: ['music', 'recordings', version.workId], queryFn: () => musicService.recordings(version.workId),
  });
  const using = recordings.filter((r) => r.lyricVersionId === version.id);
  if (!using.length) {
    return <Typography variant="body2" color="text.secondary">Zamanlama için bir kayıtta bu sürümü seçin (Kayıtlar sekmesi, Düzenle).</Typography>;
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography fontWeight={600} gutterBottom>Zamanlama</Typography>
      <Stack spacing={1}>
        {using.map((r) => (
          <Stack key={r.id} direction="row" spacing={1.5} alignItems="center">
            <Typography sx={{ flex: 1 }}>{recordingLabel(r)}</Typography>
            <Button size="small" variant="outlined" component={RouterLink} to={`/music/recordings/${r.id}/timing`}
              disabled={r.originalStatus !== 'ready'}>
              Zamanlamayı Aç
            </Button>
            {r.originalStatus !== 'ready' ? <Chip size="small" label="Ses Hazır Değil" variant="outlined" /> : null}
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}

function PasteDialog({ onClose, onPaste }: { onClose: () => void; onPaste: (f: Field, text: string) => void }) {
  const [field, setField] = useState<Field>('orig');
  const [text, setText] = useState('');
  const count = text.split('\n').filter((l) => l.trim()).length;
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Toplu Yapıştır</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Hangi katman" value={field} onChange={(e) => setField(e.target.value as Field)}>
            {FIELDS.map((f) => <MenuItem key={f} value={f}>{LAYER_LABEL[f]}</MenuItem>)}
          </TextField>
          <TextField multiline minRows={10} label="Her satıra bir dize" value={text} onChange={(e) => setText(e.target.value)}
            helperText="Boş satırlar atlanır. Dizeler sırayla mevcut satırlara yazılır; fazlası yeni satır olur." />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!count} onClick={() => onPaste(field, text)}>{count} Satırı Yerleştir</Button>
      </DialogActions>
    </Dialog>
  );
}

function NewVersionDialog({ workId, basedOn, onClose, onCreated }: {
  workId: string; basedOn: LyricVersion | null; onClose: () => void; onCreated: (v: LyricVersion) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [label, setLabel] = useState(basedOn ? '' : 'Ana sürüm');
  const [copy, setCopy] = useState(!!basedOn);
  const create = useMutation({
    mutationFn: () => musicService.createLyricVersion(workId, { label: label.trim(), basedOnId: copy && basedOn ? basedOn.id : null }),
    onSuccess: onCreated,
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Yeni Söz Sürümü</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField autoFocus label="Sürüm adı" value={label} onChange={(e) => setLabel(e.target.value)}
            helperText="Örnek: Ana sürüm, Kabardey derlemesi, 1974 kaydı" />
          {basedOn ? (
            <TextField select label="Başlangıç" value={copy ? 'copy' : 'empty'} onChange={(e) => setCopy(e.target.value === 'copy')}>
              <MenuItem value="copy">"{basedOn.label}" sürümünden kopyala</MenuItem>
              <MenuItem value="empty">Boş başla</MenuItem>
            </TextField>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!label.trim() || create.isPending} onClick={() => create.mutate()}>Oluştur</Button>
      </DialogActions>
    </Dialog>
  );
}
