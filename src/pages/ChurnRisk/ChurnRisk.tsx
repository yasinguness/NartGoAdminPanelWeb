import AdminShell from '../../components/AdminShell';
import { useState, useMemo } from 'react';
import {
  Box, Typography, Stack, IconButton, Tooltip, Chip, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody, LinearProgress, ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import {
  OpenInNew as OpenIcon,
  NotificationsActive as NotifyIcon,
} from '@mui/icons-material';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '../../hooks/useRole';
import { churnService, type ChurnOverviewResponse } from '../../services/churn/churnService';

const RISK_COLOR: Record<string, string> = {
  CRITICAL: '#ef4444',
  HIGH: '#f59e0b',
  MEDIUM: '#1A5C28',
  LOW: '#64748b',
};

const RISK_LABEL: Record<string, string> = {
  CRITICAL: 'Kritik',
  HIGH: 'Yüksek',
  MEDIUM: 'Orta',
  LOW: 'Düşük',
};

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return iso.slice(0, 10); }
}

export default function ChurnRisk() {
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<string>('ALL');

  const { data, isLoading, isFetching, refetch } = useQuery<ChurnOverviewResponse | null>({
    queryKey: ['churn', 'overview'],
    queryFn: () => churnService.overview(),
    staleTime: 300_000,
  });

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const summary = data?.summary;
  const users = data?.atRiskUsers || [];

  const filtered = useMemo(() => {
    if (filter === 'ALL') return users;
    return users.filter(u => u.riskLevel === filter);
  }, [users, filter]);

  const churnRate = summary?.estimatedMonthlyChurnRate ?? 0;
  const churnColor = churnRate > 30 ? '#ef4444' : churnRate > 15 ? '#f59e0b' : churnRate > 5 ? '#1A5C28' : '#22c55e';

  return (
    <AdminShell
      title="Kayıp Riski Taşıyanlar"
      subtitle="Kullanımı azalan ve uygulamayı bırakma ihtimali yüksek üyeler."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={4}>
            <Paper variant="outlined" sx={{
              p: 3, borderRadius: 2,
              bgcolor: `${churnColor}10`,
              border: `1px solid ${churnColor}33`,
              height: '100%',
            }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                Tahmini Aylık Kayıp Oranı
              </Typography>
              {isLoading ? (
                <Skeleton variant="text" width="60%" height={56} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
              ) : (
                <Typography sx={{
                  fontFamily: 'inherit', fontStyle: 'normal',
                  fontSize: 56, fontWeight: 700, color: churnColor, lineHeight: 1, mt: 1,
                }}>
                  %{churnRate.toFixed(1)}
                </Typography>
              )}
              <Typography sx={{ mt: 1, fontSize: 12, color: 'rgba(30,41,59,0.55)', fontStyle: 'normal' }}>
                Çok yüksek ve yüksek riskli üyelerin, riskli bulunan bütün üyelere oranı. Kaba bir tahmindir.
              </Typography>
              {summary?.avgDaysSinceLogin !== undefined && (
                <Typography sx={{ mt: 2, fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                  Ortalama son giriş: {summary.avgDaysSinceLogin.toFixed(0)} gün önce
                </Typography>
              )}
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Grid container spacing={2}>
              {[
                { label: 'Kritik', value: summary?.criticalRiskCount ?? 0, color: '#ef4444', hint: '180g+ pasif' },
                { label: 'Yüksek', value: summary?.highRiskCount ?? 0, color: '#f59e0b', hint: '90-180g pasif' },
                { label: 'Orta', value: summary?.mediumRiskCount ?? 0, color: '#1A5C28', hint: '60-90g pasif' },
                { label: 'Düşük', value: summary?.lowRiskCount ?? 0, color: '#64748b', hint: '30-60g pasif' },
                { label: 'Riskli Üye', value: summary?.totalEligibleUsers ?? 0, color: '#8b5cf6', hint: 'tüm seviyeler' },
                { label: 'Ort. Sessiz', value: summary?.avgDaysSinceLogin !== undefined ? `${summary.avgDaysSinceLogin}g` : '—', color: '#3b82f6', hint: 'gün' },
              ].map(c => (
                <Grid item xs={6} md={4} key={c.label}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)', height: '100%' }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                      {c.label}
                    </Typography>
                    {isLoading ? (
                      <Skeleton variant="text" width="60%" height={28} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
                    ) : (
                      <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 22, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5 }}>
                        {typeof c.value === 'number' ? c.value.toLocaleString('tr-TR') : c.value}
                      </Typography>
                    )}
                    <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
                      {c.hint}
                    </Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>
          </Grid>
        </Grid>

        <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small" value={filter} exclusive onChange={(_, v) => v && setFilter(v)}
            sx={{
              bgcolor: 'rgba(0,0,0,0.02)', border: '1px solid rgba(0,0,0,0.06)',
              '& .MuiToggleButton-root': {
                color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
              },
            }}
          >
            <ToggleButton value="ALL">Tümü</ToggleButton>
            <ToggleButton value="CRITICAL">Kritik</ToggleButton>
            <ToggleButton value="HIGH">Yüksek</ToggleButton>
            <ToggleButton value="MEDIUM">Orta</ToggleButton>
            <ToggleButton value="LOW">Düşük</ToggleButton>
          </ToggleButtonGroup>
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', fontStyle: 'normal' }}>
            En yüksek riskli 50 kişi gösteriliyor
          </Typography>
        </Stack>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          {isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
            </Box>
          ) : filtered.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography sx={{ fontSize: 14, color: '#22c55e', fontWeight: 700 }}>
                {filter === 'ALL' ? 'Kayıp riski taşıyan üye yok' : 'Bu seviyede kullanıcı yok'}
              </Typography>
            </Box>
          ) : (
            <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
              <TableHead>
                <TableRow>
                  <HeaderCell align="center">Risk</HeaderCell>
                  <HeaderCell align="center">Skor</HeaderCell>
                  <HeaderCell>E-posta</HeaderCell>
                  <HeaderCell>Sebep</HeaderCell>
                  <HeaderCell align="center">Son Giriş</HeaderCell>
                  <HeaderCell align="center">Tenure</HeaderCell>
                  <HeaderCell align="center">Aksiyon</HeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map(u => {
                  const color = RISK_COLOR[u.riskLevel] || '#64748b';
                  return (
                    <TableRow key={u.userId} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
                      <TableCell align="center">
                        <Chip label={RISK_LABEL[u.riskLevel] || u.riskLevel} size="small" sx={{ bgcolor: `${color}22`, color, fontSize: 12, fontWeight: 700, height: 20 }} />
                      </TableCell>
                      <TableCell align="center" sx={{ minWidth: 90 }}>
                        <Stack spacing={0.5}>
                          <Typography sx={{ fontSize: 12, fontWeight: 700, color }}>
                            {u.riskScore}
                          </Typography>
                          <LinearProgress
                            variant="determinate" value={Math.min(100, u.riskScore)}
                            sx={{ height: 3, borderRadius: 2, bgcolor: 'rgba(0,0,0,0.05)', '& .MuiLinearProgress-bar': { bgcolor: color } }}
                          />
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, fontWeight: 700, color: '#1A5C28' }}>
                        {u.email || u.userId.slice(0, 12)}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.75)', maxWidth: 360 }}>
                        <Typography sx={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {u.primaryRisk}
                        </Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                        {u.lastLoginAt ? (
                          <>
                            <Typography sx={{ fontSize: 12, color: '#1E293B', fontWeight: 700 }}>
                              {u.daysSinceLogin}g önce
                            </Typography>
                            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.50)' }}>
                              {safeDate(u.lastLoginAt)}
                            </Typography>
                          </>
                        ) : (
                          <Typography sx={{ fontSize: 12, color: '#ef4444', fontWeight: 700 }}>Hiç giriş yok</Typography>
                        )}
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                        {u.tenureDays}g
                      </TableCell>
                      <TableCell align="center">
                        <Stack direction="row" justifyContent="center" spacing={0.5}>
                          <Tooltip title="Kişiyi Aç" arrow>
                            <IconButton size="small" onClick={() => navigate(`/users/${u.userId}/360`)} sx={{ color: 'rgba(26,92,40,0.7)' }}>
                              <OpenIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Bildirim Gönder" arrow>
                            <IconButton size="small" onClick={() => navigate(`/notifications?segment=churn&user=${u.userId}`)} sx={{ color: '#1A5C28' }}>
                              <NotifyIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Paper>
    </AdminShell>
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}
