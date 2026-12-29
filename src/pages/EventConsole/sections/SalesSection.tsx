import { useMemo } from 'react';
import { Box, Grid, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { BarChartOutlined as ChartIcon } from '@mui/icons-material';
import { EmptyState } from '../../../components/Data';
import { useEventOrders } from '../../../hooks/useEventData';
import { formatMoney } from '../../../utils/money';
import { OrderGroup, summarizeOrders } from '../orders';
import { SectionProps } from '../sections';
import SalesReportCard from './SalesReportCard';
import { Metric, SectionError, SectionListSkeleton } from './_shared';

const GROUPS: { key: OrderGroup; label: string; color: string }[] = [
  { key: 'paid', label: 'Ödenen', color: 'success.main' },
  { key: 'pending', label: 'Bekleyen', color: 'warning.main' },
  { key: 'refunded', label: 'İade edilen', color: 'error.main' },
  { key: 'cancelled', label: 'Tamamlanmayan', color: 'grey.400' },
];

const dayLabel = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function SalesSection({ event }: SectionProps) {
  const query = useEventOrders(event.id);
  const s = useMemo(() => summarizeOrders(query.data ?? []), [query.data]);

  if (query.isLoading) return <SectionListSkeleton rows={4} />;
  if (query.isError) return <SectionError title="Satış raporu yüklenemedi" error={query.error} onRetry={() => { void query.refetch(); }} />;
  if (s.total === 0) {
    return (
      <Paper variant="outlined">
        <EmptyState icon={<ChartIcon />} title="Henüz satış yok" description="İlk siparişten sonra satış raporu burada oluşur." />
      </Paper>
    );
  }

  const capacity = event.maxParticipants || 0;
  const occupancy = capacity > 0 ? Math.min(100, Math.round((s.ticketsSold / capacity) * 100)) : null;
  const best = s.byDay.reduce<(typeof s.byDay)[number] | null>((max, d) => (!max || d.revenue > max.revenue ? d : max), null);
  const peak = Math.max(best?.revenue ?? 0, 1);

  return (
    <Stack spacing={2} useFlexGap>
      <Grid container spacing={2}>
        <Metric label="Satış tutarı" value={formatMoney(s.revenue, s.currency)} hint="İadeler hariç" />
        <Metric label="Satılan bilet" value={s.ticketsSold} hint={capacity > 0 ? `Kapasite ${capacity}` : undefined} />
        <Metric label="Ortalama sipariş" value={s.byGroup.paid > 0 ? formatMoney(s.revenue / s.byGroup.paid, s.currency) : 'Yok'} />
        <Metric label="İade edilen" value={formatMoney(s.refunded, s.currency)} hint={`${s.byGroup.refunded} sipariş`} />
      </Grid>

      <SalesReportCard event={event} />

      {occupancy !== null && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
            <Typography variant="subtitle1" component="h2" fontWeight={600}>Doluluk</Typography>
            <Typography>%{occupancy}</Typography>
          </Stack>
          <LinearProgress variant="determinate" value={occupancy} aria-label="Doluluk" sx={{ height: 8, borderRadius: 1 }} />
        </Paper>
      )}

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="subtitle1" component="h2" fontWeight={600}>Günlere göre satış</Typography>
        <Typography variant="body2" color="text.secondary">
          {best ? `En çok satış ${dayLabel(best.day)} günü: ${formatMoney(best.revenue, s.currency)}` : 'Henüz ödenmiş sipariş yok.'}
        </Typography>
        {s.byDay.length > 0 && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: 160, mt: 2, borderBottom: 1, borderColor: 'divider' }}>
              {s.byDay.map(d => (
                <Box key={d.day} title={`${dayLabel(d.day)}: ${formatMoney(d.revenue, s.currency)}, ${d.orders} sipariş`}
                  sx={{ flex: 1, minWidth: 3, maxWidth: 32, height: `${Math.max(2, (d.revenue / peak) * 100)}%`, bgcolor: 'primary.main', borderRadius: '2px 2px 0 0' }} />
              ))}
            </Box>
            <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.5 }}>
              <Typography variant="caption" color="text.secondary">{dayLabel(s.byDay[0].day)}</Typography>
              {s.byDay.length > 1 && <Typography variant="caption" color="text.secondary">{dayLabel(s.byDay[s.byDay.length - 1].day)}</Typography>}
            </Stack>
          </>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="subtitle1" component="h2" fontWeight={600}>Sipariş durumları</Typography>
        <Box sx={{ display: 'flex', height: 12, gap: '2px', borderRadius: 1, overflow: 'hidden', my: 2 }}>
          {GROUPS.filter(g => s.byGroup[g.key] > 0).map(g => <Box key={g.key} sx={{ flex: s.byGroup[g.key], bgcolor: g.color }} />)}
        </Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={2}>
          {GROUPS.map(g => (
            <Stack key={g.key} direction="row" spacing={1} alignItems="center">
              <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: g.color }} />
              <Typography variant="body2">{g.label}: {s.byGroup[g.key]}</Typography>
            </Stack>
          ))}
        </Stack>
      </Paper>
    </Stack>
  );
}
