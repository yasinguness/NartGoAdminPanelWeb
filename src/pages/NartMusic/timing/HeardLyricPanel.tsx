import { useState } from 'react';
import { Alert, Box, Checkbox, IconButton, Stack, TextField, Tooltip, Typography, alpha } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import { fmtMs } from '../../../services/musicService';
import type { HeardLine } from './autoTiming';
import { useClock, type createClock } from './TimingPreview';

/**
 * Yazılı söz bu kayda ait değilse: duyulan satırlar sırayla, dinlenip düzeltilebilir.
 * Aynı duyulan satırlar (nakarat) bir düzeltmeyle birlikte değişir.
 */
export default function HeardLyricPanel({ lines, texts, onText, off, onSwitch, mixed, clock, playing, onListen, onToggle }: {
  lines: readonly HeardLine[];
  /** Duyulan metin → editörün yazdığı. */
  texts: Readonly<Record<string, string>>; onText: (heard: string, text: string) => void;
  off: ReadonlySet<number>; onSwitch: (start: number) => void;
  /** Satırların bir kısmı Kiril, bir kısmı Latin. */
  mixed: boolean;
  clock: ReturnType<typeof createClock>; playing: boolean; onListen: (ms: number) => void; onToggle: () => void;
}) {
  const now = useClock(clock);
  const [focused, setFocused] = useState<number | null>(null);
  const current = lines.reduce<HeardLine | null>((c, l) => (l.start <= now + 30 ? l : c), null);
  const times = new Map<string, number>();
  lines.forEach((l) => times.set(l.heard, (times.get(l.heard) ?? 0) + 1));
  return (
    <Box>
      <Stack spacing={1.5} sx={{ px: 3, py: 2 }}>
        <Alert severity="info">
          Yazılı söz bu kayda ait değilse duyulanı söz yapabilirsiniz. Metin kulaktan, kabaca Latin harfleriyle yazıldı: dinleyip düzeltin.
          Aynı duyulan satırlar birlikte düzelir. İşaretini kaldırdığınız satır söze girmez.
        </Alert>
        {mixed ? <Alert severity="warning">Satırların bir kısmı Kiril, bir kısmı Latin. Aktarmak için hepsini aynı yazıyla yazın.</Alert> : null}
      </Stack>
      {lines.map((l) => {
        const sounding = l === current && playing;
        const skipped = off.has(l.start);
        const count = times.get(l.heard) ?? 1;
        const text = texts[l.heard] ?? l.heard;
        return (
          <Stack key={l.start} direction="row" spacing={1.5} alignItems="center"
            sx={(t) => ({
              px: 2.5, py: 0.75, borderTop: 1, borderColor: 'divider', borderLeft: 3, borderLeftColor: sounding ? 'primary.main' : 'transparent',
              bgcolor: sounding ? alpha(t.palette.primary.main, 0.08) : 'transparent',
            })}>
            <IconButton size="small" color={sounding ? 'primary' : 'default'} onClick={() => (sounding ? onToggle() : onListen(l.start))}
              aria-label={sounding ? 'Durdur' : `${fmtMs(l.start)} anını dinle`}>
              {sounding ? <PauseIcon fontSize="small" /> : <PlayIcon fontSize="small" />}
            </IconButton>
            <Typography variant="caption" sx={{ width: 56, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{fmtMs(l.start)}</Typography>
            <TextField size="small" fullWidth value={text} disabled={skipped} error={!skipped && !text.trim()}
              onChange={(e) => onText(l.heard, e.target.value)} onFocus={() => setFocused(l.start)} onBlur={() => setFocused(null)}
              helperText={focused === l.start && count > 1 ? `Bu satır ${count} kez söyleniyor, hepsi birlikte değişir` : text !== l.heard ? `Duyulan: ${l.heard}` : undefined}
              inputProps={{ 'aria-label': `${fmtMs(l.start)} satırının sözü` }} />
            <Tooltip title={skipped ? 'Söze ekle' : 'Sözden çıkar'}>
              <Checkbox size="small" checked={!skipped} onChange={() => onSwitch(l.start)} inputProps={{ 'aria-label': 'Söze ekle' }} />
            </Tooltip>
          </Stack>
        );
      })}
    </Box>
  );
}
