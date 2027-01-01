import { Tab, Tabs } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { PageContainer, PageHeader } from '../../components/Page';
import { useRole } from '../../hooks/useRole';
import EventTickets from './EventTickets';
import HolderSearch from './HolderSearch';

/** Biletler: kişiye göre (düzenleyene kapalı) ya da etkinliğe göre. */
export default function TicketManagement() {
  const { isOrganizer, can } = useRole();
  const byHolder = can('events.view', 'payments.view'), byEvents = isOrganizer || can('events.view');
  const [params, setParams] = useSearchParams();
  const byEvent = byEvents && (!byHolder || params.get('gorunum') === 'etkinlik' || params.has('etkinlik'));

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader title="Biletler" mb={byHolder && byEvents ? 1.5 : 3} subtitle="Bileti bulun, yeniden gönderin, iptal ya da iade edin." />
      {byHolder && byEvents && (
        <Tabs value={byEvent ? 'etkinlik' : 'kisi'} onChange={(_, v) => setParams(v === 'etkinlik' ? { gorunum: 'etkinlik' } : {}, { replace: true })}
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="kisi" label="Kişiye Göre" />
          <Tab value="etkinlik" label="Etkinliğe Göre" />
        </Tabs>
      )}
      {byEvent ? <EventTickets /> : <HolderSearch />}
    </PageContainer>
  );
}
