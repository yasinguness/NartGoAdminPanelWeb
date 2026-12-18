import { useState, type ReactNode } from 'react';
import { useSnackbar } from 'notistack';
import { Box, Chip, Paper, Stack, Typography, alpha } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';

/** Stüdyonun ChatGPT pencerelerinin (Söz Ekle, Otomatik Zamanla) ortak parçaları. */
export function MethodCard({ selected, onSelect, title, note, text }: {
  selected: boolean; onSelect: () => void; title: string; note: string; text: string;
}) {
  return (
    <Paper
      variant="outlined"
      component="button"
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      sx={(t) => ({
        p: 2,
        textAlign: 'left',
        cursor: 'pointer',
        font: 'inherit',
        color: 'inherit',
        borderRadius: 2,
        bgcolor: selected ? alpha(t.palette.primary.main, 0.06) : 'background.paper',
        borderColor: selected ? 'primary.main' : 'divider',
        boxShadow: selected ? `inset 0 0 0 1px ${t.palette.primary.main}` : 'none',
        transition: 'border-color .15s, background-color .15s, box-shadow .15s',
        '&:hover': {
          borderColor: 'primary.main',
          bgcolor: selected ? alpha(t.palette.primary.main, 0.08) : 'action.hover',
        },
        '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
      })}
    >
      <Stack direction="row" alignItems="flex-start" spacing={1.25}>
        {selected
          ? <CheckIcon color="primary" sx={{ fontSize: 20, mt: 0.2, flexShrink: 0 }} />
          : <RadioButtonUncheckedIcon sx={{ fontSize: 20, mt: 0.2, color: 'text.disabled', flexShrink: 0 }} />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography variant="subtitle2" fontWeight={700}>{title}</Typography>
            {note ? (
              <Chip
                size="small"
                variant="outlined"
                color={selected ? 'primary' : 'default'}
                label={note}
                sx={{ height: 20, fontSize: 11 }}
              />
            ) : null}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.45 }}>{text}</Typography>
        </Box>
      </Stack>
    </Paper>
  );
}

export function Step({ n, title, done, last, children }: {
  n: number; title: string; done?: boolean; last?: boolean; children: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={1.75} sx={{ position: 'relative' }}>
      <Stack alignItems="center" sx={{ flexShrink: 0 }}>
        {done ? (
          <CheckIcon color="success" aria-label="Tamam" sx={{ fontSize: 28 }} />
        ) : (
          <Box sx={(t) => ({
            width: 28,
            height: 28,
            borderRadius: '50%',
            border: 1.5,
            borderColor: 'primary.main',
            bgcolor: alpha(t.palette.primary.main, 0.06),
            color: 'primary.main',
            display: 'grid',
            placeItems: 'center',
            fontSize: 13,
            fontWeight: 700,
          })}>
            {n}
          </Box>
        )}
        {!last ? (
          <Box sx={{
            width: 2,
            flex: 1,
            minHeight: 14,
            mt: 0.5,
            borderRadius: 1,
            bgcolor: done ? 'success.main' : 'divider',
            opacity: done ? 0.35 : 1,
          }} />
        ) : null}
      </Stack>
      <Box sx={{ flex: 1, minWidth: 0, pb: last ? 0 : 1 }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minHeight: 28, mb: 0.75 }}>
          <Typography fontWeight={600} sx={{ lineHeight: 1.25 }}>{title}</Typography>
          {done ? <Chip size="small" color="success" variant="outlined" label="Tamam" sx={{ height: 20, fontSize: 11 }} /> : null}
        </Stack>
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
