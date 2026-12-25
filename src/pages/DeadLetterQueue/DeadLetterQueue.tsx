import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, IconButton, Tooltip, Chip, Grid, Paper,
  Table, TableHead, TableRow, TableCell, TableBody, TablePagination, Skeleton,
  ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import {
  Replay as RetryIcon,
  Close as DismissIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import { Navigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { useDlq } from './useDlq';
import PayloadDialog from './components/PayloadDialog';
import type { DeadLetterEntry } from '../../services/dlq/dlqTypes';

const STATUS_FILTERS = [
  { key: 'PENDING', label: 'Bekleyen', color: '#f59e0b' },
  { key: 'RETRIED', label: 'Tekrar Denenmiş', color: '#3b82f6' },
  { key: 'DISMISSED', label: 'Kapatılmış', color: '#64748b' },
];

export default function DeadLetterQueue() {
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const { list, stats, retryMutation, dismissMutation } = useDlq(status, page, size);
  const [selected, setSelected] = useState<DeadLetterEntry | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const pageData = list.data;
  const statsData = stats.data;
  const rows = pageData?.content || [];

  const openDialog = (entry: DeadLetterEntry) => {
    setSelected(entry);
    setDialogOpen(true);
  };

  const handleRetry = async (id: string) => {
    try {
      await retryMutation.mutateAsync(id);
      enqueueSnackbar('Yeniden deneme başlatıldı', { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Yeniden denenemedi.', { variant: 'error' });
    }
  };

  const handleDismiss = async (id: string) => {
    try {
      await dismissMutation.mutateAsync(id);
      enqueueSnackbar('Mesaj kapatıldı.', { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Mesaj kapatılamadı.', { variant: 'error' });
    }
  };

  const anyMutating = retryMutation.isPending || dismissMutation.isPending;

  return (
    <AdminShell
      title="İşlenemeyen Mesajlar"
      subtitle="Servislerin tekrar tekrar deneyip işleyemediği iş kayıtları. Yeniden deneyebilir ya da kapatabilirsiniz."
      isFetching={list.isFetching}
      onRefresh={() => { list.refetch(); stats.refetch(); }}
      showEmptyDataAlert={!list.isLoading && !pageData}
      onEmptyDataRetry={() => list.refetch()}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: 'Bekleyen', key: 'pending', color: '#f59e0b' },
            { label: 'Tekrar Denenmiş', key: 'retried', color: '#3b82f6' },
            { label: 'Kapatılmış', key: 'dismissed', color: '#64748b' },
            { label: 'Toplam', key: 'total', color: '#1A5C28' },
          ].map(c => (
            <Grid item xs={6} md={3} key={c.key}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
                  {c.label}
                </Typography>
                {stats.isLoading ? (
                  <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
                ) : (
                  <Typography sx={{
                    fontFamily: 'inherit', fontStyle: 'normal',
                    fontSize: 26, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5,
                  }}>
                    {(statsData as any)?.[c.key]?.toLocaleString?.('tr-TR') ?? 0}
                  </Typography>
                )}
              </Paper>
            </Grid>
          ))}
        </Grid>

        <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            value={status}
            exclusive
            onChange={(_, v) => { if (v) { setStatus(v); setPage(0); } }}
            sx={{
              bgcolor: 'rgba(0,0,0,0.02)',
              border: '1px solid rgba(0,0,0,0.06)',
              '& .MuiToggleButton-root': {
                color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
              },
            }}
          >
            {STATUS_FILTERS.map(f => <ToggleButton key={f.key} value={f.key}>{f.label}</ToggleButton>)}
          </ToggleButtonGroup>
        </Stack>

        <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
          {list.isLoading ? (
            <Box sx={{ p: 2 }}>
              {[1, 2, 3, 4, 5].map(i => (
                <Skeleton key={i} variant="rectangular" height={44} sx={{ bgcolor: 'rgba(0,0,0,0.03)', mb: 1, borderRadius: 0.5 }} />
              ))}
            </Box>
          ) : rows.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography sx={{ fontSize: 14, color: '#22c55e', fontWeight: 700 }}>
                {status === 'PENDING' ? 'Bekleyen mesaj yok' : 'Kayıt yok'}
              </Typography>
              {status === 'PENDING' && (
                <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', mt: 0.5 }}>
                  Tüm mesajlar başarıyla işleniyor
                </Typography>
              )}
            </Box>
          ) : (
            <>
              <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' } }}>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Konu</HeaderCell>
                    <HeaderCell>Key</HeaderCell>
                    <HeaderCell>Hata</HeaderCell>
                    <HeaderCell align="center">Deneme</HeaderCell>
                    <HeaderCell>Başarısız Oldu</HeaderCell>
                    <HeaderCell align="center">Aksiyon</HeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map(entry => (
                    <TableRow key={entry.id} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
                      <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 700, color: '#1A5C28' }}>
                        {entry.topic}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(30,41,59,0.60)' }}>
                        {entry.messageKey ? `${entry.messageKey.slice(0, 12)}…` : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, maxWidth: 400 }}>
                        <Typography sx={{ fontSize: 12, color: '#ef4444', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {entry.errorMessage || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        {entry.retryCount > 0 ? (
                          <Chip label={entry.retryCount} size="small" sx={{ fontSize: 12, fontWeight: 700, height: 20, bgcolor: 'rgba(59,130,246,0.15)', color: '#3b82f6' }} />
                        ) : (
                          <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)' }}>—</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(30,41,59,0.60)' }}>
                        {entry.failedAt ? new Date(entry.failedAt).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        <Stack direction="row" justifyContent="center" spacing={0.5}>
                          <Tooltip title="İçeriği Gör" arrow>
                            <IconButton size="small" onClick={() => openDialog(entry)} sx={{ color: 'rgba(30,41,59,0.70)' }}>
                              <ViewIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                          {entry.status === 'PENDING' && (
                            <>
                              <Tooltip title="Yeniden dene" arrow>
                                <IconButton size="small" onClick={() => handleRetry(entry.id)} disabled={anyMutating} sx={{ color: '#1A5C28' }}>
                                  <RetryIcon sx={{ fontSize: 14 }} />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Kapat" arrow>
                                <IconButton size="small" onClick={() => handleDismiss(entry.id)} disabled={anyMutating} sx={{ color: 'rgba(239,68,68,0.7)' }}>
                                  <DismissIcon sx={{ fontSize: 14 }} />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                count={pageData?.totalElements ?? 0}
                page={page}
                onPageChange={(_, p) => setPage(p)}
                rowsPerPage={size}
                onRowsPerPageChange={(e) => { setSize(parseInt(e.target.value, 10)); setPage(0); }}
                rowsPerPageOptions={[25, 50, 100]}
                labelRowsPerPage="Sayfa başı"
                labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`}
                sx={{
                  color: 'rgba(30,41,59,0.70)',
                  borderTop: '1px solid rgba(0,0,0,0.05)',
                  '& .MuiSelect-icon': { color: 'rgba(30,41,59,0.55)' },
                }}
              />
            </>
          )}
        </Paper>

        <PayloadDialog
          open={dialogOpen}
          entry={selected}
          onClose={() => setDialogOpen(false)}
          onRetry={handleRetry}
          onDismiss={handleDismiss}
          loading={anyMutating}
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
