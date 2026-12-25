import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, IconButton, Tooltip, Chip, Button, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody, ToggleButtonGroup, ToggleButton,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';
import {
  Flag as FlagIcon,
  OpenInNew as OpenIcon,
  Remove as UnflagIcon,
} from '@mui/icons-material';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { fraudService, type FraudOverviewResponse, type FraudFlagRequest, type SuspiciousCustomer, type FlaggedCustomer } from '../../services/fraud/fraudService';
import { askConfirm } from '../../components/Feedback/confirm';

const SEVERITY_COLOR: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#64748b',
};

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return iso; }
}

export default function FraudDetection() {
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  const [view, setView] = useState<'SUSPICIOUS' | 'FLAGGED'>('SUSPICIOUS');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [flagEmail, setFlagEmail] = useState('');
  const [flagReason, setFlagReason] = useState('');

  const { data, isLoading, isFetching, refetch } = useQuery<FraudOverviewResponse | null>({
    queryKey: ['fraud', 'overview'],
    queryFn: () => fraudService.overview(),
    staleTime: 60_000,
  });

  const flagMutation = useMutation({
    mutationFn: (req: FraudFlagRequest) => fraudService.flag(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fraud'] }),
  });

  const unflagMutation = useMutation({
    mutationFn: (id: string) => fraudService.unflag(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fraud'] }),
  });

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const openFlagDialog = (email?: string, reason?: string) => {
    setFlagEmail(email || '');
    setFlagReason(reason || '');
    setDialogOpen(true);
  };

  const handleFlag = async () => {
    try {
      await flagMutation.mutateAsync({ email: flagEmail.trim(), reason: flagReason.trim() });
      enqueueSnackbar(`${flagEmail} fraud olarak işaretlendi`, { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'İşaretlenemedi.', { variant: 'error' });
    }
  };

  const handleUnflag = async (flagged: FlaggedCustomer) => {
    if (!await askConfirm({ message: `${flagged.email} için dolandırıcılık işareti kaldırılsın mı?`, confirmText: 'Kaldır', danger: true })) return;
    try {
      await unflagMutation.mutateAsync(flagged.id);
      enqueueSnackbar('İşaret kaldırıldı.', { variant: 'success' });
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Kaldırma başarısız', { variant: 'error' });
    }
  };

  const highRisk = (data?.suspicious || []).filter(s => s.severity === 'high').length;

  return (
    <AdminShell
      title="Şüpheli Bilet Alımları"
      subtitle="Ödemesi ya da bilet alımı şüpheli görünen kişiler ve işlemler."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
      actions={<>
            <ToggleButtonGroup
                size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.02)', border: '1px solid rgba(0,0,0,0.06)',
                  '& .MuiToggleButton-root': {
                    color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                    '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
                  },
                }}
              >
                <ToggleButton value="SUSPICIOUS">Şüpheli Adaylar</ToggleButton>
                <ToggleButton value="FLAGGED">İşaretlenenler</ToggleButton>
              </ToggleButtonGroup>
            <Button
                variant="contained" size="small" startIcon={<FlagIcon />}
                onClick={() => openFlagDialog()}
                sx={{ bgcolor: '#ef4444', color: '#fff', fontWeight: 700, '&:hover': { bgcolor: '#dc2626' } }}
              >
                Elle İşaretle
              </Button>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <StatTile label="İşaretli Kullanıcı" value={data?.flaggedCount ?? 0} color={(data?.flaggedCount ?? 0) > 0 ? '#ef4444' : '#64748b'} loading={isLoading} />
          <StatTile label="Şüpheli Aday" value={data?.suspiciousCount ?? 0} color="#f59e0b" loading={isLoading} />
          <StatTile label="Yüksek Risk" value={highRisk} color="#ef4444" loading={isLoading} hint="Hemen incele" />
          <StatTile label="Son 3 Ay" value="Analiz Penceresi" color="#3b82f6" loading={false} asString />
        </Grid>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          {view === 'SUSPICIOUS' ? (
            <SuspiciousView
              rows={data?.suspicious || []}
              loading={isLoading}
              onFlag={(s) => openFlagDialog(s.email, s.riskReason)}
              onOpenUser={(email) => navigate(`/users?q=${encodeURIComponent(email)}`)}
            />
          ) : (
            <FlaggedView
              rows={data?.flagged || []}
              loading={isLoading}
              onUnflag={handleUnflag}
              onOpenUser={(email) => navigate(`/users?q=${encodeURIComponent(email)}`)}
            />
          )}
        </Paper>

        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth
          PaperProps={{ sx: { bgcolor: '#FFFFFF', color: '#1E293B', border: '1px solid rgba(239,68,68,0.25)' } }}>
          <DialogTitle sx={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
            <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 20, fontWeight: 700 }}>
              Kullanıcıyı Fraud Olarak İşaretle
            </Typography>
          </DialogTitle>
          <DialogContent sx={{ py: 3 }}>
            <Stack spacing={2}>
              <TextField
                fullWidth size="small" label="E-posta" type="email"
                value={flagEmail} onChange={e => setFlagEmail(e.target.value)}
                sx={fieldSx}
              />
              <TextField
                fullWidth size="small" label="Neden (kayda geçer, zorunlu)"
                value={flagReason} onChange={e => setFlagReason(e.target.value)}
                multiline minRows={3} required
                sx={fieldSx}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ borderTop: '1px solid rgba(0,0,0,0.05)', px: 3, py: 2 }}>
            <Button onClick={() => setDialogOpen(false)} disabled={flagMutation.isPending} sx={{ color: 'rgba(30,41,59,0.60)', fontWeight: 700 }}>
              İptal
            </Button>
            <Button
              variant="contained" startIcon={<FlagIcon sx={{ fontSize: 14 }} />}
              onClick={handleFlag}
              disabled={!flagEmail.trim() || flagReason.trim().length < 3 || flagMutation.isPending}
              sx={{ bgcolor: '#ef4444', color: '#fff', fontWeight: 700, '&:hover': { bgcolor: '#dc2626' } }}
            >
              {flagMutation.isPending ? 'Kaydediliyor…' : 'İşaretle'}
            </Button>
          </DialogActions>
        </Dialog>
    </AdminShell>
  );
}

function SuspiciousView({ rows, loading, onFlag, onOpenUser }: {
  rows: SuspiciousCustomer[]; loading?: boolean; onFlag: (s: SuspiciousCustomer) => void; onOpenUser: (email: string) => void;
}) {
  if (loading) {
    return (
      <Box sx={{ p: 2 }}>
        {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
      </Box>
    );
  }
  if (rows.length === 0) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography sx={{ fontSize: 14, color: '#22c55e', fontWeight: 700 }}>Şüpheli kullanıcı yok</Typography>
      </Box>
    );
  }
  return (
    <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
      <TableHead>
        <TableRow>
          <HeaderCell>E-posta</HeaderCell>
          <HeaderCell align="center">Severity</HeaderCell>
          <HeaderCell>Sebep</HeaderCell>
          <HeaderCell align="center">Toplam</HeaderCell>
          <HeaderCell align="center">İade / %</HeaderCell>
          <HeaderCell align="center">Fail / %</HeaderCell>
          <HeaderCell align="center">Aksiyon</HeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((s, idx) => (
          <TableRow key={idx} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
            <TableCell sx={{ fontSize: 12, fontWeight: 700, color: '#1A5C28' }}>{s.email}</TableCell>
            <TableCell align="center">
              <Chip label={s.severity.toUpperCase()} size="small" sx={{ bgcolor: `${SEVERITY_COLOR[s.severity] || '#64748b'}22`, color: SEVERITY_COLOR[s.severity] || '#64748b', fontSize: 12, fontWeight: 700, height: 22 }} />
            </TableCell>
            <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.75)', maxWidth: 320 }}>
              <Typography sx={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {s.riskReason}
              </Typography>
            </TableCell>
            <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700 }}>{s.totalOrders}</TableCell>
            <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700, color: '#ef4444' }}>
              {s.refundedCount} / %{s.refundRatePct?.toFixed(1) ?? 0}
            </TableCell>
            <TableCell align="center" sx={{ fontSize: 12, fontWeight: 700, color: '#f59e0b' }}>
              {s.failedCount} / %{s.failRatePct?.toFixed(1) ?? 0}
            </TableCell>
            <TableCell align="center">
              <Stack direction="row" justifyContent="center" spacing={0.5}>
                <Tooltip title="Kullanıcıyı aç" arrow>
                  <IconButton size="small" onClick={() => onOpenUser(s.email)} sx={{ color: 'rgba(26,92,40,0.7)' }}>
                    <OpenIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="İşaretle" arrow>
                  <IconButton size="small" onClick={() => onFlag(s)} sx={{ color: '#ef4444' }}>
                    <FlagIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
              </Stack>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FlaggedView({ rows, loading, onUnflag, onOpenUser }: {
  rows: FlaggedCustomer[]; loading?: boolean; onUnflag: (f: FlaggedCustomer) => void; onOpenUser: (email: string) => void;
}) {
  if (loading) {
    return (
      <Box sx={{ p: 2 }}>
        {[1, 2, 3].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
      </Box>
    );
  }
  if (rows.length === 0) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography sx={{ fontSize: 13, color: 'rgba(30,41,59,0.55)' }}>İşaretli kullanıcı yok</Typography>
      </Box>
    );
  }
  return (
    <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
      <TableHead>
        <TableRow>
          <HeaderCell>E-posta</HeaderCell>
          <HeaderCell>Neden</HeaderCell>
          <HeaderCell>İşaretleyen</HeaderCell>
          <HeaderCell>Tarih</HeaderCell>
          <HeaderCell align="center">Aksiyon</HeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map(f => (
          <TableRow key={f.id} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
            <TableCell sx={{ fontSize: 12, fontWeight: 700, color: '#ef4444' }}>{f.email}</TableCell>
            <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.75)', maxWidth: 360 }}>
              <Typography sx={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.reason}</Typography>
            </TableCell>
            <TableCell sx={{ fontSize: 12, color: '#1A5C28' }}>{f.flaggedByEmail}</TableCell>
            <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>{safeDate(f.flaggedAt)}</TableCell>
            <TableCell align="center">
              <Stack direction="row" justifyContent="center" spacing={0.5}>
                <Tooltip title="Kullanıcıyı aç" arrow>
                  <IconButton size="small" onClick={() => onOpenUser(f.email)} sx={{ color: 'rgba(26,92,40,0.7)' }}>
                    <OpenIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="İşareti Kaldır" arrow>
                  <IconButton size="small" onClick={() => onUnflag(f)} sx={{ color: 'rgba(34,197,94,0.7)' }}>
                    <UnflagIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
              </Stack>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function StatTile({ label, value, color, loading, hint, asString }: { label: string; value: number | string; color: string; loading?: boolean; hint?: string; asString?: boolean }) {
  return (
    <Grid item xs={6} md={3}>
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
          {label}
        </Typography>
        {loading ? (
          <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
        ) : (
          <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: asString ? 14 : 26, fontWeight: 700, color, lineHeight: 1.1, mt: 0.5 }}>
            {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
          </Typography>
        )}
        {hint && <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>{hint}</Typography>}
      </Paper>
    </Grid>
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}

const fieldSx = {
  '& .MuiInputLabel-root': { color: 'rgba(30,41,59,0.60)', fontSize: 12 },
  '& .MuiInputLabel-root.Mui-focused': { color: '#1A5C28' },
  '& .MuiOutlinedInput-root': {
    bgcolor: 'rgba(0,0,0,0.02)', fontSize: 12, color: '#1E293B',
    '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' },
    '&:hover fieldset': { borderColor: 'rgba(26,92,40,0.3)' },
    '&.Mui-focused fieldset': { borderColor: '#1A5C28' },
  },
};
