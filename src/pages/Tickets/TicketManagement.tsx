import { Tab, Tabs } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { PageContainer, PageHeader } from '../../components/Page';
import { useRole } from '../../hooks/useRole';
import EventTickets from './EventTickets';
import HolderSearch from './HolderSearch';

/** Biletler: kişiye göre (yalnız yönetici) ya da etkinliğe göre. */
export default function TicketManagement() {
  const { isAdmin } = useRole();
  const [params, setParams] = useSearchParams();
  const byEvent = !isAdmin || params.get('gorunum') === 'etkinlik' || params.has('etkinlik');

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader title="Biletler" mb={isAdmin ? 1.5 : 3} subtitle="Bileti bulun, yeniden gönderin, iptal ya da iade edin." />
      {isAdmin && (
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
