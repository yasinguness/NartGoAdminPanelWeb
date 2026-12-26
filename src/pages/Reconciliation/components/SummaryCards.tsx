import { Grid, Paper, Typography, Box, Stack, Skeleton } from '@mui/material';
import {
  Schedule as ClockIcon,
  SyncProblem as DriftIcon,
  ContentCopy as DupIcon,
  LocalAtm as AtmIcon,
  Warning as WarnIcon,
} from '@mui/icons-material';
import type { ReconciliationSummary } from '../../../services/reconciliation/reconciliationTypes';
import { formatMoney, safeDate } from './helpers';

interface Props {
  summary?: ReconciliationSummary;
  loading?: boolean;
}

export default function SummaryCards({ summary, loading }: Props) {
  const red = (n?: number) => (n ? '#ef4444' : '#64748b');
  const cards = [
    { label: 'Ödenmiş, Bileti Yok', value: summary?.paidNotRecorded ?? 0, icon: <WarnIcon sx={{ fontSize: 20 }} />, color: red(summary?.paidNotRecorded), subtitle: 'önce bunlara bakın' },
    { label: 'iyzico’da Olmayan', value: summary?.providerDbStatusDrift ?? 0, icon: <DriftIcon sx={{ fontSize: 20 }} />, color: red(summary?.providerDbStatusDrift), subtitle: 'bizde ödenmiş görünüyor' },
    { label: 'İki Kez Ödenmiş', value: summary?.duplicateTransactions ?? 0, icon: <DupIcon sx={{ fontSize: 20 }} />, color: red(summary?.duplicateTransactions), subtitle: 'fazlası iade edilmeli' },
    { label: 'Sonucu Gelmemiş', value: summary?.stalePending ?? 0, icon: <ClockIcon sx={{ fontSize: 20 }} />, color: summary?.stalePending ? '#b45309' : '#64748b', subtitle: '2 saatten uzun süredir' },
    { label: 'Kritik Ödemelerin Tutarı', value: formatMoney(summary?.totalAtRiskAmount), icon: <AtmIcon sx={{ fontSize: 20 }} />, color: '#1A5C28', subtitle: summary?.oldestMismatchAt ? `En eski kayıt: ${safeDate(summary.oldestMismatchAt)}` : '' },
  ];

  return (
    <Grid container spacing={2}>
      {cards.map(c => (
        <Grid item xs={6} sm={4} md key={c.label}>
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor: '#F8FAFC',
              borderColor: 'rgba(26,92,40,0.18)',
              height: '100%',
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
              <Box sx={{
                width: 32, height: 32, borderRadius: 1.25,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                bgcolor: `${c.color}22`, color: c.color,
              }}>
                {c.icon}
              </Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                {c.label}
              </Typography>
            </Stack>
            {loading ? (
              <Skeleton variant="text" width="60%" height={28} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
            ) : (
              <Typography sx={{
                fontFamily: 'inherit',
                fontStyle: 'normal',
                fontSize: 22,
                fontWeight: 700,
                color: c.color,
                lineHeight: 1.1,
              }}>
                {typeof c.value === 'number' ? c.value.toLocaleString('tr-TR') : c.value}
              </Typography>
            )}
            {c.subtitle && (
              <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(30,41,59,0.50)', fontStyle: 'normal' }}>
                {c.subtitle}
              </Typography>
            )}
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
}
