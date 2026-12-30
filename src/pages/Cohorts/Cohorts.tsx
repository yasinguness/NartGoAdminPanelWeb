import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, Tooltip, Grid, Paper, Skeleton,
  ToggleButtonGroup, ToggleButton,
  Table, TableHead, TableRow, TableCell, TableBody,
} from '@mui/material';
import { Navigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useCohorts } from './useCohorts';

const WEEK_OPTIONS = [
  { key: 8, label: '8 Hafta' },
  { key: 16, label: '16 Hafta' },
  { key: 26, label: '26 Hafta' },
];

const COLUMNS = [
  { key: 'w1Pct', sum: 'avgW1Pct', label: '1. Hafta', tooltip: '7–13 gün sonra aktif' },
  { key: 'w2Pct', sum: 'avgW2Pct', label: '2. Hafta', tooltip: '14–20 gün sonra aktif' },
  { key: 'w4Pct', sum: 'avgW4Pct', label: '4. Hafta', tooltip: '28–34 gün sonra aktif' },
  { key: 'w8Pct', sum: 'avgW8Pct', label: '8. Hafta', tooltip: '56–62 gün sonra aktif' },
  { key: 'w12Pct', sum: 'avgW12Pct', label: '12. Hafta', tooltip: '84–90 gün sonra aktif' },
] as const;

function cellColor(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return 'rgba(0,0,0,0.02)';
  if (pct >= 60) return 'rgba(34,197,94,0.55)';
  if (pct >= 40) return 'rgba(34,197,94,0.35)';
  if (pct >= 25) return 'rgba(26,92,40,0.35)';
  if (pct >= 10) return 'rgba(245,158,11,0.3)';
  if (pct > 0) return 'rgba(239,68,68,0.25)';
  return 'rgba(0,0,0,0.02)';
}

function formatWeek(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
  } catch {
    return iso.slice(0, 10);
  }
}

export default function Cohorts() {
  const { isAdmin } = useRole();
  const [weeks, setWeeks] = useState(16);
  const { data, isLoading, isFetching, refetch } = useCohorts(weeks);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const cohorts = data?.cohorts || [];
  const summary = data?.summary;

  return (
    <AdminShell
      title="Geri Gelme Oranı"
      subtitle="Aynı hafta kaydolanların sonraki haftalarda uygulamaya dönme oranı."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
      actions={<>
            <ToggleButtonGroup
                size="small"
                value={weeks}
                exclusive
                onChange={(_, v) => { if (typeof v === 'number') setWeeks(v); }}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.02)',
                  border: '1px solid rgba(0,0,0,0.06)',
                  '& .MuiToggleButton-root': {
                    color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                    '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
                  },
                }}
              >
                {WEEK_OPTIONS.map(o => <ToggleButton key={o.key} value={o.key}>{o.label}</ToggleButton>)}
              </ToggleButtonGroup>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {COLUMNS.map(col => {
            const value = summary ? (summary as any)[col.sum] : null;
            return (
              <Grid item xs={6} md={2.4} key={col.key}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                    {col.label} Ortalaması
                  </Typography>
                  {isLoading ? (
                    <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
                  ) : (
                    <Typography sx={{
                      fontFamily: 'inherit', fontStyle: 'normal',
                      fontSize: 26, fontWeight: 700,
                      color: value === null || value === undefined ? 'rgba(30,41,59,0.40)' : (value >= 40 ? '#22c55e' : value >= 20 ? '#1A5C28' : '#ef4444'),
                      lineHeight: 1.1, mt: 0.5,
                    }}>
                      {value !== null && value !== undefined ? `%${value.toFixed(1)}` : '—'}
                    </Typography>
                  )}
                  <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
                    {col.tooltip}
                  </Typography>
                </Paper>
              </Grid>
            );
          })}
        </Grid>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
              Koyu renk, daha çok kişinin geri döndüğünü gösterir
            </Typography>
          </Box>

          {isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5, 6].map(i => (
                <Skeleton key={i} variant="rectangular" height={38} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />
              ))}
            </Box>
          ) : cohorts.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
                Yeterli kayıt verisi yok — en az 2 haftalık kayıt geçmişi gerekli
              </Typography>
            </Box>
          ) : (
            <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
              <TableHead>
                <TableRow>
                  <HeaderCell>Kayıt Haftası</HeaderCell>
                  <HeaderCell align="right">Kaydolan Kişi</HeaderCell>
                  {COLUMNS.map(c => (
                    <HeaderCell key={c.key} align="center">
                      <Tooltip title={c.tooltip} arrow>
                        <Box component="span">{c.label}</Box>
                      </Tooltip>
                    </HeaderCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {cohorts.map((row, idx) => (
                  <TableRow key={idx} sx={{ '&:hover .MuiTableCell-root': { bgcolor: 'rgba(26,92,40,0.03)' } }}>
                    <TableCell sx={{ fontSize: 12, color: '#1A5C28', fontWeight: 700 }}>
                      {formatWeek(row.cohortWeek)}
                    </TableCell>
                    <TableCell align="right" sx={{ fontSize: 12, fontWeight: 700 }}>
                      {row.cohortSize.toLocaleString('tr-TR')}
                    </TableCell>
                    {COLUMNS.map(col => {
                      const value = (row as any)[col.key] as number | null | undefined;
                      return (
                        <TableCell
                          key={col.key}
                          align="center"
                          sx={{
                            bgcolor: cellColor(value),
                            position: 'relative',
                            minWidth: 70,
                          }}
                        >
                          <Typography sx={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: value === null || value === undefined ? 'rgba(30,41,59,0.35)' : '#1E293B',
                          }}>
                            {value === null || value === undefined ? '—' : `%${value.toFixed(1)}`}
                          </Typography>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paper>

        <Stack direction="row" spacing={1.5} sx={{ mt: 2, flexWrap: 'wrap' }}>
          <LegendChip color={cellColor(null)} label="Süresi Dolmadı" />
          <LegendChip color={cellColor(5)} label="< %10" />
          <LegendChip color={cellColor(15)} label="%10–24" />
          <LegendChip color={cellColor(30)} label="%25–39" />
          <LegendChip color={cellColor(45)} label="%40–59" />
          <LegendChip color={cellColor(65)} label="≥ %60" />
        </Stack>
    </AdminShell>
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important', bgcolor: 'rgba(0,0,0,0.2)' }}>
      {children}
    </TableCell>
  );
}

function LegendChip({ color, label }: { color: string; label: string }) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      <Box sx={{ width: 20, height: 12, borderRadius: 0.5, bgcolor: color, border: '1px solid rgba(0,0,0,0.08)' }} />
      <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>{label}</Typography>
    </Stack>
  );
}
