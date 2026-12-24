import LrcTimingDialog from './LrcTimingDialog';
import { QuickPublish } from '../work/PublishTab';
import { usePublishSong } from '../work/usePublishSong';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/dist/plugins/regions.esm.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, FormControlLabel,
  IconButton, LinearProgress, Menu, MenuItem, Paper, Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup,
  Tooltip, Typography, useTheme,
} from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import ReplayIcon from '@mui/icons-material/Replay';
import ForwardIcon from '@mui/icons-material/Forward5';
import RepeatIcon from '@mui/icons-material/RepeatOne';
import AutoFixIcon from '@mui/icons-material/AutoFixHigh';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import FlagIcon from '@mui/icons-material/OutlinedFlag';
import EditIcon from '@mui/icons-material/EditOutlined';
import AddIcon from '@mui/icons-material/Add';
import MoreIcon from '@mui/icons-material/MoreVert';
import RestartIcon from '@mui/icons-material/RestartAlt';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { ConfirmDialog } from '../../../components/Actions';
import { PageContainer, PageHeader } from '../../../components/Page';
import {
  fmtMs, musicError, musicErrorCode, musicService, SCRIPT_LABEL, SECTION_LABEL,
  type LineInput, type LyricVersion, type Recording, type RecordingInput, type Timing,
} from '../../../services/musicService';
import { fmtDateTime, useMusicCaps } from '../musicUi';
import {
  clearFrom, clearLine, clearWords, distributeWordsEvenly, findLine, finderLines, historyOf, lineAtClick, lineEnd, markLineEnd, markLineStart,
  marksFrom, markWord, nudge, push, redo, shift, toSaveLines, undo, validate, wordEnd,
  type History, type LineMark, type Marks, type Target,
} from './timingModel';
import { VersionEditor } from '../work/LyricsTab';
import AutoTimingDialog, { type HeardLyric } from './AutoTimingDialog';
import { applyFinal, type FinalRow } from './autoTiming';
import { autoAnswerKey } from './autoTimingStore';
import { editLines, type LyricEdit } from './lyricDiff';
import UntimedPanel from './UntimedPanel';
import TimingPreview, { createClock, useClock, type PreviewLine } from './TimingPreview';
import { downloadTextFile, exportTimingJson, exportTimingLrc, exportTimingSrt } from './subtitleExport';

/**
 * NartMusic › Subtitle & Karaoke Stüdyosu.
 * WaveSurfer dalga formu + dokunmatik/klavye senkron çubuğu + kelime zamanı dağıtımı + canlı karaoke önizleme + LRC/SRT/JSON dışa aktarım.
 */
const DRAFT_EVERY_MS = 30_000;
/** Sıfırlamadan sonra ses, satırın eski başından bu kadar önceye döner. */
const RESET_LEAD_MS = 2000;
const draftKey = (recordingId: string, lock: number) => `nartmusic.timing.${recordingId}.${lock}`;
const saveJson = (marks: Marks, duration?: number | null) => JSON.stringify(toSaveLines(marks, duration));

interface Draft { at: string; marks: LineMark[] }
const readDraft = (key: string): Draft | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null; } catch { return null; }
};

const SHORTCUTS: [string, string][] = [
  ['Boşluk', 'Çal / durdur'],
  ['Enter', 'Seçili satırın başı, sonra bir sonraki satır'],
  ['K', 'Seçili kelimenin başı, sonra bir sonraki kelime'],
  ['S / E', 'Seçili satırın başı / sonu (ilerlemeden)'],
  ['R', 'Seçili satırı ve ardından gelenleri sıfırla'],
  ['Shift+R', 'Yalnız seçili satırı sıfırla'],
  ['Tab / Shift+Tab', 'Sonraki / önceki satır'],
  ['← / →', 'Seçili işareti 100 ms kaydır (Shift ile 1 sn)'],
  ['Ctrl+Z / Ctrl+Y', 'Geri al / yinele (Mac: Cmd)'],
];

const withLyrics = (r: Recording, lyricVersionId: string | null): RecordingInput => ({
  kind: r.kind, instrumentalOfId: r.instrumentalOfId ?? null, titleNote: r.titleNote ?? null, year: r.year ?? null,
  originalAssetId: r.originalAssetId ?? null, coverAssetId: r.coverAssetId ?? null, lyricVersionId, downloadable: r.downloadable,
});

export default function NartMusicTiming() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit, canRights } = useMusicCaps();
  const theme = useTheme();

  const { data: recording, isLoading: recordingLoading, error: recordingError } = useQuery({
    queryKey: ['music', 'recording', id], queryFn: () => musicService.recording(id),
  });
  const { data: work } = useQuery({
    queryKey: ['music', 'work', recording?.workId], queryFn: () => musicService.work(recording!.workId), enabled: !!recording?.workId,
  });
  const { data: versions = [] } = useQuery({
    queryKey: ['music', 'lyric-versions', recording?.workId],
    queryFn: () => musicService.lyricVersions(recording!.workId),
    enabled: !!recording?.workId,
  });
  const hasLyrics = !!recording?.lyricVersionId;
  const { data: timing, error: timingError } = useQuery({
    queryKey: ['music', 'timing', id], queryFn: () => musicService.timing(id),
    enabled: hasLyrics, refetchOnWindowFocus: false,
  });
  const lyricId = timing?.lyricVersionId ?? recording?.lyricVersionId;
  const { data: version } = useQuery({
    queryKey: ['music', 'lyric-version', lyricId], queryFn: () => musicService.lyricVersion(lyricId!),
    enabled: !!lyricId,
  });
  const { data: audioUrl, error: audioError } = useQuery({
    queryKey: ['music', 'audio-url', id], queryFn: () => musicService.recordingAudioUrl(id), staleTime: 10 * 60_000, refetchOnWindowFocus: false,
  });

  // ── durum ──
  const [loadedLock, setLoadedLock] = useState<number | null>(null);
  const [history, setHistory] = useState<History>(() => historyOf([]));
  const [base, setBase] = useState<Marks>([]);
  const [sel, setSel] = useState<Target>({ line: 0, word: null, edge: 'start' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [conflict, setConflict] = useState<Timing | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [zoom, setZoom] = useState(80);
  const [ready, setReady] = useState(false);
  const [loopLine, setLoopLine] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const [editLyrics, setEditLyrics] = useState<LyricVersion | null>(null);
  const [lyricsDirty, setLyricsDirty] = useState(false);
  const [refreshLyrics, setRefreshLyrics] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [pickedVersion, setPickedVersion] = useState('');
  const [pendingLyricTarget, setPendingLyricTarget] = useState<string | null | undefined>(undefined);
  const [pendingDeleteLine, setPendingDeleteLine] = useState<number | null>(null);
  const [showShift, setShowShift] = useState(false);
  // Kayıt listesindeki "Otomatik Zamanla" bu sayfayı ?otomatik=1 ile açar. Söz buradan eklenmez: tek yeri şarkının Sözler sekmesi.
  const [params, setParams] = useSearchParams();
  const [lrcOpen, setLrcOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(() => params.has('otomatik'));
  useEffect(() => { if (params.has('otomatik')) setParams({}, { replace: true }); }, [params, setParams]);
  const [autoSaving, setAutoSaving] = useState(false);
  /** Tekrar satırları söze eklendikten sonra, yeni satır kimlikleri gelince yazılacak zamanlar. */
  const pendingAuto = useRef<{ ids: string[]; rows: FinalRow[] } | null>(null);
  const clock = useMemo(createClock, []);

  const duration = timing?.durationMs ?? recording?.durationMs ?? null;
  const marks = history.present;
  const dirty = saveJson(marks, duration) !== saveJson(base, duration);
  const issues = useMemo(() => validate(marks, duration), [marks, duration]);
  const errors = issues.filter((i) => i.level === 'error');
  const allTimed = marks.length > 0 && marks.every((m) => m.start != null);
  const timedCount = marks.filter((m) => m.start != null).length;
  // Hiç zamanlanmamış şarkının kendi yönlendirmesi var; liste yalnız eksik kalan satırlar içindir.
  const untimed = timedCount ? marks.flatMap((m, index) => (m.start == null
    ? [{ index, lineId: m.lineId, text: timing?.lines.find((l) => l.lineId === m.lineId)?.text ?? '' }] : [])) : [];
  const [showUntimed, setShowUntimed] = useState(false);
  const untimedRef = useRef<HTMLDivElement>(null);

  const [showKeys, setShowKeysState] = useState(() => localStorage.getItem('music.timing.keys') !== '0');
  const setShowKeys = (f: (v: boolean) => boolean) => setShowKeysState((v) => {
    const n = f(v);
    localStorage.setItem('music.timing.keys', n ? '1' : '0');
    return n;
  });

  const load = useCallback((t: Timing) => {
    const m = marksFrom(t.lines.map((l) => ({ ...l, wordCount: l.words.length })));
    setBase(m);
    setHistory(historyOf(m));
    setLoadedLock(t.lockVersion);
    const d = readDraft(draftKey(t.recordingId, t.lockVersion));
    setDraft(d && saveJson(d.marks, t.durationMs) !== saveJson(m, t.durationMs) ? d : null);
  }, []);

  useEffect(() => { if (timing && timing.lockVersion !== loadedLock) load(timing); }, [timing, loadedLock, load]);

  const latest = useRef({ marks, dirty, lock: loadedLock });
  latest.current = { marks, dirty, lock: loadedLock };
  useEffect(() => {
    const timer = window.setInterval(() => {
      const { marks: m, dirty: d, lock } = latest.current;
      if (d && lock != null) localStorage.setItem(draftKey(id, lock), JSON.stringify({ at: new Date().toISOString(), marks: m }));
    }, DRAFT_EVERY_MS);
    const warn = (e: BeforeUnloadEvent) => { if (latest.current.dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.clearInterval(timer); window.removeEventListener('beforeunload', warn); };
  }, [id]);

  const apply = useCallback((fn: (m: Marks) => Marks, mergeKey: string | null = null) => {
    setHistory((h) => push(h, fn(h.present), mergeKey));
  }, []);

  // ── dalga formu ──
  const waveRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<RegionsPlugin | null>(null);
  const nowMs = () => Math.round((wsRef.current?.getCurrentTime() ?? 0) * 1000);
  const seek = (ms: number) => { const ws = wsRef.current; if (ws) ws.setTime(Math.max(0, ms) / 1000); };

  const onWaveClickRef = useRef<(ms: number) => void>(() => undefined);
  onWaveClickRef.current = (ms) => {
    if (!marks.length) return;
    const line = lineAtClick(marks, sel.line, ms);
    if (line !== sel.line || sel.word != null || sel.edge !== 'start') setSel({ line, word: null, edge: 'start' });
  };

  const loopBoundsRef = useRef<{ active: boolean; start: number | null; end: number | null }>({ active: false, start: null, end: null });
  const activeStart = marks[sel.line]?.start ?? null;
  const activeEnd = lineEnd(marks, sel.line, duration);
  loopBoundsRef.current = { active: loopLine, start: activeStart, end: activeEnd };

  // Dalga formunun kutusu zamanlama gelince çizilir; ses adresi önce gelirse beklenir.
  const studioOpen = hasLyrics && !!timing;
  useEffect(() => {
    if (!audioUrl || !studioOpen || !waveRef.current) return undefined;
    const regions = RegionsPlugin.create();
    const ws = WaveSurfer.create({
      container: waveRef.current, url: audioUrl, height: 128, minPxPerSec: 80, autoScroll: true, autoCenter: true, dragToSeek: true,
      waveColor: theme.palette.grey[400], progressColor: theme.palette.primary.light, cursorColor: theme.palette.error.main, cursorWidth: 2,
      plugins: [regions, TimelinePlugin.create({ height: 18 })],
    });
    wsRef.current = ws;
    regionsRef.current = regions;
    ws.on('ready', () => setReady(true));
    ws.on('timeupdate', (s) => {
      const ms = Math.round(s * 1000);
      clock.set(ms);
      const lb = loopBoundsRef.current;
      if (lb.active && lb.start != null && lb.end != null && ms >= lb.end) {
        ws.setTime(lb.start / 1000);
      }
    });
    ws.on('click', (x) => onWaveClickRef.current(Math.round(x * ws.getDuration() * 1000)));
    ws.on('play', () => setPlaying(true));
    ws.on('pause', () => setPlaying(false));
    return () => { ws.destroy(); wsRef.current = null; regionsRef.current = null; setReady(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl, studioOpen, clock]);

  useEffect(() => { if (ready) wsRef.current?.zoom(zoom); }, [zoom, ready]);
  useEffect(() => { wsRef.current?.setPlaybackRate(rate, true); }, [rate, ready]);

  // Oynatma sırasında aktif satırı takip et (autoFollow açıksa).
  const finder = useMemo(() => finderLines(marks, duration), [marks, duration]);
  const clockMs = useClock(clock);
  const activePlaybackLine = useMemo(() => {
    if (!playing || !autoFollow || finder.lines.length === 0) return null;
    const f = findLine(finder.lines, clockMs);
    return f.line >= 0 ? finder.index[f.line] : null;
  }, [playing, autoFollow, finder, clockMs]);

  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !ready) return undefined;
    regions.clearRegions();
    marks.forEach((m, i) => {
      if (m.start == null) return;
      const end = lineEnd(marks, i, duration)!;
      regions.addRegion({
        id: `line:${i}`, start: m.start / 1000, end: end / 1000, drag: canEdit, resize: canEdit,
        color: i === sel.line ? 'rgba(25,118,210,0.22)' : 'rgba(120,120,120,0.12)', content: String(i + 1),
      });
    });
    marks[sel.line]?.words.forEach((w, k) => {
      if (w.s == null) return;
      regions.addRegion({ id: `word:${sel.line}:${k}`, start: w.s / 1000, drag: canEdit, color: k === sel.word ? '#d32f2f' : '#ef9a9a' });
    });
    const onUpdated = (r: Region, side?: 'start' | 'end') => {
      const [kind, a, b] = r.id.split(':');
      const i = Number(a);
      const startMs = Math.round(r.start * 1000);
      if (kind === 'word') {
        apply((cur) => markWord(cur, i, Number(b), startMs));
        setSel({ line: i, word: Number(b), edge: 'start' });
        return;
      }
      if (kind !== 'line') return;
      if (side === 'start') { apply((cur) => markLineStart(cur, i, startMs)); setSel({ line: i, word: null, edge: 'start' }); return; }
      if (side === 'end') { apply((cur) => markLineEnd(cur, i, Math.round(r.end * 1000))); setSel({ line: i, word: null, edge: 'end' }); return; }
      apply((cur) => shift(cur, startMs - (cur[i].start ?? startMs), [i]));
    };
    const onClicked = (r: Region, e: MouseEvent) => {
      const [kind, a, b] = r.id.split(':');
      // Satır bölgesine tıklama dalga formunun kendi tıklamasıdır: ses oraya gider, satırı onWaveClickRef seçer.
      if (kind !== 'word') return;
      e.stopPropagation();
      seek(r.start * 1000);
      setSel({ line: Number(a), word: Number(b), edge: 'start' });
    };
    const offU = regions.on('region-updated', onUpdated);
    const offC = regions.on('region-clicked', onClicked);
    return () => { offU(); offC(); };
  }, [marks, sel.line, sel.word, ready, duration, canEdit, apply]);

  // ── senkron aksiyonları (hem klavye hem dokunmatik/fare çubuğu kullanır) ──
  const nLines = marks.length;
  const safeLine = Math.min(sel.line, Math.max(0, nLines - 1));

  const actionLineStartAdvance = useCallback(() => {
    if (!canEdit || !nLines) return;
    apply((m) => markLineStart(m, safeLine, nowMs()));
    setSel({ line: Math.min(nLines - 1, safeLine + 1), word: null, edge: 'start' });
  }, [canEdit, nLines, safeLine, apply]);

  const actionWordAdvance = useCallback(() => {
    if (!canEdit || !nLines) return;
    const wCount = marks[safeLine]?.words.length ?? 0;
    if (!wCount) return;
    const k = sel.word ?? 0;
    apply((m) => markWord(m, safeLine, k, nowMs()));
    if (k + 1 < wCount) setSel({ line: safeLine, word: k + 1, edge: 'start' });
    else if (safeLine + 1 < nLines) setSel({ line: safeLine + 1, word: 0, edge: 'start' });
    else setSel({ line: safeLine, word: k, edge: 'start' });
  }, [canEdit, nLines, marks, safeLine, sel.word, apply]);

  const actionLineStartHold = useCallback(() => {
    if (!canEdit || !nLines) return;
    apply((m) => markLineStart(m, safeLine, nowMs()));
    setSel({ line: safeLine, word: null, edge: 'start' });
  }, [canEdit, nLines, safeLine, apply]);

  const actionLineEndHold = useCallback(() => {
    if (!canEdit || !nLines) return;
    apply((m) => markLineEnd(m, safeLine, nowMs()));
    setSel({ line: safeLine, word: null, edge: 'end' });
  }, [canEdit, nLines, safeLine, apply]);

  const actionDistributeWords = useCallback(() => {
    if (!canEdit || !timing?.lines[safeLine]) return;
    apply((m) => distributeWordsEvenly(m, safeLine, timing.lines[safeLine].words, duration));
  }, [canEdit, timing, safeLine, duration, apply]);

  const actionReset = useCallback((onlyLine: boolean) => {
    if (!canEdit || !nLines) return;
    const last = onlyLine ? safeLine + 1 : nLines;
    const count = marks.slice(safeLine, last).filter((m) => m.start != null).length;
    if (!count) return;
    const from = marks[safeLine].start;
    apply((m) => (onlyLine ? clearLine(m, safeLine) : clearFrom(m, safeLine)));
    setSel({ line: safeLine, word: null, edge: 'start' });
    setLoopLine(false);
    // Satırı yeniden işaretlemeye yetişilsin diye ses biraz öncesine döner.
    if (from != null) seek(from - RESET_LEAD_MS);
    enqueueSnackbar(
      onlyLine || safeLine === nLines - 1 ? `${safeLine + 1}. satırın zamanı sıfırlandı. Geri almak için Ctrl+Z (Mac: Cmd+Z).`
        : `${safeLine + 1}. satırdan sona ${count} satırın zamanı sıfırlandı. Geri almak için Ctrl+Z (Mac: Cmd+Z).`,
      { variant: 'info' },
    );
  }, [canEdit, nLines, safeLine, marks, apply, enqueueSnackbar]);

  // ── klavye ──
  // Fareyle basılan düğme odağı üstünde tutar; kısayollar yine çalışsın diye klavye odağından ayırt edilir.
  const pointerFocusRef = useRef(false);
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (lrcOpen || editLyrics || refreshLyrics || pendingLyricTarget !== undefined || pendingDeleteLine !== null
        || el.closest('input:not([type="checkbox"]):not([type="range"]), textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') { e.preventDefault(); setHistory((h) => (e.shiftKey ? redo(h) : undo(h))); return; }
    if (mod && key === 'y') { e.preventDefault(); setHistory(redo); return; }
    if (mod || e.altKey) return;
    const arrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (!nLines || !ready || (e.repeat && !arrow)) return;
    if (el.closest('button, a, input, [role="button"], [role="combobox"]')) {
      if (!pointerFocusRef.current) return;
      if (![' ', 'Tab', 'Enter'].includes(e.key) && !arrow && !['s', 'e', 'k', 'r'].includes(key)) return;
      // Tuş düğmeyi yeniden çalıştırmasın.
      e.stopPropagation();
      el.blur();
    }
    switch (e.key) {
      case ' ': e.preventDefault(); wsRef.current?.playPause(); return;
      case 'Tab': {
        e.preventDefault();
        const next = Math.max(0, Math.min(nLines - 1, safeLine + (e.shiftKey ? -1 : 1)));
        setSel({ line: next, word: null, edge: 'start' });
        const s = marks[next].start;
        if (s != null && !playing) seek(s - 500);
        return;
      }
      case 'Enter': e.preventDefault(); actionLineStartAdvance(); return;
      case 'ArrowLeft': case 'ArrowRight': {
        if (!canEdit) return;
        e.preventDefault();
        const delta = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1000 : 100);
        const target = { ...sel, line: safeLine };
        // Otomatik bitişin kendi işareti yok; ilk kaydırmada görünen yerinden sabitlenir.
        const autoEnd = target.word == null && target.edge === 'end' && marks[safeLine].end == null ? lineEnd(marks, safeLine, duration) : null;
        apply((m) => (autoEnd != null ? markLineEnd(m, safeLine, autoEnd + delta) : nudge(m, target, delta)), `nudge:${safeLine}:${target.word ?? target.edge}`);
        return;
      }
      default: break;
    }
    if (!canEdit) return;
    if (key === 's') { e.preventDefault(); actionLineStartHold(); }
    else if (key === 'e') { e.preventDefault(); actionLineEndHold(); }
    else if (key === 'k') { e.preventDefault(); actionWordAdvance(); }
    else if (key === 'r') { e.preventDefault(); actionReset(e.shiftKey); }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    const onPointer = () => { pointerFocusRef.current = true; };
    // Kullanıcı sekmeyle gerçekten düğmeler arasında gezerse (kısayol devralmadıysa) klavye odağı sayılır.
    const onTab = (e: KeyboardEvent) => { if (e.key === 'Tab' && !e.defaultPrevented) pointerFocusRef.current = false; };
    window.addEventListener('keydown', h, true);
    window.addEventListener('keydown', onTab);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', h, true);
      window.removeEventListener('keydown', onTab);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);

  // ── sunucu ──
  const afterSave = (t: Timing) => {
    if (loadedLock != null) localStorage.removeItem(draftKey(id, loadedLock));
    qc.setQueryData(['music', 'timing', id], t);
    const m = marksFrom(t.lines.map((l) => ({ ...l, wordCount: l.words.length })));
    setBase(m);
    setLoadedLock(t.lockVersion);
    setDraft(null);
  };
  const save = useMutation({
    mutationFn: (lock: number) => musicService.saveTiming(id, lock, toSaveLines(marks, duration)),
    onSuccess: (t) => {
      afterSave(t);
      setConflict(null);
      const left = t.lines.filter((l) => l.startMs == null).length;
      const partial = left > 0 && left < t.lines.length;
      enqueueSnackbar(partial ? `Kaydedildi. ${left} satır zamanlanmamış, yukarıda listelendi.` : 'Zamanlama kaydedildi', { variant: partial ? 'warning' : 'success' });
      if (partial) {
        setShowUntimed(true);
        window.setTimeout(() => untimedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
    },
    onError: async (e) => {
      if (musicErrorCode(e) === 'MUSIC_VERSION_CONFLICT') {
        try { setConflict(await musicService.timing(id)); } catch (err) { enqueueSnackbar(musicError(err), { variant: 'error' }); }
        return;
      }
      enqueueSnackbar(musicError(e), { variant: 'error', style: { whiteSpace: 'pre-line' } });
    },
  });
  const previewed = useMutation({
    mutationFn: () => musicService.markTimingPreviewed(id, loadedLock!),
    onSuccess: (t) => {
      qc.setQueryData(['music', 'timing', id], t);
      setLoadedLock(t.lockVersion);
      enqueueSnackbar('Önizlemeden geçti olarak işaretlendi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const live = recording?.status === 'published';
  const publish = usePublishSong(recording?.workId, id);
  /** Sayfadan ayrılmadan yayın: kaydedilmemiş zaman varsa önce kaydeder; kayıt olmazsa yayına geçmez. */
  const publishNow = async () => {
    if (dirty) {
      try { await save.mutateAsync(loadedLock!); } catch { return; } // hatayı save gösterir
    }
    publish.mutate();
  };

  const takeServer = (t: Timing) => {
    localStorage.setItem(draftKey(id, t.lockVersion), JSON.stringify({ at: new Date().toISOString(), marks }));
    qc.setQueryData(['music', 'timing', id], t);
    load(t);
    setConflict(null);
  };

  const closeLyrics = () => {
    if (!lyricsDirty || window.confirm('Kaydedilmemiş söz değişiklikleri kapatılsın mı?')) setEditLyrics(null);
  };
  const reloadLyrics = async (silent = false) => {
    setRefreshFailed(false);
    if (!silent) setRefreshLyrics(true);
    try {
      const next = await musicService.timing(id);
      const server = marksFrom(next.lines.map((l) => ({ ...l, wordCount: l.words.length })));
      const oldIndices = new Map(timing?.lines.map((l, i) => [l.lineId, i]));
      // Satır eklenip silinse bile yerel işaretler kendi satırında kalır.
      const merged = server.map((line, i) => {
        const old = oldIndices.get(line.lineId);
        if (old == null || !marks[old]) return line;
        const sameWords = JSON.stringify(next.lines[i].words) === JSON.stringify(timing?.lines[old].words);
        const changed = JSON.stringify(marks[old]) !== JSON.stringify(base[old]);
        const mark = changed ? marks[old] : line;
        return sameWords ? mark : { ...mark, words: line.words.map(() => ({ s: null, e: null })) };
      });
      if (next.lockVersion !== loadedLock && JSON.stringify(marks) !== JSON.stringify(base)) {
        // Başka bir zamanlama kaydı varsa sonraki kayıtta normal çakışma çözümünü kullan.
        setConflict(next);
      }
      qc.setQueryData(['music', 'timing', id], next);
      setLoadedLock(next.lockVersion);
      setBase(server);
      setHistory(historyOf(merged));
      setDraft(null);
      const key = draftKey(id, next.lockVersion);
      if (JSON.stringify(merged) === JSON.stringify(server)) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), marks: merged }));
      const selected = next.lines.findIndex((l) => l.lineId === timing?.lines[sel.line]?.lineId);
      setSel({ line: selected >= 0 ? selected : Math.min(sel.line, Math.max(0, next.lines.length - 1)), word: null, edge: 'start' });
      if (pendingAuto.current) {
        const { ids, rows } = pendingAuto.current;
        pendingAuto.current = null;
        apply((m) => applyFinal(m, ids, rows));
      }
      setRefreshLyrics(false);
    } catch (err) {
      setRefreshLyrics(true);
      setRefreshFailed(true);
      enqueueSnackbar(musicError(err), { variant: 'error' });
    }
  };

  const linkLyrics = useMutation({
    mutationFn: (nextVersionId: string | null) => {
      if (!recording) throw new Error('Kayıt yüklenmedi.');
      return musicService.updateRecording(recording.id, withLyrics(recording, nextVersionId));
    },
    onSuccess: (updated: Recording) => {
      if (loadedLock != null) localStorage.removeItem(draftKey(id, loadedLock));
      setLoadedLock(null);
      setBase([]);
      setHistory(historyOf([]));
      setDraft(null);
      setConflict(null);
      setPendingLyricTarget(undefined);
      qc.setQueryData(['music', 'recording', id], updated);
      void qc.invalidateQueries({ queryKey: ['music', 'recordings', updated.workId] });
      void qc.invalidateQueries({ queryKey: ['music', 'work', updated.workId] });
      if (updated.lyricVersionId) {
        void qc.invalidateQueries({ queryKey: ['music', 'timing', id] });
        enqueueSnackbar('Söz sürümü kayda bağlandı', { variant: 'success' });
      } else {
        qc.removeQueries({ queryKey: ['music', 'timing', id] });
        enqueueSnackbar('Kayıttan söz kaldırıldı', { variant: 'success' });
      }
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const saveLinesMut = useMutation({
    mutationFn: ({ lines, msg }: { lines: LineInput[]; msg: string }) => {
      if (!version) throw new Error('Söz sürümü henüz yüklenmedi.');
      return musicService.saveStudio(version.id, version.updatedAt, lines).then((v) => ({ v, msg }));
    },
    onSuccess: async ({ v, msg }) => {
      qc.setQueryData(['music', 'lyric-version', v.id], v);
      void qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', v.workId] });
      void qc.invalidateQueries({ queryKey: ['music', 'recordings', v.workId], refetchType: 'none' });
      setPendingDeleteLine(null);
      enqueueSnackbar(msg, { variant: 'success' });
      await reloadLyrics(true);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  /**
   * Söz düzeltmeleri ve tekrarlar hemen kaydedilir; zamanlar kaydedilmemiş değişiklik olarak gelir ve geri alınabilir.
   * `rows` null: zamanlara dokunulmaz.
   */
  const applyAuto = async (rows: FinalRow[] | null, edits: LyricEdit[], ownLabel: string) => {
    if (!timing || !version || !recording) return;
    const order = rows ?? timing.lines.map((_, row): FinalRow => ({ row, repeat: false, start: null, end: null }));
    const own = edits.some((e) => e.target === 'own');
    const fixesBase = edits.some((e) => e.target === 'base');
    /** Tekrarlar yeni satır olur; `ids` sözün yazılı sırasındaki satır kimlikleri. */
    const arrange = (lines: LineInput[]) => order.map((r): LineInput => ({ ...lines[r.row], id: r.repeat ? undefined : lines[r.row].id }));
    const saved = (v: LyricVersion) => {
      qc.setQueryData(['music', 'lyric-version', v.id], v);
      void qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', v.workId] });
      void qc.invalidateQueries({ queryKey: ['music', 'recordings', v.workId], refetchType: 'none' });
    };
    let baseSaved = false;
    setAutoSaving(true);
    try {
      let current = version;
      const inputs = editLines(toLineInputs(version), edits, 'base');
      if (fixesBase || (!own && order.some((r) => r.repeat))) {
        current = await musicService.saveStudio(version.id, version.updatedAt, own ? inputs : arrange(inputs));
        saved(current);
        baseSaved = true;
      }
      if (own) {
        const copy = await musicService.createLyricVersion(version.workId, { label: ownLabel, basedOnId: current.id, baseScript: current.baseScript });
        let linked = false;
        try {
          const v = await musicService.saveStudio(copy.id, copy.updatedAt, arrange(editLines(toLineInputs(copy), edits, 'own')));
          const updated = await musicService.updateRecording(recording.id, withLyrics(recording, v.id));
          linked = true;
          saved(v);
          qc.setQueryData(['music', 'recording', id], updated);
          void qc.invalidateQueries({ queryKey: ['music', 'work', updated.workId] });
          let next = await musicService.timing(id);
          // Sürüm değişince sunucu kaydın zamanlarını siler; kayıtlı olanlar yeni satırlarına geri yazılır.
          const edited = new Set(edits.flatMap((e) => e.rows));
          const old = v.lines.flatMap((l, i): LineMark[] => {
            const m = order[i].repeat ? undefined : base[order[i].row];
            return m?.start != null ? [{ ...m, lineId: l.id, end: lineEnd(base, order[i].row, duration), words: edited.has(order[i].row) ? [] : m.words }] : [];
          });
          if (old.length) {
            try { next = await musicService.saveTiming(id, next.lockVersion, toSaveLines(old, duration)); } catch (e) {
              enqueueSnackbar(`Eski zamanlar yeni sürüme taşınamadı. ${musicError(e)}`, { variant: 'warning' });
            }
          }
          if (loadedLock != null) localStorage.removeItem(draftKey(id, loadedLock));
          qc.setQueryData(['music', 'timing', id], next);
          load(next);
          if (rows) apply((m) => applyFinal(m, v.lines.map((l) => l.id), rows));
        } catch (e) {
          if (!linked) await musicService.deleteLyricVersion(copy.id).catch(() => undefined);
          throw e;
        }
      } else {
        const ids = current.lines.map((l) => l.id);
        if (baseSaved) {
          pendingAuto.current = rows && { ids, rows };
          await reloadLyrics(true);
        } else if (rows) apply((m) => applyFinal(m, ids, rows));
      }
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
      if (baseSaved) { pendingAuto.current = null; await reloadLyrics(true); }
      return;
    } finally { setAutoSaving(false); }
    // Söz değiştiyse eski yanıtın satır numaraları tutmaz; değişmediyse de iş bitmiştir.
    localStorage.removeItem(autoAnswerKey(id));
    setAutoOpen(false);
    setSel({ line: 0, word: null, edge: 'start' });
    const text = own ? 'Bu kayda özel söz sürümü oluşturuldu.' : fixesBase ? 'Söz düzeltildi.' : '';
    enqueueSnackbar([text, rows ? 'Zamanlar stüdyoya yazıldı. Dinleyip düzeltin, sonra kaydedin.' : ''].filter(Boolean).join(' '), { variant: 'info' });
  };

  /** Yazılı söz kayda ait değil: duyulan söz yeni sürüm olur ve bu kayda bağlanır; zamanlar kaydedilmemiş değişiklik olarak gelir. */
  const applyHeard = async (h: HeardLyric) => {
    if (!recording) return;
    setAutoSaving(true);
    try {
      const created = await musicService.createLyricVersion(recording.workId, { label: h.label, baseScript: h.script });
      let v: LyricVersion;
      let updated: Recording;
      try {
        v = await musicService.saveStudio(created.id, created.updatedAt, h.texts.map((t) => (h.script === 'cyrl' ? { orig: t } : { latn: t })));
        updated = await musicService.updateRecording(recording.id, withLyrics(recording, v.id));
      } catch (e) {
        await musicService.deleteLyricVersion(created.id).catch(() => undefined);
        throw e;
      }
      // Bundan sonrası bağlama yapıldıktan sonradır; hata olursa söz kalır.
      if (h.makeDefault) {
        try { v = await musicService.makeDefaultLyricVersion(v.id); } catch (e) {
          enqueueSnackbar(`Söz bu kayda bağlandı ama şarkının esas sözü yapılamadı. ${musicError(e)}`, { variant: 'warning' });
        }
      }
      if (loadedLock != null) localStorage.removeItem(draftKey(id, loadedLock));
      localStorage.removeItem(autoAnswerKey(id));
      setAutoOpen(false);
      setLoopLine(false);
      setSel({ line: 0, word: null, edge: 'start' });
      qc.setQueryData(['music', 'lyric-version', v.id], v);
      qc.setQueryData(['music', 'recording', id], updated);
      void qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', v.workId] });
      void qc.invalidateQueries({ queryKey: ['music', 'recordings', v.workId] });
      void qc.invalidateQueries({ queryKey: ['music', 'work', v.workId] });
      const next = await musicService.timing(id);
      qc.setQueryData(['music', 'timing', id], next);
      load(next);
      const ids = v.lines.map((l) => l.id);
      apply((m) => applyFinal(m, ids, h.rows));
      enqueueSnackbar('Duyulan söz bu kayda bağlandı. Zamanları dinleyip kontrol edin, sonra yayınlayın.', { variant: 'success' });
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
      void qc.invalidateQueries({ queryKey: ['music', 'timing', id] });
    } finally { setAutoSaving(false); }
  };

  const requestSwitchLyrics = (nextVersionId: string | null) => {
    if (nextVersionId === (recording?.lyricVersionId ?? null)) return;
    if (nextVersionId === null || timedCount > 0 || dirty) {
      setPendingLyricTarget(nextVersionId);
      return;
    }
    linkLyrics.mutate(nextVersionId);
  };

  const handleEditLine = (index: number, patch: { text: string; other: string; pron: string; section: string }) => {
    if (!version) return;
    const isCyrl = version.baseScript === 'cyrl';
    const next = toLineInputs(version).map((l, i) => (i !== index ? l : {
      ...l,
      section: patch.section,
      latn: (isCyrl ? patch.other : patch.text).trim() || null,
      orig: (isCyrl ? patch.text : patch.other).trim() || null,
      pron: patch.pron.trim() || null,
    }));
    saveLinesMut.mutate({ lines: next, msg: 'Satır güncellendi' });
  };

  const handleInsertLine = (afterIndex: number, patch: { text: string; section: string }) => {
    if (!version) return;
    const isCyrl = version.baseScript === 'cyrl';
    const added: LineInput = {
      section: patch.section,
      latn: isCyrl ? null : patch.text.trim(),
      orig: isCyrl ? patch.text.trim() : null,
      pron: null, tr: null, en: null,
    };
    const all = toLineInputs(version);
    const next = [...all.slice(0, afterIndex + 1), added, ...all.slice(afterIndex + 1)];
    saveLinesMut.mutate({ lines: next, msg: 'Satır eklendi' });
  };

  const handleDeleteLine = (index: number) => {
    if (!version) return;
    const next = toLineInputs(version).filter((_, i) => i !== index);
    saveLinesMut.mutate({ lines: next, msg: 'Söz satırı kaldırıldı' });
  };

  const handleDeleteLines = async (indices: number[]) => {
    if (!version) return;
    const drop = new Set(indices);
    await saveLinesMut.mutateAsync({ lines: toLineInputs(version).filter((_, i) => !drop.has(i)), msg: `${indices.length} satır sözden silindi` });
  };
  /** Satırı seçer ve sesi önceki zamanlı satıra getirir; satır başlayınca Enter'a basmak yeter. */
  const goUntimed = (index: number) => {
    setSel({ line: index, word: null, edge: 'start' });
    const before = marks.slice(0, index).reverse().find((m) => m.start != null)?.start;
    seek(before ?? 0);
    waveRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const previewLines: PreviewLine[] = useMemo(() => (timing?.lines ?? []).map((l) => ({
    orig: l.text, pron: l.pron, words: l.words, pronWords: l.pronWords,
    tr: version?.lines.find((v) => v.id === l.lineId)?.tr?.text,
  })), [timing, version]);

  if (recordingError || timingError) {
    return <PageContainer><Alert severity="error">{musicError(recordingError ?? timingError, 'Zamanlama açılamadı')}</Alert></PageContainer>;
  }

  const title = work?.title ?? '';
  const baseFile = work?.slug || id;
  const activeTimedLine = timing?.lines[safeLine];
  const activeMark = marks[safeLine];
  const linkable = versions.filter((v) => v.lines > 0);
  const defaultPick = (linkable.find((v) => v.id === pickedVersion) ?? linkable.find((v) => v.workDefault) ?? linkable[0])?.id ?? '';

  const publishBlocked = !!draft || save.isPending || previewed.isPending || publish.isPending || linkLyrics.isPending
    || saveLinesMut.isPending || autoSaving || !!conflict || refreshLyrics;
  // Yayındayken anahtar kaldırma ve önceki sürümler içindir; yayına almak ve güncellemek tek düğme.
  const publishControls = recording ? (
    <>
      {live ? <QuickPublish work={work} recording={recording} disabled={dirty || publishBlocked} /> : null}
      {canRights && work && work.status !== 'archived' ? (
        <Button variant="contained" disabled={publishBlocked || (dirty && (!canEdit || errors.length > 0 || loadedLock == null))}
          onClick={() => void publishNow()}>
          {publish.isPending ? 'Yayınlanıyor…' : live ? (dirty ? 'Kaydet ve Yayınla' : 'Değişiklikleri Yayınla') : dirty ? 'Kaydet ve Yayına Al' : 'Yayına Al'}
        </Button>
      ) : null}
    </>
  ) : null;

  return (
    <PageContainer>
      <PageHeader
        title={title ? `${title}: Kayıt & Söz Zamanlama` : 'Kayıt & Söz Zamanlama'}
        loading={recordingLoading || (hasLyrics && !timing)}
        breadcrumbs={[
          { label: 'NartMusic', href: '/music' },
          { label: 'Şarkılar', href: '/music/works' },
          { label: title || 'Şarkı', href: recording ? `/music/works/${recording.workId}?sekme=kayitlar` : undefined },
          { label: 'Kayıt Stüdyosu' },
        ]}
        actions={!timing ? publishControls : undefined}
      />
      {timing && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap
            sx={{ position: { xs: 'static', md: 'sticky' }, top: 64, zIndex: 4, bgcolor: 'background.paper', borderRadius: 1, p: 1, mb: 1 }}>
            {publishControls}
            <Chip
              size="small"
              variant="outlined"
              color={timing.status === 'previewed' && !dirty ? 'success' : dirty ? 'warning' : 'default'}
              label={timing.status === 'previewed' && !dirty ? 'Önizlendi' : dirty ? 'Kaydedilmemiş Değişiklik' : 'Taslak'}
            />
            <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={(e) => setExportAnchor(e.currentTarget)}>
              Dışa Aktar
            </Button>
            <Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseFile}.lrc`, exportTimingLrc(timing, marks, duration, true, title)); }}>
                Enhanced LRC (Kelime zamanlı)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseFile}-line.lrc`, exportTimingLrc(timing, marks, duration, false, title)); }}>
                Standart LRC (Satır zamanlı)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseFile}.srt`, exportTimingSrt(timing, marks, duration, true)); }}>
                SRT Altyazı (.srt)
              </MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); downloadTextFile(`${baseFile}.json`, exportTimingJson(timing, marks, duration, work, version), 'application/json'); }}>
                Wered JSON (.json)
              </MenuItem>
            </Menu>
            {canEdit ? (
              <>
                <Button variant="outlined" disabled={!dirty || save.isPending || publish.isPending || errors.length > 0 || loadedLock == null}
                  onClick={() => save.mutate(loadedLock!)}>Kaydet</Button>
                {timing.status !== 'previewed' || dirty ? (
                  <Button variant="outlined"
                    disabled={dirty || publish.isPending || !allTimed || errors.length > 0 || previewed.isPending}
                    onClick={() => previewed.mutate()}>Önizledim, Onayla</Button>
                ) : null}
              </>
            ) : null}
          </Stack>
      )}

      {recording && !hasLyrics ? (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Stack spacing={2}>
            <Box>
              <Typography variant="h6" fontWeight={700}>{linkable.length ? 'Söz bu kayda bağlı değil' : 'Bu şarkının sözü henüz yok'}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {linkable.length ? 'Sözü bağlayın, sonra satırları zamanlayın.' : 'Önce şarkının Sözler sekmesinden sözü ekleyin, sonra buraya dönüp zamanlayın.'}
              </Typography>
            </Box>
            {canEdit ? (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} flexWrap="wrap" useFlexGap>
                {linkable.length ? (
                  <>
                    {linkable.length > 1 ? (
                      <TextField select size="small" label="Söz sürümü seçin" value={defaultPick}
                        onChange={(e) => setPickedVersion(e.target.value)} sx={{ minWidth: 260 }}>
                        {linkable.map((v) => (
                          <MenuItem key={v.id} value={v.id}>
                            {v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır · {SCRIPT_LABEL[v.baseScript] ?? v.baseScript}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : null}
                    <Button variant="contained" disabled={!defaultPick || linkLyrics.isPending} onClick={() => linkLyrics.mutate(defaultPick)}>Sözü Bağla</Button>
                  </>
                ) : (
                  <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to={`/music/works/${recording.workId}?sekme=sozler`}>Söz Ekle</Button>
                )}
                <Button component={RouterLink} to={`/music/works/${recording.workId}?sekme=kayitlar`}>Şarkıya Dön</Button>
              </Stack>
            ) : null}
          </Stack>
        </Paper>
      ) : !timing ? <LinearProgress /> : (
        <Stack spacing={2}>
          {/* Söz Sürümü Bağlantı ve Hızlı İşlem Çubuğu */}
          <Paper variant="outlined" sx={{ px: 2, py: 1.25 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} justifyContent="space-between">
              <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                {canEdit && versions.length > 0 ? (
                  <TextField select size="small" label="Bağlı söz sürümü" value={recording?.lyricVersionId ?? ''}
                    disabled={linkLyrics.isPending || save.isPending || previewed.isPending}
                    onChange={(e) => requestSwitchLyrics(e.target.value || null)} sx={{ minWidth: 250 }}>
                    {versions.map((v) => (
                      <MenuItem key={v.id} value={v.id}>
                        {v.label}{v.workDefault ? ' (esas)' : ''} · {v.lines} satır · {SCRIPT_LABEL[v.baseScript] ?? v.baseScript}
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  <Typography variant="body2" fontWeight={600}>
                    Söz: {version?.label ?? '—'}{version ? ` · ${SCRIPT_LABEL[version.baseScript] ?? version.baseScript}` : ''}
                  </Typography>
                )}
                <Chip size="small" variant="outlined" label={`${timedCount}/${marks.length} satır zamanlı`} />
              </Stack>
              {canEdit ? (
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Button size="small" variant="outlined" startIcon={<EditIcon />}
                    disabled={!work || !version || save.isPending || previewed.isPending || !!draft}
                    onClick={() => { wsRef.current?.pause(); setLyricsDirty(false); setEditLyrics(version ?? null); }}>
                    Toplu Düzenle / İçe Aktar
                  </Button>
                  <Button size="small" variant="outlined"
                    disabled={!marks.length || save.isPending || previewed.isPending || !!draft || loadedLock == null}
                    onClick={() => { wsRef.current?.pause(); setLrcOpen(true); }}>
                    LRC ile Zamanla
                  </Button>
                  {timedCount ? (
                    <Button size="small" variant="outlined" startIcon={<AutoFixIcon />}
                      disabled={!version || !marks.length || save.isPending || previewed.isPending || !!draft}
                      onClick={() => { wsRef.current?.pause(); setAutoOpen(true); }}>
                      Otomatik Zamanla
                    </Button>
                  ) : null}
                  <Button size="small" color="error" startIcon={<LinkOffIcon />}
                    disabled={linkLyrics.isPending || save.isPending || previewed.isPending}
                    onClick={() => requestSwitchLyrics(null)}>
                    Sözü Kaldır
                  </Button>
                </Stack>
              ) : null}
            </Stack>
          </Paper>

          {canEdit ? (
            <Typography variant="body2" color="text.secondary">
              {timing.status === 'previewed' && !dirty
                ? `Önizlendi${timing.previewedAt ? `, ${fmtDateTime(timing.previewedAt)}` : ''}. ${live ? 'Yaptığınız değişiklik yayınlayınca dinleyiciye ulaşır.' : 'Kayıt bu haliyle yayına alınabilir.'}`
                : errors.length > 0 ? `Kaydetmeden önce ${errors.length} hatayı düzeltin (sağdaki Kontrol listesi).`
                  : !timing.lines.length ? 'Önce şarkının sözünü ekleyin.'
                  : !allTimed ? `${timing.lines.length - timedCount} satırın başlangıcı yok. Bütün satırlar zamanlanınca önizleyip onaylayın.`
                    : dirty ? 'Değişiklikleri kaydedin, sonra sesi baştan dinleyip onaylayın.'
                      : 'Sesi baştan sona önizlemede dinleyin; doğruysa "Önizledim, Onayla" deyin. İsteğe bağlıdır, yayını durdurmaz.'}
            </Typography>
          ) : null}

          {draft ? (
            <Alert severity="info" action={(
              <Stack direction="row" spacing={1}>
                <Button color="inherit" size="small" onClick={() => { apply(() => draft.marks); setDraft(null); }}>Geri Yükle</Button>
                <Button color="inherit" size="small" onClick={() => { localStorage.removeItem(draftKey(id, loadedLock!)); setDraft(null); }}>Sil</Button>
              </Stack>
            )}>
              Bu tarayıcıda kaydedilmemiş bir taslak var ({fmtDateTime(draft.at)}).
            </Alert>
          ) : null}
          {untimed.length ? (
            <UntimedPanel ref={untimedRef} lines={untimed} open={showUntimed} onToggle={() => setShowUntimed((v) => !v)} onGo={goUntimed} onDelete={handleDeleteLines}
              canDelete={canEdit && !!version} otherRecordings={version?.usedByRecordings.filter((r) => r !== id).length ?? 0}
              busy={saveLinesMut.isPending || save.isPending || publish.isPending || previewed.isPending || autoSaving || refreshLyrics || !!draft || !!conflict} />
          ) : null}
          {/* Zamanlanmamış satır uyarısı yukarıdaki listede. */}
          {timing.warnings.filter((w) => !w.endsWith('satır zamanlanmamış.')).map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
          {audioError ? <Alert severity="error">{musicError(audioError, 'Ses açılamadı')}</Alert> : null}

          {canEdit && !timing.lines.length ? (
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6" fontWeight={700}>Bu şarkının sözü henüz yok</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Sözü şarkının Sözler sekmesinden ekleyin, sonra buraya dönüp zamanlayın.
                  </Typography>
                </Box>
                <Button variant="contained" size="large" startIcon={<AddIcon />} sx={{ flexShrink: 0 }} component={RouterLink}
                  to={`/music/works/${recording?.workId}?sekme=sozler&surum=${recording?.lyricVersionId}`}>Söz Ekle</Button>
              </Stack>
            </Paper>
          ) : null}

          {canEdit && marks.length > 0 && timedCount === 0 && !draft ? (
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6" fontWeight={700}>Bu şarkı henüz zamanlanmadı</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Yapay zekâ satırların zamanını bulsun, siz kontrol edin. Elle yapmak isterseniz şarkıyı çalıp her satırın başında Enter'a basın.
                  </Typography>
                </Box>
                <Button variant="contained" size="large" startIcon={<AutoFixIcon />} sx={{ flexShrink: 0 }} disabled={!version || save.isPending}
                  onClick={() => { wsRef.current?.pause(); setAutoOpen(true); }}>Otomatik Zamanla</Button>
              </Stack>
            </Paper>
          ) : null}

          {/* Dalga Formu & Transport */}
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Box ref={waveRef} sx={{ minHeight: 146 }} />
            {!ready && audioUrl ? <LinearProgress sx={{ mt: 1 }} /> : null}
            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.5} alignItems={{ lg: 'center' }} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Tooltip title="-2 sn">
                  <span>
                    <IconButton size="small" disabled={!ready} onClick={() => seek(nowMs() - 2000)} aria-label="2 saniye geri">
                      <ReplayIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <IconButton color="primary" onClick={() => wsRef.current?.playPause()} disabled={!ready} aria-label={playing ? 'Durdur' : 'Çal'}>
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </IconButton>
                <Tooltip title="+2 sn">
                  <span>
                    <IconButton size="small" disabled={!ready} onClick={() => seek(nowMs() + 2000)} aria-label="2 saniye ileri">
                      <ForwardIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <TimeReadout clock={clock} durationMs={duration} />
              </Stack>

              <ToggleButtonGroup size="small" exclusive value={rate} onChange={(_, v) => v && setRate(v)}>
                {[0.5, 0.75, 1, 1.25, 1.5].map((r) => <ToggleButton key={r} value={r}>{r}x</ToggleButton>)}
              </ToggleButtonGroup>

              <Tooltip title="Seçili satırı sürekli tekrarla (kelime ince ayarı için)">
                <ToggleButton
                  size="small"
                  value="loop"
                  selected={loopLine}
                  disabled={activeStart == null}
                  onChange={() => setLoopLine((v) => !v)}
                >
                  <RepeatIcon fontSize="small" sx={{ mr: 0.5 }} />Satır Döngüsü
                </ToggleButton>
              </Tooltip>

              <FormControlLabel
                control={<Switch size="small" checked={autoFollow} onChange={(e) => setAutoFollow(e.target.checked)} />}
                label={<Typography variant="caption">Otomatik takip</Typography>}
              />

              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 190 }}>
                <Typography variant="caption" color="text.secondary">Yakınlık</Typography>
                <Slider size="small" min={20} max={400} value={zoom} onChange={(_, v) => setZoom(v as number)} />
              </Stack>

              <Box sx={{ flex: 1 }} />
              <Stack direction="row" spacing={0.5}>
                <Tooltip title="Geri al (Ctrl+Z)"><span><IconButton disabled={!history.past.length} onClick={() => setHistory(undo)}><UndoIcon /></IconButton></span></Tooltip>
                <Tooltip title="Yinele (Ctrl+Y)"><span><IconButton disabled={!history.future.length} onClick={() => setHistory(redo)}><RedoIcon /></IconButton></span></Tooltip>
              </Stack>
            </Stack>
          </Paper>

          {/* Aktif Satır Odak & Dokunmatik Canlı Senkron Çubuğu */}
          {canEdit && activeTimedLine ? (
            <Paper variant="outlined" sx={{ p: 2, borderColor: 'primary.light' }}>
              <Stack spacing={1.5}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">
                    Seçili satır #{safeLine + 1}{sel.word != null ? ` · Kelime #${sel.word + 1}: "${activeTimedLine.words[sel.word] ?? ''}"` : ''}
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{activeTimedLine.text}</Typography>
                  {activeTimedLine.pron ? (
                    <Typography variant="body2" color="text.secondary">{activeTimedLine.pron}</Typography>
                  ) : null}
                </Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button variant="contained" size="small" startIcon={<FlagIcon />} disabled={!ready} onClick={actionLineStartAdvance}>
                    Başlangıcı işaretle ve ilerle (Enter)
                  </Button>
                  <Button variant="outlined" size="small" disabled={!ready || activeTimedLine.words.length === 0} onClick={actionWordAdvance}>
                    Kelime İşaretle (K)
                  </Button>
                  <Button variant="outlined" size="small" disabled={!ready} onClick={actionLineEndHold}>
                    Satır Sonu (E)
                  </Button>
                  <Tooltip title="Satırın başı ile sonu arasındaki süreye kelimeleri uzunluklarına göre eşit dağıtır">
                    <span>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<AutoFixIcon />}
                        disabled={!activeMark || activeMark.start == null || activeTimedLine.words.length === 0}
                        onClick={actionDistributeWords}
                      >
                        Kelimeleri Dağıt
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip title="Seçili satırın ve ardından gelen satırların zamanını siler. Yalnız bu satır için Shift+R">
                    <span>
                      <Button variant="outlined" color="warning" size="small" startIcon={<RestartIcon />}
                        disabled={!marks.slice(safeLine).some((m) => m.start != null)} onClick={() => actionReset(false)}>
                        Buradan Sıfırla (R)
                      </Button>
                    </span>
                  </Tooltip>
                </Stack>
              </Stack>
            </Paper>
          ) : null}

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 3fr) minmax(320px, 2fr)' }, gap: 2, alignItems: 'start' }}>
            <LinesPanel
              marks={marks}
              timing={timing}
              version={version ?? null}
              duration={duration}
              sel={sel}
              activePlaybackLine={activePlaybackLine}
              canEdit={canEdit && !!version}
              busy={saveLinesMut.isPending}
              onSelect={(t) => {
                setSel(t);
                const s = t.word != null ? marks[t.line].words[t.word].s
                  : t.edge === 'end' ? lineEnd(marks, t.line, duration) : marks[t.line].start;
                if (s != null) seek(s);
              }}
              onClear={(i, wordsOnly) => apply((m) => (wordsOnly ? clearWords(m, i) : clearLine(m, i)))}
              onEditLine={handleEditLine}
              onInsertLine={handleInsertLine}
              onDeleteLine={(i) => {
                if (marks[i]?.start != null) setPendingDeleteLine(i);
                else handleDeleteLine(i);
              }}
            />
            <Stack spacing={2}>
              <TimingPreview clock={clock} marks={marks} lines={previewLines} durationMs={duration} />
              {issues.length ? (
                <Paper variant="outlined" sx={{ p: 2, maxHeight: 220, overflow: 'auto' }}>
                  <Typography fontWeight={600} gutterBottom>Kontrol ({errors.length} hata, {issues.length - errors.length} uyarı)</Typography>
                  {issues.map((i, k) => (
                    <Typography key={k} variant="body2" color={i.level === 'error' ? 'error' : 'warning.main'} sx={{ cursor: 'pointer' }}
                      onClick={() => setSel({ line: i.line, word: i.word, edge: 'start' })}>{i.message}</Typography>
                  ))}
                </Paper>
              ) : null}
              {canEdit ? (
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Stack direction="row" alignItems="center" sx={{ cursor: 'pointer' }} onClick={() => setShowShift((v) => !v)}>
                    <Typography fontWeight={600} sx={{ flex: 1 }}>Toplu Zaman Kaydırma</Typography>
                    <ExpandIcon sx={{ transform: showShift ? 'rotate(180deg)' : 'none', transition: 'transform .2s', color: 'text.secondary' }} />
                  </Stack>
                  {showShift ? <BulkShift selected={sel.line} count={marks.length} onShift={(d, lines) => apply((m) => shift(m, d, lines))} /> : null}
                </Paper>
              ) : null}
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack direction="row" alignItems="center" sx={{ cursor: 'pointer' }} onClick={() => setShowKeys((v) => !v)}>
                  <Typography fontWeight={600} sx={{ flex: 1 }}>Klavye Kısayolları</Typography>
                  <ExpandIcon sx={{ transform: showKeys ? 'rotate(180deg)' : 'none', transition: 'transform .2s', color: 'text.secondary' }} />
                </Stack>
                {showKeys && SHORTCUTS.map(([k, v]) => (
                  <Stack key={k} direction="row" spacing={1} sx={{ mt: 0.5 }}>
                    <Typography variant="body2" sx={{ minWidth: 130, fontWeight: 600 }}>{k}</Typography>
                    <Typography variant="body2" color="text.secondary">{v}</Typography>
                  </Stack>
                ))}
              </Paper>
            </Stack>
          </Box>
        </Stack>
      )}

      <ConfirmDialog
        open={pendingLyricTarget !== undefined}
        onClose={() => setPendingLyricTarget(undefined)}
        onConfirm={() => { if (pendingLyricTarget !== undefined) linkLyrics.mutate(pendingLyricTarget); }}
        title={pendingLyricTarget === null ? 'Kayıttan Sözü Kaldır' : 'Söz Sürümünü Değiştir'}
        message={pendingLyricTarget === null
          ? 'Bu kayıttan söz bağlantısı kaldırılacak ve kaydın zamanlaması silinecek. Söz sürümü şarkıda kalmaya devam eder.'
          : 'Söz sürümü değiştirildiğinde bu kaydın mevcut zamanlaması sıfırlanır. Devam edilsin mi?'}
        confirmText={pendingLyricTarget === null ? 'Sözü Kaldır' : 'Değiştir'}
        severity={pendingLyricTarget === null ? 'error' : 'warning'}
        loading={linkLyrics.isPending}
      />

      <ConfirmDialog
        open={pendingDeleteLine !== null}
        onClose={() => setPendingDeleteLine(null)}
        onConfirm={() => { if (pendingDeleteLine !== null) handleDeleteLine(pendingDeleteLine); }}
        title="Söz Satırını Sil"
        message={pendingDeleteLine !== null
          ? `${pendingDeleteLine + 1}. satır (“${timing?.lines[pendingDeleteLine]?.text ?? ''}”) ve zamanlaması söz sürümünden silinecek.`
          : ''}
        confirmText="Satırı Sil"
        severity="error"
        loading={saveLinesMut.isPending}
      />

      <Dialog open={refreshLyrics}>
        <DialogTitle>Sözler kaydedildi</DialogTitle>
        <DialogContent>{refreshFailed ? 'Zamanlama yenilenemedi.' : 'Zamanlama güncelleniyor…'}</DialogContent>
        {refreshFailed && <DialogActions><Button onClick={() => void reloadLyrics()}>Tekrar dene</Button></DialogActions>}
      </Dialog>
      {lrcOpen && canEdit && timing && <LrcTimingDialog timing={timing} marks={marks}
        onListen={ms => { seek(ms); void wsRef.current?.play(); }}
        onClose={() => { wsRef.current?.pause(); setLrcOpen(false); }}
        onApply={next => {
          wsRef.current?.pause();
          apply(() => next);
          setLrcOpen(false);
          enqueueSnackbar('LRC zamanları stüdyoya aktarıldı. Dinleyip kontrol ettikten sonra kaydedin.', { variant: 'success' });
        }} />}
      {autoOpen && canEdit && !draft && version && timing?.lines.length && loadedLock != null ? (
        <AutoTimingDialog
          recordingId={id} timing={timing} marks={marks} durationMs={duration} audioUrl={audioUrl} fileName={baseFile} saving={autoSaving}
          otherRecordings={version.usedByRecordings.filter((r) => r !== id).length}
          onListen={(ms) => { seek(ms); void wsRef.current?.play(); }}
          onStop={() => wsRef.current?.pause()}
          versionLabel={version.label} dirty={dirty} clock={clock} playing={playing} onToggle={() => void wsRef.current?.playPause()}
          onApply={(rows, edits, label) => void applyAuto(rows, edits, label)} onUseHeard={(h) => void applyHeard(h)} onClose={() => { wsRef.current?.pause(); setAutoOpen(false); }}
        />
      ) : null}
      {editLyrics && work && (
        <Dialog open maxWidth="lg" fullWidth onClose={closeLyrics}>
          <DialogTitle>Sözleri düzenle · {work.title}</DialogTitle>
          <DialogContent dividers>
            <VersionEditor studio recordingId={id} work={work} version={editLyrics} initialLineId={activeTimedLine?.lineId}
              onDirty={setLyricsDirty} onSaved={(updated) => {
                qc.setQueryData(['music', 'lyric-version', updated.id], updated);
                void qc.invalidateQueries({ queryKey: ['music', 'lyric-versions', updated.workId] });
                void qc.invalidateQueries({ queryKey: ['music', 'recordings', updated.workId], refetchType: 'none' });
                void qc.invalidateQueries({ queryKey: ['music', 'timing'], refetchType: 'none' });
                setEditLyrics(null);
                void reloadLyrics();
              }} />
          </DialogContent>
          <DialogActions><Button onClick={closeLyrics}>Kapat</Button></DialogActions>
        </Dialog>
      )}
      {conflict ? (
        <Dialog open onClose={() => setConflict(null)} maxWidth="sm" fullWidth>
          <DialogTitle>Zamanlama Başka Biri Tarafından Kaydedildi</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Siz bu sayfayı açtıktan sonra zamanlama yeniden kaydedildi. Sunucudaki hâlde {diffCount(base, conflict, duration)} satır sizin
              açtığınız hâlden farklı; sizin değişikliğinizde {diffCount(marks, conflict, duration)} satır sunucudakinden farklı.
            </DialogContentText>
            <DialogContentText sx={{ mt: 1.5 }}>
              Sunucudakini yüklerseniz sizin hâliniz bu tarayıcıda taslak olarak kalır ve geri yükleyebilirsiniz.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConflict(null)}>Vazgeç</Button>
            <Button onClick={() => takeServer(conflict)}>Sunucudakini Yükle</Button>
            <Button color="warning" variant="contained" disabled={save.isPending} onClick={() => save.mutate(conflict.lockVersion)}>
              Benimkini Kaydet
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </PageContainer>
  );
}

function diffCount(mine: Marks, server: Timing, duration?: number | null): number {
  const theirs = marksFrom(server.lines.map((l) => ({ ...l, wordCount: l.words.length })));
  const a = new Map(toSaveLines(mine, duration).map((l) => [l.lineId, JSON.stringify(l)]));
  const b = new Map(toSaveLines(theirs, duration).map((l) => [l.lineId, JSON.stringify(l)]));
  const ids = new Set([...a.keys(), ...b.keys()]);
  let n = 0;
  ids.forEach((k) => { if (a.get(k) !== b.get(k)) n++; });
  return n;
}

function TimeReadout({ clock, durationMs }: { clock: ReturnType<typeof createClock>; durationMs?: number | null }) {
  const t = useClock(clock);
  return <Typography sx={{ fontVariantNumeric: 'tabular-nums', minWidth: 135, fontSize: 13, fontWeight: 600 }}>{fmtMs(t)} / {fmtMs(durationMs ?? 0)}</Typography>;
}

const toLineInputs = (v: LyricVersion): LineInput[] => v.lines.map((l) => ({
  id: l.id,
  section: l.section,
  orig: l.orig?.text ?? null,
  latn: l.latn?.text ?? null,
  pron: l.pron?.text ?? null,
  tr: l.tr?.text ?? null,
  en: l.en?.text ?? null,
}));

/** Satırı yalnız listenin içinde görünür yapar; scrollIntoView sayfayı da kaydırıp dalga formunu yerinden oynatıyordu. */
function revealRow(panel: HTMLElement | null, row: HTMLElement | null, behavior: ScrollBehavior = 'auto') {
  if (!panel || !row) return;
  const p = panel.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const by = r.top < p.top ? r.top - p.top : r.bottom > p.bottom ? r.bottom - p.bottom : 0;
  if (by) panel.scrollBy({ top: by, behavior });
}

function LinesPanel({
  marks, timing, version, duration, sel, activePlaybackLine, canEdit, busy,
  onSelect, onClear, onEditLine, onInsertLine, onDeleteLine,
}: {
  marks: Marks; timing: Timing; version: LyricVersion | null; duration?: number | null;
  sel: Target; activePlaybackLine: number | null; canEdit: boolean; busy: boolean;
  onSelect: (t: Target) => void;
  onClear: (i: number, wordsOnly: boolean) => void;
  onEditLine: (i: number, patch: { text: string; other: string; pron: string; section: string }) => void;
  onInsertLine: (afterIndex: number, patch: { text: string; section: string }) => void;
  onDeleteLine: (i: number) => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const selRef = useRef<HTMLDivElement | null>(null);
  const playRef = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState<{ index: number; text: string; other: string; pron: string; section: string } | null>(null);
  const [insertingAfter, setInsertingAfter] = useState<{ after: number; text: string; section: string } | null>(null);
  const [rowMenu, setRowMenu] = useState<{ index: number; anchor: HTMLElement } | null>(null);

  useEffect(() => { revealRow(panelRef.current, selRef.current); }, [sel.line]);
  useEffect(() => {
    if (activePlaybackLine != null) revealRow(panelRef.current, playRef.current, 'smooth');
  }, [activePlaybackLine]);
  useEffect(() => {
    if (!busy) { setEditing(null); setInsertingAfter(null); }
  }, [version?.updatedAt, busy]);

  const isCyrl = timing.baseScript === 'cyrl';
  const startEdit = (i: number) => {
    const l = timing.lines[i];
    const vl = version?.lines[i];
    setInsertingAfter(null);
    setEditing({
      index: i,
      text: l.text,
      other: (isCyrl ? vl?.latn?.text : vl?.orig?.text) ?? '',
      pron: vl?.pron?.text ?? l.pron ?? '',
      section: l.section ?? 'verse',
    });
  };
  const submitEdit = () => {
    if (!editing || (!editing.text.trim() && !editing.other.trim())) return;
    onEditLine(editing.index, editing);
  };
  const submitInsert = () => {
    if (!insertingAfter || !insertingAfter.text.trim()) return;
    onInsertLine(insertingAfter.after, insertingAfter);
  };

  const renderInsertBox = () => (
    <Box onClick={(e) => e.stopPropagation()} sx={{ px: 2, py: 1.5, bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
        <TextField select size="small" value={insertingAfter!.section}
          onChange={(e) => setInsertingAfter((cur) => cur && { ...cur, section: e.target.value })} sx={{ minWidth: 130 }}>
          {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
        </TextField>
        <TextField size="small" fullWidth autoFocus placeholder={`${isCyrl ? 'Kiril' : 'Latin'} yeni dize yazın…`}
          value={insertingAfter!.text}
          onChange={(e) => setInsertingAfter((cur) => cur && { ...cur, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitInsert(); }
            else if (e.key === 'Escape') setInsertingAfter(null);
          }} />
        <Button size="small" variant="contained" disabled={busy || !insertingAfter!.text.trim()} onClick={submitInsert}>Ekle</Button>
        <Button size="small" disabled={busy} onClick={() => setInsertingAfter(null)}>Vazgeç</Button>
      </Stack>
    </Box>
  );

  return (
    <Paper ref={panelRef} variant="outlined" sx={{ maxHeight: '62vh', overflow: 'auto' }}>
      {timing.lines.length === 0 && !insertingAfter ? (
        <Box sx={{ p: 3, textAlign: 'center' }}>
          <Typography color="text.secondary" sx={{ mb: 1.5 }}>Bu söz sürümünde henüz satır yok.</Typography>
          {canEdit ? (
            <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setInsertingAfter({ after: -1, text: '', section: 'verse' })}>
              İlk Satırı Ekle
            </Button>
          ) : null}
        </Box>
      ) : null}

      {insertingAfter?.after === -1 ? renderInsertBox() : null}

      {timing.lines.map((l, i) => {
        const m = marks[i];
        if (!m) return null;
        const active = i === sel.line;
        const singing = i === activePlaybackLine;
        const end = lineEnd(marks, i, duration);
        const isEditing = editing?.index === i;

        return (
          <Box key={l.lineId}>
            <Box
              ref={(el: HTMLDivElement | null) => {
                if (active) selRef.current = el;
                if (singing) playRef.current = el;
              }}
              onClick={() => !isEditing && onSelect({ line: i, word: null, edge: 'start' })}
              sx={{
                px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', cursor: isEditing ? 'default' : 'pointer',
                bgcolor: active ? 'action.selected' : singing ? 'action.hover' : undefined,
                borderLeft: 3, borderLeftColor: active ? 'primary.main' : singing ? 'success.main' : 'transparent',
              }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 22 }}>{i + 1}</Typography>
                {!isEditing && l.section && l.section !== 'verse' ? <Chip size="small" label={SECTION_LABEL[l.section] ?? l.section} /> : null}
                <MarkChip label={m.start != null ? fmtMs(m.start) : 'başlangıç yok'} on={active && sel.word == null && sel.edge === 'start'}
                  onClick={(e) => { e.stopPropagation(); onSelect({ line: i, word: null, edge: 'start' }); }} />
                <Typography variant="caption" color="text.secondary">→</Typography>
                <MarkChip label={end != null ? `${fmtMs(end)}${m.end == null ? ' (otomatik)' : ''}` : ''} on={active && sel.word == null && sel.edge === 'end'}
                  onClick={(e) => { e.stopPropagation(); onSelect({ line: i, word: null, edge: 'end' }); }} />
                <Box sx={{ flex: 1 }} />
                {canEdit && !isEditing ? (
                  <Stack direction="row" spacing={0.25} alignItems="center" onClick={(e) => e.stopPropagation()}>
                    <Tooltip title="Satır sözünü düzenle">
                      <IconButton size="small" disabled={busy} onClick={() => startEdit(i)} aria-label={`${i + 1}. satırı düzenle`}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Satır işlemleri">
                      <IconButton size="small" disabled={busy} onClick={(e) => setRowMenu({ index: i, anchor: e.currentTarget })} aria-label={`${i + 1}. satır menüsü`}>
                        <MoreIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                ) : null}
              </Stack>

              {isEditing ? (
                <Stack spacing={1.25} sx={{ mt: 1.25 }} onClick={(e) => e.stopPropagation()}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <TextField select size="small" label="Bölüm" value={editing.section}
                      onChange={(e) => setEditing((cur) => cur && { ...cur, section: e.target.value })} sx={{ minWidth: 140 }}>
                      {Object.entries(SECTION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                    </TextField>
                    <TextField size="small" fullWidth autoFocus label={`${isCyrl ? 'Kiril' : 'Latin'} (ana yazı)`}
                      value={editing.text}
                      onChange={(e) => setEditing((cur) => cur && { ...cur, text: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitEdit(); }
                        else if (e.key === 'Escape') setEditing(null);
                      }} />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <TextField size="small" fullWidth label={isCyrl ? 'Latin harfle (isteğe bağlı)' : 'Kiril (isteğe bağlı)'}
                      value={editing.other}
                      onChange={(e) => setEditing((cur) => cur && { ...cur, other: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }} />
                    <TextField size="small" fullWidth label="Türkçe okunuş (isteğe bağlı)"
                      value={editing.pron}
                      onChange={(e) => setEditing((cur) => cur && { ...cur, pron: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }} />
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" disabled={busy || (!editing.text.trim() && !editing.other.trim())} onClick={submitEdit}>
                      Kaydet
                    </Button>
                    <Button size="small" disabled={busy} onClick={() => setEditing(null)}>Vazgeç</Button>
                  </Stack>
                </Stack>
              ) : (
                <>
                  <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ mt: 0.75 }}>
                    {l.words.map((w, k) => {
                      const s = m.words[k]?.s;
                      const on = active && sel.word === k;
                      return (
                        <Box key={k} onClick={(e) => { e.stopPropagation(); onSelect({ line: i, word: k, edge: 'start' }); }}
                          sx={{
                            px: 0.75, py: 0.25, borderRadius: 1, border: 1, cursor: 'pointer',
                            borderColor: on ? 'primary.main' : s != null ? 'success.light' : 'divider',
                            borderStyle: s != null || on ? 'solid' : 'dashed',
                            bgcolor: on ? 'action.hover' : undefined,
                          }}>
                          <Typography sx={{ fontSize: 16, lineHeight: 1.3 }}>{w}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                            {s != null ? `${fmtMs(s)}–${fmtMs(wordEnd(marks, i, k, duration))}` : '\u00a0'}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Stack>
                  {l.pron ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{l.pron}</Typography> : null}
                </>
              )}
            </Box>
            {insertingAfter?.after === i ? renderInsertBox() : null}
          </Box>
        );
      })}

      {canEdit && timing.lines.length > 0 && insertingAfter?.after !== timing.lines.length - 1 ? (
        <Box sx={{ p: 1.25, textAlign: 'center' }}>
          <Button size="small" startIcon={<AddIcon />} disabled={busy}
            onClick={() => { setEditing(null); setInsertingAfter({ after: timing.lines.length - 1, text: '', section: 'verse' }); }}>
            Sona yeni satır ekle
          </Button>
        </Box>
      ) : null}

      <Menu open={!!rowMenu} anchorEl={rowMenu?.anchor} onClose={() => setRowMenu(null)}>
        <MenuItem onClick={() => {
          const idx = rowMenu!.index;
          setRowMenu(null);
          setEditing(null);
          setInsertingAfter({ after: idx, text: '', section: timing.lines[idx]?.section ?? 'verse' });
        }}>
          Altına yeni satır ekle
        </MenuItem>
        <MenuItem disabled={!rowMenu || marks[rowMenu.index]?.start == null || !marks[rowMenu.index]?.words.some((w) => w.s != null)}
          onClick={() => { onClear(rowMenu!.index, true); setRowMenu(null); }}>
          Kelime zamanlarını temizle
        </MenuItem>
        <MenuItem disabled={!rowMenu || marks[rowMenu.index]?.start == null}
          onClick={() => { onClear(rowMenu!.index, false); setRowMenu(null); }}>
          Satır zamanını temizle
        </MenuItem>
        <Divider />
        <MenuItem sx={{ color: 'error.main' }} onClick={() => { const idx = rowMenu!.index; setRowMenu(null); onDeleteLine(idx); }}>
          Söz satırını sil
        </MenuItem>
      </Menu>
    </Paper>
  );
}

function MarkChip({ label, on, onClick }: { label: string; on: boolean; onClick: (e: React.MouseEvent) => void }) {
  if (!label) return null;
  return <Chip size="small" label={label} onClick={onClick} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
    sx={{ fontVariantNumeric: 'tabular-nums' }} />;
}

function BulkShift({ selected, count, onShift }: { selected: number; count: number; onShift: (deltaMs: number, lines: number[] | null) => void }) {
  const [ms, setMs] = useState('');
  const [scope, setScope] = useState<'all' | 'from' | 'one'>('all');
  const delta = Number(ms);
  const lines = scope === 'all' ? null : scope === 'from'
    ? Array.from({ length: count - selected }, (_, k) => selected + k) : [selected];
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 1.5 }}>
      <TextField size="small" label="Milisaniye" value={ms} onChange={(e) => setMs(e.target.value.replace(/[^\d-]/g, ''))} sx={{ width: 140 }}
        helperText="Eksi: erkene alır" />
      <TextField size="small" select value={scope} onChange={(e) => setScope(e.target.value as 'all' | 'from' | 'one')} sx={{ flex: 1 }}>
        <MenuItem value="all">Bütün şarkı</MenuItem>
        <MenuItem value="from">{selected + 1}. satırdan sona</MenuItem>
        <MenuItem value="one">Yalnız {selected + 1}. satır</MenuItem>
      </TextField>
      <Button variant="outlined" disabled={!delta} onClick={() => { onShift(delta, lines); setMs(''); }}>Kaydır</Button>
    </Stack>
  );
}
