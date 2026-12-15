import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@mui/material';
import { useParams } from 'react-router-dom';
import { PageContainer, PageHeader } from '../../components/Page';
import { ErrorState } from '../../components/Feedback';
import ForbiddenPage from '../../components/ForbiddenPage';
import { eventService } from '../../services/event/eventService';
import { useAuthStore } from '../../store/authStore';
import EditSection from './sections/EditSection';

export default function OwnedEvent() {
  const { eventId } = useParams();
  const account = useAuthStore(s => s.user?.id);
  const detail = useQuery({
    queryKey: ['owned-events', account, eventId],
    queryFn: async () => (await eventService.getOwnedEvent(eventId!)).data,
    enabled: !!account && !!eventId,
    retry: false,
  });
  if (detail.isPending) return <Skeleton variant="rounded" height={280} />;
  if ((detail.error as { response?: { status?: number } })?.response?.status === 403) return <ForbiddenPage />;
  if (detail.isError || !detail.data) {
    return <ErrorState title="Etkinlik yüklenemedi" onRetry={() => { void detail.refetch(); }} />;
  }
  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader title={detail.data.name} breadcrumbs={[{ label: 'Etkinliklerim', href: '/my-events' }, { label: 'Düzenle' }]} />
      <EditSection key={eventId} event={detail.data} ownerOnly />
    </PageContainer>
  );
}
