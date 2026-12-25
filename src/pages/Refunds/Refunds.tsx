import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box, Typography, Stack, Alert,
} from '@mui/material';
import { Navigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { useRefunds } from './useRefunds';
import RefundSummaryCards from './components/RefundSummary';
import RefundTable from './components/RefundTable';
import RefundActionDialog from './components/RefundActionDialog';
import type { RefundItem, RefundAction } from '../../services/refunds/refundTypes';

export default function Refunds() {
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const { refunds, actMutation } = useRefunds({ status: statusFilter });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selected, setSelected] = useState<RefundItem | null>(null);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const data = refunds.data;
  const rows = data?.refunds || [];

  const handleActionClick = (item: RefundItem) => {
    setSelected(item);
    setDialogOpen(true);
  };

  const handleConfirm = async (action: RefundAction, note: string) => {
    if (!selected) return;
    try {
      await actMutation.mutateAsync({ refundId: selected.refundId, payload: { action, note } });
      enqueueSnackbar('İşlem uygulandı.', { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || err?.message || 'Aksiyon başarısız', { variant: 'error' });
    }
  };

  return (
    <AdminShell
      title="İadeler"
      subtitle="Bilet iade istekleri. Onayladığınız iade iyzico üzerinden karta döner."
      isFetching={refunds.isFetching}
      onRefresh={() => refunds.refetch()}
      showEmptyDataAlert={!refunds.isLoading && !data}
      onEmptyDataRetry={() => refunds.refetch()}
    >
        {(data?.summary?.slaBreachCount ?? 0) > 0 && (
          <Alert
            severity="error"
            icon={false}
            sx={{ mb: 3, bgcolor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#1E293B' }}
          >
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#ef4444' }}>
                Geciken İade
              </Typography>
              <Typography sx={{ fontSize: 12 }}>
                {data!.summary!.slaBreachCount} iade 48 saattir bekliyor. Hemen inceleyin.
              </Typography>
            </Stack>
          </Alert>
        )}

        <Box sx={{ mb: 3 }}>
          <RefundSummaryCards summary={data?.summary} loading={refunds.isLoading} />
        </Box>

        <RefundTable
          rows={rows}
          loading={refunds.isLoading}
          onAction={handleActionClick}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
        />

        <RefundActionDialog
          open={dialogOpen}
          item={selected}
          onClose={() => setDialogOpen(false)}
          onConfirm={handleConfirm}
          loading={actMutation.isPending}
        />
    </AdminShell>
  );
}
