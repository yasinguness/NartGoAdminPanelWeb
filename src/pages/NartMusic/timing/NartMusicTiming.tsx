import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/dist/plugins/regions.esm.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, LinearProgress,
  MenuItem, Paper, Slider, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, useTheme,
} from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import { PageContainer, PageHeader } from '../../../components/Page';
import {
  fmtMs, musicError, musicErrorCode, musicService, SECTION_LABEL, type Timing,
} from '../../../services/musicService';
import { fmtDateTime, useMusicCaps } from '../musicUi';
import {
  clearLine, clearWords, historyOf, lineEnd, markLineEnd, markLineStart, marksFrom, markWord, nudge, push, redo, shift,
  toSaveLines, undo, validate, wordEnd, type History, type LineMark, type Marks, type Target,
} from './timingModel';
import TimingPreview, { createClock, useClock, type PreviewLine } from './TimingPreview';

/**
 * NartMusic › Zamanlama editörü. 1. tur Enter ile satır başı, 2. tur K ile kelime başı.
 * Yerel taslak 30 sn'de bir tarayıcıya yazılır; sunucuya kayıt If-Match (kilit sürümü) ile, çakışmada sessiz üzerine yazma yok.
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
  const clock = useMemo(createClock, []);

  const duration = timing?.durationMs ?? recording?.durationMs ?? null;
  const marks = history.present;
  const dirty = saveJson(marks, duration) !== saveJson(base, duration);
  const issues = useMemo(() => validate(marks, duration), [marks, duration]);
  const errors = issues.filter((i) => i.level === 'error');
  const allTimed = marks.length > 0 && marks.every((m) => m.start != null);
  const timedCount = marks.filter((m) => m.start != null).length;
  // Kısayol kutusu: ilk açılışta açık, kapatılırsa tarayıcıda kapalı kalır.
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

  // Yerel taslak.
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
    ws.on('timeupdate', (s) => clock.set(Math.round(s * 1000)));
    ws.on('play', () => setPlaying(true));
    ws.on('pause', () => setPlaying(false));
    return () => { ws.destroy(); wsRef.current = null; regionsRef.current = null; setReady(false); };
    // Tema renkleri yalnız açılışta okunur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl, clock]);

  useEffect(() => { if (ready) wsRef.current?.zoom(zoom); }, [zoom, ready]);
  useEffect(() => { wsRef.current?.setPlaybackRate(rate, true); }, [rate, ready]);

  // Bölgeler: satırlar dikdörtgen, seçili satırın kelimeleri işaret. Sürükleme bitince işarete yazılır.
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
      // Bütün satır sürüklendi: başlangıç, açık bitiş ve kelimeler birlikte kayar.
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

  // ── klavye ──
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, [contenteditable="true"], [role="dialog"], [role="slider"]')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') { e.preventDefault(); setHistory((h) => (e.shiftKey ? redo(h) : undo(h))); return; }
    if (mod && key === 'y') { e.preventDefault(); setHistory(redo); return; }
    if (mod || e.altKey) return;
    const n = marks.length;
    if (!n) return;
    const line = Math.min(sel.line, n - 1);
    switch (e.key) {
      case ' ': e.preventDefault(); wsRef.current?.playPause(); return;
      case 'Tab': {
        e.preventDefault();
        const next = Math.max(0, Math.min(n - 1, line + (e.shiftKey ? -1 : 1)));
        setSel({ line: next, word: null, edge: 'start' });
        const s = marks[next].start;
        if (s != null && !playing) seek(s - 500);
        return;
      }
      case 'Enter': {
        if (!canEdit) return;
        e.preventDefault();
        apply((m) => markLineStart(m, line, nowMs()));
        setSel({ line: Math.min(n - 1, line + 1), word: null, edge: 'start' });
        return;
      }
      case 'ArrowLeft': case 'ArrowRight': {
        if (!canEdit) return;
        e.preventDefault();
        const delta = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1000 : 100);
        const target = { ...sel, line };
        apply((m) => nudge(m, target, delta), `nudge:${line}:${target.word ?? target.edge}`);
        return;
      }
      default: break;
    }
    if (!canEdit) return;
    if (key === 's') { e.preventDefault(); apply((m) => markLineStart(m, line, nowMs())); setSel({ line, word: null, edge: 'start' }); }
    else if (key === 'e') { e.preventDefault(); apply((m) => markLineEnd(m, line, nowMs())); setSel({ line, word: null, edge: 'end' }); }
    else if (key === 'k') {
      e.preventDefault();
      const words = marks[line].words.length;
      if (!words) return;
      const k = sel.word ?? 0;
      apply((m) => markWord(m, line, k, nowMs()));
      if (k + 1 < words) setSel({ line, word: k + 1, edge: 'start' });
      else if (line + 1 < n) setSel({ line: line + 1, word: 0, edge: 'start' });
      else setSel({ line, word: k, edge: 'start' });
    }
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
    onSuccess: (t) => { qc.setQueryData(['music', 'timing', id], t); setLoadedLock(t.lockVersion); enqueueSnackbar('Önizlemeden geçti olarak işaretlendi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const takeServer = (t: Timing) => {
    // Sizin hâliniz yeni kilit sürümüne yerel taslak olarak yazılır; yüklendikten sonra geri alınabilir.
    localStorage.setItem(draftKey(id, t.lockVersion), JSON.stringify({ at: new Date().toISOString(), marks }));
    qc.setQueryData(['music', 'timing', id], t);
    load(t);
    setConflict(null);
  };

  // ── önizleme satırları ──
  const previewLines: PreviewLine[] = useMemo(() => (timing?.lines ?? []).map((l) => ({
    orig: l.orig, pron: l.pron, words: l.words, pronWords: l.pronWords,
    tr: version?.lines.find((v) => v.id === l.lineId)?.tr?.text,
  })), [timing, version]);

  if (timingError) {
    return <PageContainer><Alert severity="error">{musicError(timingError, 'Zamanlama açılamadı')}</Alert></PageContainer>;
  }

  const title = work?.titleCyrl ?? '';
  return (
    <PageContainer>
      <PageHeader
        title={title ? `${title}: Zamanlama` : 'Zamanlama'}
        loading={!timing}
        breadcrumbs={[
          { label: 'NartMusic', href: '/music' }, { label: 'Şarkılar', href: '/music/works' },
          { label: title || 'Şarkı', href: recording ? `/music/works/${recording.workId}?sekme=kayitlar` : undefined }, { label: 'Zamanlama' },
        ]}
        actions={timing ? (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip size="small" variant="outlined" color={timing.status === 'previewed' && !dirty ? 'success' : dirty ? 'warning' : 'default'}
              label={timing.status === 'previewed' && !dirty ? 'Önizlendi' : dirty ? 'Kaydedilmemiş Değişiklik' : 'Taslak'} />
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

          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Box ref={waveRef} sx={{ minHeight: 146 }} />
            {!ready && audioUrl ? <LinearProgress sx={{ mt: 1 }} /> : null}
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mt: 1 }}>
              <IconButton onClick={() => wsRef.current?.playPause()} disabled={!ready} aria-label={playing ? 'Durdur' : 'Çal'}>
                {playing ? <PauseIcon /> : <PlayIcon />}
              </IconButton>
              <TimeReadout clock={clock} durationMs={duration} />
              <ToggleButtonGroup size="small" exclusive value={rate} onChange={(_, v) => v && setRate(v)}>
                {[0.5, 0.75, 1].map((r) => <ToggleButton key={r} value={r}>{r}x</ToggleButton>)}
              </ToggleButtonGroup>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 220 }}>
                <Typography variant="body2" color="text.secondary">Yakınlık</Typography>
                <Slider size="small" min={20} max={400} value={zoom} onChange={(_, v) => setZoom(v as number)} />
              </Stack>
              <Box sx={{ flex: 1 }} />
              <Tooltip title="Geri al (Ctrl+Z)"><span><IconButton disabled={!history.past.length} onClick={() => setHistory(undo)}><UndoIcon /></IconButton></span></Tooltip>
              <Tooltip title="Yinele (Ctrl+Y)"><span><IconButton disabled={!history.future.length} onClick={() => setHistory(redo)}><RedoIcon /></IconButton></span></Tooltip>
            </Stack>
          </Paper>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 3fr) minmax(320px, 2fr)' }, gap: 2, alignItems: 'start' }}>
            <LinesPanel marks={marks} timing={timing} duration={duration} sel={sel} canEdit={canEdit}
              onSelect={(t) => { setSel(t); const s = t.word != null ? marks[t.line].words[t.word].s : marks[t.line].start; if (s != null && !playing) seek(s); }}
              onClear={(i, wordsOnly) => apply((m) => (wordsOnly ? clearWords(m, i) : clearLine(m, i)))} />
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
                  <Stack key={k} direction="row" spacing={1}>
                    <Typography variant="body2" sx={{ minWidth: 130, fontWeight: 600 }}>{k}</Typography>
                    <Typography variant="body2" color="text.secondary">{v}</Typography>
                  </Stack>
                ))}
              </Paper>
            </Stack>
          </Box>
        </Stack>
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
  return <Typography sx={{ fontVariantNumeric: 'tabular-nums', minWidth: 140 }}>{fmtMs(t)} / {fmtMs(durationMs ?? 0)}</Typography>;
}

function LinesPanel({ marks, timing, duration, sel, canEdit, onSelect, onClear }: {
  marks: Marks; timing: Timing; duration?: number | null; sel: Target; canEdit: boolean;
  onSelect: (t: Target) => void; onClear: (i: number, wordsOnly: boolean) => void;
}) {
  const selRef = useRef<HTMLDivElement>(null);
  useEffect(() => { selRef.current?.scrollIntoView({ block: 'nearest' }); }, [sel.line]);
  return (
    <Paper variant="outlined" sx={{ maxHeight: '62vh', overflow: 'auto' }}>
      {timing.lines.map((l, i) => {
        const m = marks[i];
        if (!m) return null;
        const active = i === sel.line;
        const end = lineEnd(marks, i, duration);
        return (
          <Box key={l.lineId} ref={active ? selRef : undefined}
            onClick={() => onSelect({ line: i, word: null, edge: 'start' })}
            sx={{
              px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', cursor: 'pointer',
              bgcolor: active ? 'action.selected' : undefined, borderLeft: 3, borderLeftColor: active ? 'primary.main' : 'transparent',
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
                      borderColor: on ? 'primary.main' : s != null ? 'success.light' : 'divider', borderStyle: s != null || on ? 'solid' : 'dashed',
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
