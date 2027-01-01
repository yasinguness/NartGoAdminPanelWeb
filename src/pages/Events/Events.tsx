import { useCallback, useMemo } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardActionArea, Chip, Link, MenuItem, Pagination, Paper, Skeleton, Stack,
  Tab, Tabs, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { Add as AddIcon, EventOutlined as EventIcon } from '@mui/icons-material';
import { PageContainer, PageHeader } from '../../components/Page';
import { DataTable, DataTableColumn, EmptyState, NoSearchResults } from '../../components/Data';
import { SearchInput } from '../../components/Filter';
import { ErrorState } from '../../components/Feedback';
import EventCover from '../../components/event/EventCover';
import EventStatusChip from '../../components/event/EventStatusChip';
import { type EventSales, EVENT_LIST_LIMIT, useEventSales, useMyEvents, useOwnedEvents } from '../../hooks/useEventData';
import { useRole } from '../../hooks/useRole';
import { EventResponseDTO } from '../../types/events/eventModel';
import { apiErrorMessage } from '../../utils/apiError';
import { formatEventDateTime, parseDate } from '../../utils/dateUtils';
import { EVENT_SALE_LABEL, EventPhase, eventPhase, eventPlace, eventSaleKind } from '../../utils/eventStatus';

type TabKey = 'upcoming' | 'past' | 'passive' | 'cancelled' | 'all';
type SortKey = 'date' | 'name' | 'attendance';

const PAGE_SIZE = 20;

const TABS: { key: TabKey; label: string; phases: EventPhase[] | null }[] = [
  { key: 'upcoming', label: 'Yaklaşan', phases: ['upcoming', 'ongoing'] },
  { key: 'past', label: 'Geçmiş', phases: ['ended', 'completed'] },
  { key: 'passive', label: 'Yayında Değil', phases: ['passive'] },
  { key: 'cancelled', label: 'İptal Edilen', phases: ['cancelled'] },
  { key: 'all', label: 'Tümü', phases: null },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'date', label: 'Tarihe göre' },
  { key: 'name', label: 'Ada göre' },
  { key: 'attendance', label: 'Katılıma göre' },
];

const inTab = (event: EventResponseDTO, tab: TabKey) => {
  const phases = TABS.find(t => t.key === tab)!.phases;
  return !phases || phases.includes(eventPhase(event));
};

const lower = (value: string) => value.toLocaleLowerCase('tr-TR');

const searchText = (event: EventResponseDTO) => lower([
  event.name, event.category?.name, eventPlace(event), event.address?.description,
  event.organizerFirstName, event.organizerLastName,
].filter(Boolean).join(' '));

const startMs = (event: EventResponseDTO) => parseDate(event.eventTime)?.getTime() ?? 0;

const dateText = (event: EventResponseDTO) => formatEventDateTime(event.eventTime, event.eventTimeZone, {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const attendanceText = (event: EventResponseDTO) =>
  `${event.currentParticipants ?? 0}${event.maxParticipants > 0 ? ` / ${event.maxParticipants}` : ''}`;

const money = (amount: number, currency?: string | null) =>
  amount.toLocaleString('tr-TR', { style: 'currency', currency: currency || 'TRY', maximumFractionDigits: 0 });

/** Satılan / kapasite, tahsil edilen tutar ve onay bekleyen havale. */
function SalesCell({ event, sales, failed }: { event: EventResponseDTO; sales?: EventSales; failed: boolean }) {
  const kind = eventSaleKind(event);
  if (kind !== 'nartgo') return <Typography variant="body2" color="text.secondary">{EVENT_SALE_LABEL[kind]}</Typography>;
  if (!sales) return <Typography variant="body2" color="text.secondary">{failed ? 'Satış bilgisi alınamadı' : EVENT_SALE_LABEL[kind]}</Typography>;
  const ratio = sales.capacity > 0 ? Math.round((sales.sold / sales.capacity) * 100) : null;
  return (
    <Box>
      <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        <b>{sales.sold.toLocaleString('tr-TR')}</b>{sales.capacity > 0 && ` / ${sales.capacity.toLocaleString('tr-TR')} (%${ratio})`}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p">{money(sales.revenue, sales.currency)}</Typography>
      {sales.awaitingTransfers > 0 && (
        <Link component={RouterLink} to={`/events/${event.id}?section=bank-transfer`} onClick={e => e.stopPropagation()}
          variant="caption" sx={{ color: '#92580A', fontWeight: 600 }}>
          {sales.awaitingTransfers} havale onay bekliyor
        </Link>
      )}
    </Box>
  );
}

export default function Events({ ownerOnly = false }: { ownerOnly?: boolean }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useRole();
  const managed = useMyEvents(!ownerOnly);
  const owned = useOwnedEvents(ownerOnly);
  const { data, isLoading, error, refetch, isFetching } = ownerOnly ? owned : managed;

  // Arama, sekme, sıralama ve sayfa adreste durur: geri dönünce liste bırakıldığı gibi açılır.
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(t => t.key === params.get('tab'))?.key ?? (ownerOnly ? 'all' : 'upcoming');
  const sort = SORTS.find(s => s.key === params.get('sort'))?.key ?? 'date';
  const query = params.get('q') ?? '';
  const requestedPage = Math.max(1, Number(params.get('page')) || 1);

  const update = useCallback((change: Record<string, string | null>) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      if (!('page' in change)) next.delete('page');
      Object.entries(change).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      return next;
    }, { replace: true });
  }, [setParams]);

  const handleSearch = useCallback((value: string) => {
    const next = value.trim();
    if (next !== query) update({ q: next || null });
  }, [query, update]);

  const events = useMemo(() => data ?? [], [data]);

  const matching = useMemo(() => {
    const words = lower(query).split(/\s+/).filter(Boolean);
    return words.length === 0 ? events : events.filter(e => {
      const text = searchText(e);
      return words.every(w => text.includes(w));
    });
  }, [events, query]);

  const counts = useMemo(
    () => Object.fromEntries(TABS.map(t => [t.key, matching.filter(e => inTab(e, t.key)).length])) as Record<TabKey, number>,
    [matching],
  );

  const rows = useMemo(() => {
    const compare: Record<SortKey, (a: EventResponseDTO, b: EventResponseDTO) => number> = {
      // Yaklaşanlarda en yakın, diğerlerinde en yeni üstte.
      date: (a, b) => (tab === 'upcoming' ? startMs(a) - startMs(b) : startMs(b) - startMs(a)),
      name: (a, b) => a.name.localeCompare(b.name, 'tr'),
      attendance: (a, b) => (b.currentParticipants ?? 0) - (a.currentParticipants ?? 0),
    };
    return matching.filter(e => inTab(e, tab)).sort(compare[sort]);
  }, [matching, tab, sort]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const visible = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page]);
  const saleIds = useMemo(() => (ownerOnly ? [] : visible.filter(e => eventSaleKind(e) === 'nartgo').map(e => e.id)), [ownerOnly, visible]);
  const sales = useEventSales(saleIds);
  const goToPage = (next: number) => {
    update({ page: next > 1 ? String(next) : null });
    window.scrollTo({ top: 0 });
  };

  // Etkinlik sayfası "Etkinlikler" bağlantısında bu adrese döner.
  const linkState = { from: `${location.pathname}${location.search}` };
  const pathOf = (event: EventResponseDTO) => `${ownerOnly ? '/my-events' : '/events'}/${event.id}`;

  const columns: DataTableColumn<EventResponseDTO>[] = [
    {
      id: 'name', label: 'Etkinlik', render: event => (
        <Stack direction="row" spacing={1.5} alignItems="center">
          <EventCover src={event.image} width={64} height={44} />
          <Box sx={{ minWidth: 0 }}>
            <Link component={RouterLink} to={pathOf(event)} state={linkState} underline="hover" color="text.primary"
              onClick={e => e.stopPropagation()} sx={{ fontWeight: 600 }}>
              {event.name}
            </Link>
            <Typography variant="body2" color="text.secondary">
              {[event.category?.name, eventPlace(event)].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    { id: 'date', label: 'Tarih', width: 170, render: event => dateText(event) },
    { id: 'attendance', label: 'Katılım', width: 100, align: 'right', render: event => attendanceText(event) },
    { id: 'sale', label: 'Bilet Satışı', width: 200, render: event => <SalesCell event={event} sales={sales.data?.get(event.id)} failed={sales.isError} /> },
    { id: 'status', label: 'Durum', width: 140, render: event => <EventStatusChip event={event} /> },
  ];

  const createButton = ownerOnly ? undefined : (
    <Button data-edit component={RouterLink} to="/event-creation" variant="contained" startIcon={<AddIcon />}>
      Yeni Etkinlik
    </Button>
  );

  const renderEmpty = () => {
    if (query) return <NoSearchResults searchTerm={query} onClear={() => update({ q: null })} />;
    if (events.length === 0) {
      return (
        <EmptyState icon={<EventIcon />} title="Henüz etkinliğiniz yok"
          description="Ana organizatörü olduğunuz etkinlikler burada listelenir." action={createButton} />
      );
    }
    return <EmptyState icon={<EventIcon />} title="Bu bölümde etkinlik yok" description="Diğer sekmelere bakabilirsiniz." />;
  };

  const renderBody = () => {
    if (error && !data) {
      return (
        <ErrorState title="Etkinlikler yüklenemedi" onRetry={() => { void refetch(); }}
          message={apiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')} />
      );
    }
    if (!isLoading && rows.length === 0) return renderEmpty();
    if (isMobile) {
      return (
        <Stack spacing={1.5} sx={{ p: 1.5 }}>
          {isLoading
            ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="rounded" height={104} />)
            : visible.map(event => (
              <Card key={event.id} variant="outlined">
                <CardActionArea component={RouterLink} to={pathOf(event)} state={linkState} sx={{ p: 1.5 }}>
                  <Stack direction="row" spacing={1.5}>
                    <EventCover src={event.image} width={72} height={72} />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{event.name}</Typography>
                      <Typography variant="body2" color="text.secondary">{dateText(event)}</Typography>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        {[eventPlace(event), `${attendanceText(event)} katılım`].filter(Boolean).join(' · ')}
                      </Typography>
                      <EventStatusChip event={event} />
                    </Box>
                  </Stack>
                </CardActionArea>
              </Card>
            ))}
        </Stack>
      );
    }
    return (
      <DataTable
        columns={columns}
        data={visible}
        loading={isLoading}
        minWidth={820}
        getRowHref={pathOf}
        onRowClick={event => navigate(pathOf(event), { state: linkState })}
      />
    );
  };

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader title={ownerOnly ? "Etkinliklerim" : "Tüm Etkinlikler"} mb={3} actions={createButton} />

      {error && data && (
        <Alert severity="warning" sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" onClick={() => { void refetch(); }}>Yenile</Button>}>
          Liste güncellenemedi, son yüklenen hali gösteriliyor.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, value: TabKey) => update({ tab: value === (ownerOnly ? 'all' : 'upcoming') ? null : value })}
          variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Etkinlik durumu"
          sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}>
          {TABS.map(t => (
            <Tab key={t.key} value={t.key} iconPosition="end" label={t.label}
              icon={data ? <Chip size="small" label={counts[t.key]} sx={{ height: 20 }} /> : undefined}
              sx={{ minHeight: 52, textTransform: 'none' }} />
          ))}
        </Tabs>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <SearchInput value={query} onChange={handleSearch} debounceMs={300} loading={isFetching && !isLoading}
            placeholder="Etkinlik, yer ya da düzenleyen ara" sx={{ flex: 1, maxWidth: { sm: 420 } }} />
          <TextField select size="small" label="Sıralama" value={sort} sx={{ minWidth: 170, ml: { sm: 'auto !important' } }}
            onChange={e => update({ sort: e.target.value === 'date' ? null : e.target.value })}>
            {SORTS.map(s => <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>)}
          </TextField>
        </Stack>

        {renderBody()}

        {!isLoading && rows.length > 0 && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center" justifyContent="space-between"
            sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary">
              {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, rows.length)} / {rows.length} etkinlik
            </Typography>
            {pageCount > 1 && (
              <Pagination count={pageCount} page={page} onChange={(_, next) => goToPage(next)} color="primary" size="small"
                getItemAriaLabel={(type, p) => (type === 'next' ? 'Sonraki sayfa' : type === 'previous' ? 'Önceki sayfa' : `Sayfa ${p}`)} />
            )}
          </Stack>
        )}
      </Paper>

      {isAdmin && events.length >= EVENT_LIST_LIMIT && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          En yeni {EVENT_LIST_LIMIT} etkinlik listelenir.
        </Typography>
      )}
    </PageContainer>
  );
}
