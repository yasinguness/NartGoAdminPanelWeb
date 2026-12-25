import { AUDIT_ACTION_LABEL, roleLabel } from '../../utils/adminLabels';
import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, Tooltip, Chip, Button, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody, LinearProgress, ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  Cancel as DenyIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import { Navigate, useNavigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useRbac } from './useRbac';
import { ROLE_ROUTE_MAP, ROLES } from '../../config/roles';

type ViewMode = 'MATRIX' | 'BREAKDOWN' | 'AUDIT';

const ALL_ROLES = Object.values(ROLES);

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export default function RbacMatrix() {
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const [view, setView] = useState<ViewMode>('MATRIX');
  const { data, isLoading, isFetching, refetch } = useRbac();

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const routes = ROLE_ROUTE_MAP;
  const recentChanges = data?.recentRoleChanges || [];

  return (
    <AdminShell
      title="Roller ve Yetkiler"
      subtitle="Hangi rolün hangi sayfayı açabildiği ve kimin hangi role sahip olduğu."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={(!isLoading && !data)}
      onEmptyDataRetry={() => refetch()}
      actions={<>
            <ToggleButtonGroup
                size="small"
                value={view}
                exclusive
                onChange={(_, v) => v && setView(v)}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.02)',
                  border: '1px solid rgba(0,0,0,0.06)',
                  '& .MuiToggleButton-root': {
                    color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                    '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
                  },
                }}
              >
                <ToggleButton value="MATRIX">Matris</ToggleButton>
                <ToggleButton value="BREAKDOWN">Rol Dağılımı</ToggleButton>
                <ToggleButton value="AUDIT">İşlem Geçmişi</ToggleButton>
              </ToggleButtonGroup>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}>
            <StatTile label="Toplam Kullanıcı" value={data?.totalUsers ?? 0} loading={isLoading} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile label="Rol Sayısı" value={ALL_ROLES.length} loading={isLoading} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile label="Korunan Sayfa" value={routes.length} loading={isLoading} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile
              label="Rol Değişimi (30 Gün)"
              value={data?.roleChangeCountLast30d ?? 0}
              loading={isLoading}
              hint="Eklenen ve kaldırılan roller"
            />
          </Grid>
        </Grid>

        {view === 'MATRIX' && (
          <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                Hangi Rol Hangi Sayfayı Açar
              </Typography>
            </Box>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" stickyHeader sx={{
                '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' },
                minWidth: 900,
              }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{
                      position: 'sticky', left: 0, zIndex: 2,
                      bgcolor: '#FFFFFF !important',
                      fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important', 
                      minWidth: 240,
                    }}>
                      Sayfa
                    </TableCell>
                    {ALL_ROLES.map(r => (
                      <TableCell
                        key={r}
                        align="center"
                        sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important', bgcolor: 'rgba(0,0,0,0.2)', whiteSpace: 'nowrap' }}
                      >
                        {roleLabel(r)}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {routes.map(route => {
                    const allowedRoles = route.roles.map(String);
                    return (
                      <TableRow key={route.path} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.03) !important' } }}>
                        <TableCell sx={{
                          position: 'sticky', left: 0, zIndex: 1,
                          bgcolor: '#FFFFFF',
                          fontSize: 12, fontWeight: 700, color: '#1A5C28',
                        }}>
                          <Box>
                            {route.path}
                          </Box>
                          {route.description && (
                            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.50)', fontStyle: 'normal', fontWeight: 400 }}>
                              {route.description}
                            </Typography>
                          )}
                        </TableCell>
                        {ALL_ROLES.map(r => {
                          const granted = allowedRoles.includes(r);
                          return (
                            <TableCell key={r} align="center" sx={{ minWidth: 56, py: 1 }}>
                              {granted ? (
                                <Tooltip title={`${roleLabel(r)}: ${route.path}`} arrow>
                                  <CheckIcon sx={{ fontSize: 18, color: '#22c55e' }} />
                                </Tooltip>
                              ) : (
                                <DenyIcon sx={{ fontSize: 14, color: 'rgba(239,68,68,0.2)' }} />
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          </Paper>
        )}

        {view === 'BREAKDOWN' && (
          <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                Rol Bazlı Kullanıcı Dağılımı
              </Typography>
            </Box>
            {isLoading ? (
              <Box sx={{ p: 2 }}>
                {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
              </Box>
            ) : !data?.rolesBreakdown || data.rolesBreakdown.length === 0 ? (
              <Box sx={{ py: 4, textAlign: 'center' }}>
                <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
                  Rol verisi yok
                </Typography>
              </Box>
            ) : (
              <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Rol</HeaderCell>
                    <HeaderCell align="right">Kullanıcı Sayısı</HeaderCell>
                    <HeaderCell align="center">Oran</HeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.rolesBreakdown.map(r => (
                    <TableRow key={r.roleName} hover>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700, color: '#1A5C28', fontSize: 12 }}>
                          {roleLabel(r.roleName)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 13 }}>
                        {r.userCount.toLocaleString('tr-TR')}
                      </TableCell>
                      <TableCell align="center" sx={{ minWidth: 180 }}>
                        {r.percentOfTotal !== undefined && (
                          <Stack spacing={0.5}>
                            <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
                              %{r.percentOfTotal.toFixed(2)}
                            </Typography>
                            <LinearProgress
                              variant="determinate" value={Math.min(100, r.percentOfTotal)}
                              sx={{ height: 4, borderRadius: 2, bgcolor: 'rgba(0,0,0,0.05)', '& .MuiLinearProgress-bar': { bgcolor: '#1A5C28' } }}
                            />
                          </Stack>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Paper>
        )}

        {view === 'AUDIT' && (
          <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
            <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
              <HistoryIcon sx={{ fontSize: 16, color: '#1A5C28' }} />
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                Son Rol Değişimleri · USER_ROLE_ADDED / USER_ROLE_REMOVED
              </Typography>
            </Stack>
            {isLoading ? (
              <Box sx={{ p: 2 }}>
                {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
              </Box>
            ) : recentChanges.length === 0 ? (
              <Box sx={{ py: 4, textAlign: 'center' }}>
                <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
                  Kayıtlı rol değişimi yok
                </Typography>
              </Box>
            ) : (
              <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Tarih</HeaderCell>
                    <HeaderCell>Admin</HeaderCell>
                    <HeaderCell>Aksiyon</HeaderCell>
                    <HeaderCell>Hedef</HeaderCell>
                    <HeaderCell>Detay</HeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recentChanges.map((c, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                        {safeDate(c.createdAt)}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: '#1A5C28', fontWeight: 700 }}>
                        {c.actorEmail || '—'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={AUDIT_ACTION_LABEL[c.action as keyof typeof AUDIT_ACTION_LABEL] ?? c.action ?? '-'}
                          size="small"
                          sx={{
                            bgcolor: c.action === 'USER_ROLE_ADDED' ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                            color: c.action === 'USER_ROLE_ADDED' ? '#22c55e' : '#ef4444',
                            fontSize: 12, fontWeight: 700, height: 20,
                          }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: '#1E293B' }}>
                        {c.targetEmail || '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)', maxWidth: 300 }}>
                        <Typography sx={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.details || '—'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Box sx={{ px: 2.5, py: 1.5, borderTop: '1px solid rgba(0,0,0,0.05)', textAlign: 'right' }}>
              <Button size="small" onClick={() => navigate('/audit-log?action=USER_ROLE_ADDED')} sx={{ color: '#1A5C28', fontSize: 12, fontWeight: 700 }}>
                Bütün İşlem Geçmişi
              </Button>
            </Box>
          </Paper>
        )}
    </AdminShell>
  );
}

function StatTile({ label, value, loading, hint }: { label: string; value: number | string; loading?: boolean; hint?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
        {label}
      </Typography>
      {loading ? (
        <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
      ) : (
        <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 26, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5 }}>
          {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
        </Typography>
      )}
      {hint && <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>{hint}</Typography>}
    </Paper>
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}
