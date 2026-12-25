import { containsLyricJson } from '../work/lyricInput';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, LinearProgress,
  Link, Paper, Stack, Switch, Tab, Tabs, TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import AutoFixIcon from '@mui/icons-material/AutoFixHigh';
import BackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import CopyIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import { fmtMs, musicError, musicService, type AutoTimingJob, type Timing } from '../../../services/musicService';
import type { Marks } from './timingModel';
import {
  chatPrompt, compareWith, finalRows, hasWordTimes, heardLines, heardTimes, parseAnswer, placeSegments, scriptOf, wrongLyrics,
  type AutoRow, type AutoSegment, type FinalRow, type PlacedHow, type PlacedRow,
} from './autoTiming';
import { autoAnswerKey } from './autoTimingStore';
import { Step, useAudioDownload } from './DialogParts';
import { findDiffs, type LyricEdit } from './lyricDiff';
import HeardLyricPanel from './HeardLyricPanel';
import LyricDiffPanel, { type Decisions } from './LyricDiffPanel';
import { useClock, type createClock } from './TimingPreview';
import { askConfirm } from '../../../components/Feedback/confirm';

type Method = 'chat' | 'api';
const HOW: Record<PlacedHow, { label: string; color: 'success' | 'info' | 'warning' | 'default'; hint: string }> = {
  heard: { label: 'Duyuldu', color: 'success', hint: 'Satır kayıtta duyuldu' },
  repeat: { label: 'Tekrar', color: 'info', hint: 'Sözde yazılı olandan fazla söylenmiş; seçili kalırsa söze satır olarak eklenir' },
  shifted: { label: 'Kaydırıldı', color: 'warning', hint: 'Duyulmadı; eski zamanı yanındaki satırlara göre kaydırıldı' },
  empty: { label: 'Boş', color: 'default', hint: 'Duyulmadı, zaman yazılmaz' },
};

/** Duyulandan yazılan yeni söz; `makeDefault`: şarkının esas sözü de bu olur. */
export interface HeardLyric { texts: string[]; script: 'cyrl' | 'latn'; rows: FinalRow[]; label: string; makeDefault: boolean }

interface Props {
  recordingId: string; timing: Timing; marks: Marks; durationMs: number | null; audioUrl?: string; fileName: string;
  /** Aynı sözü kullanan başka kayıt sayısı. */
  otherRecordings: number; saving: boolean;
  versionLabel: string;
  /** Stüdyoda kaydedilmemiş zaman var. */
  dirty: boolean;
  clock: ReturnType<typeof createClock>; playing: boolean; onToggle: () => void;
  onListen: (ms: number) => void; onStop: () => void;
  /** `rows` null: zamanlara dokunulmaz, yalnız söz kaydedilir. */
  onApply: (rows: FinalRow[] | null, edits: LyricEdit[], ownLabel: string) => void;
  onUseHeard: (lyric: HeardLyric) => void;
  onClose: () => void;
}

const jobKey = (id: string) => `nartmusic.autotiming.job.${id}`;
const copiedKey = (id: string) => `nartmusic.autotiming.copied.${id}`;
const keptKey = (id: string) => `nartmusic.autotiming.kept.${id}`;
const readKept = (id: string): string[] => {
  try { return JSON.parse(localStorage.getItem(keptKey(id)) ?? '[]') as string[]; } catch { return []; }
};
const readJob = (id: string): AutoTimingJob | null => {
  try { return JSON.parse(localStorage.getItem(jobKey(id)) ?? 'null') as AutoTimingJob | null; } catch { return null; }
};
/** Pencere kapansa da yapıştırılan yanıt durur; okunamıyorsa yok sayılır. */
const readAnswerSegments = (id: string, lines: number): AutoSegment[] | null => {
  const saved = localStorage.getItem(autoAnswerKey(id));
  if (!saved) return null;
  try { return parseAnswer(saved, lines); } catch { return null; }
};

/**
 * Otomatik Zamanla, iki adım: Hazırlık (ChatGPT ile elle ya da sunucudaki OpenAI anahtarıyla) ve Kontrol.
 * İki yöntemin sonucu ayrı tutulur, karşılaştırılabilir.
 */
export default function AutoTimingDialog({
  recordingId, timing, marks, durationMs, audioUrl, fileName, otherRecordings, saving, versionLabel, dirty, clock, playing, onToggle, onListen, onStop, onApply, onUseHeard, onClose,
}: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const [picked, setMethod] = useState<Method | null>(() => (readJob(recordingId) ? 'api' : localStorage.getItem(autoAnswerKey(recordingId)) ? 'chat' : null));
  const status = useQuery({
    queryKey: ['music', 'auto-timing', recordingId], queryFn: () => musicService.autoTimingStatus(recordingId), staleTime: 60_000, retry: false,
  });
  // Tek düğme açıksa o; değilse ChatGPT'ye elle. Aynı anda yalnız biri görünür.
  const method: Method = status.data?.enabled ? picked ?? 'api' : 'chat';
  const [answer, setAnswer] = useState(() => localStorage.getItem(autoAnswerKey(recordingId)) ?? '');
  const [chat, setChat] = useState<AutoSegment[] | null>(() => readAnswerSegments(recordingId, timing.lines.length));
  const [step, setStep] = useState<'prepare' | 'review'>(() => (chat && picked === 'chat' ? 'review' : 'prepare'));
  const [pickedTab, setTab] = useState<'lines' | 'diffs' | 'heard' | null>(null);
  const [heardTexts, setHeardTexts] = useState<Record<string, string>>({});
  const [heardOff, setHeardOff] = useState<ReadonlySet<number>>(new Set());
  const [heardLabel, setHeardLabel] = useState('Duyulan söz');
  const [heardDefault, setHeardDefault] = useState(otherRecordings === 0);
  const clearHeard = () => { setHeardTexts({}); setHeardOff(new Set()); setTab(null); };
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [chatError, setChatError] = useState('');
  const [job, setJob] = useState<AutoTimingJob | null>(() => readJob(recordingId));
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [showPrompt, setShowPrompt] = useState(false);
  const { download, downloading, downloaded } = useAudioDownload(audioUrl, fileName);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [kept, setKept] = useState<string[]>(() => readKept(recordingId));
  const [ownLabel, setOwnLabel] = useState(`${versionLabel} (bu kayıt)`.slice(0, 120));

  const rows = useMemo<AutoRow[]>(() => timing.lines.map((l, i) => ({
    text: l.text, latn: l.latn, orig: l.orig, pron: l.pron, prior: marks[i]?.start ?? null,
  })), [timing, marks]);
  const prompt = useMemo(() => chatPrompt(rows), [rows]);
  const lineIds = useMemo(() => timing.lines.map((l) => l.lineId), [timing]);

  const saveJob = (next: AutoTimingJob | null) => {
    setJob(next);
    if (next) localStorage.setItem(jobKey(recordingId), JSON.stringify(next)); else localStorage.removeItem(jobKey(recordingId));
  };
  const start = useMutation({
    mutationFn: () => musicService.startAutoTiming(recordingId),
    onSuccess: (next) => { setSkipped(new Set()); clearHeard(); saveJob(next); },
  });
  const result = useQuery({
    queryKey: ['music', 'auto-timing', recordingId, job?.jobId],
    queryFn: () => musicService.autoTimingResult(recordingId, job!.jobId),
    enabled: !!job, retry: 2, staleTime: Infinity, refetchOnWindowFocus: false,
    refetchInterval: (q) => (q.state.data?.status === 'running' && q.state.status !== 'error' ? 4000 : false),
  });
  // İş başladıktan sonra söz değiştiyse satır numaraları başka dizeleri gösterir.
  const jobStale = !!job && JSON.stringify(job.lineIds) !== JSON.stringify(lineIds);
  const running = start.isPending || (!!job && !jobStale && (result.isLoading || result.data?.status === 'running'));

  const segments = useMemo(
    () => (method === 'chat' ? chat : !jobStale && result.data?.status === 'done' ? result.data.segments ?? [] : null),
    [method, chat, jobStale, result.data],
  );
  const placement = useMemo(() => (segments ? placeSegments(rows, segments, durationMs) : null), [segments, rows, durationMs]);
  // Yazılı söz bu kayda uymuyorsa pencere duyulan sözle açılır.
  const mismatch = !!placement && wrongLyrics(placement);
  const tab = pickedTab ?? (mismatch ? 'heard' : 'lines');
  const heard = useMemo(() => (segments ? heardLines(rows, segments, durationMs) : []), [rows, segments, durationMs]);
  const heardKept = heard.filter((l) => !heardOff.has(l.start));
  const heardFinal = heardKept.map((l) => (heardTexts[l.heard] ?? l.heard).trim());
  const heardScript = scriptOf(heardFinal);
  const match = useMemo(() => (placement ? compareWith(marks, placement.rows) : null), [placement, marks]);
  const diffs = useMemo(() => (placement ? findDiffs(rows, placement.rows) : []), [placement, rows]);
  const edits = diffs.flatMap((d): LyricEdit[] => (decisions[d.key] ? [{ ...decisions[d.key], rows: d.rows }] : []));
  const own = edits.some((e) => e.target === 'own');
  const keep = (next: string[]) => { setKept(next); localStorage.setItem(keptKey(recordingId), JSON.stringify(next)); };
  const key = (p: PlacedRow) => `${method}:${p.row}:${p.start}`;
  const final = placement ? finalRows(placement.rows, (p) => !skipped.has(key(p))) : [];
  const needsLook = (p: PlacedRow) => {
    const old = p.how === 'repeat' ? null : marks[p.row]?.start;
    return p.how !== 'heard' || p.conf < 3 || (old != null && Math.abs(p.start! - old) > 500);
  };
  const open = placement?.rows.filter(needsLook).length ?? 0;
  const openDiffs = diffs.filter((d) => !kept.includes(d.key) && !decisions[d.key]).length;
  const count = (how: PlacedHow) => placement?.rows.filter((p) => p.how === how).length ?? 0;
  const added = final.filter((r) => r.repeat).length;
  const timed = final.filter((r) => r.start != null).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      localStorage.setItem(copiedKey(recordingId), prompt);
      enqueueSnackbar('Metin kopyalandı. ChatGPT\'de ses dosyasıyla birlikte gönderin.', { variant: 'success' });
    } catch { enqueueSnackbar('Metin kopyalanamadı; tarayıcı panoya izin vermiyor.', { variant: 'error' }); }
  };
  const changeAnswer = (text: string) => {
    setAnswer(text);
    setSkipped(new Set());
    setDecisions({});
    clearHeard();
    setChat(null);
    setChatError('');
    localStorage.removeItem(autoAnswerKey(recordingId));
    if (!text.trim()) return;
    try {
      setChat(parseAnswer(text, rows.length));
      localStorage.setItem(autoAnswerKey(recordingId), text);
      setStep('review');
    } catch (e) { setChatError((e as Error).message); }
  };
  const copied = localStorage.getItem(copiedKey(recordingId));
  const textChanged = !!copied && copied !== prompt;
  const minutes = durationMs ? Math.max(1, Math.ceil(durationMs / 60_000)) : null;

  // Arka planda biten iş kullanıcıyı sonucun başına getirir.
  const waiting = useRef(false);
  useEffect(() => {
    if (running) waiting.current = true;
    else if (waiting.current && method === 'api' && segments?.length) { waiting.current = false; setStep('review'); }
  }, [running, method, segments]);

  const ready = !!placement && !!segments?.length;
  const reviewing = step === 'review' && ready;
  const baseEdits = edits.filter((e) => e.target === 'base').length;
  const ownEdits = edits.length - baseEdits;
  const shown = placement?.rows.filter((p) => !onlyOpen || needsLook(p)) ?? [];
  const close = async () => {
    if (saving || ((edits.length || Object.keys(heardTexts).length) && !await askConfirm({ message: 'Aktarılmamış söz düzeltmeleri silinsin mi? Dinleme sonucu saklanır.', confirmText: 'Sil', danger: true }))) return;
    onClose();
  };

  if (rows.some((r) => [r.text, r.latn, r.orig, r.pron].some(containsLyricJson))) {
    return (
      <Dialog open onClose={onClose}>
        <DialogTitle>Önce şarkı sözlerini düzeltin</DialogTitle>
        <DialogContent>
          <Alert severity="error">Kayıtlı sözlerde JSON bulundu. Sözleri düzenleyip her satıra bir dize yazın. Ardından zamanlama yanıtını bu ekrana yapıştırın.</Alert>
        </DialogContent>
        <DialogActions><Button onClick={onClose}>Kapat</Button></DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open maxWidth="lg" fullWidth onClose={(_, why) => { if (why !== 'backdropClick') close(); }} PaperProps={{ sx: { height: { md: '88vh' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pr: 1.5, pb: 1.5 }}>
        {reviewing ? (
          <IconButton size="small" aria-label="Hazırlığa dön" onClick={() => { onStop(); setStep('prepare'); }}><BackIcon /></IconButton>
        ) : (
          <Box sx={{ width: 34, height: 34, borderRadius: 1.5, bgcolor: 'action.hover', display: 'grid', placeItems: 'center', color: 'primary.main', flexShrink: 0 }}>
            <AutoFixIcon fontSize="small" />
          </Box>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="h6" component="span" fontWeight={700} noWrap>
              {reviewing ? 'Sonucu Kontrol Et' : 'Otomatik Zamanla'}
            </Typography>
            <Chip size="small" variant="outlined" label={reviewing ? 'Adım 2 / 2' : 'Adım 1 / 2'} sx={{ height: 22 }} />
          </Stack>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {reviewing ? 'Zamanları ve duyulan söz farklarını onaylayıp stüdyoya aktarın.' : 'Yapay zekâ şarkıyı dinler ve satır zamanlarını çıkarır.'}
          </Typography>
        </Box>
        <IconButton aria-label="Kapat" disabled={saving} onClick={close}><CloseIcon /></IconButton>
      </DialogTitle>

      {!reviewing ? (
        <DialogContent dividers>
          <Stack spacing={3} sx={{ maxWidth: 780, mx: 'auto', py: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Yapay zekâ şarkıyı dinler, her satırın ne zaman söylendiğini ve yazılandan farklı söylenen kelimeleri bulur. Siz kontrol edip aktarırsınız.
            </Typography>
            {status.isLoading ? <LinearProgress /> : method === 'chat' ? (
              <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
                <Stack spacing={1.5}>
                  <Step n={1} done={downloaded} title="Sesi indirin">
                    <Button variant="outlined" size="small" startIcon={<DownloadIcon />} disabled={!audioUrl || downloading} onClick={() => void download()}>
                      {downloading ? 'İndiriliyor…' : downloaded ? 'Tekrar İndir' : 'Sesi İndir'}
                    </Button>
                  </Step>
                  <Step n={2} done={!!copied && !textChanged} title="Metni kopyalayın">
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button variant="outlined" size="small" startIcon={<CopyIcon />} onClick={() => void copy()}>
                        {copied && !textChanged ? 'Tekrar Kopyala' : 'Metni Kopyala'}
                      </Button>
                      <Button size="small" startIcon={<InfoIcon />} aria-expanded={showPrompt} onClick={() => setShowPrompt((v) => !v)}>
                        {showPrompt ? 'Metni Gizle' : 'Metni Göster'}
                      </Button>
                    </Stack>
                    <Collapse in={showPrompt} unmountOnExit>
                      <Stack spacing={1} sx={{ mt: 1.5 }}>
                        <Typography variant="body2" color="text.secondary">
                          ChatGPT'den her satırın başlangıcını, bitişini ve gerçekte ne duyduğunu ister; altında bu şarkının {rows.length} satırı numaralı olarak yer alır.
                          İngilizce yazılıdır, olduğu gibi verin. Söz değişince metin de yenilenir.
                        </Typography>
                        <TextField multiline minRows={6} maxRows={12} fullWidth label="ChatGPT'ye Verilecek Metin" value={prompt}
                          inputProps={{ readOnly: true, style: { fontFamily: 'monospace', fontSize: 12 } }} />
                      </Stack>
                    </Collapse>
                  </Step>
                  <Step n={3} title="ChatGPT'ye gönderin">
                    <Typography variant="body2" color="text.secondary">
                      <Link href="https://chatgpt.com" target="_blank" rel="noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.35 }}>
                        ChatGPT'yi açın <OpenInNewIcon sx={{ fontSize: 14 }} />
                      </Link>, GPT-6.3 Astra'yı seçin, ses dosyasını ve metni aynı mesajda gönderin.
                    </Typography>
                  </Step>
                  <Step n={4} last done={!!chat} title="Zamanlama yanıtı">
                    <Stack spacing={1}>
                      <TextField multiline minRows={3} maxRows={6} fullWidth label="Zamanlama yanıtı (JSON)" placeholder="segments listesini içeren yanıtı buraya yapıştırın" value={answer}
                        onChange={(e) => changeAnswer(e.target.value)} error={!!chatError}
                        inputProps={{ 'aria-label': 'ChatGPT yanıtı', style: { fontFamily: 'monospace', fontSize: 12 } }} />
                      {chatError ? <Alert severity="error">{chatError}</Alert> : null}
                      {textChanged && answer ? (
                        <Alert severity="warning">Metni kopyaladıktan sonra söz değişti, satır numaraları kaymış olabilir. Metni yeniden kopyalayıp gönderin.</Alert>
                      ) : null}
                    </Stack>
                  </Step>
                </Stack>
              </Paper>
            ) : (
              <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
                <Stack spacing={1.5}>
                  <Typography variant="body2" color="text.secondary">
                    Sonuç birkaç dakika içinde gelir.
                    {minutes ? ` Ses girişi yaklaşık ${minutes} sent tutar; modelin yanıtı ayrıca ücretlenir.` : ''}
                  </Typography>
                  <Box>
                    <Button variant="contained" disabled={!status.data?.enabled || running} onClick={() => start.mutate()}>
                      {running ? 'Dinleniyor…' : job ? 'Yeniden Gönder' : 'Şarkıyı Gönder'}
                    </Button>
                  </Box>
                  {running ? <LinearProgress /> : null}
                  {start.error ? <Alert severity="error">{musicError(start.error)}</Alert> : null}
                  {jobStale ? <Alert severity="warning">Bu sonuç sözün eski hâline ait. Yeniden gönderin.</Alert>
                    : result.error ? <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void result.refetch()}>Tekrar Dene</Button>}>{musicError(result.error)}</Alert>
                      : result.data?.status === 'failed' ? <Alert severity="error">{result.data.message ?? 'OpenAI isteği tamamlanmadı.'}</Alert>
                        : segments && !segments.length ? <Alert severity="warning">Hiçbir satır duyulmadı.</Alert> : null}
                </Stack>
              </Paper>
            )}
            {status.data?.enabled && !running ? (
              <Box>
                <Button size="small" onClick={() => { onStop(); clearHeard(); setMethod(method === 'api' ? 'chat' : 'api'); }}>
                  {method === 'api' ? 'ChatGPT\'ye elle sor (ek ücret yok)' : 'Tek düğmeyle yap'}
                </Button>
              </Box>
            ) : null}
          </Stack>
        </DialogContent>
      ) : (
        <>
          <Box sx={{ px: 3, pt: 1.5, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.default' }}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center" sx={{ mb: 1 }}>
              {(Object.keys(HOW) as PlacedHow[]).filter((h) => count(h)).map((h) => (
                <Tooltip key={h} title={HOW[h].hint}>
                  <Chip size="small" variant="outlined" color={HOW[h].color} label={`${count(h)} ${HOW[h].label}`} />
                </Tooltip>
              ))}
              {match ? (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`Mevcutla uyum: ${match.near}/${match.lines} · ortanca ${(match.medianMs / 1000).toFixed(2).replace('.', ',')} sn`}
                />
              ) : null}
            </Stack>
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap>
              <Tabs value={tab} onChange={(_, v: 'lines' | 'diffs' | 'heard') => setTab(v)} sx={{ borderBottom: 0 }}>
                <Tab value="lines" label={`Satırlar (${placement!.rows.length})`} />
                <Tab value="diffs" label={openDiffs ? `Söz Farkları (${openDiffs})` : 'Söz Farkları'} />
                {heard.length ? <Tab value="heard" label={`Duyulan Söz (${heard.length})`} /> : null}
              </Tabs>
              {tab === 'lines' && open ? (
                <FormControlLabel control={<Switch size="small" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />}
                  label={<Typography variant="body2">Yalnız Bakılması Gerekenler ({open})</Typography>} />
              ) : null}
            </Stack>
          </Box>
          <DialogContent sx={{ px: tab === 'diffs' ? 3 : 0, py: tab === 'diffs' ? 2 : 0 }}>
            {placement!.dropped ? <Alert severity="warning" sx={{ m: 2 }}>{placement!.dropped} zaman kaydın süresini aştığı için atıldı. Yanıt başka bir kayda ait olabilir.</Alert> : null}
            {mismatch && tab !== 'heard' ? (
              <Alert severity="warning" sx={{ m: 2 }} action={<Button color="inherit" size="small" onClick={() => setTab('heard')}>Duyulan Söze Bak</Button>}>
                Yazılı söz bu kayda uymuyor. Sözünüz başka bir şarkıya ait olabilir.
              </Alert>
            ) : null}
            {tab === 'heard' ? (
              <HeardLyricPanel lines={heard} texts={heardTexts} onText={(h, text) => setHeardTexts((t) => ({ ...t, [h]: text }))}
                off={heardOff} onSwitch={(at) => setHeardOff((s) => { const n = new Set(s); if (!n.delete(at)) n.add(at); return n; })}
                mixed={heardFinal.length > 0 && !heardScript} clock={clock} playing={playing} onListen={onListen} onToggle={onToggle} />
            ) : tab === 'diffs' ? (
              <LyricDiffPanel rows={rows} diffs={diffs} decisions={decisions} onDecide={setDecisions} kept={kept} onKeep={keep}
                otherRecordings={otherRecordings} onListen={onListen} />
            ) : (
              <>
                <ReviewLines rows={shown} all={placement!.rows} texts={rows} marks={marks} clock={clock} playing={playing} onListen={onListen} onToggle={onToggle}
                  off={(p) => p.how === 'repeat' && skipped.has(key(p))}
                  onSwitch={(p) => setSkipped((s) => { const n = new Set(s); if (!n.delete(key(p))) n.add(key(p)); return n; })} />
                {placement!.loose.length ? (
                  <Box sx={{ px: 3, py: 2, bgcolor: 'action.hover', borderTop: 1, borderColor: 'divider' }}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Hiçbir satıra uymayan sesler
                    </Typography>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                      {placement!.loose.map((l, i) => (
                        <Chip key={i} size="small" variant="outlined" icon={<PlayIcon />}
                          label={`${fmtMs(l.start)} · ${l.heard}`} onClick={() => onListen(l.start)} clickable />
                      ))}
                    </Stack>
                  </Box>
                ) : null}
              </>
            )}
          </DialogContent>
        </>
      )}

      {ready ? (
        <DialogActions sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: 'divider', flexWrap: 'wrap', gap: 1 }}>
          {reviewing ? (
            <>
              <Stack direction="row" spacing={1} alignItems="center">
                <IconButton color="primary" aria-label={playing ? 'Durdur' : 'Çal'} onClick={onToggle}>{playing ? <PauseIcon /> : <PlayIcon />}</IconButton>
                <PlayerTime clock={clock} durationMs={durationMs} />
              </Stack>
              {tab === 'heard' ? (
                <>
                  <Box sx={{ flex: 1, minWidth: 260 }}>
                    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                      <TextField size="small" label="Yeni Sözün Adı" value={heardLabel} inputProps={{ maxLength: 120 }} onChange={(e) => setHeardLabel(e.target.value)} />
                      <FormControlLabel control={<Checkbox size="small" checked={heardDefault} onChange={(_, v) => setHeardDefault(v)} />}
                        label={<Typography variant="body2">Şarkının esas sözü olsun</Typography>} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {heardKept.length} satır zamanlarıyla yeni söz olur ve bu kayda bağlanır. Eski söz silinmez, söz sürümlerinde kalır.
                      {marks.some((m) => m.start != null) ? ' Bu kaydın eski zamanları silinir.' : ''} Yayın değişmez, siz yayınlayana kadar bekler.
                    </Typography>
                  </Box>
                  <Tooltip title={dirty ? 'Önce stüdyodaki zamanları kaydedin' : ''}>
                    <span>
                      <Button variant="contained"
                        disabled={saving || dirty || !heardKept.length || !heardScript || !heardLabel.trim() || heardFinal.some((t) => !t)}
                        onClick={() => {
                          if (!heardScript) return;
                          onStop();
                          onUseHeard({ texts: heardFinal, script: heardScript, rows: heardTimes(heardKept), label: heardLabel.trim(), makeDefault: heardDefault });
                        }}>
                        {saving ? 'Aktarılıyor…' : 'Onayla, Söz Yap'}
                      </Button>
                    </span>
                  </Tooltip>
                </>
              ) : <>
              <Box sx={{ flex: 1, minWidth: 260 }}>
                <Typography variant="body2" color="text.secondary">
                  {[
                    `${timed} satır zamanlanır`,
                    added ? `${added} tekrar ${own ? 'yeni sürüme' : 'söze'} eklenir` : '',
                    baseEdits ? `${baseEdits} dize sözde düzelir` : '',
                    ownEdits ? `${ownEdits} dize özel sürüme yazılır` : '',
                  ].filter(Boolean).join(' · ')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {added || edits.length ? 'Söz değişiklikleri hemen kaydedilir, zamanları stüdyoda siz kaydedersiniz.' : 'Zamanları stüdyoda siz kaydedersiniz.'}
                  {hasWordTimes(marks) ? ' Eski kelime zamanları silinir.' : ''}
                  {added && otherRecordings && !own ? ` Bu sözü ${otherRecordings} kayıt daha kullanıyor; eklenen satırlar orada zamansız görünür.` : ''}
                  {own ? ' Özel sürüm bu kayda bağlanır, asıl söze tekrar eklenmez; satır onayları yeniden verilir.' : ''}
                </Typography>
                {own ? (
                  <TextField size="small" fullWidth label="Özel Sürümün Adı" value={ownLabel} inputProps={{ maxLength: 120 }} onChange={(e) => setOwnLabel(e.target.value)} sx={{ mt: 1, maxWidth: 360 }} />
                ) : null}
              </Box>
              {edits.length && marks.some((m) => m.start != null) ? (
                <Tooltip title={dirty ? 'Önce stüdyodaki zamanları kaydedin' : 'Şu anki zamanlar kalır, tekrarlar eklenmez'}>
                  <span><Button disabled={saving || dirty || (own && !ownLabel.trim())} onClick={() => { onStop(); onApply(null, edits, ownLabel.trim()); }}>Yalnız Sözü Kaydet</Button></span>
                </Tooltip>
              ) : null}
              <Button variant="contained" disabled={!timed || saving || (own && !ownLabel.trim())} onClick={() => { onStop(); onApply(final, edits, ownLabel.trim()); }}>
                {saving ? 'Aktarılıyor…' : 'Stüdyoya Aktar'}
              </Button>
              </>}
            </>
          ) : <Button variant="contained" onClick={() => setStep('review')}>Sonucu Kontrol Et</Button>}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}

function PlayerTime({ clock, durationMs }: { clock: Props['clock']; durationMs: number | null }) {
  const t = useClock(clock);
  return <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtMs(t)} / {fmtMs(durationMs ?? 0)}</Typography>;
}

/** Çalan satır işaretlenir; satıra basınca oradan çalar, çalan satıra basınca durur. */
function ReviewLines({ rows, all, texts, marks, clock, playing, off, onSwitch, onListen, onToggle }: {
  rows: readonly PlacedRow[]; all: readonly PlacedRow[]; texts: readonly AutoRow[]; marks: Marks; clock: Props['clock']; playing: boolean;
  off: (p: PlacedRow) => boolean; onSwitch: (p: PlacedRow) => void; onListen: (ms: number) => void; onToggle: () => void;
}) {
  const now = useClock(clock);
  const current = all.reduce<PlacedRow | null>((c, p) => (p.start != null && p.start <= now + 30 ? p : c), null);
  return (
    <Box>
      {rows.map((p) => {
        const skipped = off(p);
        const active = p === current;
        const old = p.how === 'repeat' ? null : marks[p.row]?.start;
        const diff = old != null && p.start != null ? (p.start - old) / 1000 : null;
        const sounding = active && playing;
        return (
          <Stack
            key={`${p.row}:${p.start}`}
            direction="row"
            spacing={1.5}
            alignItems="center"
            sx={(t) => ({
              px: 2.5,
              py: 1,
              borderBottom: 1,
              borderColor: 'divider',
              borderLeft: 3,
              borderLeftColor: sounding ? 'primary.main' : p.conf && p.conf < 3 ? 'warning.main' : 'transparent',
              bgcolor: sounding ? alpha(t.palette.primary.main, 0.08) : 'transparent',
              transition: 'background-color .12s',
              '&:hover': { bgcolor: sounding ? alpha(t.palette.primary.main, 0.1) : 'action.hover' },
            })}
          >
            <IconButton size="small" color={sounding ? 'primary' : 'default'} disabled={p.start == null} onClick={() => (sounding ? onToggle() : onListen(p.start!))}
              aria-label={sounding ? 'Durdur' : `${p.row + 1}. satırı dinle`}>
              {sounding ? <PauseIcon fontSize="small" /> : <PlayIcon fontSize="small" />}
            </IconButton>
            <Typography variant="caption" sx={{
              width: 56,
              flexShrink: 0,
              fontFamily: 'monospace',
              fontVariantNumeric: 'tabular-nums',
              color: p.start == null ? 'text.disabled' : 'text.primary',
              bgcolor: p.start == null ? 'transparent' : 'action.hover',
              px: 0.75,
              py: 0.25,
              borderRadius: 1,
              textAlign: 'center',
            }}>
              {p.start == null ? '—' : fmtMs(p.start)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ width: 24, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {p.row + 1}
            </Typography>
            <Box sx={{ flex: 1, minWidth: 0, opacity: skipped ? 0.45 : 1 }}>
              <Typography variant="body2" fontWeight={sounding ? 700 : 500} sx={{ textDecoration: skipped ? 'line-through' : 'none' }}>
                {texts[p.row].text}
              </Typography>
              {p.conf && p.conf < 3 ? (
                <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
                  Emin değil{p.heard ? ` · duyulan: ${p.heard}` : ''}
                </Typography>
              ) : null}
              {p.how === 'shifted' || p.how === 'empty' ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{HOW[p.how].hint}</Typography>
              ) : null}
            </Box>
            {p.how !== 'heard' ? (
              <Tooltip title={HOW[p.how].hint}>
                <Chip size="small" variant="outlined" color={HOW[p.how].color} label={HOW[p.how].label} sx={{ height: 22, flexShrink: 0 }} />
              </Tooltip>
            ) : null}
            {diff != null && Math.abs(diff) > 0.5 ? (
              <Tooltip title="Şu anki zamandan farkı">
                <Chip
                  size="small"
                  variant="outlined"
                  color="warning"
                  label={`${diff > 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')} sn`}
                  sx={{ height: 22, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
                />
              </Tooltip>
            ) : null}
            {p.how === 'repeat' ? (
              <FormControlLabel sx={{ flexShrink: 0, mr: 0 }} control={<Checkbox size="small" checked={!skipped} onChange={() => onSwitch(p)} />}
                label={<Typography variant="caption" fontWeight={600}>Söze Ekle</Typography>} />
            ) : null}
          </Stack>
        );
      })}
    </Box>
  );
}
