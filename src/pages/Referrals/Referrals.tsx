import AdminShell from '../../components/AdminShell';
import {
  Box, Typography, Stack, IconButton, Tooltip, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody, LinearProgress,
} from '@mui/material';
import {
  OpenInNew as OpenIcon,
  EmojiEvents as TrophyIcon,
} from '@mui/icons-material';
import { Navigate, useNavigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useReferrals } from './useReferrals';

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

export default function Referrals() {
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const { data, isLoading, isFetching, refetch } = useReferrals();

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const summary = data?.summary;
  const top = data?.topReferrers || [];

  const kFactor = summary?.kFactor ?? 0;

  return (
    <AdminShell
      title="Davet Programı"
      subtitle="Kimin kimi davet ettiği ve davetlerin kaçının üyeliğe döndüğü."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={4}>
            <Paper variant="outlined" sx={{
              p: 3, borderRadius: 2,
              bgcolor: 'rgba(139,92,246,0.08)',
              border: '1px solid rgba(139,92,246,0.25)',
              height: '100%',
            }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                Davet Etkisi
              </Typography>
              {isLoading ? (
                <Skeleton variant="text" width="60%" height={56} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
              ) : (
                <Typography sx={{
                  fontFamily: 'inherit', fontStyle: 'normal',
                  fontSize: 32, fontWeight: 700, color: 'text.primary', lineHeight: 1, mt: 1,
                }}>
                  {kFactor.toFixed(2)}
                </Typography>
              )}
              <Typography sx={{ mt: 1, fontSize: 12, color: 'rgba(30,41,59,0.55)', fontStyle: 'normal' }}>
                Her yeni kayıtta ortalama {kFactor.toFixed(2)} davet tamamlanıyor.
                {kFactor >= 1 && ' Her üye ortalama birden fazla yeni üye getiriyor.'}
                {kFactor > 0 && kFactor < 1 && ' Her üye ortalama birden az yeni üye getiriyor.'}
              </Typography>
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Grid container spacing={2}>
              {[
                { label: 'Toplam Davet', value: summary?.totalInvites ?? 0, color: '#1A5C28' },
                { label: 'Tamamlanan', value: summary?.completedInvites ?? 0, color: '#22c55e' },
                { label: 'Bekleyen', value: summary?.pendingInvites ?? 0, color: '#f59e0b' },
                { label: 'Conversion', value: summary?.conversionRate !== undefined ? `%${summary.conversionRate.toFixed(1)}` : '—', color: '#3b82f6' },
                { label: 'Son 30G Davet', value: summary?.invitesLast30d ?? 0, color: '#8b5cf6' },
                { label: 'Son 30G Tamamlanan', value: summary?.completedLast30d ?? 0, color: '#22c55e' },
              ].map(c => (
                <Grid item xs={6} md={4} key={c.label}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)', height: '100%' }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                      {c.label}
                    </Typography>
                    {isLoading ? (
                      <Skeleton variant="text" width="60%" height={28} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
                    ) : (
                      <Typography sx={{
                        fontFamily: 'inherit', fontStyle: 'normal',
                        fontSize: 22, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5,
                      }}>
                        {typeof c.value === 'number' ? c.value.toLocaleString('tr-TR') : c.value}
                      </Typography>
                    )}
                  </Paper>
                </Grid>
              ))}
            </Grid>
          </Grid>
        </Grid>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
            <TrophyIcon sx={{ fontSize: 16, color: '#1A5C28' }} />
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
              En İyi Davet Edenler
            </Typography>
          </Stack>

          {isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
            </Box>
          ) : top.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography sx={{ fontSize: 13, color: 'rgba(30,41,59,0.55)' }}>
                Henüz davet kaydı yok
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', mt: 0.5 }}>
                Kullanıcılar davet göndermeye başladığında burada listelenecek
              </Typography>
            </Box>
          ) : (
            <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
              <TableHead>
                <TableRow>
                  <HeaderCell>#</HeaderCell>
                  <HeaderCell>Kullanıcı</HeaderCell>
                  <HeaderCell align="center">Toplam Davet</HeaderCell>
                  <HeaderCell align="center">Tamamlanan</HeaderCell>
                  <HeaderCell align="center">Bekleyen</HeaderCell>
                  <HeaderCell align="center">Conversion</HeaderCell>
                  <HeaderCell>Son Davet</HeaderCell>
                  <HeaderCell align="center" />
                </TableRow>
              </TableHead>
              <TableBody>
                {top.map((r, idx) => (
                  <TableRow key={r.userId} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
                    <TableCell sx={{ fontSize: 12, color: idx < 3 ? '#1A5C28' : 'rgba(30,41,59,0.55)', fontWeight: 700 }}>
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#1E293B' }}>
                        {r.name || '—'}
                      </Typography>
                      <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }}>
                        {r.email || r.userId.slice(0, 12)}
                      </Typography>
                    </TableCell>
                    <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700 }}>
                      {r.totalInvites.toLocaleString('tr-TR')}
                    </TableCell>
                    <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700, color: '#22c55e' }}>
                      {r.completedCount.toLocaleString('tr-TR')}
                    </TableCell>
                    <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700, color: '#f59e0b' }}>
                      {r.pendingCount.toLocaleString('tr-TR')}
                    </TableCell>
                    <TableCell align="center" sx={{ minWidth: 120 }}>
                      {r.conversionRate !== undefined && (
                        <Stack spacing={0.5}>
                          <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
                            %{r.conversionRate.toFixed(1)}
                          </Typography>
                          <LinearProgress
                            variant="determinate" value={Math.min(100, r.conversionRate)}
                            sx={{
                              height: 4, borderRadius: 2,
                              bgcolor: 'rgba(0,0,0,0.05)',
                              '& .MuiLinearProgress-bar': { bgcolor: r.conversionRate >= 50 ? '#22c55e' : r.conversionRate >= 20 ? '#1A5C28' : '#ef4444' },
                            }}
                          />
                        </Stack>
                      )}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                      {safeDate(r.lastInviteAt)}
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title="Kullanıcıyı aç" arrow>
                        <IconButton size="small" onClick={() => navigate(`/users/${r.userId}/360`)} sx={{ color: 'rgba(26,92,40,0.7)' }}>
                          <OpenIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paper>
    </AdminShell>
  );
}

function HeaderCell({ children, align }: { children?: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}
