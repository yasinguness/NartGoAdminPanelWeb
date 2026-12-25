import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, IconButton, Tooltip, Chip, Button, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody, LinearProgress, Switch,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ContentCopy as CopyIcon,
} from '@mui/icons-material';
import { Navigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { useCoupons } from './useCoupons';
import CouponForm from './components/CouponForm';
import type { Coupon, CouponRequest } from '../../services/coupons/couponTypes';
import { askConfirm } from '../../components/Feedback/confirm';

const STATUS_COLOR: Record<string, string> = {
  ACTIVE: '#22c55e',
  INACTIVE: '#64748b',
  EXPIRED: '#ef4444',
  SCHEDULED: '#3b82f6',
  EXHAUSTED: '#f59e0b',
};

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Aktif',
  INACTIVE: 'Pasif',
  EXPIRED: 'Süresi Doldu',
  SCHEDULED: 'Zamanlanmış',
  EXHAUSTED: 'Tükendi',
};

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

export default function Coupons() {
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const { list, createMutation, updateMutation, removeMutation, toggleMutation } = useCoupons();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const data = list.data;
  const coupons = data?.coupons || [];

  const handleCreate = () => { setEditing(null); setFormOpen(true); };
  const handleEdit = (c: Coupon) => { setEditing(c); setFormOpen(true); };

  const handleSubmit = async (payload: CouponRequest) => {
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload });
        enqueueSnackbar('Kupon güncellendi', { variant: 'success' });
      } else {
        await createMutation.mutateAsync(payload);
        enqueueSnackbar('Kupon oluşturuldu', { variant: 'success' });
      }
      setFormOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || err?.message || 'İşlem başarısız', { variant: 'error' });
    }
  };

  const handleDelete = async (c: Coupon) => {
    if (!await askConfirm({ message: `"${c.code}" kuponu silinsin mi?`, confirmText: 'Sil', danger: true })) return;
    try {
      await removeMutation.mutateAsync(c.id);
      enqueueSnackbar('Kupon silindi', { variant: 'success' });
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Silme başarısız', { variant: 'error' });
    }
  };

  const handleToggle = async (c: Coupon) => {
    try {
      await toggleMutation.mutateAsync(c.id);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Kuponun durumu değiştirilemedi.', { variant: 'error' });
    }
  };

  const busy = createMutation.isPending || updateMutation.isPending;

  return (
    <AdminShell
      title="Kuponlar"
      subtitle="Etkinlik biletlerinde kullanılan indirim kodları."
      isFetching={list.isFetching}
      onRefresh={() => list.refetch()}
      showEmptyDataAlert={!list.isLoading && !data}
      onEmptyDataRetry={() => list.refetch()}
      actions={<>
            <Button
                variant="contained" size="small" startIcon={<AddIcon />}
                onClick={handleCreate}
                sx={{ bgcolor: '#1A5C28', color: '#FFFFFF', fontWeight: 700, '&:hover': { bgcolor: '#b58f1f' } }}
              >
                Yeni Kupon
              </Button>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: 'Aktif', value: data?.summary?.activeCount ?? 0, color: '#22c55e' },
            { label: 'Süresi Dolmuş', value: data?.summary?.expiredCount ?? 0, color: '#ef4444' },
            { label: 'Tükenmiş', value: data?.summary?.exhaustedCount ?? 0, color: '#f59e0b' },
            { label: 'Toplam Kullanım', value: data?.summary?.totalUsage ?? 0, color: '#1A5C28' },
          ].map(c => (
            <Grid item xs={6} md={3} key={c.label}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                  {c.label}
                </Typography>
                {list.isLoading ? (
                  <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
                ) : (
                  <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 26, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5 }}>
                    {c.value.toLocaleString('tr-TR')}
                  </Typography>
                )}
              </Paper>
            </Grid>
          ))}
        </Grid>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          {list.isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />)}
            </Box>
          ) : coupons.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography sx={{ fontSize: 13, color: 'rgba(30,41,59,0.55)' }}>
                Henüz kupon yok
              </Typography>
              <Button startIcon={<AddIcon />} onClick={handleCreate} sx={{ mt: 2, color: '#1A5C28', fontWeight: 700 }}>
                İlk Kuponu Oluştur
              </Button>
            </Box>
          ) : (
            <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
              <TableHead>
                <TableRow>
                  <HeaderCell>Kod</HeaderCell>
                  <HeaderCell>Durum</HeaderCell>
                  <HeaderCell align="right">İndirim</HeaderCell>
                  <HeaderCell align="center">Kullanım</HeaderCell>
                  <HeaderCell>Geçerlilik</HeaderCell>
                  <HeaderCell align="center">Aktif</HeaderCell>
                  <HeaderCell align="center">Aksiyon</HeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {coupons.map(c => {
                  const usage = c.usedCount ?? 0;
                  const usagePct = c.maxUsage > 0 ? Math.min(100, (usage / c.maxUsage) * 100) : 0;
                  return (
                    <TableRow key={c.id} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Typography sx={{ fontWeight: 700, color: '#1A5C28', fontSize: 13 }}>
                            {c.code}
                          </Typography>
                          <Tooltip title="Kopyala" arrow>
                            <IconButton size="small" onClick={() => navigator.clipboard?.writeText(c.code)} sx={{ p: 0.25 }}>
                              <CopyIcon sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)' }} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={STATUS_LABEL[c.status] || c.status}
                          size="small"
                          sx={{
                            bgcolor: `${STATUS_COLOR[c.status] || '#64748b'}22`,
                            color: STATUS_COLOR[c.status] || '#64748b',
                            fontSize: 12, fontWeight: 700, height: 20,
                          }}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 12 }}>
                        {c.discountType === 'RATE' ? `%${Number(c.discountValue)}` : `${Number(c.discountValue).toLocaleString('tr-TR')} ₺`}
                      </TableCell>
                      <TableCell align="center" sx={{ minWidth: 140 }}>
                        <Stack spacing={0.5}>
                          <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
                            {usage}/{c.maxUsage}
                          </Typography>
                          <LinearProgress
                            variant="determinate" value={usagePct}
                            sx={{
                              height: 4, borderRadius: 2,
                              bgcolor: 'rgba(0,0,0,0.05)',
                              '& .MuiLinearProgress-bar': { bgcolor: usagePct >= 100 ? '#ef4444' : usagePct > 80 ? '#f59e0b' : '#22c55e' },
                            }}
                          />
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                        {safeDate(c.validFrom)} → {safeDate(c.validTo)}
                      </TableCell>
                      <TableCell align="center">
                        <Switch
                          size="small"
                          checked={c.active}
                          onChange={() => handleToggle(c)}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Stack direction="row" justifyContent="center" spacing={0.5}>
                          <Tooltip title="Düzenle" arrow>
                            <IconButton size="small" onClick={() => handleEdit(c)} sx={{ color: '#1A5C28' }}>
                              <EditIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Sil" arrow>
                            <IconButton size="small" onClick={() => handleDelete(c)} sx={{ color: 'rgba(239,68,68,0.7)' }}>
                              <DeleteIcon sx={{ fontSize: 14 }} />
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

        <CouponForm
          open={formOpen}
          editing={editing}
          onClose={() => setFormOpen(false)}
          onSubmit={handleSubmit}
          loading={busy}
        />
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
