import { useState, type ReactNode } from 'react';
import { useSnackbar } from 'notistack';
import { Box, Paper, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircle';

/** Stüdyonun ChatGPT pencerelerinin (Söz Ekle, Otomatik Zamanla) ortak parçaları. */
export function MethodCard({ selected, onSelect, title, note, text }: { selected: boolean; onSelect: () => void; title: string; note: string; text: string }) {
  return (
    <Paper variant="outlined" component="button" type="button" role="radio" aria-checked={selected} onClick={onSelect}
      sx={{
        p: 2, textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', bgcolor: selected ? 'action.selected' : 'background.paper',
        borderColor: selected ? 'primary.main' : 'divider', boxShadow: (t) => (selected ? `inset 0 0 0 1px ${t.palette.primary.main}` : 'none'),
        '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
      }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
        <Typography fontWeight={700}>{title}</Typography>
        <Typography variant="caption" color="text.secondary">{note}</Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{text}</Typography>
    </Paper>
  );
}

export function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5}>
      {done ? <CheckIcon color="success" aria-label="Tamam" sx={{ fontSize: 28 }} /> : (
        <Box sx={{ width: 28, height: 28, flexShrink: 0, borderRadius: '50%', border: 1, borderColor: 'divider', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 700 }}>{n}</Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={600} sx={{ lineHeight: '28px', mb: 0.75 }}>{title}</Typography>
        {children}
      </Box>
    </Stack>
  );
}

/** Kaydın sesini ChatGPT'ye verilecek dosya olarak indirir; uzantı içeriğin türünden seçilir. */
export function useAudioDownload(audioUrl: string | undefined, fileName: string) {
  const { enqueueSnackbar } = useSnackbar();
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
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
      setDownloaded(true);
      window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch { enqueueSnackbar('Ses indirilemedi. Sayfayı yenileyip yeniden deneyin.', { variant: 'error' }); } finally { setDownloading(false); }
  };
  return { download, downloading, downloaded };
}
