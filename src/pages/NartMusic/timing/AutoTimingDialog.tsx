import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Stack, TextField,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import CopyIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import PlayIcon from '@mui/icons-material/PlayArrow';
import { fmtMs, musicError, musicService, type AutoTimingJob, type Timing } from '../../../services/musicService';
import type { Marks } from './timingModel';
import {
  chatPrompt, compareWith, finalRows, hasWordTimes, parseAnswer, placeSegments,
  type AutoRow, type AutoSegment, type FinalRow, type PlacedHow, type PlacedRow,
} from './autoTiming';
import { findDiffs, type LyricEdit } from './lyricDiff';
import LyricDiffPanel, { type Decisions } from './LyricDiffPanel';

type Method = 'chat' | 'api';
const HOW: Record<PlacedHow, { label: string; color: 'success' | 'info' | 'warning' | 'default'; hint: string }> = {
  heard: { label: 'Duyuldu', color: 'success', hint: 'Satır kayıtta duyuldu' },
  repeat: { label: 'Tekrar', color: 'info', hint: 'Sözde yazılı olandan fazla söylenmiş; seçili kalırsa söze satır olarak eklenir' },
  shifted: { label: 'Kaydırıldı', color: 'warning', hint: 'Duyulmadı; eski zamanı yanındaki satırlara göre kaydırıldı' },
  empty: { label: 'Boş', color: 'default', hint: 'Duyulmadı, zaman yazılmaz' },
};

interface Props {
  recordingId: string; timing: Timing; marks: Marks; durationMs: number | null; audioUrl?: string; fileName: string;
  /** Aynı sözü kullanan başka kayıt sayısı. */
  otherRecordings: number; saving: boolean;
  versionLabel: string;
  /** Stüdyoda kaydedilmemiş zaman var. */
  dirty: boolean;
  onListen: (ms: number) => void; onStop: () => void; /** `rows` null: zamanlara dokunulmaz, yalnız söz kaydedilir. */
  onApply: (rows: FinalRow[] | null, edits: LyricEdit[], ownLabel: string) => void; onClose: () => void;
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

/** Otomatik Zamanla: ChatGPT ile elle ya da sunucudaki OpenAI anahtarıyla. İki yöntemin sonucu ayrı tutulur, karşılaştırılabilir. */
export default function AutoTimingDialog({
  recordingId, timing, marks, durationMs, audioUrl, fileName, otherRecordings, saving, versionLabel, dirty, onListen, onStop, onApply, onClose,
}: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const [method, setMethod] = useState<Method>(() => (readJob(recordingId) ? 'api' : 'chat'));
  const [answer, setAnswer] = useState('');
  const [chat, setChat] = useState<AutoSegment[] | null>(null);
  const [chatError, setChatError] = useState('');
  const [job, setJob] = useState<AutoTimingJob | null>(() => readJob(recordingId));
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [showPrompt, setShowPrompt] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [kept, setKept] = useState<string[]>(() => readKept(recordingId));
  const [ownLabel, setOwnLabel] = useState(`${versionLabel} (bu kayıt)`.slice(0, 120));

  const rows = useMemo<AutoRow[]>(() => timing.lines.map((l, i) => ({
    text: l.text, latn: l.latn, orig: l.orig, pron: l.pron, prior: marks[i]?.start ?? null,
  })), [timing, marks]);
  const prompt = useMemo(() => chatPrompt(rows), [rows]);
  const lineIds = useMemo(() => timing.lines.map((l) => l.lineId), [timing]);

  const status = useQuery({
    queryKey: ['music', 'auto-timing', recordingId], queryFn: () => musicService.autoTimingStatus(recordingId), staleTime: 60_000, retry: false,
  });
  const saveJob = (next: AutoTimingJob | null) => {
    setJob(next);
    if (next) localStorage.setItem(jobKey(recordingId), JSON.stringify(next)); else localStorage.removeItem(jobKey(recordingId));
  };
  const start = useMutation({
    mutationFn: () => musicService.startAutoTiming(recordingId),
    onSuccess: (next) => { setSkipped(new Set()); saveJob(next); },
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
  const match = useMemo(() => (placement ? compareWith(marks, placement.rows) : null), [placement, marks]);
  const diffs = useMemo(() => (placement ? findDiffs(rows, placement.rows) : []), [placement, rows]);
  const edits = diffs.flatMap((d): LyricEdit[] => (decisions[d.key] ? [{ ...decisions[d.key], rows: d.rows }] : []));
  const own = edits.some((e) => e.target === 'own');
  const keep = (next: string[]) => { setKept(next); localStorage.setItem(keptKey(recordingId), JSON.stringify(next)); };
  const key = (p: PlacedRow) => `${method}:${p.row}:${p.start}`;
  const final = placement ? finalRows(placement.rows, (p) => !skipped.has(key(p))) : [];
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
  const download = async () => {
    setDownloading(true);
    try {
      const res = await fetch(audioUrl!);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const ext = /mpeg|mp3/.test(blob.type) ? 'mp3' : /wav/.test(blob.type) ? 'wav' : /flac/.test(blob.type) ? 'flac' : /ogg/.test(blob.type) ? 'ogg' : 'm4a';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName}.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch { enqueueSnackbar('Ses indirilemedi. Sayfayı yenileyip yeniden deneyin.', { variant: 'error' }); } finally { setDownloading(false); }
  };
  const readAnswer = () => {
    setSkipped(new Set());
    try { setChat(parseAnswer(answer, rows.length)); setChatError(''); } catch (e) { setChat(null); setChatError((e as Error).message); }
  };
  const copied = localStorage.getItem(copiedKey(recordingId));
  const textChanged = !!copied && copied !== prompt;
  const minutes = durationMs ? Math.max(1, Math.ceil(durationMs / 60_000)) : null;

  return (
    <Dialog open maxWidth="md" fullWidth onClose={() => { if (!saving) onClose(); }}>
      <DialogTitle>Otomatik Zamanla</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Yapay zekâ hangi satırın ne zaman söylendiğini bulur. Sonucu burada dinleyip stüdyoya aktarırsınız; siz kaydetmeden zamanlar değişmez.
          </Typography>
          <ToggleButtonGroup size="small" exclusive value={method} onChange={(_, v: Method | null) => { if (v) { onStop(); setMethod(v); } }}>
            <ToggleButton value="chat">ChatGPT İle (Ek Ücretsiz)</ToggleButton>
            <ToggleButton value="api">OpenAI API İle (Tek Tıkla)</ToggleButton>
          </ToggleButtonGroup>

          {method === 'chat' ? (
            <Stack spacing={1.5}>
              <Typography variant="body2">1. Sesi indirin, metni kopyalayın. ChatGPT'de GPT-6.3 Astra'yı seçip ikisini aynı mesajda gönderin.</Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="outlined" startIcon={<DownloadIcon />} disabled={!audioUrl || downloading} onClick={() => void download()}>
                  {downloading ? 'İndiriliyor…' : 'Sesi İndir'}
                </Button>
                <Button size="small" variant="outlined" startIcon={<CopyIcon />} onClick={() => void copy()}>ChatGPT Metnini Kopyala</Button>
                <Button size="small" startIcon={<InfoIcon />} aria-expanded={showPrompt} onClick={() => setShowPrompt((v) => !v)}>
                  {showPrompt ? 'Metni Gizle' : 'Metni Göster'}
                </Button>
              </Stack>
              <Collapse in={showPrompt} unmountOnExit>
                <Stack spacing={1}>
                  <Typography variant="body2" color="text.secondary">
                    ChatGPT'den her satırın başlangıcını, bitişini ve gerçekte ne duyduğunu ister; altında bu şarkının {rows.length} satırı numaralı olarak yer alır.
                    İngilizce yazılıdır, ChatGPT'ye olduğu gibi verin. Söz değişince metin de yenilenir.
                  </Typography>
                  <TextField multiline minRows={6} maxRows={14} fullWidth label="ChatGPT'ye Verilecek Metin" value={prompt}
                    inputProps={{ readOnly: true, style: { fontFamily: 'monospace', fontSize: 12 } }} />
                </Stack>
              </Collapse>
              <Typography variant="body2">2. Gelen yanıtı buraya yapıştırın.</Typography>
              <TextField multiline minRows={3} maxRows={chat ? 3 : 8} fullWidth label="ChatGPT Yanıtı" value={answer}
                onChange={(e) => { setAnswer(e.target.value); setChat(null); setChatError(''); }}
                inputProps={{ style: { fontFamily: 'monospace', fontSize: 12 } }} />
              {textChanged && answer ? (
                <Alert severity="warning">Metni kopyaladıktan sonra söz değişti. Yanıttaki satır numaraları kaymış olabilir; metni yeniden kopyalayıp gönderin.</Alert>
              ) : null}
              {chatError ? <Alert severity="error">{chatError}</Alert> : null}
              {!chat ? <Box><Button variant="contained" disabled={!answer.trim()} onClick={readAnswer}>Yanıtı Yerleştir</Button></Box> : null}
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              {status.isLoading ? <LinearProgress /> : status.error ? <Alert severity="error">{musicError(status.error)}</Alert>
                : !status.data?.enabled ? (
                  <Alert severity="info">
                    Bu yöntem henüz kapalı. Sunucu ayarlarına OpenAI anahtarı (MUSIC_OPENAI_API_KEY) eklenince düğme açılır. O zamana kadar ChatGPT yöntemini kullanın.
                  </Alert>
                ) : (
                  <Typography variant="body2">
                    Ses ve söz OpenAI'ye gönderilir, sonuç birkaç dakika içinde burada görünür. Pencereyi kapatabilirsiniz.
                    {minutes ? ` Ses girişi yaklaşık ${minutes} sent tutar; modelin yanıtı ayrıca ücretlenir.` : ''}
                  </Typography>
                )}
              <Box>
                <Button variant={segments ? 'outlined' : 'contained'} disabled={!status.data?.enabled || running} onClick={() => start.mutate()}>
                  {running ? 'Dinleniyor…' : job ? 'Yeniden Gönder' : 'Astra İle Zamanla'}
                </Button>
              </Box>
              {running ? <LinearProgress /> : null}
              {start.error ? <Alert severity="error">{musicError(start.error)}</Alert> : null}
              {jobStale ? <Alert severity="warning">Bu sonuç sözün eski hâline ait. Yeniden gönderin.</Alert>
                : result.error ? <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void result.refetch()}>Tekrar Dene</Button>}>{musicError(result.error)}</Alert>
                  : result.data?.status === 'failed' ? <Alert severity="error">{result.data.message ?? 'OpenAI isteği tamamlanmadı.'}</Alert>
                    : segments && !segments.length ? <Alert severity="warning">Hiçbir satır duyulmadı.</Alert> : null}
            </Stack>
          )}

          {placement && segments?.length ? (
            <Stack spacing={1}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {(Object.keys(HOW) as PlacedHow[]).filter((h) => count(h)).map((h) => (
                  <Tooltip key={h} title={HOW[h].hint}><Chip size="small" color={HOW[h].color} label={`${count(h)} ${HOW[h].label}`} /></Tooltip>
                ))}
              </Stack>
              {match ? (
                <Typography variant="body2" color="text.secondary">
                  Şu anki zamanlamayla karşılaştırma: {match.lines} satırın {match.near} tanesi yarım saniye içinde, ortanca fark {(match.medianMs / 1000).toFixed(2).replace('.', ',')} sn.
                </Typography>
              ) : null}
              {placement.dropped ? <Alert severity="warning">{placement.dropped} zaman kaydın süresini aştığı için atıldı. Yanıt başka bir kayda ait olabilir.</Alert> : null}
              <Box sx={{ maxHeight: 380, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                {placement.rows.map((p) => {
                  const off = p.how === 'repeat' && skipped.has(key(p));
                  const old = p.how === 'repeat' ? null : marks[p.row]?.start;
                  const diff = old != null && p.start != null ? (p.start - old) / 1000 : null;
                  return (
                    <Stack key={`${p.row}:${p.start}`} direction="row" spacing={1} alignItems="center"
                      sx={{ px: 1, py: 0.25, borderBottom: 1, borderColor: 'divider', opacity: off ? 0.45 : 1 }}>
                      <Box sx={{ width: 34, flexShrink: 0 }}>
                        {p.how === 'repeat' ? (
                          <Checkbox size="small" sx={{ p: 0.5 }} checked={!off} inputProps={{ 'aria-label': `${p.row + 1}. satırın tekrarını ekle` }}
                            onChange={() => setSkipped((s) => { const n = new Set(s); if (!n.delete(key(p))) n.add(key(p)); return n; })} />
                        ) : <Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>{p.row + 1}</Typography>}
                      </Box>
                      <IconButton size="small" disabled={p.start == null} onClick={() => onListen(p.start!)} aria-label={`${p.row + 1}. satırı dinle`}><PlayIcon fontSize="small" /></IconButton>
                      <Typography variant="body2" sx={{ width: 52, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{p.start == null ? '' : fmtMs(p.start)}</Typography>
                      <Chip size="small" variant="outlined" color={HOW[p.how].color} label={HOW[p.how].label} sx={{ width: 92, flexShrink: 0 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" noWrap title={rows[p.row].text}>{rows[p.row].text}</Typography>
                        {p.conf && p.conf < 3 ? <Typography variant="caption" color="warning.main" noWrap component="div">Emin değil{p.heard ? `, duyduğu: ${p.heard}` : ''}</Typography> : null}
                      </Box>
                      {diff != null ? (
                        <Typography variant="caption" color={Math.abs(diff) > 0.5 ? 'warning.main' : 'text.secondary'} sx={{ flexShrink: 0 }}>
                          {diff > 0 ? '+' : ''}{diff.toFixed(1).replace('.', ',')} sn
                        </Typography>
                      ) : null}
                    </Stack>
                  );
                })}
              </Box>
              {placement.loose.length ? (
                <Typography variant="body2" color="text.secondary">
                  Yerleştirilemeyen sesler: {placement.loose.map((l) => `${fmtMs(l.start)}${l.heard ? ` ${l.heard}` : ''}`).join(' · ')}
                </Typography>
              ) : null}
              <LyricDiffPanel rows={rows} diffs={diffs} decisions={decisions} onDecide={setDecisions} kept={kept} onKeep={keep}
                otherRecordings={otherRecordings} onListen={onListen} />
              {own ? (
                <Alert severity="info">
                  <Stack spacing={1.5}>
                    <span>
                      Sözün kopyası yeni sürüm olarak açılır ve bu kayda bağlanır. "Bu Kayda Özel" seçtikleriniz ve tekrarlar yalnız orada yer alır, asıl söz bozulmaz.
                      Kopyanın satır onayları yeniden verilir.
                    </span>
                    <TextField size="small" label="Yeni Sürümün Adı" value={ownLabel} inputProps={{ maxLength: 120 }} onChange={(e) => setOwnLabel(e.target.value)} />
                  </Stack>
                </Alert>
              ) : null}
              {added ? (
                <Alert severity="info">
                  Seçili {added} tekrar {own ? 'yeni sürüme' : 'söze'} satır olarak eklenip hemen kaydedilir. İstemediklerinizin işaretini kaldırın.
                  {otherRecordings && !own ? ` Bu sözü ${otherRecordings} kayıt daha kullanıyor; yeni satırlar orada zamansız görünür.` : ''}
                </Alert>
              ) : null}
              {hasWordTimes(marks) ? <Alert severity="warning">Kelime zamanları silinir; satırları dinledikten sonra yeniden dağıtın.</Alert> : null}
            </Stack>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Kapat</Button>
        {edits.length && marks.some((m) => m.start != null) ? (
          <Tooltip title={dirty ? 'Önce stüdyodaki zamanları kaydedin' : 'Şu anki zamanlar kalır, tekrarlar eklenmez'}>
            <span><Button disabled={saving || dirty || (own && !ownLabel.trim())} onClick={() => { onStop(); onApply(null, edits, ownLabel.trim()); }}>Yalnız Sözü Kaydet</Button></span>
          </Tooltip>
        ) : null}
        <Button variant="contained" disabled={!timed || saving || (own && !ownLabel.trim())} onClick={() => { onStop(); onApply(final, edits, ownLabel.trim()); }}>
          {saving ? 'Aktarılıyor…' : 'Stüdyoya Aktar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
