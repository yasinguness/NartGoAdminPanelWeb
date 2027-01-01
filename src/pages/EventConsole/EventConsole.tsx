import { ComponentType, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  Button, Chip, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Skeleton, Stack, Tab, Tabs,
} from '@mui/material';
import {
  EditOutlined as EditIcon,
  FileDownloadOutlined as ExportIcon,
  HowToRegOutlined as CheckInIcon,
  MoreVert as MoreIcon,
  NotificationsOutlined as NotifyIcon,
} from '@mui/icons-material';
import { PageContainer, PageHeader } from '../../components/Page';
import { EmptyState } from '../../components/Data';
import { ErrorState } from '../../components/Feedback';
import ForbiddenPage from '../../components/ForbiddenPage';
import EventStatusChip from '../../components/event/EventStatusChip';
import { useEventDetail } from '../../hooks/useEventData';
import { useEventOwnership } from '../../hooks/useEventOwnership';
import { useRole } from '../../hooks/useRole';
import { apiErrorMessage } from '../../utils/apiError';
import { eventZoneLabel, formatEventDateTime } from '../../utils/dateUtils';
import { eventPhase, eventPlace } from '../../utils/eventStatus';
import { SectionErrorBoundary } from './SectionErrorBoundary';
import { SECTION_GROUPS, SectionKey, SectionProps } from './sections';
import { useCheckInToggle } from './useCheckInToggle';

import OverviewSection from './sections/OverviewSection';
import EditSection from './sections/EditSection';
import TicketsSection from './sections/TicketsSection';
import SeatMapSection from './sections/SeatMapSection';
import BankTransferSection from './sections/BankTransferSection';
import MarketplaceSection from './sections/MarketplaceSection';
import OrdersSection from './sections/OrdersSection';
import SalesSection from './sections/SalesSection';
import ExportSection from './sections/ExportSection';
import CheckInSection from './sections/CheckInSection';
import StaffSection from './sections/StaffSection';
import NotificationsSection from './sections/NotificationsSection';
import SettingsSection from './sections/SettingsSection';
import HistorySection from './sections/HistorySection';

const SECTION_COMPONENT: Record<SectionKey, ComponentType<SectionProps>> = {
  overview: OverviewSection,
  edit: EditSection,
  tickets: TicketsSection,
  'seat-map': SeatMapSection,
  'bank-transfer': BankTransferSection,
  marketplace: MarketplaceSection,
  orders: OrdersSection,
  sales: SalesSection,
  export: ExportSection,
  'check-in': CheckInSection,
  staff: StaffSection,
  notifications: NotificationsSection,
  settings: SettingsSection,
  history: HistorySection,
};

/** "Etkinlikleri görme" yetkisiyle açılan bölümler. */
const READ_SECTIONS: SectionKey[] = ['overview', 'orders', 'sales', 'check-in'];

/** Etkinliğin tek sayfası: takip, düzenleme, satış ve kapı işleri aynı başlığın altında. */
export default function EventConsole() {
  const { eventId } = useParams<{ eventId: string }>();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { isAdmin, isOrganizer, can } = useRole();
  const { data: event, isLoading, isPlaceholderData, error, refetch } = useEventDetail(eventId);
  const { canView, canManage } = useEventOwnership(event);
  const checkIn = useCheckInToggle(event);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const groups = SECTION_GROUPS
    .map(group => ({
      ...group,
      items: group.items.filter(item => (!item.adminOnly || isAdmin)
        // Yalnız görebilen kişiye düzenleme bölümleri, para yetkisi olmayana havale bölümü çıkmaz.
        && (canManage || !event || READ_SECTIONS.includes(item.key))
        && (item.key !== 'bank-transfer' || isOrganizer || can('payments.view'))),
    }))
    .filter(group => group.items.length > 0);
  const activeGroup = groups.find(g => g.items.some(i => i.key === params.get('section'))) ?? groups[0];
  const active = activeGroup.items.find(i => i.key === params.get('section')) ?? activeGroup.items[0];

  const openSection = (key: SectionKey) => {
    if (key === active.key) return;
    const next = new URLSearchParams(params);
    if (key === 'overview') next.delete('section');
    else next.set('section', key);
    setParams(next, { state: location.state });
  };

  if (!event) {
    const notFound = (error as { response?: { status?: number } } | null)?.response?.status === 404;
    return (
      <PageContainer sx={{ p: 0 }}>
        <PageHeader title={isLoading ? '' : 'Etkinlik'} loading={isLoading} />
        {isLoading
          ? <Stack spacing={2}><Skeleton variant="rounded" height={48} /><Skeleton variant="rounded" height={280} /></Stack>
          : notFound
            ? <EmptyState title="Etkinlik bulunamadı" description="Silinmiş ya da bağlantısı hatalı olabilir." />
            : <ErrorState title="Etkinlik yüklenemedi" onRetry={() => { void refetch(); }}
                message={apiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')} />}
      </PageContainer>
    );
  }

  if (!canView) return <ForbiddenPage />;

  const when = formatEventDateTime(event.eventTime, event.eventTimeZone, {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zone = event.eventTimeZone && event.eventTimeZone !== browserZone ? ` (${eventZoneLabel(event.eventTimeZone)})` : '';
  const Section = SECTION_COMPONENT[active.key];
  const doorOpenable = ['upcoming', 'ongoing'].includes(eventPhase(event));
  const runFromMenu = (action: () => void) => () => { setMenuAnchor(null); action(); };

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader
        mb={2}
        title={event.name}
        titleStatus={(
          <Stack component="span" direction="row" spacing={0.75}>
            <EventStatusChip event={event} />
            {event.checkInEnabled && <Chip component="span" size="small" color="success" label="Kapı Açık" />}
          </Stack>
        )}
        subtitle={[`${when}${zone}`, eventPlace(event)].filter(Boolean).join(' · ')}
        actions={(
          <>
            <Button data-edit variant="contained" startIcon={<EditIcon />} onClick={() => openSection('edit')} disabled={active.key === 'edit'}>
              Düzenle
            </Button>
            <IconButton data-edit aria-label="Diğer işlemler" onClick={e => setMenuAnchor(e.currentTarget)}><MoreIcon /></IconButton>
            <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
              <MenuItem disabled={checkIn.saving || (!event.checkInEnabled && !doorOpenable)} onClick={runFromMenu(checkIn.toggle)}>
                <ListItemIcon><CheckInIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{event.checkInEnabled ? 'Kapı Girişini Kapat' : 'Kapı Girişini Aç'}</ListItemText>
              </MenuItem>
              <MenuItem onClick={runFromMenu(() => openSection('notifications'))}>
                <ListItemIcon><NotifyIcon fontSize="small" /></ListItemIcon>
                <ListItemText>Bildirim Gönder</ListItemText>
              </MenuItem>
              <MenuItem onClick={runFromMenu(() => openSection('export'))}>
                <ListItemIcon><ExportIcon fontSize="small" /></ListItemIcon>
                <ListItemText>Dışa Aktar</ListItemText>
              </MenuItem>
            </Menu>
          </>
        )}
      />

      <Tabs value={activeGroup.label} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
        aria-label="Etkinlik bölümleri" sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}
        onChange={(_, label: string) => openSection(groups.find(g => g.label === label)!.items[0].key)}>
        {groups.map(g => <Tab key={g.label} value={g.label} label={g.label} sx={{ textTransform: 'none', minWidth: 0 }} />)}
      </Tabs>

      {activeGroup.items.length > 1 && (
        <Stack component="nav" aria-label={activeGroup.label} direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mb: 2 }}>
          {activeGroup.items.map(item => (
            <Chip key={item.key} label={item.label} onClick={() => openSection(item.key)}
              color={item.key === active.key ? 'primary' : 'default'}
              variant={item.key === active.key ? 'filled' : 'outlined'}
              aria-current={item.key === active.key ? 'page' : undefined} />
          ))}
        </Stack>
      )}

      {/* Liste kaydı başlığı doldurur; bölümler ayrıntı gelince açılır. */}
      {isPlaceholderData
        ? <Skeleton variant="rounded" height={280} />
        : (
            <SectionErrorBoundary key={active.key} sectionName={active.label}>
              <Section event={event} />
            </SectionErrorBoundary>
          )}
    </PageContainer>
  );
}
