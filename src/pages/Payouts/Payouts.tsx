import AdminShell from '../../components/AdminShell';
import { useState, useMemo } from 'react';
import {
  Box, Typography, Stack, Skeleton, TextField, InputAdornment,
  ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import {
  Search as SearchIcon,
} from '@mui/icons-material';
import { Navigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import { usePayouts } from './usePayouts';
import SummaryCards from './components/SummaryCards';
import OrganizerRow from './components/OrganizerRow';
import BulkActionBar from './components/BulkActionBar';

const FILTERS = [
  { key: 'ALL', label: 'Tümü' },
  { key: 'PENDING', label: 'Bekleyen' },
  { key: 'FAILED', label: 'Başarısız Olan' },
];

export default function Payouts() {
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const { byOrganizer, approveMutation, retryMutation } = usePayouts();
  const [selectedBatches, setSelectedBatches] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const data = byOrganizer.data;
  const organizers = data?.organizers || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizers.filter(o => {
      if (filter === 'PENDING' && o.pendingBatches === 0) return false;
      if (filter === 'FAILED' && o.failedBatches === 0) return false;
      if (q && !o.displayName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [organizers, filter, search]);

  const handleToggleBatch = (batchId: string) => {
    setSelectedBatches(prev => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const handleSelectAllOrganizerBatches = (ids: string[], selectAll: boolean) => {
    setSelectedBatches(prev => {
      const next = new Set(prev);
      if (selectAll) ids.forEach(id => next.add(id));
      else ids.forEach(id => next.delete(id));
      return next;
    });
  };

  const clearSelection = () => setSelectedBatches(new Set());

  const handleBulkApprove = async () => {
    const ids = Array.from(selectedBatches);
    if (ids.length === 0) return;
    try {
      const result = await approveMutation.mutateAsync({ batchIds: ids, note: 'Bulk approve from Payouts panel' });
      enqueueSnackbar(`${ids.length} ödemeden ${result?.succeeded ?? 0} tanesi onaylandı`, { variant: 'success' });
      clearSelection();
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Toplu onay başarısız', { variant: 'error' });
    }
  };

  const handleBulkRetry = async () => {
    const ids = Array.from(selectedBatches);
    if (ids.length === 0) return;
    try {
      const result = await retryMutation.mutateAsync({ batchIds: ids });
      enqueueSnackbar(`${ids.length} ödemeden ${result?.succeeded ?? 0} tanesi yeniden denenecek`, { variant: 'success' });
      clearSelection();
    } catch (err: any) {
      enqueueSnackbar(err?.response?.data?.message || 'Yeniden denenemedi.', { variant: 'error' });
    }
  };

  const anyMutating = approveMutation.isPending || retryMutation.isPending;

  return (
    <AdminShell
      title="Organizatör Ödemeleri"
      subtitle="Organizatörlere yapılacak ve yapılmış ödemeler."
      isFetching={byOrganizer.isFetching}
      onRefresh={() => byOrganizer.refetch()}
      showEmptyDataAlert={!byOrganizer.isLoading && !data}
      onEmptyDataRetry={() => byOrganizer.refetch()}
    >
        <Box sx={{ mb: 3 }}>
          <SummaryCards summary={data?.summary} loading={byOrganizer.isLoading} />
        </Box>

        <BulkActionBar
          selectedCount={selectedBatches.size}
          onApprove={handleBulkApprove}
          onRetry={handleBulkRetry}
          onClear={clearSelection}
          loading={anyMutating}
        />

        <Stack direction="row" spacing={2} sx={{ mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            value={filter}
            exclusive
            onChange={(_, v) => v && setFilter(v)}
            sx={{
              bgcolor: 'rgba(0,0,0,0.02)',
              border: '1px solid rgba(0,0,0,0.06)',
              '& .MuiToggleButton-root': {
                color: 'rgba(30,41,59,0.60)',
                fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
              },
            }}
          >
            {FILTERS.map(f => <ToggleButton key={f.key} value={f.key}>{f.label}</ToggleButton>)}
          </ToggleButtonGroup>
          <Box sx={{ flex: 1 }} />
          <TextField
            size="small"
            placeholder="Organizatör ara..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{
              startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 16, color: 'rgba(30,41,59,0.45)' }} /></InputAdornment>,
            }}
            sx={{
              minWidth: 260,
              '& .MuiOutlinedInput-root': {
                bgcolor: 'rgba(0,0,0,0.02)', fontSize: 12, color: '#1E293B',
                '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' },
              },
            }}
          />
        </Stack>

        {byOrganizer.isLoading ? (
          <Stack spacing={1.5}>
            {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={72} sx={{ bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 2 }} />)}
          </Stack>
        ) : organizers.length === 0 ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography sx={{ fontSize: 14, color: '#22c55e', fontWeight: 700 }}>Bekleyen ödeme yok</Typography>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', mt: 0.5 }}>Tüm organizatörler güncel</Typography>
          </Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
              Filtreyle eşleşen organizatör yok
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {filtered.map(org => (
              <OrganizerRow
                key={org.businessId}
                organizer={org}
                selectedBatches={selectedBatches}
                onToggleBatch={handleToggleBatch}
                onSelectAllOrganizerBatches={handleSelectAllOrganizerBatches}
              />
            ))}
          </Stack>
        )}
    </AdminShell>
  );
}
