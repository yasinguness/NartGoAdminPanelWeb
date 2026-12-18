import { useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, Paper, Stack, TextField, Typography,
} from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import CopyIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import LyricsOutlinedIcon from '@mui/icons-material/LyricsOutlined';
import type { Recording, Work } from '../../../services/musicService';
import LyricsPasteFields from '../work/LyricsPasteFields';
import { lineRanges, lyricPrompt, parseLyricAnswer, type LyricAnswer } from '../work/lyricAnswer';
import { checkPaste, EMPTY_PASTE, hasPaste, pasteTimes, type PasteTexts } from '../work/lyricPaste';
import { lyricAnswerKey } from './autoTimingStore';
import { MethodCard, Step, useAudioDownload } from './DialogParts';

type Method = 'chat' | 'paste';

const readSaved = (id: string, durationMs: number | null): { text: string; parsed: LyricAnswer } | null => {
  const text = localStorage.getItem(lyricAnswerKey(id));
  if (!text) return null;
  try { return { text, parsed: parseLyricAnswer(text, durationMs) }; } catch { return null; }
};

/**
 * Sözü olmayan kayıt için söz ekleme: ChatGPT'ye buldurup yanıtını yapıştırmak ya da eldeki sözü yapıştırmak.
 * İkisi de aynı söz kutularında kontrol edilir; zaman varsa stüdyoya kaydedilmemiş olarak gelir.
 */
export default function LyricAddDialog({ recording, work, durationMs, audioUrl, fileName, saving, onSave, onClose }: {
  recording: Recording; work: Work; durationMs: number | null; audioUrl?: string; fileName: string; saving: boolean;
  /** `ends`: satır başı (ms) → satır sonu (ms). */
  onSave: (texts: PasteTexts, ends: ReadonlyMap<number, number>) => void; onClose: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [saved] = useState(() => readSaved(recording.id, durationMs));
  const [method, setMethod] = useState<Method>('chat');
  const [answer, setAnswer] = useState(saved?.text ?? '');
  const [found, setFound] = useState<LyricAnswer | null>(saved?.parsed ?? null);
  const [error, setError] = useState('');
  const [chatTexts, setChatTexts] = useState<PasteTexts>(saved?.parsed.texts ?? EMPTY_PASTE);
  const [ownTexts, setOwnTexts] = useState<PasteTexts>(EMPTY_PASTE);
  const [reviewing, setReviewing] = useState(!!saved);
  const [showPrompt, setShowPrompt] = useState(false);
  const [copied, setCopied] = useState(false);
  const { download, downloading, downloaded } = useAudioDownload(audioUrl, fileName);

  const performers = [...recording.credits, ...work.credits].filter((c) => c.role === 'icraci').map((c) => c.displayName);
  const prompt = lyricPrompt({
    title: work.title, titleCyrl: work.titleCyrl, performers: [...new Set(performers)],
    language: [work.ethnosCode, work.dialectCode].filter(Boolean).join(', ').replace(/_/g, ' '),
  });

  const chat = method === 'chat';
  const texts = chat ? chatTexts : ownTexts;
  const editing = !chat || reviewing;
  const filled = hasPaste(texts);
  const check = checkPaste(texts);
  const timed = !!pasteTimes(texts);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      enqueueSnackbar('Metin kopyalandı. ChatGPT\'de ses dosyasıyla birlikte gönderin.', { variant: 'success' });
    } catch { enqueueSnackbar('Metin kopyalanamadı; tarayıcı panoya izin vermiyor.', { variant: 'error' }); }
  };
  const changeAnswer = (text: string) => {
    setAnswer(text);
    setFound(null);
    setError('');
    setChatTexts(EMPTY_PASTE);
    localStorage.removeItem(lyricAnswerKey(recording.id));
    if (!text.trim()) return;
    try {
      const parsed = parseLyricAnswer(text, durationMs);
      setFound(parsed);
      setChatTexts(parsed.texts);
      setReviewing(true);
      localStorage.setItem(lyricAnswerKey(recording.id), text);
    } catch (e) { setError((e as Error).message); }
  };
  const edited = !!found && JSON.stringify(chatTexts) !== JSON.stringify(found.texts);
  const close = () => {
    if (saving || ((edited || hasPaste(ownTexts)) && !window.confirm('Kaydedilmemiş söz silinsin mi?'))) return;
    onClose();
  };

  return (
    <Dialog open maxWidth="lg" fullWidth onClose={(_, why) => { if (why !== 'backdropClick') close(); }} PaperProps={{ sx: { height: { md: '88vh' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pr: 1.5, pb: 1.5 }}>
        {chat && reviewing ? (
          <IconButton size="small" aria-label="Geri" disabled={saving} onClick={() => setReviewing(false)}><BackIcon /></IconButton>
        ) : (
          <Box sx={{ width: 34, height: 34, borderRadius: 1.5, bgcolor: 'action.hover', display: 'grid', placeItems: 'center', color: 'primary.main', flexShrink: 0 }}>
            <LyricsOutlinedIcon fontSize="small" />
          </Box>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="h6" component="span" fontWeight={700} noWrap>
              {chat && reviewing ? 'Sözü Kontrol Et' : 'Söz Ekle'}
            </Typography>
            <Chip size="small" variant="outlined" label={chat ? (reviewing ? 'Adım 2 / 2' : 'Adım 1 / 2') : 'Hızlı yapıştırma'} sx={{ height: 22 }} />
          </Stack>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {work.title}
          </Typography>
        </Box>
        <IconButton aria-label="Kapat" disabled={saving} onClick={close}><CloseIcon /></IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {!(chat && reviewing) ? (
          <Stack spacing={3} sx={{ maxWidth: 780, mx: 'auto', py: 1 }}>
            <Box role="radiogroup" aria-label="Yöntem" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <MethodCard selected={chat} onSelect={() => setMethod('chat')} title="ChatGPT'den Al" note="Ek ücret yok"
                text="Sözü internette arar, bulamazsa şarkıyı dinleyip yazar. Yanıtını buraya yapıştırırsınız." />
              <MethodCard selected={!chat} onSelect={() => setMethod('paste')} title="Elimde Söz Var" note="Metin ya da LRC"
                text="Bir siteden, kitaptan ya da dosyadan aldığınız sözü yapıştırırsınız." />
            </Box>
            {chat ? (
              <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2 }}>
                <Stack spacing={1.5}>
                  <Step n={1} done={downloaded} title="Sesi indirin">
                    <Button variant="outlined" size="small" startIcon={<DownloadIcon />} disabled={!audioUrl || downloading} onClick={() => void download()}>
                      {downloading ? 'İndiriliyor…' : downloaded ? 'Tekrar İndir' : 'Sesi İndir'}
                    </Button>
                  </Step>
                  <Step n={2} done={copied} title="Metni kopyalayın">
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button variant="outlined" size="small" startIcon={<CopyIcon />} onClick={() => void copy()}>
                        {copied ? 'Tekrar Kopyala' : 'Metni Kopyala'}
                      </Button>
                      <Button size="small" startIcon={<InfoIcon />} aria-expanded={showPrompt} onClick={() => setShowPrompt((v) => !v)}>
                        {showPrompt ? 'Metni Gizle' : 'Metni Göster'}
                      </Button>
                    </Stack>
                    <Collapse in={showPrompt} unmountOnExit>
                      <Stack spacing={1} sx={{ mt: 1.5 }}>
                        <Typography variant="body2" color="text.secondary">
                          Şarkının adını ve söyleyeni verir; her dizenin zamanını, Latin ve Kiril yazısını, Türkçesini ve sözün nereden alındığını ister.
                          İngilizce yazılıdır, olduğu gibi verin.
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
                  <Step n={4} last done={!!found} title="Yanıtı yapıştırın">
                    <Stack spacing={1}>
                      <TextField multiline minRows={3} maxRows={6} fullWidth placeholder="ChatGPT'nin yanıtının tamamını buraya yapıştırın" value={answer}
                        onChange={(e) => changeAnswer(e.target.value)} error={!!error}
                        inputProps={{ 'aria-label': 'ChatGPT yanıtı', style: { fontFamily: 'monospace', fontSize: 12 } }} />
                      {error ? <Alert severity="error">{error}</Alert> : null}
                    </Stack>
                  </Step>
                </Stack>
              </Paper>
            ) : null}
          </Stack>
        ) : found ? (
          <Stack spacing={1} sx={{ mb: 2 }}>
            <Alert severity="warning">
              Söz taslaktır, kaydetmeden önce okuyun.
              {found.heard.length === found.lines ? ' Yayımlanmış söz bulunamadı, bütün satırlar dinlenerek yazıldı; yanlış kelime çok olabilir.'
                : found.heard.length ? ` Şu satırlar dinlenerek yazıldı, yanlış olabilir: ${lineRanges(found.heard)}.` : ''}
            </Alert>
            {found.sources.length ? (
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                ChatGPT'nin verdiği kaynak:{' '}
                {found.sources.map((s, i) => <span key={s}>{i ? ', ' : ''}<Link href={s} target="_blank" rel="noreferrer">{s}</Link></span>)}.
                {' '}Açıp karşılaştırın, doğruysa şarkının Kaynak ve İzin sekmesine ekleyin.
              </Typography>
            ) : null}
            {!found.timed ? (
              <Typography variant="body2" color="text.secondary">
                {found.tooLong ? 'Zamanlar kaydın süresini aştığı için alınmadı.' : 'Yanıtta bütün satırların zamanı yok.'} Sözü kaydettikten sonra Otomatik Zamanla'yı kullanın.
              </Typography>
            ) : null}
          </Stack>
        ) : null}
        {editing ? (
          <Box sx={{ mt: chat ? 0 : 3 }}>
            <LyricsPasteFields key={method} value={texts} onChange={chat ? setChatTexts : setOwnTexts} disabled={saving} minRows={10} boxesOnly={chat}
              ethnosCode={work.ethnosCode} dialectCode={work.dialectCode} stampNote="Köşeli parantezdeki zamanlar stüdyoya aktarılır, söze yazılmaz." />
          </Box>
        ) : null}
      </DialogContent>

      {editing || found ? (
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          {editing ? (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                {!filled ? '' : timed ? 'Söz hemen kaydedilir, zamanları stüdyoda siz kaydedersiniz.' : 'Söz kaydedilir, satırlar zamansız gelir.'}
              </Typography>
              <Button variant="contained" disabled={!filled || !!check.error || saving} onClick={() => onSave(texts, chat && found ? found.ends : new Map())}>
                {saving ? 'Kaydediliyor…' : 'Sözü Kaydet'}
              </Button>
            </>
          ) : <Button variant="contained" onClick={() => setReviewing(true)}>Sözü Kontrol Et</Button>}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
