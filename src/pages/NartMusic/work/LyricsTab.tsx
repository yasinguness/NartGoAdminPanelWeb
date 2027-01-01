import { containsLyricJson, JSON_LYRIC_ERROR } from './lyricInput';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Menu, MenuItem,
  Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, alpha,
} from '@mui/material';
import { buildTimes, BLANK_LINE, lrcTime, needsTimingSync, parseTime, readStampedLyrics, splitLayeredLrc, type StampedLine } from './lyricTime';
import DragIcon from '@mui/icons-material/DragIndicator';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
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
  LAYER_LABEL, layerKey, musicError, musicService, SCRIPT_LABEL, SECTION_LABEL,
  type LayerKind, type LineInput, type LyricLine, type LyricVersion, type Recording, type Script, type Timing, type Work,
} from '../../../services/musicService';
import { fmtDateTime, recordingLabel, useMusicCaps } from '../musicUi';
import { downloadTextFile, exportLyricsCsv } from '../timing/subtitleExport';
import ImportDialog from './ImportDialog';
import { linkedMessage, linkRecordingLyrics, linkToBareRecordings, saveLineTimes, withoutLyrics } from './lyricLink';
import { canConvert, checkPaste, EMPTY_PASTE, hasPaste, layeredPaste, PASTE_FIELDS, pasteBaseScript, pasteLines, pasteTiming, pasteToLines, type PasteTexts } from './lyricPaste';
import LyricsPasteFields from './LyricsPasteFields';
import LyricFinder, { useLyricFind } from './LyricFinder';
import { lineRanges, parseLyricAnswer, type LyricAnswer } from './lyricAnswer';
import LyricAuditPanel from './LyricAuditPanel';
import { auditLyrics, fixMixedWords, moveCyrillic, type AuditFinding } from './lyricAudit';
import { convertLine } from './lyricScript';
import { draftable, draftLabel, draftMessage, useLyricDraft } from './useLyricDraft';
import { askConfirm } from '../../../components/Feedback/confirm';

/**
 * Sözler: ses referans oynatıcısı, katmanlı düzenleme (Latin, Kiril, Türkçe okunuş, TR/EN çeviri), satır
 * bölme/birleştirme/çoğaltma, LRC/TTML/CSV içe ve dışa aktarma. Satırda Latin ya da Kiril metinden biri yeter.
 * Sürümün ana yazısı kelime zamanlamasının dayandığı yazıdır (varsayılan Latin). Katman onayı isteğe bağlı bir
 * gözden geçirme işaretidir, yayını durdurmaz (Teslimat 7).
 */
const FIELDS = ['latn', 'orig', 'pron', 'tr', 'en'] as const;
type Field = (typeof FIELDS)[number];
const fieldOf = (s: Script): Field => (s === 'cyrl' ? 'orig' : 'latn');

interface Row { key: string; id?: string; section: string; latn: string; orig: string; pron: string; tr: string; en: string }
const emptyRow = (section = 'verse'): Row => ({ key: newKey(), section, latn: '', orig: '', pron: '', tr: '', en: '' });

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
  latn: l.latn?.text ?? '', orig: l.orig?.text ?? '', pron: l.pron?.text ?? '', tr: l.tr?.text ?? '', en: l.en?.text ?? '',
}));

export default function LyricsTab({ work, onUnsaved }: { work: Work; onUnsaved: (unsaved: boolean) => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canLyrics: canEdit, canDeleteLyrics } = useMusicCaps();
  // Stüdyo, sözü boş olan sürümü `surum` ile açar.
  const [params] = useSearchParams();
  const [selected, setSelected] = useState<string | null>(() => params.get('surum'));
  const [newOpen, setNewOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  useEffect(() => { onUnsaved(editorDirty); }, [editorDirty, onUnsaved]);
  useEffect(() => () => onUnsaved(false), [onUnsaved]);
  // Aktarma penceresinden gelen çok yazılı LRC; boş sözde kutulara, dolu sözde Sözleri Yapıştır penceresine gider.
  const [layeredText, setLayeredText] = useState<string | null>(null);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ['music', 'lyric-versions', work.id],
    queryFn: () => musicService.lyricVersions(work.id),
  });
  const currentId = versions.find((v) => v.id === selected)?.id ?? versions.find((v) => v.workDefault)?.id ?? versions[0]?.id ?? null;
  const { data: version } = useQuery({
    queryKey: ['music', 'lyric-version', currentId],
    queryFn: () => musicService.lyricVersion(currentId!),
    enabled: !!currentId,
  });

  const { data: settings } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });

  const refresh = (v?: LyricVersion) => {
    if (v && !v.lines.length) setEditorDirty(false);
    if (v) qc.setQueryData(['music', 'lyric-version', v.id], v);
    qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', work.id] });
    qc.invalidateQueries({ queryKey: ['music', 'work', work.id] });
  };
  const linked = () => {
    qc.invalidateQueries({ queryKey: ['music', 'recordings', work.id] });
    qc.invalidateQueries({ queryKey: ['music', 'lyric-version'] });
    qc.invalidateQueries({ queryKey: ['music', 'gate'] });
    refresh();
  };
  // Dosyadan aktarma bir sürüm ister; söz hiç yoksa ana sürüm açılır ve sesi bekleyen kayda bağlanır (zaman da yazılabilsin).
  const startImport = useMutation({
    mutationFn: async () => {
      const target = version ?? await musicService.createLyricVersion(work.id, { label: 'Ana sürüm', baseScript: settings?.primaryScript ?? 'latn' });
      if (!target.lines.length) await linkToBareRecordings(work.id, target.id);
      return musicService.lyricVersion(target.id);
    },
    onSuccess: (v) => { setSelected(v.id); linked(); refresh(v); setImportOpen(true); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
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
      setEditorDirty(false);
      setDeleteOpen(false);
      linked();
      ['timing', 'lyric-find', 'works', 'overview'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      enqueueSnackbar(versions.length > 1 ? 'Söz sürümü silindi' : 'Söz silindi', { variant: 'success' });
    },
    onError: (e) => { setDeleteOpen(false); fail(e); },
  });
  const rename = useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) => musicService.renameLyricVersion(id, label),
    onSuccess: (v) => { refresh(v); setRenameOpen(false); enqueueSnackbar('Sürüm adı güncellendi', { variant: 'success' }); },
    onError: fail,
  });

  if (isLoading) return <LinearProgress />;

  const versionSelect = (
    <TextField
      select
      size="small"
      label="Söz sürümü"
      value={currentId ?? ''}
      disabled={editorDirty}
      onChange={(e) => setSelected(e.target.value)}
      sx={{ minWidth: { xs: '100%', sm: 300 } }}
    >
      {versions.map((v) => (
        <MenuItem key={v.id} value={v.id}>
          {v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır · {SCRIPT_LABEL[v.baseScript] ?? v.baseScript}
          {v.recordings ? ` · ${v.recordings} kayıt` : ''}
        </MenuItem>
      ))}
    </TextField>
  );
  const versionTools = canEdit && version ? (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
      <Button size="small" variant="outlined" startIcon={<UploadIcon />} disabled={editorDirty} onClick={() => setImportOpen(true)}>
        LRC / TTML / CSV Aktar
      </Button>
      <Button size="small" variant="outlined" startIcon={<AddIcon />} disabled={editorDirty} onClick={() => setNewOpen(true)}>Yeni Sürüm</Button>
      {!version.workDefault ? <Button size="small" onClick={() => makeDefault.mutate(version.id)}>Esas Yap</Button> : null}
      <Button size="small" onClick={() => setRenameOpen(true)}>Adını Değiştir</Button>
      {canDeleteLyrics ? (
        <Button size="small" color="error" disabled={remove.isPending} onClick={() => setDeleteOpen(true)}>
          {versions.length > 1 ? 'Bu Sürümü Sil' : 'Sözü Sil'}
        </Button>
      ) : null}
    </Stack>
  ) : null;
  const empty = versions.length === 0 || (!!version && version.lines.length === 0);

  return (
    <Stack spacing={2}>
      {versions.length > 1 ? <Box>{versionSelect}</Box> : null}
      {version && !empty ? <BareRecordingsAlert work={work} version={version} disabled={editorDirty} onLinked={linked} /> : null}

      {empty ? (canEdit ? (
        <FirstLyrics key={`${version?.id ?? 'new'}:${layeredText ? 'dosya' : ''}`} layeredText={layeredText} work={work} version={version ?? null} importing={startImport.isPending}
          onDirty={setEditorDirty} onImport={() => startImport.mutate()}
          onSaved={(v) => { setLayeredText(null); setEditorDirty(false); setSelected(v.id); linked(); refresh(v); }} />
      ) : <Alert severity="info">Bu şarkının sözü henüz girilmedi.</Alert>) : null}

      {version && !empty ? (
        <VersionEditor key={`${version.id}:${version.updatedAt}:${version.usedByRecordings.join()}`} work={work} version={version}
          tools={versionTools} layeredText={layeredText} onLayeredUsed={() => setLayeredText(null)} onDirty={setEditorDirty} onSaved={refresh} onLinked={linked} />
      ) : null}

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
        title={versions.length > 1 ? 'Söz Sürümünü Sil' : 'Sözü Sil'}
        message={`${versions.length > 1 ? `"${version?.label ?? ''}" söz sürümü` : 'Söz'}, çevirisi ve zamanlamasıyla kalıcı olarak silinecek. Yayındaysa dinleyiciler de artık göremez; şarkının sesi çalmaya devam eder. Bu işlem geri alınamaz.`}
        confirmText="Sil"
        severity="error"
        loading={remove.isPending}
      />

      {importOpen && version ? (
        <ImportDialog workId={work.id} version={version} onClose={() => setImportOpen(false)} onLayered={setLayeredText} onApplied={() => {
          qc.invalidateQueries({ queryKey: ['music', 'lyric-version', version.id] });
          qc.invalidateQueries({ queryKey: ['music', 'recordings', work.id] });
          qc.invalidateQueries({ queryKey: ['music', 'timing'] });
          refresh();
        }} />
      ) : null}
    </Stack>
  );
}

export function VersionEditor({ work, version, onSaved, studio, initialLineId, onDirty, recordingId, tools, onLinked, layeredText, onLayeredUsed }: {
  work: Work; version: LyricVersion; onSaved: (v: LyricVersion) => void;
  studio?: boolean; recordingId?: string; initialLineId?: string; onDirty?: (dirty: boolean) => void;
  /** Gelişmiş bölümünde gösterilen sürüm işlemleri. */
  tools?: ReactNode; onLinked?: () => void; layeredText?: string | null; onLayeredUsed?: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const { canLyrics: canEdit, canApprove } = useMusicCaps();
  const [rows, setRows] = useState<Row[]>(() => toRows(version.lines));
  const [editing, setEditing] = useState<{ row: Row; field: Field } | null>(null);
  const [removing, setRemoving] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');
  const baseField = fieldOf(version.baseScript);
  const otherField: Field = baseField === 'latn' ? 'orig' : 'latn';
  // Görünen katmanlar: iki yazı hep açık; okunuş ve çeviriler doluysa ya da editör açarsa.
  const [shown, setShown] = useState<Field[]>(() => FIELDS.filter((f) => f === 'latn' || f === 'orig'
    || version.lines.some((l) => !!(f === 'tr' || f === 'en' ? l[f]?.text : l[f]?.text))));
  const visible = FIELDS.filter((f) => shown.includes(f)).sort((a, b) => (a === baseField ? -1 : b === baseField ? 1 : 0));
  const [studioImport, setStudioImport] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteSeed, setPasteSeed] = useState<string | null>(null);
  const openLayered = (content: string) => { setPasteSeed(content); setPasteOpen(true); };
  useEffect(() => {
    if (!layeredText) return;
    openLayered(layeredText);
    onLayeredUsed?.();
  }, [layeredText, onLayeredUsed]);
  const [advanced, setAdvanced] = useState(false);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const original = useMemo(() => JSON.stringify(toRows(version.lines).map(({ key: _k, ...r }) => r)), [version.lines]);
  const qc = useQueryClient();
  const [audioId, setAudioId] = useState(recordingId ?? version.usedByRecordings[0] ?? '');
  const audio = useRef<HTMLAudioElement>(null);
  const [stream, setStream] = useState(false);
  const [imported, setImported] = useState<Record<string, StampedLine>>({});
  const [stamps, setStamps] = useState<Record<string, string>>({});
  const [snapshot, setSnapshot] = useState<Timing | null>(null);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [activeKey, setActiveKey] = useState(initialLineId ?? rows[0]?.key);
  const [rowMenu, setRowMenu] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  const { data: serverTime } = useQuery({ queryKey: ['music', 'timing', audioId], enabled: !!audioId,
    queryFn: () => musicService.timing(audioId), refetchOnWindowFocus: false });
  const timing = snapshot ?? serverTime;
  const url = useQuery({ queryKey: ['music', 'audio-url', audioId], enabled: !!audioId && stream,
    queryFn: () => musicService.recordingAudioUrl(audioId), staleTime: 600000, refetchOnWindowFocus: false });
  const pendingPlay = useRef<number | null>(null);
  const playFrom = (ms: number) => {
    pendingPlay.current = ms;
    if (!audio.current || !audio.current.readyState) { setStream(true); return; }
    pendingPlay.current = null;
    audio.current.currentTime = ms / 1000;
    audio.current.play().catch(e => enqueueSnackbar(musicError(e), { variant: 'error' }));
  };
  const stampValue = (row: Row) => {
    if (row.key in stamps) return stamps[row.key];
    const time = timing?.lines.find(l => l.lineId === row.id)?.startMs;
    return time == null ? '' : lrcTime(time);
  };
  const stamp = (key: string, value: string) => {
    if (!timing) return;
    setSnapshot(timing);
    setStamps(prev => ({ ...prev, [key]: value }));
  };
  const lyricsDirty = JSON.stringify(rows.map(({ key: _k, ...r }) => r)) !== original;
  const dirty = lyricsDirty || Object.keys(stamps).length > 0;
  const byId = useMemo(() => new Map(version.lines.map((l) => [l.id, l])), [version.lines]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useMutation({
    mutationFn: async () => {
      const lines = saveRows.map<LineInput>(r => ({
        id: r.id, section: r.section, latn: r.latn.trim() || null, orig: r.orig.trim() || null,
        pron: r.pron.trim() || null, tr: r.tr.trim() || null, en: r.en.trim() || null,
      }));
      const target = timing && nextBase ? { ...timing, baseScript: nextBase } : timing;
      const times = target && needsTimingSync(target, saveRows, stamps) ? {
        recordingId: target.recordingId, lockVersion: target.lockVersion, rows: buildTimes(target, saveRows, stamps, imported),
      } : undefined;
      return musicService.saveStudio(version.id, version.updatedAt, lyricsDirty ? lines : null, times, nextBase);
    },
    onSuccess: async (v) => {
      await Promise.all(version.usedByRecordings.map(id =>
        qc.invalidateQueries({ queryKey: ['music', 'timing', id], refetchType: studio ? 'none' : 'active' })));
      void qc.invalidateQueries({ queryKey: ['music', 'gate'] });
      qc.invalidateQueries({ queryKey: ['music', 'recordings', work.id] });
      setSnapshot(null); setStamps({}); setImported({}); onSaved(v);
      enqueueSnackbar('Değişiklikler kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(e instanceof Error && !('response' in e) ? e.message : musicError(e), { variant: 'error' }),
  });
  const approve = useMutation({
    mutationFn: ({ kind, lang, ok }: { kind: LayerKind; lang?: string; ok: boolean }) => musicService.approveLayerKind(version.id, kind, lang, ok),
    onSuccess: (v) => { onSaved(v); enqueueSnackbar('Onay durumu güncellendi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const setBase = useMutation({
    mutationFn: (s: Script) => musicService.setLyricBaseScript(version.id, s),
    onSuccess: (v) => { onSaved(v); enqueueSnackbar('Ana yazı değişti', { variant: 'success' }); },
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
  const add = (at: number, section?: string) => {
    const row = emptyRow(section ?? rows[at - 1]?.section ?? 'verse');
    setRows((rs) => [...rs.slice(0, at), row, ...rs.slice(at)]);
    requestAnimationFrame(() => inputs.current.get(row.key + ':' + visible[0])?.focus());
  };
  const duplicateRow = (i: number) => setRows((rs) => {
    const src = rs[i];
    const copy: Row = { ...src, key: newKey(), id: undefined };
    return [...rs.slice(0, i + 1), copy, ...rs.slice(i + 1)];
  });
  const splitRow = (i: number) => setRows((rs) => {
    const src = rs[i];
    const [l1, l2] = splitMid(src.latn);
    const [o1, o2] = splitMid(src.orig);
    const [p1, p2] = splitMid(src.pron);
    const first: Row = { ...src, latn: l1, orig: o1, pron: p1 };
    const second: Row = { ...emptyRow(src.section), latn: l2, orig: o2, pron: p2 };
    return [...rs.slice(0, i), first, second, ...rs.slice(i + 1)];
  });
  const mergeWithNext = (i: number) => setRows((rs) => {
    if (i >= rs.length - 1) return rs;
    const a = rs[i];
    const b = rs[i + 1];
    const join = (x: string, y: string) => [x.trim(), y.trim()].filter(Boolean).join(' ');
    const merged: Row = {
      ...a,
      latn: join(a.latn, b.latn),
      orig: join(a.orig, b.orig),
      pron: join(a.pron, b.pron),
      tr: join(a.tr, b.tr),
      en: join(a.en, b.en),
    };
    return [...rs.slice(0, i), merged, ...rs.slice(i + 2)];
  });
  const inputs = useRef(new Map<string, HTMLInputElement | HTMLTextAreaElement>());
  const initialFocus = useRef(initialLineId);
  useEffect(() => {
    if (initialFocus.current) {
      inputs.current.get(initialFocus.current + ':' + baseField)?.focus();
      initialFocus.current = undefined;
    }
  }, [baseField]);
  useEffect(() => { onDirty?.(dirty); }, [dirty, onDirty]);

  const markAndAdvance = (index: number, field: Field = visible[0]) => {
    if (!audio.current || !canEdit || !timing || !rows[index]) return;
    stamp(rows[index].key, lrcTime(Math.round(audio.current.currentTime * 1000)));
    const next = rows[index + 1];
    if (next) { setActiveKey(next.key); inputs.current.get(next.key + ':' + field)?.focus(); }
  };

  const entryProps = (i: number, field: Field) => ({
    onFocus: () => setActiveKey(rows[i].key),
    onPaste: (e: React.ClipboardEvent) => {
      const text = e.clipboardData.getData('text/plain');
      if (canEdit && containsLyricJson(text)) {
        e.preventDefault();
        enqueueSnackbar(JSON_LYRIC_ERROR, { variant: 'error' });
        return;
      }
      if (!canEdit || !/^\s*\[\d+:/.test(text) && !text.includes('\n')) return;
      e.preventDefault();
      paste(field, text, i);
    },
    inputRef: (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      const key = rows[i].key + ':' + field;
      if (el) inputs.current.set(key, el);
      else inputs.current.delete(key);
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing && audio.current && !audio.current.paused && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat && !event.nativeEvent.isComposing) markAndAdvance(i, field);
        return;
      }
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || !canEdit
          || !(event.target instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      if (event.repeat) return;
      let next = rows[i + 1];
      if (!next) {
        if (!rows[i].latn.trim() && !rows[i].orig.trim()) return;
        next = emptyRow(rows[i].section);
        setRows((current) => [...current, next]);
      }
      requestAnimationFrame(() => inputs.current.get(next.key + ':' + field)?.focus());
    },
  });

  const paste = (field: Field, text: string, from = 0) => {
    const layered = splitLayeredLrc(text);
    if (!layered) return pasteAll({ ...EMPTY_PASTE, [field]: text }, from);
    const { skipped, ...layers } = layered;
    if (skipped) enqueueSnackbar(`${skipped} satır hiçbir yazıya uymadığı için alınmadı`, { variant: 'warning' });
    setShown((cur) => FIELDS.filter((f) => cur.includes(f) || (f !== 'pron' && layers[f])));
    return pasteAll({ ...EMPTY_PASTE, ...layers }, from);
  };
  const pasteAll = (texts: PasteTexts, from = 0) => {
    try {
      const next = [...rows];
      const times = { ...stamps };
      const lrc = { ...imported };
      let hasTimes = false;
      let any = false;
      for (const field of PASTE_FIELDS) {
        const timed = readStampedLyrics(texts[field]);
        const parts = timed?.map(l => l.text) ?? pasteLines(texts[field]).lines;
        if (!parts.length) continue;
        any = true;
        if (timed && !timing) throw new Error('LRC zamanlarını eklemek için önce bu söz sürümünü bir kayda bağlayın.');
        if (timed) hasTimes = true;
        parts.forEach((value, i) => {
          const index = from + i;
          const row = next[index] ?? emptyRow();
          next[index] = value === BLANK_LINE ? row : { ...row, [field]: value };
          // İkinci alfabenin metni mevcut kayıt zamanını değiştirmez.
          if (timed && (field === baseField || !(row.key in times ? times[row.key] : stampValue(row)))) {
            times[row.key] = lrcTime(timed[i].ms);
            lrc[row.key] = timed[i];
          }
        });
      }
      if (!any) return false;
      setRows(next);
      if (hasTimes && timing) { setStamps(times); setImported(lrc); setSnapshot(timing); }
      return true;
    } catch (error) {
      enqueueSnackbar(error instanceof Error ? error.message : musicError(error), { variant: 'error' });
      return false;
    }
  };

  const summary = (k: string) => version.layers.find((l) => layerKey(l.kind, l.lang) === k);
  const kindOf = (f: Field): { kind: LayerKind; lang?: string } => (f === 'tr' || f === 'en' ? { kind: 'trans', lang: f } : { kind: f });
  // Ana yazıyla kelime sayısı tutmayan öbür yazı ya da okunuş: o satırda kelime vurgusu satır vurgusuna düşer.
  const mismatchOf = (r: Row) => ([otherField, 'pron'] as Field[])
    .filter((f) => r[baseField].trim() && r[f].trim() && words(r[f]) !== words(r[baseField]));
  const mismatches = rows.filter((r) => mismatchOf(r).length > 0).length;
  // Enter ile açılan son boş satır henüz bir dize değildir.
  const saveRows = rows.filter((r, i) => i !== rows.length - 1 || r.id || FIELDS.some((f) => r[f].trim()));
  const nextBase: Script | undefined = lyricsDirty && saveRows.length > 0 &&
    saveRows.every(r => !r[baseField].trim() && r[otherField].trim())
    ? (baseField === 'latn' ? 'cyrl' : 'latn') : undefined;
  const jsonRow = saveRows.findIndex((r) => FIELDS.some((f) => containsLyricJson(r[f])));
  const incomplete = saveRows.some((r) => !r.latn.trim() && !r.orig.trim());
  const baseSlug = work.slug || work.title;

  // Denetim yazarken geriden gelir; kelime sayısı farkını aşağıdaki bilgi kutusu zaten söyler.
  const lateRows = useDeferredValue(rows);
  const convertible = canConvert(work.ethnosCode, work.dialectCode, lateRows.map((r) => r.orig).join('\n'));
  const findings = useMemo(
    () => auditLyrics(lateRows, { compareScripts: convertible }).filter((f) => f.kind !== 'words'),
    [lateRows, convertible],
  );
  // Yalnız boş hücreler doldurulur; yazılmış metnin üstüne yazılmaz.
  const pronFillable = convertible && rows.some((r) => r.orig.trim() && !r.pron.trim());
  const draft = useLyricDraft(work.ethnosCode, work.dialectCode);
  const draftWant = {
    latn: rows.some((r) => draftable(r.orig) && !r.latn.trim()), tr: rows.some((r) => draftable(r.orig) && !r.tr.trim()),
  };
  const prepareDraft = async () => {
    const want = draftWant;
    const empty = rows.filter((r) => (want.latn && !r.latn.trim()) || (want.tr && !r.tr.trim()));
    const result = await draft.prepare(empty.map((r) => r.orig), want, convertible, rows.map((r) => r.orig));
    if (!result) return;
    const { drafts } = result;
    if ([...drafts.values()].some((d) => d.latn || d.tr)) {
      setShown((cur) => FIELDS.filter((x) => cur.includes(x) || (x === 'latn' && want.latn) || (x === 'tr' && want.tr)));
      // Bu sırada değişen ya da elle yazılan satıra dokunulmaz.
      setRows((rs) => rs.map((r) => {
        const d = drafts.get(r.orig.trim());
        return d ? { ...r, latn: r.latn.trim() ? r.latn : d.latn, tr: r.tr.trim() ? r.tr : d.tr } : r;
      }));
    }
    const message = draftMessage(result, want);
    enqueueSnackbar(message.text, { variant: message.ok ? 'info' : 'warning', autoHideDuration: 12_000 });
  };
  const fillPron = () => {
    setShown((cur) => FIELDS.filter((x) => cur.includes(x) || x === 'pron'));
    setRows((rs) => rs.map((r) => (r.orig.trim() && !r.pron.trim() ? { ...r, pron: convertLine(r.orig, 'pron') } : r)));
    enqueueSnackbar('Boş satırlar taslak olarak dolduruldu. Okuyup düzelttikten sonra kaydedin.', { variant: 'info' });
  };
  const fixAlphabet = () => setRows((rs) => rs.map((r) => ({
    ...r, orig: fixMixedWords(r.orig, 'cyrl'), latn: fixMixedWords(r.latn, 'latn'), pron: fixMixedWords(r.pron, 'latn'),
  })));
  const goTo = (f: AuditFinding) => {
    const row = rows.find(r => r.key === lateRows[f.row]?.key);
    if (!row) return;
    setShown((cur) => FIELDS.filter((x) => cur.includes(x) || x === f.field));
    setActiveKey(row.key);
    window.setTimeout(() => {
      const el = inputs.current.get(`${row.key}:${f.field}`);
      el?.scrollIntoView({ block: 'center' });
      el?.focus({ preventScroll: true });
    }, 0);
  };

  const movable = rows.filter(r => moveCyrillic(r) !== r).length;
  const removeRows = () => {
    const kept = rows.filter(r => !removing.includes(r.key));
    setRows(kept);
    setImported(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !removing.includes(key))));
    setStamps(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !removing.includes(key))));
    setSelectedRows([]);
    if (!kept.some(r => r.key === activeKey)) setActiveKey(kept[0]?.key);
    setEditing(null);
    setRemoving([]);
  };
  const editingIndex = rows.findIndex(r => r.key === editing?.row.key);
  const editingJson = editing && FIELDS.some(f => containsLyricJson(editing.row[f]));
  const editFinding = (f: AuditFinding) => {
    const row = rows.find(r => r.key === lateRows[f.row]?.key);
    if (row) setEditing({ row, field: f.field });
  };

  const rowTools = (r: Row, i: number) => (
    <Stack direction="row" alignItems="center" spacing={0.25}>
      {canEdit && <>
        <IconButton size="small" draggable aria-label={`${i + 1}. satırı taşı veya düzenle`}
          onDragStart={e => { e.dataTransfer.setData('application/x-lyric-row', r.key); e.dataTransfer.effectAllowed = 'move'; }}
          onClick={e => setRowMenu({ key: r.key, anchor: e.currentTarget })}>
          <DragIcon fontSize="small" />
        </IconButton>
        <Checkbox size="small" sx={{ p: 0.25 }} checked={selectedRows.includes(r.key)}
          inputProps={{ 'aria-label': `${i + 1}. satırı seç` }} onChange={(_, checked) =>
            setSelectedRows(prev => checked ? [...prev, r.key] : prev.filter(key => key !== r.key))} />
      </>}
      <TextField size="small" value={stampValue(r)} disabled={!canEdit || !timing} placeholder="[00:00.00]"
        onChange={e => stamp(r.key, e.target.value)} onFocus={() => setActiveKey(r.key)}
        inputProps={{ 'aria-label': `${i + 1}. satır zamanı`, style: { fontFamily: 'monospace', padding: '7px 4px' } }}
        error={!!stampValue(r) && !Number.isFinite(parseTime(stampValue(r)))} sx={{ width: 104 }} />
      <IconButton size="small" aria-label={`${i + 1}. satırdan çal`} disabled={!Number.isFinite(parseTime(stampValue(r)))}
        onClick={() => { setActiveKey(r.key); playFrom(parseTime(stampValue(r))); }}><PlayIcon fontSize="small" /></IconButton>
    </Stack>
  );
  const dropProps = (key: string) => ({
    onDragOver: (e: React.DragEvent) => { if (canEdit && e.dataTransfer.types.includes('application/x-lyric-row')) e.preventDefault(); },
    onDrop: (e: React.DragEvent) => {
      const from = rows.findIndex(r => r.key === e.dataTransfer.getData('application/x-lyric-row'));
      if (!canEdit || from < 0 || rows[from].key === key) return;
      e.preventDefault();
      const next = [...rows]; const at = rows.findIndex(r => r.key === key);
      next.splice(at, 0, ...next.splice(from, 1)); setRows(next);
    },
  });
  const menuIndex = rows.findIndex(r => r.key === rowMenu?.key);

  return (
    <Stack component="fieldset" onKeyDown={(event) => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.repeat) return;
      const el = event.target as HTMLElement;
      const typing = el.closest('input,textarea,[contenteditable=true]');
      const index = rows.findIndex(r => r.key === activeKey);
      if (event.ctrlKey && event.key === 'ArrowDown' || event.key === 'Enter' && !typing && !el.closest('button,[role=combobox]')) {
        if (audio.current && index >= 0) { event.preventDefault(); markAndAdvance(index); }
      } else if (event.code === 'Space' && !typing && !el.closest('button,select,[role=combobox],audio') && audio.current) {
        event.preventDefault();
        if (audio.current.paused) playFrom(audio.current.currentTime * 1000); else audio.current.pause();
      }
    }} disabled={save.isPending} spacing={2} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
      <Paper variant="outlined" sx={{ position: { xs: 'static', md: 'sticky' }, top: studio ? 0 : 64, zIndex: 3, px: 1.5, py: 1 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {!studio && version.usedByRecordings.length > 0 && <>
              <TextField select size="small" label="Referans kayıt" value={audioId} disabled={!!recordingId || dirty}
                onChange={e => { setAudioId(e.target.value); setStream(false); pendingPlay.current = null; }}
                sx={{ minWidth: 160 }}>
                {version.usedByRecordings.map((id, i) => {
                  const rec = recordings.find(r => r.id === id);
                  return <MenuItem key={id} value={id}>{rec ? recordingLabel(rec) : `Kayıt ${i + 1}`}</MenuItem>;
                })}
              </TextField>
              {stream && url.data ? <audio key={audioId} ref={audio} src={url.data} controls preload="auto"
                style={{ height: 36, maxWidth: '100%' }} onLoadedMetadata={() => {
                  if (pendingPlay.current != null) playFrom(pendingPlay.current);
                }} /> : <Button disabled={!audioId || url.isFetching} onClick={() => { setStream(true); if (url.isError) void url.refetch(); }}>
                {url.isError ? 'Sesi Yeniden Yükle' : 'Dinle'}
              </Button>}
            </>}
            <Box sx={{ maxWidth: '100%', overflowX: 'auto' }}>
            <ToggleButtonGroup size="small" value={shown} aria-label="Gösterilen yazılar" sx={{ whiteSpace: 'nowrap' }}
              onChange={(_, v: Field[]) => setShown(v.length ? v : [baseField])}>
              {FIELDS.map(f => <ToggleButton key={f} value={f}>{LAYER_LABEL[f]}</ToggleButton>)}
            </ToggleButtonGroup>
            </Box>
            {studio && <Button size="small" variant="outlined" disabled={dirty} onClick={() => setStudioImport(true)}>LRC / TTML / CSV Aktar</Button>}
            {!studio && <>
              <Box sx={{ flex: 1 }} />
              <ToggleButtonGroup size="small" exclusive value={viewMode} onChange={(_, v) => v && setViewMode(v)}>
                <ToggleButton value="table" aria-label="Tablo görünümü"><TableRowsIcon fontSize="small" sx={{ mr: 0.5 }} />Tablo</ToggleButton>
                <ToggleButton value="cards" aria-label="Kart görünümü"><ViewAgendaIcon fontSize="small" sx={{ mr: 0.5 }} />Kart</ToggleButton>
              </ToggleButtonGroup>
              <Button size="small" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced}
                endIcon={<ExpandMoreIcon sx={{ transform: advanced ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />}>
                Gelişmiş
              </Button>
            </>}
          </Stack>
          {canEdit && movable > 0 && <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" onClick={() => {
              setRows(rs => rs.map(moveCyrillic));
              setShown(cur => FIELDS.filter(f => cur.includes(f) || f === 'orig' || f === 'latn'));
            }}>Latin alanındaki {movable} Kiril satırını taşı</Button>
          </Stack>}
          {selectedRows.length > 0 && canEdit && <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography variant="caption">{selectedRows.length} satır seçili</Typography>
            <Button size="small" color="error" onClick={() => setRemoving(selectedRows)}>Seçilenleri Sil</Button>
            {['chorus', 'intro', 'verse', 'bridge', 'spoken'].map(section => <Button size="small" key={section}
              onClick={() => { setRows(rs => rs.map(r => selectedRows.includes(r.key) ? { ...r, section } : r)); setSelectedRows([]); }}>
              {section === 'chorus' ? 'Nakarat yap' : SECTION_LABEL[section]}
            </Button>)}
          </Stack>}
        </Stack>
      </Paper>
      {!studio && (
      <Collapse in={advanced} unmountOnExit>
      <Paper variant="outlined" sx={{ p: 2 }}>
        {tools ? <Box sx={{ mb: 2 }}>{tools}</Box> : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1}>
          <Box>
            <Typography fontWeight={700}>{version.label}{version.workDefault ? ' (esas sürüm)' : ''}</Typography>
            <Typography variant="body2" color="text.secondary">
              Son değişiklik {fmtDateTime(version.updatedAt)}
              {version.usedByRecordings.length ? ` · ${version.usedByRecordings.length} kayıt bu sürümü kullanıyor` : ''}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Tooltip title="Kelime kelime zamanlama bu yazının kelimelerine göre yapılır. Değişirse zamanlama yeniden gözden geçirilmeli.">
              <ToggleButtonGroup size="small" exclusive value={version.baseScript} disabled={!canEdit || dirty || setBase.isPending}
                onChange={(_, v: Script | null) => v && v !== version.baseScript && setBase.mutate(v)}>
                <ToggleButton value="latn">Ana Yazı: Latin</ToggleButton>
                <ToggleButton value="cyrl">Kiril</ToggleButton>
              </ToggleButtonGroup>
            </Tooltip>
            <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={(e) => setExportAnchor(e.currentTarget)}>
              Dışa Aktar
            </Button>
            <Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseSlug}.csv`, exportLyricsCsv(version), 'text/csv;charset=utf-8'); }}>
                CSV (Tüm katmanlar)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseSlug}-latin.txt`, rows.map((r) => r.latn).filter(Boolean).join('\n')); }}>
                Düz Metin (Latin)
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

        <Box component="details" sx={{ mt: 1 }}>
          <Typography component="summary" variant="body2" sx={{ cursor: 'pointer' }}>Gözden geçirme · {version.layers.reduce((sum, l) => sum + l.approved, 0)} onaylı alan</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 1.5, mt: 1 }}>
          {FIELDS.map((f) => {
            const s = summary(f);
            const { kind, lang } = kindOf(f);
            const all = !!s && s.filled > 0 && s.approved === s.filled;
            return (
              <Box key={f} sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, px: 1.5, py: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                  <Typography variant="body2" color="text.secondary">{LAYER_LABEL[f]}</Typography>
                  <Typography variant="body2" fontWeight={700} color={all ? 'success.main' : 'text.primary'}>
                    {s?.filled ? `${s.approved}/${s.filled}` : 'Boş'}
                  </Typography>
                </Stack>
                <LinearProgress variant="determinate" color={all ? 'success' : 'primary'}
                  value={s?.filled ? (s.approved / s.filled) * 100 : 0} sx={{ mt: 1, height: 5, borderRadius: 2 }} />
                {canApprove && s?.filled ? (
                  <Button size="small" sx={{ px: 0, minWidth: 0, mt: 0.5 }} disabled={approve.isPending || dirty}
                    onClick={() => approve.mutate({ kind, lang, ok: !all })}>
                    {all ? 'İşareti Kaldır' : 'Tümünü İşaretle'}
                  </Button>
                ) : null}
              </Box>
            );
          })}
        </Box>
        {dirty ? <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>İşaretlemeden önce değişiklikleri kaydedin.</Typography> : null}
        </Box>
      </Paper>
      </Collapse>
      )}

      <Menu open={!!rowMenu} anchorEl={rowMenu?.anchor} onClose={() => setRowMenu(null)}>
        <MenuItem onClick={() => { setEditing({ row: rows[menuIndex], field: baseField }); setRowMenu(null); }}>Satırı düzenle</MenuItem>
        <MenuItem onClick={() => { add(menuIndex + 1); setRowMenu(null); }}>Altına satır ekle</MenuItem>
        <MenuItem disabled={menuIndex <= 0} onClick={() => { move(menuIndex, -1); setRowMenu(null); }}>Yukarı taşı</MenuItem>
        <MenuItem disabled={menuIndex === rows.length - 1} onClick={() => { move(menuIndex, 1); setRowMenu(null); }}>Aşağı taşı</MenuItem>
        <MenuItem onClick={() => { if (rowMenu) setRemoving([rowMenu.key]); setRowMenu(null); }}>Satırı sil</MenuItem>
      </Menu>
      {editing && canEdit && <Dialog open onClose={() => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>{editingIndex + 1}. satırı düzenle</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {FIELDS.map(f => <TextField key={f} label={LAYER_LABEL[f]} autoFocus={editing.field === f} multiline
              value={editing.row[f]} onChange={e => setEditing({ ...editing, row: { ...editing.row, [f]: e.target.value } })} />)}
            {moveCyrillic(editing.row) !== editing.row && <Button onClick={() =>
              setEditing({ ...editing, row: moveCyrillic(editing.row) })}>Kiril alanına taşı</Button>}
            {editingJson && <Alert severity="error">{JSON_LYRIC_ERROR}</Alert>}
            {!editing.row.orig.trim() && !editing.row.latn.trim() && <Alert severity="warning">Latin veya Kiril söz girin ya da satırı silin.</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="error" onClick={() => setRemoving([editing.row.key])}>Satırı Sil</Button>
          <Box sx={{ flex: 1 }} />
          <Button onClick={() => setEditing(null)}>Vazgeç</Button>
          <Button variant="contained" disabled={!!editingJson || (!editing.row.orig.trim() && !editing.row.latn.trim())}
            onClick={() => { set(editingIndex, editing.row); setEditing(null); }}>Uygula</Button>
        </DialogActions>
      </Dialog>}
      <ConfirmDialog open={removing.length > 0} onClose={() => setRemoving([])} onConfirm={removeRows}
        title={removing.length === rows.length ? 'Bu sürümün tüm sözleri silinsin mi?' : 'Seçilen satırlar silinsin mi?'}
        message={`“${version.label}” sürümünden ${removing.length} satır tüm yazı ve çevirileriyle kaldırılacak. ` +
          (version.usedByRecordings.length ? `Bu satırların ${version.usedByRecordings.length} bağlı kayıttaki zamanları da silinecek. ` : '') +
          'Ses dosyaları ve diğer sürümler korunur. Değişiklik “Kaydet” deyince işlenir; öncesinde geri alabilirsiniz.'}
        confirmText="Sil" severity="error" />
      {mismatches ? (
        <Alert severity="info">
          {mismatches} satırda {LAYER_LABEL[otherField]} ya da okunuşun kelime sayısı ana yazıyla ({SCRIPT_LABEL[version.baseScript]}) aynı değil.
          Yayını durdurmaz; o satırlarda {LAYER_LABEL[otherField]} metin kelime kelime değil satır satır vurgulanır.
        </Alert>
      ) : null}

      <LyricAuditPanel findings={findings} disabled={!canEdit} onFixAlphabet={canEdit ? fixAlphabet : undefined} onGo={goTo} onEdit={canEdit ? editFinding : undefined} />

      {/* Satırlar */}
      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            {version.lines.length ? 'Tüm satırlar kaldırıldı. Silmeyi tamamlamak için “Kaydet”e, iptal etmek için “Geri Al”a basın.' : 'Henüz satır yok.'}
          </Typography>
          {canEdit ? (
            <Stack direction="row" spacing={1} justifyContent="center">
              <Button variant="contained" onClick={() => setPasteOpen(true)}>Sözleri Yapıştır</Button>
              <Button variant="outlined" startIcon={<AddIcon />} onClick={() => add(0)}>İlk Satırı Ekle</Button>
            </Stack>
          ) : null}
        </Paper>
      ) : viewMode === 'cards' ? (
        <Stack spacing={1.5}>
          {rows.map((r, i) => {
            const server = r.id ? byId.get(r.id) : undefined;
            const baseCount = words(r[baseField]);
            const off = mismatchOf(r);
            const bad = off.length > 0;
            const empty = !r.latn.trim() && !r.orig.trim();

            return (
              <Paper key={r.key} {...dropProps(r.key)} variant="outlined" sx={(t) => ({
                p: 2,
                borderLeft: 3,
                borderLeftColor: empty ? 'error.main' : bad ? 'warning.main' : r.section === 'chorus' ? 'primary.main' : 'divider',
                bgcolor: r.section === 'chorus' ? alpha(t.palette.primary.main, 0.02) : 'background.paper',
              })}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
                  {rowTools(r, i)}
                  <Chip size="small" label={`#${i + 1}`} sx={{ fontWeight: 700 }} />
                  <TextField select size="small" value={r.section} disabled={!canEdit}
                    onChange={(e) => set(i, { section: e.target.value })} sx={{ minWidth: 130 }}>
                    {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                  </TextField>
                  {r[baseField].trim() ? (
                    <Chip
                      size="small"
                      variant="outlined"
                      color={bad ? 'warning' : 'default'}
                      label={bad
                        ? `${SCRIPT_LABEL[version.baseScript]} ${baseCount} kelime, ${off.map((f) => `${LAYER_LABEL[f]} ${words(r[f])}`).join(', ')}`
                        : `${baseCount} kelime`}
                    />
                  ) : empty ? <Chip size="small" color="error" variant="outlined" label="Latin ya da Kiril metin yazın" /> : null}
                  <Box sx={{ flex: 1 }} />
                  {canEdit ? (
                    <Stack direction="row" spacing={0.25}>
                      <Tooltip title="Satırı ikiye böl"><IconButton size="small" disabled={baseCount < 2} onClick={() => splitRow(i)}><CallSplitIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Sonraki satırla birleştir"><IconButton size="small" disabled={i >= rows.length - 1} onClick={() => mergeWithNext(i)}><MergeIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Satırı çoğalt (nakarat vb.)"><IconButton size="small" onClick={() => duplicateRow(i)}><ContentCopyIcon fontSize="small" /></IconButton></Tooltip>
                    </Stack>
                  ) : null}
                </Stack>

                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
                  {visible.map((f) => {
                    const layer = server?.[f];
                    const unchanged = layer && layer.text === r[f];
                    const approved = unchanged && layer.status === 'approved';
                    return (
                      <TextField
                        key={f}
                        {...entryProps(i, f)}
                        size="small"
                        fullWidth
                        multiline
                        minRows={1}
                        label={f === baseField ? `${LAYER_LABEL[f]} (ana yazı)` : LAYER_LABEL[f]}
                        value={r[f]}
                        disabled={!canEdit}
                        onChange={(e) => set(i, { [f]: e.target.value })}
                        helperText={off.includes(f) ? `${words(r[f])} kelime, ana yazı ${baseCount}` : undefined}
                        inputProps={{ style: f === baseField ? { fontSize: 16, fontWeight: 500 } : undefined }}
                        InputProps={{
                          endAdornment: unchanged && canApprove ? (
                            <Tooltip title={approved ? 'Gözden geçirildi; kaldırmak için tıklayın' : 'Gözden geçirildi olarak işaretle (isteğe bağlı)'}>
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
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: `218px 115px repeat(${visible.length}, minmax(0, 1fr))`, gap: 1, px: 2, py: 1.25, bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider' }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary">Satır · Zaman</Typography>
            <Typography variant="caption" fontWeight={700} color="text.secondary">Bölüm</Typography>
            {visible.map((f) => (
              <Typography key={f} variant="caption" fontWeight={700} color="text.secondary">
                {f === baseField ? `${LAYER_LABEL[f]} (ana yazı)` : LAYER_LABEL[f]}
              </Typography>
            ))}
          </Box>
          {rows.map((r, i) => {
            const server = r.id ? byId.get(r.id) : undefined;
            const off = mismatchOf(r);
            const active = activeKey === r.key;
            const empty = !r.latn.trim() && !r.orig.trim();
            return (
              <Box key={r.key} {...dropProps(r.key)} sx={(t) => ({
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: `218px 115px repeat(${visible.length}, minmax(0, 1fr))` },
                gap: 1, px: 2, py: 1,
                borderBottom: 1, borderColor: 'divider',
                borderLeft: 3,
                borderLeftColor: empty ? 'error.main' : active ? 'primary.main' : r.section === 'chorus' ? 'primary.light' : 'transparent',
                bgcolor: active ? alpha(t.palette.primary.main, 0.04) : r.section === 'chorus' ? alpha(t.palette.primary.main, 0.015) : 'transparent',
                alignItems: 'start',
                transition: 'background-color .12s',
                '&:hover': { bgcolor: active ? alpha(t.palette.primary.main, 0.06) : 'action.hover' },
              })}>
                {rowTools(r, i)}
                <TextField select size="small" value={r.section} disabled={!canEdit} onChange={(e) => set(i, { section: e.target.value })}>
                  {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                </TextField>
                {visible.map((f) => {
                  const layer = server?.[f];
                  const unchanged = layer && layer.text === r[f];
                  const approved = unchanged && layer.status === 'approved';
                  return (
                    <TextField key={f} {...entryProps(i, f)} size="small" multiline minRows={1} value={r[f]} disabled={!canEdit}
                      placeholder={LAYER_LABEL[f]} onChange={(e) => set(i, { [f]: e.target.value })}
                      helperText={off.includes(f) ? `${words(r[f])} kelime, ana yazı ${words(r[baseField])}` : undefined}
                      inputProps={{ 'aria-label': `${i + 1}. satır ${LAYER_LABEL[f]}`, style: f === baseField ? { fontSize: 15 } : undefined }}
                      InputProps={{
                        endAdornment: unchanged && canApprove ? (
                          <Tooltip title={approved ? 'Gözden geçirildi; kaldırmak için tıklayın' : 'Gözden geçirildi olarak işaretle (isteğe bağlı)'}>
                            <IconButton size="small" onClick={() => approveOne.mutate({ id: layer.id, ok: !approved })} disabled={dirty}>
                              {approved ? <CheckIcon fontSize="small" color="success" /> : <PendingIcon fontSize="small" color="disabled" />}
                            </IconButton>
                          </Tooltip>
                        ) : undefined,
                      }} />
                  );
                })}

              </Box>
            );
          })}
        </Paper>
      )}

      {nextBase && <Alert severity="info">Ana yazı boş kaldı. Kaydedince zamanlama için {SCRIPT_LABEL[nextBase]} kullanılacak.</Alert>}
      {jsonRow >= 0 && <Alert severity="error">{jsonRow + 1}. satırda JSON var. {JSON_LYRIC_ERROR}</Alert>}
      {canEdit ? (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
          <Button size="small" startIcon={<AddIcon />} variant="outlined" onClick={() => add(rows.length)}>Satır Ekle</Button>
          <Button size="small" variant="outlined" onClick={() => add(rows.length, 'chorus')}>Nakarat Satırı</Button>
          <Button size="small" onClick={() => setPasteOpen(true)}>Sözleri Yapıştır</Button>
          {draftWant.latn || draftWant.tr ? (
            <Button size="small" disabled={draft.running || save.isPending} onClick={() => void prepareDraft()}>
              {draft.running ? 'Hazırlanıyor…' : draftLabel(draftWant)}
            </Button>
          ) : null}
          {pronFillable ? <Button size="small" onClick={fillPron}>Kirilden Okunuş Doldur</Button> : null}
        </Stack>
      ) : null}
      {canEdit && dirty ? (
        <Paper elevation={3} role="status" sx={(t) => ({
          position: 'sticky', bottom: 12, zIndex: 3, px: 2, py: 1, borderRadius: 2, border: 1, borderColor: 'warning.main',
          width: '100%', maxWidth: 760, alignSelf: 'center',
          backgroundImage: `linear-gradient(${alpha(t.palette.warning.main, 0.12)}, ${alpha(t.palette.warning.main, 0.12)})`,
        })}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2" fontWeight={600} sx={{ flex: 1, minWidth: 0 }}>
              {incomplete ? 'Boş satır var; yazın ya da satırı silin' : 'Kaydedilmemiş değişiklik var'}
            </Typography>
            <Button onClick={() => { setRows(toRows(version.lines)); setSnapshot(null); setStamps({}); setImported({}); setSelectedRows([]); }}>Geri Al</Button>
            <Button variant="contained" disabled={jsonRow >= 0 || incomplete || save.isPending} onClick={() => save.mutate()}>Kaydet</Button>
          </Stack>
        </Paper>
      ) : null}

      {canEdit && rows.length > 0 && <Typography variant="caption" color="text.secondary">
        Ses çalarken Enter veya Ctrl+↓ geçerli zamanı işaretler. Metin alanı dışında Boşluk sesi duraklatır. Ses dururken Enter ile aynı sütunda sonraki satıra geçin. Son satırda Enter yeni dize açar. Shift+Enter metin içinde alt satıra geçer.
      </Typography>}
      {studioImport && <ImportDialog workId={work.id} version={version} onClose={() => setStudioImport(false)} onLayered={openLayered}
        onApplied={async () => {
          try { onSaved(await musicService.lyricVersion(version.id)); }
          catch (err) { enqueueSnackbar(musicError(err), { variant: 'error' }); }
        }} />}
      {!studio && <RecordingsUsing version={version} disabled={dirty || !canEdit} onLinked={onLinked} />}
      {pasteOpen ? (
        <PasteDialog work={work} existing={rows.length} layeredText={pasteSeed} onClose={() => { setPasteOpen(false); setPasteSeed(null); }}
          onPaste={(t) => {
            if (!pasteAll(t)) return;
            setShown((cur) => FIELDS.filter((f) => cur.includes(f) || t[f].trim()));
            setPasteOpen(false);
            setPasteSeed(null);
          }} />
      ) : null}
    </Stack>
  );
}

/** Sözü olmayan ses kaydı varken gösterilir: bağlanmadıkça dinleyici yalnız sesi duyar. */
function BareRecordingsAlert({ work, version, disabled, onLinked }: {
  work: Work; version: LyricVersion; disabled: boolean; onLinked: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const { canLyrics: canEdit } = useMusicCaps();
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  const bare = withoutLyrics(recordings);
  const link = useMutation({
    mutationFn: () => linkToBareRecordings(work.id, version.id),
    onSuccess: (done) => { onLinked(); enqueueSnackbar(linkedMessage(done), { variant: 'success' }); },
    onError: (e) => { onLinked(); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });
  if (!bare.length) return null;
  return (
    <Alert severity="warning" action={canEdit ? (
      <Button color="inherit" disabled={disabled || link.isPending} onClick={() => link.mutate()}>Sözü Bağla</Button>
    ) : undefined}>
      {bare.length === 1 ? `"${recordingLabel(bare[0])}" bu söze bağlı değil` : `${bare.length} ses kaydı bu söze bağlı değil`}; dinleyici yalnız sesi duyar.
    </Alert>
  );
}

/**
 * Söz eklemenin tek yeri. Söz yokken iki seçenek: buldurmak ya da yapıştırmak; ikisi de aynı kutulara düşer, aynı düğmeyle
 * kaydedilir. Sürüm kendiliğinden açılır, söz ses kaydına bağlanır.
 */
function FirstLyrics({ work, version, importing, layeredText, onDirty, onImport, onSaved }: {
  work: Work; version: LyricVersion | null; importing: boolean; onDirty: (dirty: boolean) => void; onImport: () => void;
  onSaved: (v: LyricVersion) => void; layeredText: string | null;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const [initial] = useState(() => (layeredText ? layeredPaste(layeredText) : null));
  const qc = useQueryClient();
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id),
    refetchInterval: (q) => ((q.state.data ?? []).some((r) => r.originalStatus === 'uploaded' || r.originalStatus === 'processing') ? 4000 : false) });
  const [texts, setTexts] = useState<PasteTexts>(initial?.texts ?? EMPTY_PASTE);
  const { data: settings } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });
  const created = useRef<LyricVersion | null>(version);
  const dirty = hasPaste(texts);
  // Aranan kayıt, sözün bağlanacağı kayıttır; bu sürümü zaten kullanan kayıt önce gelir.
  const audible = recordings.filter((r) => r.kind === 'original' && r.originalStatus === 'ready');
  const recording = audible.find((r) => version?.usedByRecordings.includes(r.id)) ?? audible.find((r) => !r.lyricVersionId) ?? audible[0];
  const preparing = !recording && recordings.some((r) => r.originalStatus === 'uploaded' || r.originalStatus === 'processing');
  const find = useLyricFind(recording, !!recording);
  const [found, setFound] = useState<LyricAnswer | null>(null);
  const offered = useRef<LyricAnswer | null>(null);
  const answer = useMemo(() => {
    if (find.state?.status !== 'done') return null;
    try { return { value: parseLyricAnswer(JSON.stringify(find.state.answer), recording?.durationMs), error: '' }; }
    catch { return { value: null, error: 'Bu şarkının sözü bulunamadı, dinlenerek de yazılamadı.' }; }
  }, [find.state, recording?.durationMs]);
  const take = (a: LyricAnswer) => { setFound(a); setTexts(a.texts); };
  // Bulunan söz kutulara bir kez kendiliğinden düşer; editörün yazdığının üstüne yazmaz, temizlediğini geri getirmez.
  useEffect(() => {
    if (!answer?.value || offered.current === answer.value) return;
    offered.current = answer.value;
    if (!dirty) { setFound(answer.value); setTexts(answer.value.texts); }
  }, [answer, dirty]);
  const change = (next: PasteTexts) => { setTexts(next); if (!hasPaste(next)) setFound(null); };

  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useMutation({
    mutationFn: async () => {
      const baseScript = pasteBaseScript(texts, settings?.primaryScript);
      const target = created.current ?? await musicService.createLyricVersion(work.id, { label: 'Ana sürüm', baseScript });
      created.current = target;
      if (target.baseScript !== baseScript) created.current = await musicService.setLyricBaseScript(target.id, baseScript);
      await musicService.saveLyricLines(target.id, pasteToLines(texts));
      // Söz kaydedildi; bağlama başarısız olursa üstteki uyarıdan yeniden denenir.
      let linked: Recording[] | null = null;
      try { linked = await linkToBareRecordings(work.id, target.id); } catch { /* aşağıda bildirilir */ }
      const fresh = await musicService.lyricVersion(target.id);
      const times = pasteTiming(texts, fresh.baseScript)?.map((t) => (t && t.end == null && found?.ends.has(t.ms) ? { ...t, end: found.ends.get(t.ms) } : t)) ?? null;
      let timeError: string | null = null;
      // Dinlenerek çıkan zaman yalnız dinlenen kayda yazılır; başka kaydın zamanı tutmaz.
      const timeTarget = recording && fresh.usedByRecordings.includes(recording.id) ? recording.id : found ? undefined : fresh.usedByRecordings[0];
      if (times && timeTarget) {
        try {
          await saveLineTimes(timeTarget, target.id, times);
        } catch (e) { timeError = e instanceof Error && !('response' in e) ? e.message : musicError(e); }
      }
      return { saved: fresh, linked, timeError, next: fresh.usedByRecordings.find((r) => audible.some((x) => x.id === r)), timed: !!times && !!timeTarget && !timeError };
    },
    onSuccess: ({ saved, linked, timeError, next, timed }) => {
      onSaved(saved);
      qc.invalidateQueries({ queryKey: ['music', 'timing'] });
      if (timeError) enqueueSnackbar(`Zamanlar yazılamadı: ${timeError}`, { variant: 'warning', autoHideDuration: 10000 });
      // Sıradaki adım elinin altında olsun: zaman geldiyse kontrol, gelmediyse otomatik zamanlama.
      if (linked) enqueueSnackbar(linkedMessage(linked), { variant: 'success', autoHideDuration: next ? 12000 : undefined, action: next ? (
        <Button color="inherit" size="small" onClick={() => navigate(`/music/recordings/${next}/timing${timed ? '' : '?otomatik=1'}`)}>
          {timed ? 'Zamanları Kontrol Et' : 'Şimdi Zamanla'}
        </Button>
      ) : undefined });
      else enqueueSnackbar('Söz kaydedildi ama ses kaydına bağlanamadı. Sözü Bağla ile yeniden deneyin.', { variant: 'warning' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const busy = save.isPending || importing;
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700}>{dirty ? 'Sözü Kontrol Edip Kaydedin' : 'Bu şarkının sözü henüz yok'}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
        {dirty ? 'Kaydettiğiniz söz şarkının ses kaydına kendiliğinden bağlanır.' : 'Sözü buldurabilir ya da elinizdekini yapıştırabilirsiniz.'}
      </Typography>

      {!dirty ? (
        <Box sx={{ mb: 2.5 }}>
          {recording ? (
            <Stack spacing={1.5}>
              {answer?.error && !find.running ? <Alert severity="warning">{answer.error}</Alert> : null}
              <LyricFinder recording={recording} find={find} fileName={work.title} hasFound={!!answer?.value}
                onShowFound={() => { if (answer?.value) take(answer.value); }} onFound={take} />
            </Stack>
          ) : (
            <Alert severity="info" action={preparing ? undefined : (
              <Button color="inherit" size="small" component={RouterLink} to={`/music/works/${work.id}?sekme=kayitlar`}>Ses Ekle</Button>
            )}>
              {preparing ? 'Ses hazırlanıyor. Hazır olunca sözü buradan buldurabilirsiniz.' : 'Sözü buldurmak için önce şarkının sesini ekleyin.'}
            </Alert>
          )}
        </Box>
      ) : found ? (
        <Stack spacing={1} sx={{ mb: 2 }}>
          <Alert severity="warning">
            Bulunan söz taslaktır, kaydetmeden önce okuyun.
            {found.heard.length === found.lines ? ' Hazır söz bulunamadı, bütün satırlar dinlenerek yazıldı; yanlış kelime çok olabilir.'
              : found.heard.length ? ` Şu satırlar dinlenerek yazıldı, yanlış olabilir: ${lineRanges(found.heard)}.` : ''}
          </Alert>
          {found.sources.length ? (
            <Typography variant="body2" color="text.secondary" component="details" sx={{ overflowWrap: 'anywhere' }}>
              <summary style={{ cursor: 'pointer' }}>Kaynak</summary>
              {found.sources.map((u) => <Box key={u}><a href={u} target="_blank" rel="noreferrer">{u}</a></Box>)}
            </Typography>
          ) : null}
        </Stack>
      ) : null}

      {!dirty && find.running ? null : (
        <>
          {!dirty ? <Typography variant="subtitle2" fontWeight={700} sx={{ pt: 2, mb: 1, borderTop: 1, borderColor: 'divider' }}>Elinizde söz varsa</Typography> : null}
          <LyricsPasteFields key={found ? 'bulunan' : 'elle'} value={texts} onChange={change} disabled={busy} initialSplit={initial} boxesOnly={!!found}
            minRows={dirty ? 10 : 4} ethnosCode={work.ethnosCode} dialectCode={work.dialectCode}
            stampNote={recordings.length ? 'Zamanlar ses kaydına satır satır yazılacak.' : 'Bu şarkının sesi yok; yalnız söz alınır, zamanlar kaydedilmez.'} />
          <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
            {dirty ? (
              <>
                <Button variant="contained" disabled={!!checkPaste(texts).error || busy} onClick={() => save.mutate()}>
                  {save.isPending ? 'Kaydediliyor…' : 'Sözü Kaydet'}
                </Button>
                <Button color="inherit" disabled={busy} onClick={async () => {
                  if (!await askConfirm({ message: 'Kutulardaki söz temizlensin mi?', confirmText: 'Devam Et', danger: true })) return;
                  change(EMPTY_PASTE);
                }}>Temizle</Button>
              </>
            ) : (
              <Button size="small" startIcon={<UploadIcon />} disabled={busy} onClick={onImport}>Kelime Zamanlı LRC / TTML / CSV Aktar</Button>
            )}
          </Stack>
        </>
      )}
    </Paper>
  );
}

function RecordingsUsing({ version, disabled, onLinked }: { version: LyricVersion; disabled: boolean; onLinked?: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [asking, setAsking] = useState<Recording | null>(null);
  const { data: recordings = [] } = useQuery({
    queryKey: ['music', 'recordings', version.workId], queryFn: () => musicService.recordings(version.workId),
  });
  const using = recordings.filter((r) => r.lyricVersionId === version.id);
  const others = recordings.filter((r) => r.kind === 'original' && r.lyricVersionId && r.lyricVersionId !== version.id);
  // Başka sürüme geçen kaydın zamanlaması silinir; zamanlanmışsa önce sorulur.
  const link = useMutation({
    mutationFn: async ({ r, sure }: { r: Recording; sure: boolean }) => {
      if (!sure && (await musicService.timing(r.id)).sync !== 'none') return { ask: r };
      return { done: await linkRecordingLyrics(r, version.id) };
    },
    onSuccess: (res) => {
      if (res.ask) { setAsking(res.ask); return; }
      setAsking(null);
      onLinked?.();
      enqueueSnackbar(linkedMessage([res.done!]), { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  if (!recordings.length) {
    return <Alert severity="info">Bu şarkının sesi yok. Kayıt & Ses sekmesinden ses eklediğinizde bu söz seçili gelir.</Alert>;
  }
  if (!using.length && !others.length) return null;
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography fontWeight={700} gutterBottom>Ses Kayıtları ve Zamanlama</Typography>
      <Stack spacing={1}>
        {using.map((r) => (
          <Stack key={r.id} direction="row" spacing={1.5} alignItems="center">
            <Typography sx={{ flex: 1 }}>{recordingLabel(r)}</Typography>
            {r.originalStatus !== 'ready' ? <Chip size="small" label="Ses Hazır Değil" variant="outlined" /> : null}
            <Button size="small" variant="contained" component={RouterLink} to={`/music/recordings/${r.id}/timing`}
              disabled={r.originalStatus !== 'ready'}>
              Zamanlama Stüdyosunu Aç
            </Button>
          </Stack>
        ))}
        {others.map((r) => (
          <Stack key={r.id} direction="row" spacing={1.5} alignItems="center">
            <Box sx={{ flex: 1 }}>
              <Typography>{recordingLabel(r)}</Typography>
              <Typography variant="caption" color="text.secondary">Başka bir söz sürümünü kullanıyor</Typography>
            </Box>
            <Button size="small" variant="outlined" disabled={disabled || link.isPending} onClick={() => link.mutate({ r, sure: false })}>
              Bu Sözü Kullan
            </Button>
          </Stack>
        ))}
      </Stack>
      <ConfirmDialog
        open={!!asking}
        onClose={() => setAsking(null)}
        onConfirm={() => asking && link.mutate({ r: asking, sure: true })}
        title="Kaydın Sözü Değişsin mi?"
        message={`"${asking ? recordingLabel(asking) : ''}" başka bir söze göre zamanlanmış. Bu söze geçerse zamanlaması silinir ve yeniden yapılması gerekir.`}
        confirmText="Zamanlamayı Sil ve Bağla"
        severity="warning"
        loading={link.isPending}
      />
    </Paper>
  );
}

function PasteDialog({ work, existing, layeredText, onClose, onPaste }: { work: Work; existing: number; layeredText: string | null; onClose: () => void; onPaste: (t: PasteTexts) => void }) {
  const [initial] = useState(() => (layeredText ? layeredPaste(layeredText) : null));
  const [texts, setTexts] = useState<PasteTexts>(initial?.texts ?? EMPTY_PASTE);
  const dirty = hasPaste(texts);
  return (
    <Dialog open onClose={dirty ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>Sözleri Yapıştır</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Eklediğiniz metin mevcut {existing} satıra baştan sırayla uygulanır. Diğer metinler korunur.
        </Typography>
        <LyricsPasteFields value={texts} onChange={setTexts} existing={existing} minRows={10} initialSplit={initial} ethnosCode={work.ethnosCode} dialectCode={work.dialectCode} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!dirty || !!checkPaste(texts, existing).error} onClick={() => onPaste(texts)}>Satırlara Yerleştir</Button>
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
  const { data: settings } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });
  const [script, setScript] = useState<Script | null>(null);
  const baseScript: Script = script ?? (copy && basedOn ? basedOn.baseScript : settings?.primaryScript ?? 'latn');
  const create = useMutation({
    mutationFn: () => musicService.createLyricVersion(workId, {
      label: label.trim(), basedOnId: copy && basedOn ? basedOn.id : null, baseScript,
    }),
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
          <TextField select label="Ana yazı" value={baseScript} onChange={(e) => setScript(e.target.value as Script)}
            helperText="Kelime kelime zamanlama bu yazıya göre yapılır. Öbür yazı da eklenebilir.">
            <MenuItem value="latn">Latin</MenuItem>
            <MenuItem value="cyrl">Kiril</MenuItem>
          </TextField>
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
