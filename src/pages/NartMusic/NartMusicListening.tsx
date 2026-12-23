import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { useMusicCaps } from './musicUi';
import HistoryTable from './listening/HistoryTable';
import ListenersTable from './listening/ListenersTable';
import { RecapsTab } from './listening/Recaps';
import SummaryTab from './listening/SummaryTab';
import { PeriodPicker } from './listening/parts';

const PEOPLE_TABS = ['dinleyiciler', 'gecmis', 'ozetler'];

/** NartMusic › Dinleme: genel tablo, dinleyiciler, dinleme geçmişi ve dönem özetleri. Kişi içeren bölümler müzik yöneticisine açık. */
export default function NartMusicListening() {
  const { canManage } = useMusicCaps();
  const [params, setParams] = useSearchParams();
  const asked = params.get('sekme') ?? '';
  const tab = canManage && PEOPLE_TABS.includes(asked) ? asked : 'genel';
  return (
    <PageContainer>
      <PageHeader
        title="Dinleme"
        subtitle="NartMusic'te ne, ne kadar ve kimler tarafından dinleniyor."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Dinleme' }]}
        actions={tab === 'ozetler' ? undefined : <PeriodPicker />}
      />
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}>
        <Tabs variant="scrollable" scrollButtons="auto" value={tab}
          onChange={(_, v) => setParams((p) => { p.set('sekme', v); return p; }, { replace: true })}>
          <Tab value="genel" label="Dinleme İstatistikleri" />
          {canManage ? <Tab value="dinleyiciler" label="Dinleyiciler" /> : null}
          {canManage ? <Tab value="gecmis" label="Dinleme Geçmişi" /> : null}
          {canManage ? <Tab value="ozetler" label="Dönem Özetleri" /> : null}
        </Tabs>
      </Box>
      {tab === 'dinleyiciler' ? <ListenersTable /> : tab === 'gecmis' ? <HistoryTable /> : tab === 'ozetler' ? <RecapsTab /> : <SummaryTab />}
    </PageContainer>
  );
}
