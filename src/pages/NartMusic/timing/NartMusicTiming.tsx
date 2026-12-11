import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/dist/plugins/regions.esm.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel,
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
import { PageContainer, PageHeader } from '../../../components/Page';
import {
  fmtMs, musicError, musicErrorCode, musicService, SECTION_LABEL, type LyricVersion, type Timing,
} from '../../../services/musicService';
import { fmtDateTime, useMusicCaps } from '../musicUi';
import {
  clearLine, clearWords, distributeWordsEvenly, findLine, finderLines, historyOf, lineEnd, markLineEnd, markLineStart,
  marksFrom, markWord, nudge, push, redo, shift, toSaveLines, undo, validate, wordEnd,
  type History, type LineMark, type Marks, type Target,
} from './timingModel';
import { VersionEditor } from '../work/LyricsTab';
import TimingPreview, { createClock, useClock, type PreviewLine } from './TimingPreview';
import { downloadTextFile, exportTimingJson, exportTimingLrc, exportTimingSrt } from './subtitleExport';

/**
 * NartMusic › Subtitle & Karaoke Stüdyosu.
 * WaveSurfer dalga formu + dokunmatik/klavye senkron çubuğu + kelime zamanı dağıtımı + canlı karaoke önizleme + LRC/SRT/JSON dışa aktarım.
 */
const DRAFT_EVERY_MS = 30_000;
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
  ['Tab / Shift+Tab', 'Sonraki / önceki satır'],
  ['← / →', 'Seçili işareti 100 ms kaydır (Shift ile 1 sn)'],
  ['Ctrl+Z / Ctrl+Y', 'Geri al / yinele (Mac: Cmd)'],
];

export default function NartMusicTiming() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const theme = useTheme();

  const { data: recording } = useQuery({ queryKey: ['music', 'recording', id], queryFn: () => musicService.recording(id) });
  const { data: work } = useQuery({
    queryKey: ['music', 'work', recording?.workId], queryFn: () => musicService.work(recording!.workId), enabled: !!recording?.workId,
  });
  const { data: timing, error: timingError } = useQuery({
    queryKey: ['music', 'timing', id], queryFn: () => musicService.timing(id), refetchOnWindowFocus: false,
  });
  const { data: version } = useQuery({
    queryKey: ['music', 'lyric-version', timing?.lyricVersionId], queryFn: () => musicService.lyricVersion(timing!.lyricVersionId),
    enabled: !!timing?.lyricVersionId,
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
  const clock = useMemo(createClock, []);

  const duration = timing?.durationMs ?? recording?.durationMs ?? null;
  const marks = history.present;
  const dirty = saveJson(marks, duration) !== saveJson(base, duration);
  const issues = useMemo(() => validate(marks, duration), [marks, duration]);
  const errors = issues.filter((i) => i.level === 'error');
  const allTimed = marks.length > 0 && marks.every((m) => m.start != null);
  const timedCount = marks.filter((m) => m.start != null).length;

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

  const loopBoundsRef = useRef<{ active: boolean; start: number | null; end: number | null }>({ active: false, start: null, end: null });
  const activeStart = marks[sel.line]?.start ?? null;
  const activeEnd = lineEnd(marks, sel.line, duration);
  loopBoundsRef.current = { active: loopLine, start: activeStart, end: activeEnd };

  useEffect(() => {
    if (!audioUrl || !waveRef.current) return undefined;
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
    ws.on('play', () => setPlaying(true));
    ws.on('pause', () => setPlaying(false));
    return () => { ws.destroy(); wsRef.current = null; regionsRef.current = null; setReady(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl, clock]);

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
      if (kind === 'word') { e.stopPropagation(); setSel({ line: Number(a), word: Number(b), edge: 'start' }); }
      else if (kind === 'line') setSel({ line: Number(a), word: null, edge: 'start' });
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

  // ── klavye ──
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (editLyrics || refreshLyrics || el.closest('input, textarea, [contenteditable="true"], [role="dialog"], [role="slider"]')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') { e.preventDefault(); setHistory((h) => (e.shiftKey ? redo(h) : undo(h))); return; }
    if (mod && key === 'y') { e.preventDefault(); setHistory(redo); return; }
    if (mod || e.altKey) return;
    if (!nLines || !ready || e.repeat || el.closest('button, a, [role="button"]')) return;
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
        apply((m) => nudge(m, target, delta), `nudge:${safeLine}:${target.word ?? target.edge}`);
        return;
      }
      default: break;
    }
    if (!canEdit) return;
    if (key === 's') { e.preventDefault(); actionLineStartHold(); }
    else if (key === 'e') { e.preventDefault(); actionLineEndHold(); }
    else if (key === 'k') { e.preventDefault(); actionWordAdvance(); }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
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
    onSuccess: (t) => { afterSave(t); setConflict(null); enqueueSnackbar('Zamanlama kaydedildi', { variant: 'success' }); },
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

  const takeServer = (t: Timing) => {
    localStorage.setItem(draftKey(id, t.lockVersion), JSON.stringify({ at: new Date().toISOString(), marks }));
    qc.setQueryData(['music', 'timing', id], t);
    load(t);
    setConflict(null);
  };

  const closeLyrics = () => {
    if (!lyricsDirty || window.confirm('Kaydedilmemiş söz değişiklikleri kapatılsın mı?')) setEditLyrics(null);
  };
  const reloadLyrics = async () => {
    setRefreshFailed(false);
    setRefreshLyrics(true);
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
      setRefreshLyrics(false);
    } catch (err) {
      setRefreshFailed(true);
      enqueueSnackbar(musicError(err), { variant: 'error' });
    }
  };

  const previewLines: PreviewLine[] = useMemo(() => (timing?.lines ?? []).map((l) => ({
    orig: l.text, pron: l.pron, words: l.words, pronWords: l.pronWords,
    tr: version?.lines.find((v) => v.id === l.lineId)?.tr?.text,
  })), [timing, version]);

  if (timingError) {
    return <PageContainer><Alert severity="error">{musicError(timingError, 'Zamanlama açılamadı')}</Alert></PageContainer>;
  }

  const title = work?.title ?? '';
  const baseFile = work?.slug || id;
  const activeTimedLine = timing?.lines[safeLine];
  const activeMark = marks[safeLine];

  return (
    <PageContainer>
      <PageHeader
        title={title ? `${title}: Karaoke & Altyazı Stüdyosu` : 'Karaoke & Altyazı Stüdyosu'}
        loading={!timing}
        breadcrumbs={[
          { label: 'NartMusic', href: '/music' },
          { label: 'Şarkılar', href: '/music/works' },
          { label: title || 'Şarkı', href: recording ? `/music/works/${recording.workId}?sekme=kayitlar` : undefined },
          { label: 'Zamanlama' },
        ]}
        actions={timing ? (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip
              size="small"
              variant="outlined"
              color={timing.status === 'previewed' && !dirty ? 'success' : dirty ? 'warning' : 'default'}
              label={timing.status === 'previewed' && !dirty ? 'Önizlendi' : dirty ? 'Kaydedilmemiş Değişiklik' : 'Taslak'}
            />
            <Chip size="small" variant="outlined" label={`${timedCount}/${marks.length} satır zamanlı`} />
            {canEdit && <Button variant="outlined" disabled={!work || !version || save.isPending || previewed.isPending || !!draft}
              onClick={() => { wsRef.current?.pause(); setLyricsDirty(false); setEditLyrics(version ?? null); }}>Sözleri düzenle</Button>}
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
                <Button variant={dirty ? 'contained' : 'outlined'} disabled={!dirty || save.isPending || errors.length > 0 || loadedLock == null}
                  onClick={() => save.mutate(loadedLock!)}>Kaydet</Button>
                {timing.status !== 'previewed' || dirty ? (
                  <Button variant={dirty ? 'outlined' : 'contained'}
                    disabled={dirty || !allTimed || errors.length > 0 || previewed.isPending}
                    onClick={() => previewed.mutate()}>Önizledim, Onayla</Button>
                ) : null}
              </>
            ) : null}
          </Stack>
        ) : undefined}
      />

      {!timing ? <LinearProgress /> : (
        <Stack spacing={2}>
          {canEdit ? (
            <Typography variant="body2" color="text.secondary">
              {timing.status === 'previewed' && !dirty
                ? `Önizlendi${timing.previewedAt ? `, ${fmtDateTime(timing.previewedAt)}` : ''}. Kayıt bu haliyle yayına alınabilir.`
                : errors.length > 0 ? `Kaydetmeden önce ${errors.length} hatayı düzeltin (sağdaki Kontrol listesi).`
                  : !allTimed ? `${timing.lines.length - timedCount} satırın başlangıcı yok. Bütün satırlar zamanlanınca önizleyip onaylayın.`
                    : dirty ? 'Değişiklikleri kaydedin, sonra sesi baştan dinleyip onaylayın.'
                      : 'Sesi baştan sona önizlemede dinleyin; doğruysa "Önizledim, Onayla" deyin. Yayın için bu onay şart.'}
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
          {timing.warnings.map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
          {audioError ? <Alert severity="error">{musicError(audioError, 'Ses açılamadı')}</Alert> : null}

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
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                <Box sx={{ minWidth: 0, flex: 1 }}>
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
                </Stack>
              </Stack>
            </Paper>
          ) : null}

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 3fr) minmax(320px, 2fr)' }, gap: 2, alignItems: 'start' }}>
            <LinesPanel
              marks={marks}
              timing={timing}
              duration={duration}
              sel={sel}
              activePlaybackLine={activePlaybackLine}
              canEdit={canEdit}
              onSelect={(t) => {
                setSel(t);
                const s = t.word != null ? marks[t.line].words[t.word].s : marks[t.line].start;
                if (s != null && !playing) seek(s);
              }}
              onClear={(i, wordsOnly) => apply((m) => (wordsOnly ? clearWords(m, i) : clearLine(m, i)))}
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
              {canEdit ? <BulkShift selected={sel.line} count={marks.length} onShift={(d, lines) => apply((m) => shift(m, d, lines))} /> : null}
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

      <Dialog open={refreshLyrics}>
        <DialogTitle>Sözler kaydedildi</DialogTitle>
        <DialogContent>{refreshFailed ? 'Zamanlama yenilenemedi.' : 'Zamanlama güncelleniyor…'}</DialogContent>
        {refreshFailed && <DialogActions><Button onClick={() => void reloadLyrics()}>Tekrar dene</Button></DialogActions>}
      </Dialog>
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

function LinesPanel({ marks, timing, duration, sel, activePlaybackLine, canEdit, onSelect, onClear }: {
  marks: Marks; timing: Timing; duration?: number | null; sel: Target; activePlaybackLine: number | null; canEdit: boolean;
  onSelect: (t: Target) => void; onClear: (i: number, wordsOnly: boolean) => void;
}) {
  const selRef = useRef<HTMLDivElement | null>(null);
  const playRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest' }); }, [sel.line]);
  useEffect(() => {
    if (activePlaybackLine != null) playRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activePlaybackLine]);

  return (
    <Paper variant="outlined" sx={{ maxHeight: '62vh', overflow: 'auto' }}>
      {timing.lines.map((l, i) => {
        const m = marks[i];
        if (!m) return null;
        const active = i === sel.line;
        const singing = i === activePlaybackLine;
        const end = lineEnd(marks, i, duration);
        return (
          <Box key={l.lineId}
            ref={(el: HTMLDivElement | null) => {
              if (active) selRef.current = el;
              if (singing) playRef.current = el;
            }}
            onClick={() => onSelect({ line: i, word: null, edge: 'start' })}
            sx={{
              px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', cursor: 'pointer',
              bgcolor: active ? 'action.selected' : singing ? 'action.hover' : undefined,
              borderLeft: 3, borderLeftColor: active ? 'primary.main' : singing ? 'success.main' : 'transparent',
            }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="caption" color="text.secondary" sx={{ minWidth: 22 }}>{i + 1}</Typography>
              {l.section && l.section !== 'verse' ? <Chip size="small" label={SECTION_LABEL[l.section] ?? l.section} /> : null}
              <MarkChip label={m.start != null ? fmtMs(m.start) : 'başlangıç yok'} on={active && sel.word == null && sel.edge === 'start'}
                onClick={(e) => { e.stopPropagation(); onSelect({ line: i, word: null, edge: 'start' }); }} />
              <Typography variant="caption" color="text.secondary">→</Typography>
              <MarkChip label={end != null ? `${fmtMs(end)}${m.end == null ? ' (otomatik)' : ''}` : ''} on={active && sel.word == null && sel.edge === 'end'}
                onClick={(e) => { e.stopPropagation(); onSelect({ line: i, word: null, edge: 'end' }); }} />
              <Box sx={{ flex: 1 }} />
              {canEdit && active && m.start != null ? (
                <>
                  <Button size="small" onClick={(e) => { e.stopPropagation(); onClear(i, true); }}>Kelimeleri Temizle</Button>
                  <Button size="small" color="error" onClick={(e) => { e.stopPropagation(); onClear(i, false); }}>Satırı Temizle</Button>
                </>
              ) : null}
            </Stack>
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
          </Box>
        );
      })}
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
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography fontWeight={600} gutterBottom>Toplu Kaydırma</Typography>
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField size="small" label="Milisaniye" value={ms} onChange={(e) => setMs(e.target.value.replace(/[^\d-]/g, ''))} sx={{ width: 150 }}
          helperText="Eksi: erkene alır" />
        <TextField size="small" select value={scope} onChange={(e) => setScope(e.target.value as 'all' | 'from' | 'one')} sx={{ flex: 1 }}>
          <MenuItem value="all">Bütün şarkı</MenuItem>
          <MenuItem value="from">{selected + 1}. satırdan sona</MenuItem>
          <MenuItem value="one">Yalnız {selected + 1}. satır</MenuItem>
        </TextField>
        <Button variant="outlined" disabled={!delta} onClick={() => { onShift(delta, lines); setMs(''); }}>Kaydır</Button>
      </Stack>
    </Paper>
  );
}
