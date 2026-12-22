import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Alert, Box, Button, LinearProgress, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import CopyIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { musicError, musicService, type LyricFindState, type Recording } from '../../../services/musicService';
import { Step, useAudioDownload } from '../timing/DialogParts';
import { parseLyricAnswer, type LyricAnswer } from './lyricAnswer';

const findKey = (recordingId?: string) => ['music', 'lyric-find', recordingId];

/** Sunucudaki arama: sayfa kapansa da sürer, dönünce sonucu burada bulunur. */
export function useLyricFind(recording: Recording | undefined, enabled: boolean) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: findKey(recording?.id),
    queryFn: () => musicService.lyricFind(recording!.id),
    enabled: enabled && !!recording,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 5000 : false),
  });
  const start = useMutation({
    mutationFn: () => musicService.startLyricFind(recording!.id),
    onSuccess: (state: LyricFindState) => qc.setQueryData(findKey(recording?.id), state),
    onError: () => void query.refetch(),
  });
  return { query, start, state: query.data, running: start.isPending || query.data?.status === 'running' };
}

/**
 * Sözü olmayan şarkıda ilk seçenek. Sunucuda OpenAI anahtarı varsa tek düğme; yoksa ya da istenirse ChatGPT'ye elle.
 * Bulunan söz kaydedilmez, Sözler sekmesinin kutularına düşer.
 */
export default function LyricFinder({ recording, find, fileName, hasFound, onShowFound, onFound }: {
  recording: Recording; find: ReturnType<typeof useLyricFind>; fileName: string;
  /** Daha önce bulunmuş ama kutulardan temizlenmiş söz var; yeniden aramadan geri getirilir. */
  hasFound: boolean; onShowFound: () => void; onFound: (answer: LyricAnswer) => void;
}) {
  const [manual, setManual] = useState(false);
  const { query, start, state, running } = find;

  if (query.isLoading) return <LinearProgress />;
  if (query.error || !state) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void query.refetch()}>Tekrar Dene</Button>}>
        {musicError(query.error, 'Söz arama açılamadı')}
      </Alert>
    );
  }
  if (running) {
    return (
      <Box role="status">
        <Typography fontWeight={600} sx={{ mb: 1 }}>Söz aranıyor…</Typography>
        <LinearProgress />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Birkaç dakika sürebilir. Sayfadan çıkabilirsiniz; bulunan söz burada sizi bekler.
        </Typography>
      </Box>
    );
  }
  const byHand = manual || !state.enabled;
  const failure = start.error ? musicError(start.error) : state.status === 'failed' ? state.message : '';
  return (
    <Stack spacing={1.5} alignItems="flex-start">
      {failure ? <Alert severity="error" sx={{ width: '100%' }}>{failure}</Alert> : null}
      {hasFound ? (
        <Button variant="contained" size="large" onClick={onShowFound}>Bulunan Sözü Göster</Button>
      ) : null}
      {state.enabled ? (
        <>
          <Button variant={hasFound ? 'outlined' : 'contained'} size={hasFound ? 'medium' : 'large'} startIcon={<SearchIcon />} onClick={() => start.mutate()}>
            {hasFound || failure ? 'Yeniden Ara' : 'Sözü Bul'}
          </Button>
          <Typography variant="body2" color="text.secondary">
            Şarkının sözünü bulur, bulamazsa dinleyip yazar. Kiril, Latin ve Türkçe birlikte gelir. Kullandıkça ücretlidir.
          </Typography>
          <Button size="small" aria-expanded={manual} onClick={() => setManual((v) => !v)}>
            {manual ? 'ChatGPT adımlarını gizle' : 'ChatGPT\'ye elle sor (ek ücret yok)'}
          </Button>
        </>
      ) : null}
      {byHand ? <ManualSteps recording={recording} prompt={state.prompt} fileName={fileName} onFound={onFound} /> : null}
    </Stack>
  );
}

function ManualSteps({ recording, prompt, fileName, onFound }: {
  recording: Recording; prompt: string; fileName: string; onFound: (answer: LyricAnswer) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const { data: audioUrl } = useQuery({
    queryKey: ['music', 'audio-url', recording.id], queryFn: () => musicService.recordingAudioUrl(recording.id), staleTime: 600_000, refetchOnWindowFocus: false,
  });
  const { download, downloading, downloaded } = useAudioDownload(audioUrl, fileName);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch { enqueueSnackbar('Metin kopyalanamadı; tarayıcı panoya izin vermiyor.', { variant: 'error' }); }
  };
  const read = (text: string) => {
    setAnswer(text);
    setError('');
    if (!text.trim()) return;
    try { onFound(parseLyricAnswer(text, recording.durationMs)); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2, width: '100%' }}>
      <Stack spacing={1.5}>
        <Step n={1} done={downloaded} title="Sesi indirin">
          <Button variant="outlined" size="small" startIcon={<DownloadIcon />} disabled={!audioUrl || downloading} onClick={() => void download()}>
            {downloading ? 'İndiriliyor…' : downloaded ? 'Tekrar İndir' : 'Sesi İndir'}
          </Button>
        </Step>
        <Step n={2} done={copied} title="Metni kopyalayın">
          <Button variant="outlined" size="small" startIcon={<CopyIcon />} onClick={() => void copy()}>{copied ? 'Tekrar Kopyala' : 'Metni Kopyala'}</Button>
        </Step>
        <Step n={3} title="ChatGPT'ye gönderin">
          <Typography variant="body2" color="text.secondary">
            <Link href="https://chatgpt.com" target="_blank" rel="noreferrer">ChatGPT'yi açın</Link>, GPT-6.3 Astra'yı seçin, ses dosyasını ve metni aynı mesajda gönderin.
          </Typography>
        </Step>
        <Step n={4} last title="Yanıtı yapıştırın">
          <Stack spacing={1}>
            <TextField multiline minRows={3} maxRows={6} fullWidth placeholder="ChatGPT'nin yanıtının tamamını buraya yapıştırın" value={answer}
              onChange={(e) => read(e.target.value)} error={!!error}
              inputProps={{ 'aria-label': 'ChatGPT yanıtı', style: { fontFamily: 'monospace', fontSize: 12 } }} />
            {error ? <Alert severity="error">{error}</Alert> : null}
          </Stack>
        </Step>
      </Stack>
    </Paper>
  );
}
