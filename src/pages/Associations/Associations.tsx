import { useCallback, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { Avatar, Box, Button, Link, MenuItem, Paper, Stack, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { PageContainer, PageHeader } from '../../components/Page';
import { DataTable, DataTableColumn } from '../../components/Data';
import { SearchInput } from '../../components/Filter';
import { ActionMenu } from '../../components/Actions';
import { ErrorState, askConfirm } from '../../components/Feedback';
import { useAssociations, useDeleteAssociation } from '../../hooks/associations/useAssociations';
import { useRole } from '../../hooks/useRole';
import type { AssociationSummaryResponse } from '../../types/association/associationSummaryResponse';
import { apiErrorMessage } from '../../utils/apiError';
import AssociationEditDialog from './components/AssociationEditDialog';

const PAGE_SIZE = 20;

const pathOf = (a: AssociationSummaryResponse) => `/associations/${a.id}/${a.ownerId}`;

export default function Associations() {
  const navigate = useNavigate();
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [editing, setEditing] = useState<string | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useAssociations({
    searchTerm: query || undefined, page: page - 1, size: PAGE_SIZE,
  });
  const remove = useDeleteAssociation();

  const update = useCallback((change: { q?: string; page?: number }) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (change.q !== undefined) { if (change.q) next.set('q', change.q); else next.delete('q'); next.delete('page'); }
      if (change.page !== undefined) { if (change.page > 1) next.set('page', String(change.page)); else next.delete('page'); }
      return next;
    }, { replace: true });
  }, [setParams]);

  const handleSearch = useCallback((value: string) => {
    const next = value.trim();
    if (next !== query) update({ q: next });
  }, [query, update]);

  const handleDelete = async (a: AssociationSummaryResponse) => {
    const ok = await askConfirm({
      title: 'Dernek silinsin mi?',
      message: `"${a.name}" uygulamadan kalkar ve bütün üyelikleri iptal edilir.`,
      confirmText: 'Derneği Sil', danger: true,
    });
    if (!ok) return;
    remove.mutate(a.id, {
      onSuccess: () => enqueueSnackbar('Dernek silindi.', { variant: 'success' }),
      onError: (e) => enqueueSnackbar(apiErrorMessage(e, 'Dernek silinemedi.'), { variant: 'error' }),
    });
  };

  const columns: DataTableColumn<AssociationSummaryResponse>[] = [
    {
      id: 'name', label: 'Dernek', render: (a) => (
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Avatar src={a.logoUrl || a.profileImageUrl || undefined} variant="rounded" sx={{ width: 40, height: 40 }}>
            {a.name.charAt(0)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Link component={RouterLink} to={pathOf(a)} underline="hover" color="text.primary" fontWeight={600}
              onClick={(e) => e.stopPropagation()}>{a.name}</Link>
            {a.description && (
              <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 520 }}>{a.description}</Typography>
            )}
          </Box>
        </Stack>
      ),
    },
  ];

  const total = data?.totalElements ?? 0;

  return (
    <PageContainer>
      <PageHeader title="Dernekler" actions={isAdmin && (
        <Button component={RouterLink} to="/associations/new" variant="contained" startIcon={<AddIcon />}>Yeni Dernek</Button>
      )} />

      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <SearchInput value={query} onChange={handleSearch} debounceMs={300} loading={isFetching && !isLoading}
            placeholder="Dernek adı ya da vergi numarası" sx={{ flex: 1, maxWidth: 420 }} />
          {data && <Typography variant="body2" color="text.secondary">{total.toLocaleString('tr-TR')} dernek</Typography>}
        </Stack>
        {error ? (
          <ErrorState title="Dernekler yüklenemedi" message={apiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')}
            onRetry={() => { void refetch(); }} />
        ) : (
          <DataTable
            columns={columns}
            data={data?.content ?? []}
            loading={isLoading}
            onRowClick={(a) => navigate(pathOf(a))}
            getRowHref={pathOf}
            emptyState={{
              title: query ? 'Bu aramayla dernek bulunamadı' : 'Henüz dernek yok',
              description: query ? 'Yazımı kontrol edin ya da aramayı temizleyin.' : undefined,
            }}
            pagination={total > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total, onPageChange: (p) => update({ page: p }) } : undefined}
            renderRowActions={(a) => (
              <ActionMenu>
                <MenuItem onClick={() => navigate(pathOf(a))}>Aç</MenuItem>
                <MenuItem data-edit onClick={() => setEditing(a.id)}>Düzenle</MenuItem>
                {isAdmin && <MenuItem onClick={() => { void handleDelete(a); }} sx={{ color: 'error.main' }}>Sil</MenuItem>}
              </ActionMenu>
            )}
          />
        )}
      </Paper>

      <AssociationEditDialog associationId={editing} onClose={() => setEditing(null)} />
    </PageContainer>
  );
}
