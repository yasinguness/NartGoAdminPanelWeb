import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Menu, MenuItem,
  Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, alpha,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import UpIcon from '@mui/icons-material/KeyboardArrowUp';
import DownIcon from '@mui/icons-material/KeyboardArrowDown';
import CheckIcon from '@mui/icons-material/CheckCircle';
import PendingIcon from '@mui/icons-material/RadioButtonUnchecked';
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import MergeIcon from '@mui/icons-material/CallMerge';
import PlayIcon from '@mui/icons-material/PlayArrow';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import UploadIcon from '@mui/icons-material/UploadFile';
import ViewAgendaIcon from '@mui/icons-material/ViewAgendaOutlined';
import TableRowsIcon from '@mui/icons-material/TableRowsOutlined';
import { ConfirmDialog } from '../../../components/Actions';
import {
  LAYER_LABEL, layerKey, musicError, musicService, SECTION_LABEL,
  type LayerKind, type LineInput, type LyricLine, type LyricVersion, type Work,
} from '../../../services/musicService';
import { fmtDateTime, recordingLabel, useMusicCaps } from '../musicUi';
import { downloadTextFile, exportLyricsCsv } from '../timing/subtitleExport';
import ImportDialog from './ImportDialog';

/**
 * Sözler Stüdyosu: ses referans oynatıcısı, çok katmanlı paralel düzenleme (Kiril, Türkçe okunuş, TR/EN çeviri),
 * satır bölme/birleştirme/çoğaltma, LRC/TTML/CSV içe ve dışa aktarma, katman onayı.
 */
const FIELDS = ['orig', 'pron', 'tr', 'en'] as const;
type Field = (typeof FIELDS)[number];

interface Row { key: string; id?: string; section: string; orig: string; pron: string; tr: string; en: string }

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const splitMid = (t: string): [string, string] => {
  const parts = t.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return [t.trim(), ''];
  const mid = Math.ceil(parts.length / 2);
  return [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')];
};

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
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ['music', 'lyric-versions', work.id],
    queryFn: () => musicService.lyricVersions(work.id),
  });
  const currentId = selected ?? versions.find((v) => v.workDefault)?.id ?? versions[0]?.id ?? null;
  const { data: version } = useQuery({
    queryKey: ['music', 'lyric-version', currentId],
    queryFn: () => musicService.lyricVersion(currentId!),
    enabled: !!currentId,
  });

  const refresh = (v?: LyricVersion) => {
    if (v) qc.setQueryData(['music', 'lyric-version', v.id], v);
    qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', work.id] });
    qc.invalidateQueries({ queryKey: ['music', 'work', work.id] });
  };
  const fail = (e: unknown) => enqueueSnackbar(musicError(e), { variant: 'error' });

  const makeDefault = useMutation({
    mutationFn: (id: string) => musicService.makeDefaultLyricVersion(id),
    onSuccess: (v) => { refresh(v); enqueueSnackbar('Esas sürüm değişti', { variant: 'success' }); },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => musicService.deleteLyricVersion(id),
    onSuccess: () => {
      setSelected(null);
      setDeleteOpen(false);
      refresh();
      enqueueSnackbar('Sürüm silindi', { variant: 'success' });
    },
    onError: fail,
  });
  const rename = useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) => musicService.renameLyricVersion(id, label),
    onSuccess: (v) => { refresh(v); setRenameOpen(false); enqueueSnackbar('Sürüm adı güncellendi', { variant: 'success' }); },
    onError: fail,
  });

  if (isLoading) return <LinearProgress />;

  return (
    <Stack spacing={2.5}>
      <AudioReferenceBar workId={work.id} />

      {versions.length === 0 ? (
        <Alert severity="info" action={canEdit ? <Button color="inherit" onClick={() => setNewOpen(true)}>Söz Ekle</Button> : undefined}>
          Bu şarkının sözü henüz girilmedi. İlk söz sürümünü oluşturarak başlayın.
        </Alert>
      ) : (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.5} alignItems={{ lg: 'center' }} justifyContent="space-between">
            <TextField
              select
              size="small"
              label="Söz sürümü"
              value={currentId ?? ''}
              onChange={(e) => setSelected(e.target.value)}
              sx={{ minWidth: { xs: '100%', sm: 300 } }}
            >
              {versions.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  {v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır{v.recordings ? ` · ${v.recordings} kayıt` : ''}
                </MenuItem>
              ))}
            </TextField>

            {canEdit ? (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setNewOpen(true)}>Yeni Sürüm</Button>
                {version ? <Button size="small" variant="outlined" startIcon={<UploadIcon />} onClick={() => setImportOpen(true)}>LRC / TTML / CSV Aktar</Button> : null}
                {version && !version.workDefault ? <Button size="small" onClick={() => makeDefault.mutate(version.id)}>Esas Yap</Button> : null}
                {version ? <Button size="small" onClick={() => setRenameOpen(true)}>Adını Değiştir</Button> : null}
                {version && !version.workDefault && version.usedByRecordings.length === 0 ? (
                  <Button size="small" color="error" onClick={() => setDeleteOpen(true)}>Sürümü Sil</Button>
                ) : null}
              </Stack>
            ) : null}
          </Stack>
        </Paper>
      )}

      {version ? <VersionEditor key={`${version.id}:${version.updatedAt}`} work={work} version={version} onSaved={refresh} /> : null}

      {newOpen ? (
        <NewVersionDialog
          workId={work.id}
          basedOn={version ?? null}
          onClose={() => setNewOpen(false)}
          onCreated={(v) => { setSelected(v.id); refresh(v); setNewOpen(false); }}
        />
      ) : null}

      {renameOpen && version ? (
        <RenameVersionDialog
          initialLabel={version.label}
          busy={rename.isPending}
          onClose={() => setRenameOpen(false)}
          onConfirm={(label) => rename.mutate({ id: version.id, label })}
        />
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => version && remove.mutate(version.id)}
        title="Söz Sürümünü Sil"
        message={`"${version?.label ?? ''}" sürümü kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
        confirmText="Sil"
        severity="error"
        loading={remove.isPending}
      />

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

/** Söz yazarken ve okunuş kontrol ederken kaydı dinlemek için referans ses çubuğu. */
function AudioReferenceBar({ workId }: { workId: string }) {
  const { enqueueSnackbar } = useSnackbar();
  const { data: recordings = [] } = useQuery({
    queryKey: ['music', 'recordings', workId],
    queryFn: () => musicService.recordings(workId),
  });
  const readyRecs = recordings.filter((r) => r.originalStatus === 'ready');
  const [recId, setRecId] = useState<string>('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const activeId = recId || readyRecs[0]?.id || '';

  if (readyRecs.length === 0) return null;

  const loadAudio = async () => {
    if (!activeId) return;
    try {
      setAudioUrl(await musicService.recordingAudioUrl(activeId));
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'action.hover' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        <Typography variant="body2" fontWeight={600} sx={{ flexShrink: 0 }}>Referans Ses:</Typography>
        <TextField
          select
          size="small"
          value={activeId}
          onChange={(e) => { setRecId(e.target.value); setAudioUrl(null); }}
          sx={{ minWidth: 240, bgcolor: 'background.paper' }}
        >
          {readyRecs.map((r) => <MenuItem key={r.id} value={r.id}>{recordingLabel(r)}</MenuItem>)}
        </TextField>
        {!audioUrl ? (
          <Button size="small" variant="outlined" startIcon={<PlayIcon />} onClick={loadAudio} sx={{ bgcolor: 'background.paper' }}>
            Dinleyerek Kontrol Et
          </Button>
        ) : (
          <Box component="audio" src={audioUrl} controls autoPlay sx={{ flex: 1, height: 36 }} />
        )}
      </Stack>
    </Paper>
  );
}

function VersionEditor({ work, version, onSaved }: { work: Work; version: LyricVersion; onSaved: (v: LyricVersion) => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const [rows, setRows] = useState<Row[]>(() => toRows(version.lines));
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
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
  const add = (at: number, section?: string) => setRows((rs) => [
    ...rs.slice(0, at),
    { key: newKey(), section: section ?? rs[at - 1]?.section ?? 'verse', orig: '', pron: '', tr: '', en: '' },
    ...rs.slice(at),
  ]);
  const duplicateRow = (i: number) => setRows((rs) => {
    const src = rs[i];
    const copy: Row = { key: newKey(), section: src.section, orig: src.orig, pron: src.pron, tr: src.tr, en: src.en };
    return [...rs.slice(0, i + 1), copy, ...rs.slice(i + 1)];
  });
  const splitRow = (i: number) => setRows((rs) => {
    const src = rs[i];
    const [o1, o2] = splitMid(src.orig);
    const [p1, p2] = splitMid(src.pron);
    const first: Row = { ...src, orig: o1, pron: p1 };
    const second: Row = { key: newKey(), section: src.section, orig: o2, pron: p2, tr: '', en: '' };
    return [...rs.slice(0, i), first, second, ...rs.slice(i + 1)];
  });
  const mergeWithNext = (i: number) => setRows((rs) => {
    if (i >= rs.length - 1) return rs;
    const a = rs[i];
    const b = rs[i + 1];
    const join = (x: string, y: string) => [x.trim(), y.trim()].filter(Boolean).join(' ');
    const merged: Row = {
      ...a,
      orig: join(a.orig, b.orig),
      pron: join(a.pron, b.pron),
      tr: join(a.tr, b.tr),
      en: join(a.en, b.en),
    };
    return [...rs.slice(0, i), merged, ...rs.slice(i + 2)];
  });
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
  const baseSlug = work.slug || work.titleCyrl;

  return (
    <Stack spacing={2}>
      {/* Katman Onay Özeti */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1}>
          <Box>
            <Typography fontWeight={700}>{version.label}{version.workDefault ? ' (esas sürüm)' : ''}</Typography>
            <Typography variant="body2" color="text.secondary">
              Son değişiklik {fmtDateTime(version.updatedAt)}
              {version.usedByRecordings.length
                ? ` · ${version.usedByRecordings.length} kayıt bu sürümü kullanıyor; metin değişirse zamanlama yeniden önizleme ister.`
                : ''}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <ToggleButtonGroup size="small" exclusive value={viewMode} onChange={(_, v) => v && setViewMode(v)}>
              <ToggleButton value="cards" aria-label="Stüdyo kartları"><ViewAgendaIcon fontSize="small" sx={{ mr: 0.5 }} />Stüdyo</ToggleButton>
              <ToggleButton value="table" aria-label="Tablo görünümü"><TableRowsIcon fontSize="small" sx={{ mr: 0.5 }} />Tablo</ToggleButton>
            </ToggleButtonGroup>
            <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={(e) => setExportAnchor(e.currentTarget)}>
              Dışa Aktar
            </Button>
            <Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseSlug}.csv`, exportLyricsCsv(version), 'text/csv;charset=utf-8'); }}>
                CSV (Tüm katmanlar)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseSlug}-kiril.txt`, rows.map((r) => r.orig).filter(Boolean).join('\n')); }}>
                Düz Metin (Kiril)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseSlug}-okunus.txt`, rows.map((r) => r.pron).filter(Boolean).join('\n')); }}>
                Düz Metin (Türkçe Okunuş)
              </MenuItem>
            </Menu>
          </Stack>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.5, mt: 2 }}>
          {FIELDS.map((f) => {
            const s = summary(f);
            const { kind, lang } = kindOf(f);
            const all = !!s && s.filled > 0 && s.approved === s.filled;
            return (
              <Box key={f} sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, px: 1.5, py: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                  <Typography variant="body2" color="text.secondary">{LAYER_LABEL[f]}</Typography>
                  <Typography variant="body2" fontWeight={700} color={all ? 'success.main' : 'text.primary'}>
                    {s?.filled ? `${s.approved}/${s.filled} onaylı` : 'Boş'}
                  </Typography>
                </Stack>
                <LinearProgress variant="determinate" color={all ? 'success' : 'primary'}
                  value={s?.filled ? (s.approved / s.filled) * 100 : 0} sx={{ mt: 1, height: 5, borderRadius: 2 }} />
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
        {dirty ? <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>Onaylamadan önce değişiklikleri kaydedin.</Typography> : null}
      </Paper>

      {version.warnings.map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
      {mismatches ? (
        <Alert severity="warning">
          {mismatches} satırda Türkçe okunuşun kelime sayısı Kiril metinle tutmuyor. Kelime bazlı karaoke zamanlama ve yayın için eşit olmalı.
        </Alert>
      ) : null}

      {/* Satırlar */}
      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Henüz satır yok. Tek tek satır ekleyin, dizeleri toplu yapıştırın ya da LRC/TTML/CSV dosyasından aktarın.
          </Typography>
          {canEdit ? (
            <Stack direction="row" spacing={1} justifyContent="center">
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => add(0)}>İlk Satırı Ekle</Button>
              <Button variant="outlined" onClick={() => setPasteOpen(true)}>Toplu Yapıştır</Button>
            </Stack>
          ) : null}
        </Paper>
      ) : viewMode === 'cards' ? (
        <Stack spacing={1.5}>
          {rows.map((r, i) => {
            const server = r.id ? byId.get(r.id) : undefined;
            const origCount = words(r.orig);
            const pronCount = words(r.pron);
            const bad = r.orig.trim() && r.pron.trim() && origCount !== pronCount;
            const match = r.orig.trim() && r.pron.trim() && origCount === pronCount;

            return (
              <Paper key={r.key} variant="outlined" sx={(t) => ({
                p: 2,
                borderLeft: 3,
                borderLeftColor: bad ? 'error.main' : r.section === 'chorus' ? 'primary.main' : 'divider',
                bgcolor: r.section === 'chorus' ? alpha(t.palette.primary.main, 0.02) : 'background.paper',
              })}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
                  <Chip size="small" label={`#${i + 1}`} sx={{ fontWeight: 700 }} />
                  <TextField select size="small" value={r.section} disabled={!canEdit}
                    onChange={(e) => set(i, { section: e.target.value })} sx={{ minWidth: 130 }}>
                    {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                  </TextField>
                  {r.orig.trim() ? (
                    <Chip
                      size="small"
                      variant="outlined"
                      color={bad ? 'error' : match ? 'success' : 'default'}
                      label={bad ? `Kelime: Kiril ${origCount} ≠ Okunuş ${pronCount}` : `${origCount} kelime`}
                    />
                  ) : null}
                  <Box sx={{ flex: 1 }} />
                  {canEdit ? (
                    <Stack direction="row" spacing={0.25}>
                      <Tooltip title="Satırı ikiye böl"><IconButton size="small" disabled={origCount < 2} onClick={() => splitRow(i)}><CallSplitIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Sonraki satırla birleştir"><IconButton size="small" disabled={i >= rows.length - 1} onClick={() => mergeWithNext(i)}><MergeIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Satırı çoğalt (nakarat vb.)"><IconButton size="small" onClick={() => duplicateRow(i)}><ContentCopyIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Yukarı taşı"><IconButton size="small" onClick={() => move(i, -1)} disabled={i === 0}><UpIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Aşağı taşı"><IconButton size="small" onClick={() => move(i, 1)} disabled={i === rows.length - 1}><DownIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Satırı sil"><IconButton size="small" color="error" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                    </Stack>
                  ) : null}
                </Stack>

                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
                  {FIELDS.map((f) => {
                    const layer = server?.[f];
                    const unchanged = layer && layer.text === r[f];
                    const approved = unchanged && layer.status === 'approved';
                    return (
                      <TextField
                        key={f}
                        size="small"
                        fullWidth
                        multiline
                        minRows={1}
                        label={LAYER_LABEL[f]}
                        value={r[f]}
                        disabled={!canEdit}
                        onChange={(e) => set(i, { [f]: e.target.value })}
                        error={f === 'pron' && !!bad}
                        helperText={f === 'pron' && bad ? `${pronCount} kelime, Kiril ${origCount}` : undefined}
                        inputProps={{ style: f === 'orig' ? { fontSize: 16, fontWeight: 500 } : undefined }}
                        InputProps={{
                          endAdornment: unchanged && canEdit ? (
                            <Tooltip title={approved ? 'Onaylı; geri almak için tıklayın' : 'Bu katmanı onayla'}>
                              <IconButton size="small" onClick={() => approveOne.mutate({ id: layer.id, ok: !approved })} disabled={dirty}>
                                {approved ? <CheckIcon fontSize="small" color="success" /> : <PendingIcon fontSize="small" color="disabled" />}
                              </IconButton>
                            </Tooltip>
                          ) : undefined,
                        }}
                      />
                    );
                  })}
                </Box>
              </Paper>
            );
          })}
        </Stack>
      ) : (
        <Paper variant="outlined">
          <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: '110px repeat(4, 1fr) 96px', gap: 1, px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">Bölüm</Typography>
            {FIELDS.map((f) => <Typography key={f} variant="caption" color="text.secondary">{LAYER_LABEL[f]}</Typography>)}
            <span />
          </Box>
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
      )}

      {canEdit ? (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center"
          sx={dirty ? { position: 'sticky', bottom: 0, zIndex: 2, bgcolor: 'background.default', py: 1.5, px: 1, borderTop: 1, borderColor: 'divider' } : undefined}>
          <Button startIcon={<AddIcon />} variant="outlined" onClick={() => add(rows.length)}>Satır Ekle</Button>
          <Button variant="outlined" onClick={() => add(rows.length, 'chorus')}>Nakarat Satırı Ekle</Button>
          <Button onClick={() => setPasteOpen(true)}>Toplu Yapıştır</Button>
          <Box sx={{ flex: 1 }} />
          {dirty ? <Chip size="small" color="warning" variant="outlined" label="Kaydedilmemiş değişiklik" /> : null}
          {dirty ? <Button onClick={() => setRows(toRows(version.lines))}>Geri Al</Button> : null}
          <Button variant="contained" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Sözleri Kaydet</Button>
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
    return (
      <Alert severity="info">
        Zamanlama Stüdyosunu açmak için <b>Kayıtlar & Ses</b> sekmesinden bir kayda bu söz sürümünü bağlayın.
      </Alert>
    );
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography fontWeight={700} gutterBottom>Bu Sözü Kullanan Kayıtlar & Zamanlama</Typography>
      <Stack spacing={1}>
        {using.map((r) => (
          <Stack key={r.id} direction="row" spacing={1.5} alignItems="center">
            <Typography sx={{ flex: 1 }}>{recordingLabel(r)}</Typography>
            <Button size="small" variant="contained" component={RouterLink} to={`/music/recordings/${r.id}/timing`}
              disabled={r.originalStatus !== 'ready'}>
              Zamanlama Stüdyosunu Aç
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

function RenameVersionDialog({ initialLabel, busy, onClose, onConfirm }: {
  initialLabel: string; busy: boolean; onClose: () => void; onConfirm: (label: string) => void;
}) {
  const [label, setLabel] = useState(initialLabel);
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Sürüm Adını Değiştir</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          label="Sürüm adı"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          sx={{ mt: 1 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!label.trim() || busy} onClick={() => onConfirm(label.trim())}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}
