import AdminShell from '../../components/AdminShell';
import { useState } from 'react';
import { Alert, Box } from '@mui/material';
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
      enqueueSnackbar(action === 'VERIFY'
        ? 'iyzico ödemeyi doğruladı; ödeme tamamlandı.'
        : 'Kararınız kaydedildi; satır listeden kalktı.', { variant: 'success' });
      setDialogOpen(false);
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || err?.message || 'Çözümleme başarısız', { variant: 'error' });
    }
  };

  return (
    <AdminShell
      title="Ödeme Uyuşmazlıkları"
      subtitle="iyzico ile bizim kaydımızın çeliştiği ödemeler. Yarım bırakılan siparişler burada sayılmaz; para çekilmediği için kendiliğinden kapanır."
      isFetching={mismatches.isFetching}
      onRefresh={() => mismatches.refetch()}
      showEmptyDataAlert={!mismatches.isLoading && (!data || mismatches.isError)}
      onEmptyDataRetry={() => mismatches.refetch()}
    >
        {(mismatches.isLoading || data?.summary?.paidNotRecorded !== undefined) && (
          <Box sx={{ mb: 3 }}>
            <SummaryCards summary={data?.summary} loading={mismatches.isLoading} />
          </Box>
        )}

        {data && !mismatches.isError && data.summary?.paidNotRecorded === undefined && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Ödeme servisinin yeni sürümü henüz yayında değil. Eski sürüm olağan satışları da uyuşmazlık saydığı için liste gösterilmiyor.
          </Alert>
        )}
        {data && !mismatches.isError && data.summary?.paidNotRecorded !== undefined && (
          <MismatchTable rows={rows} onResolve={handleResolveClick} />
        )}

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
