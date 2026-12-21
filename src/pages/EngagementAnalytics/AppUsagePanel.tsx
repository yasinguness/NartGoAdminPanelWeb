import { useQuery } from '@tanstack/react-query';
import { Alert, Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { StatCard } from '../../components/Data';
import { MinutesByDay, ShareBars, fmtMinutes } from '../../components/Data/UsageChart';
import { productAnalyticsService } from '../../services/analytics/productAnalyticsService';
import { screenLabel } from './screenLabels';

/** Mobil uygulamada geçirilen süre; [userId] verilirse tek kişinin. */
export default function AppUsagePanel({ days, userId }: { days: number; userId?: string }) {
  const { data: u, isLoading, error } = useQuery({
    queryKey: ['product-analytics', 'usage', days, userId ?? 'all'],
    queryFn: () => productAnalyticsService.getUsage(days, userId),
    staleTime: 120_000,
  });
  if (isLoading) return <LinearProgress />;
  if (error || !u) return <Alert severity="error">Kullanım süresi alınamadı.</Alert>;
  if (!u.sessions) {
    return (
      <Alert severity="info">
        Bu dönemde süre kaydı yok. Süreler, uygulamanın bu özelliği içeren sürümünü kullananlardan gelir.
      </Alert>
    );
  }
  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
        <StatCard title="Toplam Süre" value={fmtMinutes(u.minutes)} subtitle={`Son ${days} gün`} />
        {userId
          ? <StatCard title="Kullanılan Gün" value={u.daily.length} subtitle={`Son ${days} gün içinde`} />
          : <StatCard title="Kullanan Kişi" value={u.users} subtitle="Süresi ölçülen" />}
        <StatCard title={userId ? 'Günde Ortalama' : 'Kişi Başı Günde'} value={fmtMinutes(u.minutesPerUserDay)} subtitle="Uygulamayı açtığı günlerde" />
        <StatCard title="Açılış Başına" value={fmtMinutes(u.minutesPerSession)} subtitle={`${u.sessions.toLocaleString('tr-TR')} açılış`} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' } }}>
        <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>Gün Gün Süre</Typography>
          <MinutesByDay rows={u.daily} days={days} detail={(r) => (userId ? `${r.sessions} açılış` : `${r.users} kişi, ${r.sessions} açılış`)} />
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>En Çok Vakit Geçirilen Ekranlar</Typography>
          <ShareBars rows={u.screens.slice(0, 12).map((s) => ({
            key: s.screen, label: screenLabel(s.screen), value: s.minutes,
            text: userId ? fmtMinutes(s.minutes) : `${fmtMinutes(s.minutes)} · ${s.users} kişi`,
          }))} />
        </Paper>
      </Box>
      <Typography variant="body2" color="text.secondary">
        Yalnız uygulama ekrandayken geçen süre sayılır. Telefon cepteyken müzik dinleme, NartMusic dinleme istatistiklerindedir.
      </Typography>
    </Stack>
  );
}
