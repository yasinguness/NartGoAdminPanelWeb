import { useMemo, useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField,
} from '@mui/material';
import { fmtMs, type Timing } from '../../../services/musicService';
import { readStampedLyrics, stampedMark } from '../work/lyricTime';
import { containsLyricJson, JSON_LYRIC_ERROR } from '../work/lyricInput';
import { lineEnd, validate, type Marks } from './timingModel';

export default function LrcTimingDialog({ timing, marks, onApply, onClose, onListen }: {
  timing: Timing; marks: Marks; onApply: (next: Marks) => void; onClose: () => void; onListen: (ms: number) => void;
}) {
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState('');
  const result = useMemo(() => {
    if (!text.trim()) return null;
    try {
      if (containsLyricJson(text)) throw new Error(JSON_LYRIC_ERROR);
      const lines = readStampedLyrics(text);
      if (!lines?.length) throw new Error('Zamanlı satır bulunamadı. Örnek: [00:12.40] Şarkı sözü');
      if (lines.length !== marks.length) throw new Error(
        'Kayıtta ' + marks.length + ', LRC içinde ' + lines.length + ' satır var. Satırları eşitleyin veya Toplu Düzenle ile sözleri düzenleyin.');
      const next = marks.map((mark, i) => {
        if (timing.lines[i]?.lineId !== mark.lineId) throw new Error('Söz sırası değişti. Güncel kaydı açın.');
        return stampedMark(mark, lines[i], timing.lines[i].text);
      });
      const error = validate(next, timing.durationMs).find(issue => issue.level === 'error');
      if (error) throw new Error(error.message);
      const differences = lines.filter((l, i) => l.text !== timing.lines[i].text).length;
      const lost = next.filter((m, i) => !m.words.some(w => w.s != null) &&
        (lines[i].words?.length || marks[i].words.some(w => w.s != null))).length;
      return { lines, next, differences, lost };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [text, marks, timing]);
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>LRC ile Zamanla</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction="row" alignItems="center" spacing={2}>
            <Button component="label" variant="outlined">Dosya Seç
              <input hidden type="file" accept=".lrc,.txt" onChange={async e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try { setText(await file.text()); setFileError(''); }
                catch { setFileError('Dosya okunamadı. LRC metnini yapıştırabilirsiniz.'); }
              }} />
            </Button>
            <span>{marks.filter(m => m.start != null).length} / {marks.length} satır zamanlı</span>
          </Stack>
          <TextField multiline minRows={4} maxRows={10} label="LRC metni" value={text}
            onChange={e => { setText(e.target.value); setFileError(''); }}
            helperText="Sözler değişmez. Zamanları stüdyoda dinleyebilir, geri alabilir ve kaydedebilirsiniz." />
          {(fileError || result?.error) && <Alert severity="error">{fileError || result?.error}</Alert>}
          {result?.next && <>
            <Alert severity={result.differences || result.lost ? 'warning' : 'info'}>
              {result.lines.length} satır sırayla eşleşti. {result.differences} söz farkı var.
              {result.lost > 0 && ' ' + result.lost + ' satırda yalnız satır zamanı kullanılacak. Bu satırların kelime zamanları korunmayacak.'}
            </Alert>
            <TableContainer sx={{ maxHeight: 340 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow>
                  {['#', 'Kayıt', 'LRC', 'Mevcut söz', 'Dosyadaki söz'].map(label => <TableCell key={label}>{label}</TableCell>)}
                </TableRow></TableHead>
                <TableBody>{result.lines.map((l, i) => (
                  <TableRow key={marks[i].lineId} selected={l.text !== timing.lines[i].text}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>{fmtMs(marks[i].start)} – {fmtMs(lineEnd(marks, i, timing.durationMs))}</TableCell>
                    <TableCell><Button size="small" onClick={() => onListen(l.ms)}>
                      {fmtMs(l.ms)} – {fmtMs(lineEnd(result.next, i, timing.durationMs))}
                    </Button></TableCell>
                    <TableCell>{timing.lines[i].text}</TableCell><TableCell>{l.text}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </TableContainer>
          </>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!result?.next || !!fileError}
          onClick={() => result?.next && onApply(result.next)}>Stüdyoya Aktar</Button>
      </DialogActions>
    </Dialog>
  );
}
