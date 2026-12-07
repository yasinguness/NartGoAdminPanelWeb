import { useMemo, useSyncExternalStore } from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';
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
function Filled({ text, ratio, size }: { text: string; ratio: number; size: number }) {
  const p = Math.round(ratio * 1000) / 10;
  return (
    <Box component="span" sx={{
      fontSize: size, fontWeight: 600, mr: '0.3em', display: 'inline-block',
      backgroundImage: (t) => `linear-gradient(90deg, ${t.palette.primary.main} ${p}%, ${t.palette.text.disabled} ${p}%)`,
      WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
    }}>{text}</Box>
  );
}

function Words({ words, fills, size }: { words: string[]; fills: number[]; size: number }) {
  // Kelime zamanı yoksa tek oran bütün satıra yayılır.
  if (fills.length === 1 && words.length !== 1) return <Filled text={words.join(' ')} ratio={fills[0]} size={size} />;
  return <>{words.map((w, k) => <Filled key={k} text={w} ratio={fills[k] ?? 0} size={size} />)}</>;
}

/** Önizleme: kaydedilmemiş işaretlerle, uygulamadaki satır bulucu ve kelime dolgusunun aynısı. */
export default function TimingPreview({ clock, marks, lines, durationMs }: {
  clock: Clock; marks: Marks; lines: PreviewLine[]; durationMs?: number | null;
}) {
  const t = useClock(clock);
  const { lines: fl, index } = useMemo(() => finderLines(marks, durationMs), [marks, durationMs]);
  const found = findLine(fl, t);
  const cur = found.line >= 0 ? lines[index[found.line]] : undefined;
  const fills = found.line >= 0 ? wordFills(fl[found.line], t) : [];
  const next = found.line + 1 < fl.length ? lines[index[found.line + 1]] : undefined;
  const gap = !found.active && found.nextInMs != null && found.nextInMs >= 3000;

  return (
    <Paper variant="outlined" sx={{ p: 2.5, minHeight: 220 }}>
      <Typography variant="caption" color="text.secondary">Önizleme (kaydedilmemiş hâl)</Typography>
      {fl.length === 0 ? (
        <Typography color="text.secondary" sx={{ mt: 2 }}>Henüz zamanlanmış satır yok.</Typography>
      ) : (
        <Stack spacing={1} sx={{ mt: 1.5 }}>
          {gap ? (
            <Typography color="text.secondary">Sonraki satıra {Math.ceil(found.nextInMs! / 1000)} sn</Typography>
          ) : null}
          {cur ? (
            <Box sx={{ opacity: found.active ? 1 : 0.55 }}>
              <Box lang="kbd"><Words words={cur.words} fills={fills} size={26} /></Box>
              {cur.pronWords.length ? (
                <Box><Words words={cur.pronWords} fills={cur.pronWords.length === cur.words.length ? fills : [fills.length === 1 ? fills[0] : avg(fills)]} size={17} /></Box>
              ) : null}
              {cur.tr ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{cur.tr}</Typography> : null}
            </Box>
          ) : (
            <Typography color="text.secondary">İlk satır {Math.ceil((found.nextInMs ?? 0) / 1000)} sn sonra</Typography>
          )}
          {next ? <Typography color="text.disabled" sx={{ fontSize: 18 }}>{next.orig}</Typography> : null}
        </Stack>
      )}
      <Box sx={{ mt: 3, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary">Yazı tipi denemesi</Typography>
        <Typography sx={{ fontSize: 22 }}>Ӏ ӏ Къ Гъ кӀ дж Кӏуэ Лъэпкъ Щӏыуэпс</Typography>
      </Box>
    </Paper>
  );
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
