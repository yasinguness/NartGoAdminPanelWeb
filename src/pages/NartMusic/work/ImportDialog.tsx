import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import { splitLayeredLrc } from './lyricTime';
import UploadIcon from '@mui/icons-material/UploadFile';
import { recordingLabel } from '../musicUi';
import {
  fmtMs, musicError, musicService, type ImportFormat, type ImportPreview, SCRIPT_LABEL, type LyricVersion, type Script, type Timing,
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

export default function ImportDialog({ workId, version, onClose, onApplied, onLayered }: {
  workId: string; version: LyricVersion; onClose: () => void; onApplied: () => void;
  /** Tek dosyada birden çok yazı varsa içerik yapıştırma kutularına devredilir. */
  onLayered: (content: string) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [format, setFormat] = useState<ImportFormat>('lrc');
  const otherScript = version.baseScript === 'cyrl' ? 'latn' : 'cyrl';
  const [mode, setMode] = useState<Script | 'timing'>(() =>
    version.lines.some(l => l[version.baseScript === 'cyrl' ? 'latn' : 'orig']?.text) ? 'timing' : otherScript);
  const layer = format === 'lrc' && version.lines.length && mode !== 'timing' ? mode : null;
  const target = layer === 'latn' ? 'latn' : 'orig';
  const [content, setContent] = useState('');
  const [recordingId, setRecordingId] = useState(version.usedByRecordings.length === 1 ? version.usedByRecordings[0] : '');
  const [includeTimes, setIncludeTimes] = useState(false);
  const [prior, setPrior] = useState<Timing | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', workId], queryFn: () => musicService.recordings(workId) });
  const using = recordings.filter((r) => r.lyricVersionId === version.id);

  // Tek dosyada birden çok yazı: sunucu aynı zamanlı satırları ayrı dize sayar, bu yüzden yapıştırma kutularına yönlendirilir.
  const layered = format === 'lrc' && !!splitLayeredLrc(content);

  const input = () => ({ format, content, lyricVersionId: version.id, recordingId: layer && !includeTimes ? null : recordingId || null });
  const dry = useMutation({
    mutationFn: async () => {
      const request = input();
      const [parsed, timing] = await Promise.all([
        musicService.importLyrics(request, true),
        request.recordingId && version.lines.length ? musicService.timing(request.recordingId) : null,
      ]);
      return { parsed, timing };
    },
    onSuccess: ({ parsed, timing }) => { setPreview(parsed); setPrior(timing); setError(null); },
    onError: (e) => { setPreview(null); setError(musicError(e)); },
  });
  const apply = useMutation({
    mutationFn: async () => {
      if (!layer && (!prior || format !== 'lrc')) return musicService.importLyrics(input(), false);
      if (!preview) throw new Error('Önce eşleşmeleri kontrol edin.');
      const latest = await musicService.lyricVersion(version.id);
      if (latest.updatedAt !== version.updatedAt || latest.lines.length !== preview.lines.length
          || latest.lines.some((l, i) => l.id !== version.lines[i]?.id)) {
        throw new Error('Söz satırları değişti. Güncel sürümü açıp eşleşmeleri tekrar kontrol edin.');
      }
      const lines = layer ? latest.lines.map((line, i) => ({
        id: line.id, section: line.section, orig: line.orig?.text, latn: line.latn?.text,
        pron: line.pron?.text, tr: line.tr?.text, en: line.en?.text, [target]: preview.lines[i].orig,
      })) : null;
      const timing = prior && preview.appliesTiming ? {
        recordingId: prior.recordingId, lockVersion: prior.lockVersion,
        rows: preview.lines.map((l, row) => {
          const base = layer === latest.baseScript ? l.orig : prior.lines[row]?.text;
          const words = base?.trim() === l.orig?.trim() && l.words?.length === base?.trim().split(/\s+/).length
            ? (l.words ?? []).map((word, i) => ({ i, s: word.s, e: word.e ?? l.endMs! })) : [];
          return { row, startMs: l.startMs!, endMs: l.endMs!, words };
        }),
      } : undefined;
      await musicService.saveStudio(latest.id, latest.updatedAt, lines, timing);
      return preview;
    },
    onSuccess: () => { enqueueSnackbar('Aktarıldı', { variant: 'success' }); onApplied(); onClose(); },
    onError: (e) => setError(e instanceof Error && !('response' in e) ? e.message : musicError(e)),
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
    <Dialog open onClose={apply.isPending ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>Dosyadan Aktar</DialogTitle>
      <DialogContent>
        <Stack component="fieldset" disabled={dry.isPending || apply.isPending} spacing={2} sx={{ mt: 1, p: 0, border: 0, minWidth: 0 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select label="Biçim" value={format} onChange={(e) => changed(() => setFormat(e.target.value as ImportFormat))} sx={{ minWidth: 140 }}>
              <MenuItem value="lrc">LRC</MenuItem>
              <MenuItem value="ttml">TTML</MenuItem>
              <MenuItem value="csv">CSV</MenuItem>
            </TextField>
            {format === 'lrc' && version.lines.length > 0 && (
              <TextField select label="LRC aktarımı" value={mode} sx={{ minWidth: 220 }}
                onChange={(e) => changed(() => setMode(e.target.value as Script | 'timing'))}>
                <MenuItem value="latn">Latin metni eşleştir</MenuItem>
                <MenuItem value="cyrl">Kiril metni eşleştir</MenuItem>
                <MenuItem value="timing">Yalnız zamanlama</MenuItem>
              </TextField>
            )}
            <TextField select label="Zamanı hangi kayda yazalım" value={layer && !includeTimes ? '' : recordingId} sx={{ flex: 1 }}
              onChange={(e) => changed(() => { setRecordingId(e.target.value); setIncludeTimes(!!e.target.value); })}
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

          {layered ? (
            <Alert severity="info" action={<Button color="inherit" onClick={() => { onClose(); onLayered(content); }}>Kutulara Ayır</Button>}>
              Bu dosyada birden çok yazı var (örneğin Latin, Kiril ve Türkçe). Kutulara ayırıp kontrol edin, sonra kaydedin.
            </Alert>
          ) : layer ? (
            <Alert severity="info">
              {SCRIPT_LABEL[layer]} metni, LRC zaman sırasına göre mevcut {version.lines.length} dizeyle eşleşir.
              Diğer yazılar korunur. {includeTimes && recordingId ? 'Seçilen kaydın zamanları LRC ile değişir.' : 'Zamanları da almak için kayıt seçin.'}
            </Alert>
          ) : version.lines.length ? (
            <Alert severity="info">
              Bu sürümde {version.lines.length} satır var. Dosyadaki satır sayısı aynı olmalı; metin değişmez, yalnız zaman alınır.
            </Alert>
          ) : <Alert severity="info">Dosyadaki sözler sürümün ana yazısına ({SCRIPT_LABEL[version.baseScript]}) eklenir.</Alert>}
          {error ? <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>{error}</Alert> : null}

          {preview ? (
            <Stack spacing={1}>
              <Typography fontWeight={600}>
                {preview.lines.length} satır okundu.
                {preview.createsLines ? ' Satırlar oluşturulacak.' : ''}
                {preview.appliesTiming ? (preview.hasWords ? ' Satır ve kelime zamanı yazılacak.' : ' Satır zamanı yazılacak.') : ' Zaman yazılmayacak.'}
              </Typography>
              {preview.appliesTiming && prior?.lines.some(l => l.startMs != null) && <Alert severity="warning">
                Bu kaydın mevcut zamanları değişecek. Metin veya kelime sayısı eşleşmezse yalnız satır zamanı alınır.
              </Alert>}
              {preview.warnings.filter(w => !layer || (!w.includes('yalnız zaman alınır') && !w.startsWith('Kayıt seçilmedi;'))).map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
              <Box sx={{ maxHeight: 280, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Satır</TableCell>{prior && <TableCell>Mevcut başlangıç</TableCell>}<TableCell>Başlangıç</TableCell><TableCell>Bitiş</TableCell>
                      {layer && <TableCell>{SCRIPT_LABEL[layer === 'latn' ? 'cyrl' : 'latn']} (mevcut)</TableCell>}
                      {layer && <TableCell>{SCRIPT_LABEL[layer]} (mevcut)</TableCell>}
                      <TableCell>{layer ? SCRIPT_LABEL[layer] + ' (dosya)' : 'Metin'}</TableCell><TableCell>Kelime</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {preview.lines.map((l, i) => (
                      <TableRow key={i}>
                        <TableCell>{layer ? i + 1 : l.sourceLine}</TableCell>
                        {prior && <TableCell>{fmtMs(prior.lines[i]?.startMs)}</TableCell>}
                        <TableCell>{fmtMs(l.startMs)}</TableCell>
                        <TableCell>{fmtMs(l.endMs)}</TableCell>
                        {layer && <TableCell>{version.lines[i]?.[layer === 'latn' ? 'orig' : 'latn']?.text}</TableCell>}
                        {layer && <TableCell>{version.lines[i]?.[target]?.text}</TableCell>}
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
        <Button disabled={apply.isPending} onClick={onClose}>Vazgeç</Button>
        <Button disabled={layered || !content.trim() || dry.isPending || apply.isPending} onClick={() => dry.mutate()}>Önizle</Button>
        <Button variant="contained" disabled={!preview || dry.isPending || apply.isPending || (!layer && !preview.createsLines && !preview.appliesTiming)} onClick={() => apply.mutate()}>Aktar</Button>
      </DialogActions>
    </Dialog>
  );
}
