import { useMemo, useState, useSyncExternalStore } from 'react';
import { Box, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { findLine, finderLines, wordFills, type Marks } from './timingModel';

/** Oynatma saati: her karede güncellenir; yalnız abone olan küçük bileşenler yeniden çizilir. */
export interface Clock { get: () => number; set: (ms: number) => void; subscribe: (fn: () => void) => () => void }
export function createClock(): Clock {
  let now = 0;
  const subs = new Set<() => void>();
  return {
    get: () => now,
    set: (ms) => { if (ms !== now) { now = ms; subs.forEach((f) => f()); } },
    subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
  };
}
export const useClock = (c: Clock) => useSyncExternalStore(c.subscribe, c.get);

export interface PreviewLine { orig: string; pron?: string; words: string[]; pronWords: string[]; tr?: string }

/** Kelime dolgusu: soldan sağa renk dolar (uygulamadaki karaoke ile aynı oran). */
function Filled({ text, ratio, size, dark }: { text: string; ratio: number; size: number; dark: boolean }) {
  const p = Math.round(ratio * 1000) / 10;
  return (
    <Box component="span" sx={{
      fontSize: size,
      fontWeight: 700,
      mr: '0.32em',
      display: 'inline-block',
      lineHeight: 1.35,
      backgroundImage: (t) => dark
        ? `linear-gradient(90deg, #90caf9 ${p}%, rgba(255,255,255,0.32) ${p}%)`
        : `linear-gradient(90deg, ${t.palette.primary.main} ${p}%, ${t.palette.text.disabled} ${p}%)`,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      color: 'transparent',
    }}>{text}</Box>
  );
}

function Words({ words, fills, size, dark }: { words: string[]; fills: number[]; size: number; dark: boolean }) {
  // Kelime zamanı yoksa tek oran bütün satıra yayılır.
  if (fills.length === 1 && words.length !== 1) return <Filled text={words.join(' ')} ratio={fills[0]} size={size} dark={dark} />;
  return <>{words.map((w, k) => <Filled key={k} text={w} ratio={fills[k] ?? 0} size={size} dark={dark} />)}</>;
}

/** Önizleme: kaydedilmemiş işaretlerle, uygulamadaki satır bulucu ve kelime dolgusunun aynısı. */
export default function TimingPreview({ clock, marks, lines, durationMs }: {
  clock: Clock; marks: Marks; lines: PreviewLine[]; durationMs?: number | null;
}) {
  const [stage, setStage] = useState<'dark' | 'light'>('dark');
  const dark = stage === 'dark';
  const t = useClock(clock);
  const { lines: fl, index } = useMemo(() => finderLines(marks, durationMs), [marks, durationMs]);
  const found = findLine(fl, t);
  const cur = found.line >= 0 ? lines[index[found.line]] : undefined;
  const fills = found.line >= 0 ? wordFills(fl[found.line], t) : [];
  const next = found.line + 1 < fl.length ? lines[index[found.line + 1]] : undefined;
  const gap = !found.active && found.nextInMs != null && found.nextInMs >= 3000;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.5,
        minHeight: 240,
        bgcolor: dark ? '#0F1A14' : 'background.paper',
        color: dark ? '#F4F7F5' : 'text.primary',
        borderColor: dark ? 'rgba(255,255,255,0.14)' : 'divider',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="body2" fontWeight={700}>Karaoke Sahne Önizlemesi</Typography>
          <Typography variant="caption" sx={{ color: dark ? 'rgba(255,255,255,0.6)' : 'text.secondary' }}>
            Kaydedilmemiş işaretler dahil canlı simülasyon
          </Typography>
        </Box>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={stage}
          onChange={(_, v) => v && setStage(v)}
          sx={{
            '& .MuiToggleButton-root': {
              py: 0.25,
              px: 1,
              fontSize: 11,
              color: dark ? 'rgba(255,255,255,0.7)' : undefined,
              borderColor: dark ? 'rgba(255,255,255,0.2)' : undefined,
            },
            '& .MuiToggleButton-root.Mui-selected': {
              bgcolor: dark ? 'rgba(255,255,255,0.16)' : undefined,
              color: dark ? '#fff' : undefined,
            },
          }}
        >
          <ToggleButton value="dark">Sahne</ToggleButton>
          <ToggleButton value="light">Açık</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
        {fl.length === 0 ? (
          <Typography sx={{ color: dark ? 'rgba(255,255,255,0.6)' : 'text.secondary' }}>
            Henüz zamanlanmış satır yok. Çalmaya başlayıp Enter veya Satır Başı düğmesiyle işaretleyin.
          </Typography>
        ) : (
          <Stack spacing={1.25} sx={{ width: '100%' }}>
            {gap && cur ? (
              <Typography variant="caption" sx={{ color: dark ? '#90caf9' : 'primary.main', fontWeight: 600 }}>
                Sonraki satıra {Math.ceil(found.nextInMs! / 1000)} sn
              </Typography>
            ) : null}
            {cur ? (
              <Box sx={{ opacity: found.active ? 1 : 0.55 }}>
                <Box lang="kbd"><Words words={cur.words} fills={fills} size={24} dark={dark} /></Box>
                {cur.pronWords.length ? (
                  <Box sx={{ mt: 0.5 }}>
                    <Words
                      words={cur.pronWords}
                      fills={cur.pronWords.length === cur.words.length ? fills : [fills.length === 1 ? fills[0] : avg(fills)]}
                      size={16}
                      dark={dark}
                    />
                  </Box>
                ) : null}
                {cur.tr ? (
                  <Typography variant="body2" sx={{ mt: 0.75, color: dark ? 'rgba(255,255,255,0.72)' : 'text.secondary' }}>
                    {cur.tr}
                  </Typography>
                ) : null}
              </Box>
            ) : (
              <Typography sx={{ color: dark ? 'rgba(255,255,255,0.6)' : 'text.secondary' }}>
                İlk satır {Math.ceil((found.nextInMs ?? 0) / 1000)} sn sonra
              </Typography>
            )}
            {next ? (
              <Typography sx={{ fontSize: 16, color: dark ? 'rgba(255,255,255,0.35)' : 'text.disabled', pt: 0.5 }}>
                {next.orig}
              </Typography>
            ) : null}
          </Stack>
        )}
      </Box>
    </Paper>
  );
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
