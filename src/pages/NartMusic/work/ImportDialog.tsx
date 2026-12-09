import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFile';
import { recordingLabel } from '../musicUi';
import {
  fmtMs, musicError, musicService, type ImportFormat, type ImportPreview, type LyricVersion,
} from '../../../services/musicService';

/**
 * Dosyadan aktarma: LRC (satır ya da kelime zamanlı), TTML, CSV. Önce sunucuda deneme (dryRun) yapılır, sonra uygulanır.
 * Sürüm boşsa satırlar oluşur; doluysa metin değişmez, satır sayısı tutuyorsa yalnız zaman alınır.
 */
const FORMAT_HINT: Record<ImportFormat, string> = {
  lrc: '[00:12.40]Satır metni. Kelime zamanı için <00:12.40>kelime biçimi.',
  ttml: '<p begin="00:00:12.400" end="00:00:15.100"> ve içinde <span> kelimeleri.',
  csv: 'Başlık satırı zorunlu: metin (ya da latin, kiril); okunus; tr; en; bolum; baslangic; bitis. Metin sürümün ana yazısına yazılır.',
};

const guessFormat = (name: string): ImportFormat | null => {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'lrc') return 'lrc';
  if (ext === 'ttml' || ext === 'xml') return 'ttml';
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return 'csv';
  return null;
};

export default function ImportDialog({ workId, version, onClose, onApplied }: {
  workId: string; version: LyricVersion; onClose: () => void; onApplied: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [format, setFormat] = useState<ImportFormat>('lrc');
  const [content, setContent] = useState('');
  const [recordingId, setRecordingId] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', workId], queryFn: () => musicService.recordings(workId) });
  const using = recordings.filter((r) => r.lyricVersionId === version.id);

  const input = () => ({ format, content, lyricVersionId: version.id, recordingId: recordingId || null });
  const dry = useMutation({
    mutationFn: () => musicService.importLyrics(input(), true),
    onSuccess: (p) => { setPreview(p); setError(null); },
    onError: (e) => { setPreview(null); setError(musicError(e)); },
  });
  const apply = useMutation({
    mutationFn: () => musicService.importLyrics(input(), false),
    onSuccess: () => { enqueueSnackbar('Aktarıldı', { variant: 'success' }); onApplied(); onClose(); },
    onError: (e) => setError(musicError(e)),
  });

  const readFile = async (file?: File) => {
    if (!file) return;
    const f = guessFormat(file.name);
    if (f) setFormat(f);
    setContent(await file.text());
    setPreview(null);
  };
  const changed = (fn: () => void) => { fn(); setPreview(null); setError(null); };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Dosyadan Aktar</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select label="Biçim" value={format} onChange={(e) => changed(() => setFormat(e.target.value as ImportFormat))} sx={{ minWidth: 140 }}>
              <MenuItem value="lrc">LRC</MenuItem>
              <MenuItem value="ttml">TTML</MenuItem>
              <MenuItem value="csv">CSV</MenuItem>
            </TextField>
            <TextField select label="Zamanı hangi kayda yazalım" value={recordingId} sx={{ flex: 1 }}
              onChange={(e) => changed(() => setRecordingId(e.target.value))}
              helperText={using.length ? 'Seçmezseniz yalnız metin aktarılır.' : 'Bu sürümü kullanan kayıt yok; yalnız metin aktarılır.'}>
              <MenuItem value="">Yalnız metin</MenuItem>
              {using.map((r) => <MenuItem key={r.id} value={r.id}>{recordingLabel(r, false)}</MenuItem>)}
            </TextField>
            <Box>
              <Button component="label" variant="outlined" startIcon={<UploadIcon />} sx={{ height: 56 }}>
                Dosya Seç
                <input hidden type="file" accept=".lrc,.ttml,.xml,.csv,.tsv,.txt" onChange={(e) => readFile(e.target.files?.[0])} />
              </Button>
            </Box>
          </Stack>
          <TextField multiline minRows={8} maxRows={16} label="İçerik" value={content} helperText={FORMAT_HINT[format]}
            onChange={(e) => changed(() => setContent(e.target.value))} InputProps={{ sx: { fontFamily: 'monospace', fontSize: 13 } }} />

          {version.lines.length ? (
            <Alert severity="info">
              Bu sürümde {version.lines.length} satır var. Dosyadaki satır sayısı aynı olmalı; metin değişmez, yalnız zaman alınır.
            </Alert>
          ) : <Alert severity="info">Sürüm boş: dosyadaki satırlar sürüme eklenir.</Alert>}
          {error ? <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>{error}</Alert> : null}

          {preview ? (
            <Stack spacing={1}>
              <Typography fontWeight={600}>
                {preview.lines.length} satır okundu.
                {preview.createsLines ? ' Satırlar oluşturulacak.' : ''}
                {preview.appliesTiming ? (preview.hasWords ? ' Satır ve kelime zamanı yazılacak.' : ' Satır zamanı yazılacak.') : ' Zaman yazılmayacak.'}
              </Typography>
              {preview.warnings.map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
              <Box sx={{ maxHeight: 280, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Satır</TableCell><TableCell>Başlangıç</TableCell><TableCell>Bitiş</TableCell>
                      <TableCell>Metin</TableCell><TableCell>Kelime</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {preview.lines.map((l, i) => (
                      <TableRow key={i}>
                        <TableCell>{l.sourceLine}</TableCell>
                        <TableCell>{fmtMs(l.startMs)}</TableCell>
                        <TableCell>{fmtMs(l.endMs)}</TableCell>
                        <TableCell>{l.orig}</TableCell>
                        <TableCell>{l.words?.length ?? ''}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Stack>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button disabled={!content.trim() || dry.isPending} onClick={() => dry.mutate()}>Önizle</Button>
        <Button variant="contained" disabled={!preview || apply.isPending} onClick={() => apply.mutate()}>Aktar</Button>
      </DialogActions>
    </Dialog>
  );
}
