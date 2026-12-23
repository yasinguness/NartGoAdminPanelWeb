import { useSearchParams, Link as RouterLink } from 'react-router-dom';
import {
  Alert, Avatar, Box, Button, Link, Paper, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import type { ReactNode } from 'react';
import { MinutesByDay, ShareBars, fmtMinutes } from '../../../components/Data/UsageChart';
import { sourceLabel, type ListeningOverview } from '../../../services/musicListeningService';
import { musicError } from '../../../services/musicService';

/** Dinleme sayfalarının ortak parçaları. Dönem adreste durur (`?gun=30`); sayfalar arasında taşınır. */

const PERIODS = [7, 30, 90, 365];

export function usePeriod(): [number, (days: number) => void] {
  const [params, setParams] = useSearchParams();
  const raw = Number(params.get('gun'));
  const set = (days: number) => setParams((p) => { p.set('gun', String(days)); return p; }, { replace: true });
  return [PERIODS.includes(raw) ? raw : 30, set];
}

export function PeriodPicker() {
  const [days, setDays] = usePeriod();
  return (
    <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v: number | null) => v && setDays(v)} aria-label="Son kaç gün">
      {PERIODS.map((d) => <ToggleButton key={d} value={d} sx={{ px: 1.5, whiteSpace: 'nowrap' }}>{d === 365 ? '1 yıl' : `${d} gün`}</ToggleButton>)}
    </ToggleButtonGroup>
  );
}

export const n = (v: number) => v.toLocaleString('tr-TR');
export const percent = (part: number, whole: number) => (whole ? Math.min(100, Math.round((part / whole) * 100)) : 0);

/** "Önceki 30 güne göre %12 fazla" */
export function versus(now: number, before: number, days: number) {
  if (!before) return `Önceki ${days} günde dinleme yok`;
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? `Önceki ${days} günle aynı` : `Önceki ${days} güne göre %${n(Math.abs(pct))} ${pct > 0 ? 'fazla' : 'az'}`;
}

const TZ = { timeZone: 'Europe/Istanbul' } as const;
const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', TZ).format(d);
export const dayOf = (iso: string) => dayKey(new Date(iso));

/** "Bugün", "Dün" ya da "21 Aralık Pazartesi" */
export function dayTitle(iso: string) {
  const d = new Date(iso);
  const key = dayKey(d);
  if (key === dayKey(new Date())) return 'Bugün';
  if (key === dayKey(new Date(Date.now() - 86_400_000))) return 'Dün';
  const sameYear = key.slice(0, 4) === dayKey(new Date()).slice(0, 4);
  return d.toLocaleDateString('tr-TR', { ...TZ, day: 'numeric', month: 'long', ...(sameYear ? { weekday: 'long' } : { year: 'numeric' }) });
}
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { ...TZ, hour: '2-digit', minute: '2-digit' });
export const when = (iso?: string) => (iso ? `${dayTitle(iso)}, ${clock(iso)}` : '');

export const listenerName = (name?: string) => name || 'Adı bilinmiyor';
const initials = (name?: string) => name?.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr-TR');

export function PersonAvatar({ name, photoUrl, size = 36 }: { name?: string; photoUrl?: string; size?: number }) {
  return (
    <Avatar src={photoUrl} alt="" sx={{ width: size, height: size, fontSize: size * 0.38, fontWeight: 600, bgcolor: 'action.selected', color: 'text.primary' }}>
      {initials(name) || <PersonOutlineIcon fontSize="small" />}
    </Avatar>
  );
}

export function Cover({ url, size = 40 }: { url?: string; size?: number }) {
  return (
    <Avatar variant="rounded" src={url} alt="" sx={{ width: size, height: size, bgcolor: 'action.hover', color: 'text.secondary' }}>
      <MusicNoteIcon sx={{ fontSize: size * 0.5 }} />
    </Avatar>
  );
}

/** Dinleyici ve şarkı sayfalarının adresi; seçili dönem korunur. */
export const listenerPath = (userId: string, days: number) => `/music/listening/dinleyici/${encodeURIComponent(userId)}?gun=${days}`;
export const songPath = (workId: string, days: number) => `/music/listening/sarki/${workId}?gun=${days}`;

export function PersonCell({ userId, name, photoUrl, days, sub }: { userId: string; name?: string; photoUrl?: string; days: number; sub?: string }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      <PersonAvatar name={name} photoUrl={photoUrl} />
      <Box sx={{ minWidth: 0 }}>
        <Link component={RouterLink} to={listenerPath(userId, days)} color="inherit" underline="hover" variant="body2" fontWeight={600} noWrap display="block">
          {listenerName(name)}
        </Link>
        {sub ? <Typography variant="caption" color="text.secondary" noWrap display="block">{sub}</Typography> : null}
      </Box>
    </Stack>
  );
}

export function SongCell({ workId, title, artistName, coverUrl, days }: { workId: string; title: string; artistName?: string; coverUrl?: string; days: number }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      <Cover url={coverUrl} />
      <Box sx={{ minWidth: 0 }}>
        <Link component={RouterLink} to={songPath(workId, days)} color="inherit" underline="hover" variant="body2" fontWeight={600} noWrap display="block">{title}</Link>
        <Typography variant="caption" color="text.secondary" noWrap display="block">{artistName || 'Sanatçı girilmemiş'}</Typography>
      </Box>
    </Stack>
  );
}

/** Yan yana sayılar: ad, değer, tek satır açıklama. */
export function Figures({ items }: { items: { label: string; value: string | number; note?: string }[] }) {
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      {/* 1 piksellik aralık, hücreler satır atlasa da ayırıcı çizgi olarak görünür. */}
      <Box sx={{ display: 'grid', gap: '1px', bgcolor: 'divider', gridTemplateColumns: { xs: '1fr 1fr', md: `repeat(${items.length}, 1fr)` } }}>
        {items.map((f, i) => (
          <Box key={f.label} sx={{ bgcolor: 'background.paper', px: 2.5, py: 2, gridColumn: { xs: items.length % 2 && i === items.length - 1 ? '1 / -1' : 'auto', md: 'auto' } }}>
            <Typography variant="body2" color="text.secondary">{f.label}</Typography>
            <Typography variant="h5" component="p" fontWeight={700} sx={{ mt: 0.25, fontVariantNumeric: 'tabular-nums' }}>
              {typeof f.value === 'number' ? n(f.value) : f.value}
            </Typography>
            {f.note ? <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>{f.note}</Typography> : null}
          </Box>
        ))}
      </Box>
    </Paper>
  );
}

export function Panel({ title, note, action, flush, children }: { title: string; note?: string; action?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <Paper variant="outlined" component="section" sx={{ minWidth: 0, overflow: 'hidden' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap" sx={{ px: 2.5, pt: 2, pb: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h2" fontWeight={700}>{title}</Typography>
          {note ? <Typography variant="body2" color="text.secondary">{note}</Typography> : null}
        </Box>
        {action}
      </Stack>
      <Box sx={flush ? undefined : { px: 2.5, pb: 2.5 }}>{children}</Box>
    </Paper>
  );
}

export const Empty = ({ children }: { children: ReactNode }) =>
  <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 4, textAlign: 'center' }}>{children}</Typography>;

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return <Alert severity="error" action={<Button color="inherit" size="small" onClick={retry}>Yeniden Dene</Button>}>{musicError(error, 'Dinleme bilgisi alınamadı')}</Alert>;
}

export const Loading = () => (
  <Stack spacing={2} aria-busy="true">
    <Skeleton variant="rounded" height={96} />
    <Skeleton variant="rounded" height={300} />
  </Stack>
);

const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** Günün 24 saatinde dinleme sayısı. */
function HourBars({ rows }: { rows: { hour: number; count: number }[] }) {
  const counts = Array.from({ length: 24 }, (_, h) => rows.find((r) => r.hour === h)?.count ?? 0);
  const max = Math.max(...counts);
  const busiest = counts.indexOf(max);
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        En yoğun saat {hh(busiest)} ile {hh(busiest + 1)} arası ({n(max)} dinleme).
      </Typography>
      <Stack direction="row" alignItems="flex-end" gap="2px" sx={{ height: 96 }} role="img" aria-label={`Saatlere göre dinleme. En yoğun saat ${hh(busiest)}`}>
        {counts.map((c, h) => (
          <Tooltip key={h} title={`${hh(h)} ile ${hh(h + 1)} arası: ${n(c)} dinleme`} arrow>
            <Box sx={{ flex: 1, height: 1, display: 'flex', alignItems: 'flex-end', '&:hover > div': { opacity: 0.75 } }}>
              <Box sx={{ width: 1, height: c ? `${Math.max(4, (c / max) * 100)}%` : '2px', borderRadius: '3px 3px 0 0', bgcolor: c ? 'primary.main' : 'divider' }} />
            </Box>
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.5 }}>
        {[0, 6, 12, 18, 24].map((h) => <Typography key={h} variant="caption" color="text.secondary">{h === 24 ? '24:00' : hh(h)}</Typography>)}
      </Stack>
    </>
  );
}

/** Gün gün süre, şarkıya nereden ulaşıldığı ve günün saatleri; genel, şarkı ve dinleyici sayfalarında aynı. */
export function ListeningCharts({ o, single }: { o: ListeningOverview; single?: boolean }) {
  return (
    <Stack spacing={2}>
      <Panel title="Gün gün dinleme süresi">
        <MinutesByDay rows={o.daily} days={o.days} detail={(r) => (single ? `${n(r.plays)} dinleme` : `${n(r.listeners)} kişi, ${n(r.plays)} dinleme`)} />
      </Panel>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Panel title="Şarkıya nereden ulaşılıyor">
          <ShareBars rows={o.sources.map((s) => ({ key: s.source, label: sourceLabel(s.source), value: s.plays, text: `${n(s.plays)} dinleme, ${fmtMinutes(s.minutes)}` }))} />
        </Panel>
        {o.hourly.length ? <Panel title="Günün hangi saatinde"><HourBars rows={o.hourly} /></Panel> : null}
      </Box>
    </Stack>
  );
}
