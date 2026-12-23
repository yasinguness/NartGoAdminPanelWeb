import { Box, Paper, Stack, Typography } from '@mui/material';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTheme } from '@mui/material/styles';

/** 95 → "1 sa 35 dk" */
export const fmtMinutes = (m: number) => {
  const total = Math.round(m);
  if (total < 60) return `${total.toLocaleString('tr-TR')} dk`;
  const h = Math.floor(total / 60);
  return `${h.toLocaleString('tr-TR')} sa${total % 60 ? ` ${total % 60} dk` : ''}`;
};

/** "2026-12-22" → "22 Ara" (saat dilimine göre kaymaz). */
const fmtDay = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

/** Eksik günleri sıfırla doldurur; sunucu yalnız kayıt olan günleri döner. */
function fillDays<T extends { day: string; minutes: number }>(rows: T[], days: number) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.UTC(y, m - 1, d - (days - 1 - i))).toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, minutes: 0 };
  });
}

/** Gün gün geçirilen süre. [detail] üzerine gelinen günün ikinci satırı. */
export function MinutesByDay<T extends { day: string; minutes: number }>({ rows, days, detail, height = 240 }: {
  rows: T[]; days: number; detail: (row: T) => string; height?: number;
}) {
  const theme = useTheme();
  const tick = { fontSize: 11, fill: theme.palette.text.secondary };
  return (
    <Box sx={{ height }}>
      <ResponsiveContainer>
        <BarChart data={fillDays(rows, days)} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={theme.palette.divider} vertical={false} />
          <XAxis dataKey="day" tickFormatter={fmtDay} tick={tick} minTickGap={24} tickLine={false} />
          <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={56} tickFormatter={(v) => `${v} dk`} />
          <Tooltip cursor={{ fill: theme.palette.action.hover }} content={({ active, payload }) => {
            const row = payload?.[0]?.payload as T | undefined;
            if (!active || !row) return null;
            return (
              <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
                <Typography variant="body2" fontWeight={700}>{fmtDay(row.day)}: {fmtMinutes(row.minutes)}</Typography>
                <Typography variant="body2" color="text.secondary">{row.minutes || 'plays' in row || 'users' in row ? detail(row) : 'Kayıt yok'}</Typography>
              </Paper>
            );
          }} />
          <Bar dataKey="minutes" fill={theme.palette.primary.main} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}

/** Adı, payı ve değeri görünen sıralı çubuklar. */
export function ShareBars({ rows }: { rows: { key: string; label: string; value: number; text: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <Stack spacing={1.25}>
      {rows.map((r) => (
        <Box key={r.key}>
          <Stack direction="row" justifyContent="space-between" gap={2}>
            <Typography variant="body2">{r.label}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{r.text}</Typography>
          </Stack>
          <Box sx={{ height: 6, borderRadius: 1, bgcolor: 'action.hover', mt: 0.5 }}>
            <Box sx={{ height: 1, borderRadius: 1, bgcolor: 'primary.main', width: `${(r.value / max) * 100}%` }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
