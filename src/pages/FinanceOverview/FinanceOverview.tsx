import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Grid,
  ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import { Navigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useFinanceOverview } from './useFinanceOverview';
import PnlWaterfall from './components/PnlWaterfall';
import KpiTile from './components/KpiTile';
import RevenueChart from './components/RevenueChart';
import BreakdownTable from './components/BreakdownTable';
import TopEventsTable from './components/TopEventsTable';
import { formatMoney, formatPct, toNumber } from './components/formatters';
import type { FinanceRange } from '../../services/financeOverview/financeOverviewTypes';

const RANGES: { key: FinanceRange; label: string }[] = [
  { key: '24h', label: '24 saat' },
  { key: '7d', label: '7 gün' },
  { key: '30d', label: '30 gün' },
  { key: '90d', label: '90 gün' },
  { key: 'ytd', label: 'Bu yıl' },
];

export default function FinanceOverview() {
  const { isAdmin } = useRole();
  const [range, setRange] = useState<FinanceRange>('30d');
  const { data, isLoading, isFetching, refetch } = useFinanceOverview(range);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const currency = data?.currency || 'TRY';

  const hasData = !isLoading && !!data;

  const currencyRows = (data?.byCurrency || []).map(c => ({
    key: c.currency,
    label: c.currency,
    value: formatMoney(c.grossAmount, c.currency),
    sharePct: c.sharePct,
    meta: `${c.orderCount.toLocaleString('tr-TR')} sipariş`,
  }));

  const methodRows = (data?.byPaymentMethod || []).map(m => ({
    key: m.method,
    label: m.method,
    value: formatMoney(m.amount, currency),
    sharePct: m.sharePct,
    meta: `${m.count.toLocaleString('tr-TR')} işlem`,
  }));

  return (
    <AdminShell
      title="Gelir ve Gider"
      subtitle="Bilet satışı, komisyon, iade ve ödemelerin dönem özeti."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
      actions={<>
            <ToggleButtonGroup
                size="small"
                value={range}
                exclusive
                onChange={(_, v) => v && setRange(v)}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.03)',
                  border: '1px solid rgba(26,92,40,0.2)',
                  '& .MuiToggleButton-root': {
                    color: 'rgba(30,41,59,0.60)',
                    fontSize: 12,
                    fontWeight: 700,
                    px: 1.5,
                    py: 0.5,
                    border: 'none',
                    textTransform: 'none',
                    '&.Mui-selected': {
                      bgcolor: 'rgba(26,92,40,0.18)',
                      color: '#1A5C28',
                      '&:hover': { bgcolor: 'rgba(26,92,40,0.22)' },
                    },
                    '&:hover': { bgcolor: 'rgba(0,0,0,0.05)' },
                  },
                }}
              >
                {RANGES.map(r => (
                  <ToggleButton key={r.key} value={r.key}>{r.label}</ToggleButton>
                ))}
              </ToggleButtonGroup>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="Brüt Gelir"
              value={hasData ? formatMoney(data?.grossRevenue?.value, currency) : undefined}
              deltaPct={data?.grossRevenue?.deltaPct}
              loading={isLoading}
              subtitle="Toplam Satış"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="Net Kâr"
              value={hasData ? formatMoney(data?.netRevenue?.value, currency) : undefined}
              deltaPct={data?.netRevenue?.deltaPct}
              loading={isLoading}
              subtitle="NartGo'da kalan"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="Platform Ücreti"
              value={hasData ? formatMoney(data?.platformFee?.value, currency) : undefined}
              deltaPct={data?.platformFee?.deltaPct}
              loading={isLoading}
              subtitle="%8 komisyon"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="Marj"
              value={hasData ? formatPct(data?.marginPct?.value, 1) : undefined}
              deltaPct={data?.marginPct?.deltaPct}
              loading={isLoading}
              subtitle="net kârın toplam satışa oranı"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="İade Oranı"
              value={hasData ? formatPct(data?.refundRate?.value, 2) : undefined}
              deltaPct={data?.refundRate?.deltaPct}
              loading={isLoading}
              invertDelta
              subtitle="düşük iyi"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <KpiTile
              label="Kart İtirazı"
              value={hasData && data?.chargebackRate !== undefined ? formatPct(data?.chargebackRate?.value, 2) : '-'}
              deltaPct={data?.chargebackRate?.deltaPct}
              loading={isLoading}
              invertDelta
              subtitle="itiraz oranı"
            />
          </Grid>
        </Grid>

        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} lg={6}>
            <PnlWaterfall data={data?.pnl} currency={currency} loading={isLoading} />
          </Grid>
          <Grid item xs={12} lg={6}>
            <RevenueChart data={data?.dailySeries} currency={currency} loading={isLoading} />
          </Grid>
        </Grid>

        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={4}>
            <BreakdownTable
              title="Para Birimi"
              rows={currencyRows}
              loading={isLoading}
              accentColor="#22c55e"
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <BreakdownTable
              title="Ödeme Yöntemi"
              rows={methodRows}
              loading={isLoading}
              accentColor="#1A5C28"
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <BreakdownTable
              title="Etkinlik Tipi"
              loading={isLoading}
              rows={
                data?.byEventType
                  ? [
                      {
                        key: 'paid',
                        label: 'Ücretli etkinlikler',
                        value: formatMoney(data.byEventType.paidGross, currency),
                        meta: `${data.byEventType.paidCount.toLocaleString('tr-TR')} sipariş`,
                        sharePct: 100,
                      },
                      {
                        key: 'free',
                        label: 'Ücretsiz etkinlikler',
                        value: `${toNumber(data.byEventType.freeCount).toLocaleString('tr-TR')} katılım`,
                        sharePct: 0,
                      },
                    ]
                  : undefined
              }
              accentColor="#8b5cf6"
            />
          </Grid>
        </Grid>

        <TopEventsTable rows={data?.topEvents} currency={currency} loading={isLoading} />
    </AdminShell>
  );
}
