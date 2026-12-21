import { useQuery } from '@tanstack/react-query';
import { Alert, Box, LinearProgress, Paper, Typography } from '@mui/material';
import { StatCard } from '../../components/Data';
import { MinutesByDay, ShareBars, fmtMinutes } from '../../components/Data/UsageChart';
import { musicError, musicService, playSourceLabel } from '../../services/musicService';

const change = (now: number, before: number) => {
  if (!before) return 'Önceki dönemde kayıt yok';
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? 'Önceki dönemle aynı' : `Önceki döneme göre %${Math.abs(pct)} ${pct > 0 ? 'fazla' : 'az'}`;
};

/** Dinleme süresi, dinleyen kişi, gün gün süre, nereden ve hangi saatte dinlendiği. */
export default function ListeningOverview({ days }: { days: number }) {
  const { data: o, isLoading, error } = useQuery({
    queryKey: ['music', 'listening-overview', days], queryFn: () => musicService.listeningOverview(days),
  });
  if (isLoading) return <LinearProgress />;
  if (error || !o) return <Alert severity="error">{musicError(error, 'Dinleme süreleri alınamadı')}</Alert>;
  const busiest = [...o.hourly].sort((a, b) => b.count - a.count)[0];
  return (
    <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        <StatCard title="Dinleme Süresi" value={fmtMinutes(o.minutes)} subtitle={change(o.minutes, o.previousMinutes)} />
        <StatCard title="Dinleyen Kişi" value={o.listeners} subtitle={change(o.listeners, o.previousListeners)} />
        <StatCard title="Kişi Başı Süre" value={fmtMinutes(o.minutesPerListener)} subtitle={`Son ${days} gün`} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' } }}>
        <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>Gün Gün Dinleme Süresi</Typography>
          <MinutesByDay rows={o.daily} days={days} detail={(r) => `${r.listeners} kişi, ${r.plays} dinleme`} />
          {busiest?.count ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              En çok dinlenen saat: {String(busiest.hour).padStart(2, '0')}:00 ile {String((busiest.hour + 1) % 24).padStart(2, '0')}:00 arası
            </Typography>
          ) : null}
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>Nereden Dinleniyor</Typography>
          {o.sources.length
            ? <ShareBars rows={o.sources.map((s) => ({ key: s.source, label: playSourceLabel(s.source), value: s.plays, text: `${s.plays} dinleme · ${fmtMinutes(s.minutes)}` }))} />
            : <Typography variant="body2" color="text.secondary">Bu dönemde dinleme yok.</Typography>}
        </Paper>
      </Box>
    </>
  );
}
