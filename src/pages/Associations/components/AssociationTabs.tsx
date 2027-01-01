import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Box, Button, Chip, Link, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { DataTable, DataTableColumn } from '../../../components/Data';
import { ErrorState } from '../../../components/Feedback';
import { useAssociationEvents } from '../../../hooks/associations/useAssociations';
import { useRole } from '../../../hooks/useRole';
import { associationMemberService } from '../../../services/associationMember/associationMemberService';
import { associationService } from '../../../services/association/associationService';
import type { AssociationMemberDto } from '../../../types/associationMember/associationMemberDto';
import type { UpcomingEvent } from '../../../types/association/associationEventSummary';
import type { MemberBenefitDto } from '../../../types/memberBenefit/memberBenefitDto';
import AssociationAddMemberDialog from './AssociationAddMemberDialog';
import AssociationTransactions from './AssociationTransactions';
import MemberDetailsDialog from './MemberDetailsDialog';
import { BENEFIT_TYPE, MEMBER_STATUS } from './memberLabels';

const TABS = [
  { key: 'members', label: 'Üyeler' },
  { key: 'events', label: 'Etkinlikler' },
  { key: 'benefits', label: 'Avantajlar' },
  { key: 'payments', label: 'Ödemeler' },
] as const;

const PAGE_SIZE = 20;

const day = (d?: Date | string | null) => (d ? new Date(d).toLocaleDateString('tr-TR') : '');
const memberName = (m: AssociationMemberDto) => `${m.userFirstName ?? ''} ${m.userLastName ?? ''}`.trim() || m.userEmail;

/** Dernek sayfasının sekmeleri; açık sekme adreste durur (`?tab=`). */
export default function AssociationTabs({ associationId, ownerId }: { associationId: string; ownerId?: string }) {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'members';

  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <Tabs value={tab} variant="scrollable" scrollButtons="auto" aria-label="Dernek bölümleri" sx={{ px: 1 }}
        onChange={(_, v: string) => setParams((prev) => {
          const next = new URLSearchParams(prev);
          if (v === 'members') next.delete('tab'); else next.set('tab', v);
          return next;
        }, { replace: true })}>
        {TABS.map((t) => <Tab key={t.key} value={t.key} label={t.label} />)}
      </Tabs>
      {tab === 'members' && <Members associationId={associationId} />}
      {tab === 'events' && <Events ownerId={ownerId} />}
      {tab === 'benefits' && <Benefits associationId={associationId} />}
      {tab === 'payments' && <Box sx={{ p: 2 }}><AssociationTransactions associationId={associationId} /></Box>}
    </Paper>
  );
}

function Members({ associationId }: { associationId: string }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AssociationMemberDto | null>(null);
  const [adding, setAdding] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['association-members', associationId, page],
    queryFn: () => associationMemberService.getAssociationMembers(associationId, page - 1, PAGE_SIZE),
  });
  const total = data?.data?.totalElements ?? 0;

  const columns: DataTableColumn<AssociationMemberDto>[] = [
    {
      id: 'name', label: 'Üye', render: (m) => (
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Avatar sx={{ width: 32, height: 32, fontSize: 14 }}>{memberName(m).charAt(0)}</Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600}>{memberName(m)}</Typography>
            <Typography variant="body2" color="text.secondary">{m.userEmail}</Typography>
          </Box>
        </Stack>
      ),
    },
    { id: 'no', label: 'Üye No', width: 140, render: (m) => m.membershipNumber || 'Yok' },
    { id: 'start', label: 'Katılım', width: 120, render: (m) => day(m.membershipStartDate) },
    {
      id: 'status', label: 'Durum', width: 130, render: (m) => (
        <Chip size="small" label={MEMBER_STATUS[m.status]?.label ?? 'Bilinmiyor'} color={MEMBER_STATUS[m.status]?.color ?? 'default'} />
      ),
    },
  ];

  return (
    <>
      <Stack direction="row" alignItems="center" sx={{ p: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {data ? `${total.toLocaleString('tr-TR')} üye` : ''}
        </Typography>
        <Button data-edit size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Üye Ekle</Button>
      </Stack>
      {error ? <ErrorState compact title="Üyeler yüklenemedi" onRetry={() => { void refetch(); }} /> : (
        <DataTable columns={columns} data={data?.data?.content ?? []} loading={isLoading} onRowClick={setSelected}
          emptyState={{ title: 'Bu derneğin üyesi yok' }}
          pagination={total > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total, onPageChange: setPage } : undefined} />
      )}
      <MemberDetailsDialog open={!!selected} member={selected} onClose={() => setSelected(null)} />
      <AssociationAddMemberDialog associationId={associationId} open={adding} onClose={() => setAdding(false)}
        onAdded={() => { void refetch(); }} />
    </>
  );
}

function Events({ ownerId }: { ownerId?: string }) {
  const { isOrganizer, can } = useRole();
  const { data, isLoading, error, refetch } = useAssociationEvents(ownerId);
  // Etkinlik sayfası yalnız yönetici ve organizatöre açık; dernek hesabına ölü bağlantı gösterilmez.
  const canOpen = isOrganizer || can('events.view');
  const upcomingIds = new Set((data?.upcomingEvents ?? []).map((e) => e.id));
  const rows = [...(data?.upcomingEvents ?? []), ...(data?.completedEvents ?? [])];

  const columns: DataTableColumn<UpcomingEvent>[] = [
    {
      id: 'title', label: 'Etkinlik', render: (e) => (canOpen
        ? <Link component={RouterLink} to={`/events/${e.id}`} underline="hover" color="text.primary" fontWeight={600}>{e.title}</Link>
        : <Typography variant="body2" fontWeight={600}>{e.title}</Typography>),
    },
    { id: 'city', label: 'Şehir', width: 160, render: (e) => e.address?.city || 'Belirtilmemiş' },
    { id: 'date', label: 'Tarih', width: 120, render: (e) => day(e.eventTime) },
    {
      id: 'state', label: 'Durum', width: 120, render: (e) => (
        <Chip size="small" label={upcomingIds.has(e.id) ? 'Yaklaşan' : 'Geçmiş'} color={upcomingIds.has(e.id) ? 'success' : 'default'} />
      ),
    },
  ];

  if (error) return <ErrorState compact title="Etkinlikler yüklenemedi" onRetry={() => { void refetch(); }} />;
  return <DataTable columns={columns} data={rows} loading={isLoading} emptyState={{ title: 'Bu derneğin etkinliği yok' }} />;
}

function Benefits({ associationId }: { associationId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['association-benefits', associationId, page],
    queryFn: () => associationService.getAssociationsMemberBenefits(associationId, page - 1, PAGE_SIZE),
  });
  const total = data?.data?.totalElements ?? 0;

  const columns: DataTableColumn<MemberBenefitDto>[] = [
    { id: 'business', label: 'İşletme', render: (b) => <Typography variant="body2" fontWeight={600}>{b.businessName || 'Belirtilmemiş'}</Typography> },
    {
      id: 'type', label: 'Avantaj', render: (b) =>
        [BENEFIT_TYPE[b.benefitType] ?? 'Diğer', b.discountPercentage ? `%${b.discountPercentage}` : null].filter(Boolean).join(' '),
    },
    { id: 'end', label: 'Bitiş', width: 130, render: (b) => day(b.benefitEndDate) || 'Süresiz' },
  ];

  if (error) return <ErrorState compact title="Avantajlar yüklenemedi" onRetry={() => { void refetch(); }} />;
  return (
    <DataTable columns={columns} data={data?.data?.content ?? []} loading={isLoading}
      emptyState={{ title: 'Bu derneğin avantajı yok', description: 'Avantajlar, derneğin işletmelerle yaptığı anlaşmalardan gelir.' }}
      pagination={total > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total, onPageChange: setPage } : undefined} />
  );
}
