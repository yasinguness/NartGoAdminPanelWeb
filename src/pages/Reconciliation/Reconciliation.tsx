import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import {
  Box,
} from '@mui/material';
import { Navigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { useReconciliation } from './useReconciliation';
import SummaryCards from './components/SummaryCards';
import MismatchTable from './components/MismatchTable';
import ResolveDialog from './components/ResolveDialog';
import type { Mismatch, ResolveAction } from '../../services/reconciliation/reconciliationTypes';

export default function Reconciliation() {
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const { mismatches, resolveMutation } = useReconciliation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selected, setSelected] = useState<Mismatch | null>(null);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const data = mismatches.data;
  const rows = data?.mismatches || [];

  const handleResolveClick = (m: Mismatch) => {
    setSelected(m);
    setDialogOpen(true);
  };

  const handleConfirm = async (action: ResolveAction, reason: string) => {
    if (!selected) return;
    try {
      await resolveMutation.mutateAsync({
        paymentId: selected.paymentId,
        payload: { action, reason },
      });
      enqueueSnackbar('Uyuşmazlık çözüldü.', { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || err?.message || 'Çözümleme başarısız', { variant: 'error' });
    }
  };

  return (
    <AdminShell
      title="Ödeme Uyuşmazlıkları"
      subtitle="iyzico ile bizim kayıtlarımızın tutmadığı ödemeler: takılı kalan, tutarı farklı ya da iki kez geçen işlemler."
      isFetching={mismatches.isFetching}
      onRefresh={() => mismatches.refetch()}
      showEmptyDataAlert={!mismatches.isLoading && !data}
      onEmptyDataRetry={() => mismatches.refetch()}
    >
        <Box sx={{ mb: 3 }}>
          <SummaryCards
            summary={data?.summary}
            totalMismatches={data?.totalMismatches || 0}
            loading={mismatches.isLoading}
          />
        </Box>

        <MismatchTable
          rows={rows}
          loading={mismatches.isLoading}
          onResolve={handleResolveClick}
        />

        <ResolveDialog
          open={dialogOpen}
          mismatch={selected}
          onClose={() => setDialogOpen(false)}
          onConfirm={handleConfirm}
          loading={resolveMutation.isPending}
        />
    </AdminShell>
  );
}
