import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../components/Page';
import { NumberStrip, type NumberItem } from '../components/Data';
import FamilyDailyCard from '../components/heritage/FamilyDailyCard';
import AttentionList from '../components/shell/AttentionList';
import AudienceHealth from '../components/dashboard/AudienceHealth';
import OnboardingFunnelCard from '../components/dashboard/OnboardingFunnelCard';
import HeritageStatsCard from '../components/dashboard/HeritageStatsCard';
import { nartgoNavSections } from '../config/nav/nartgoNav';
import { useAttention } from '../hooks/useAttention';
import { useMyEvents } from '../hooks/useEventData';
import { useRole } from '../hooks/useRole';
import { api } from '../services/api';
import { adminLoginStatsService } from '../services/auth/adminLoginStatsService';
import { dashboardStatsService } from '../services/dashboardStatsService';
import { executiveService } from '../services/executive/executiveService';
import { useAuthStore } from '../store/authStore';
import { formatEventDateTime, parseDate } from '../utils/dateUtils';
import { eventPhase, eventPlace } from '../utils/eventStatus';

/**
 * Kontrol Paneli: bugün neye bakmalıyım.
 *
 * Önce bekleyen işler, sonra platformun sayıları. Yönetici olmayan kişi kendi
 * alanını görür: bekleyen işleri, yaklaşan etkinlikleri ve açabildiği sayfalar.
 */

// Buradaki sayılardan birinin 401 dönmesi oturumu kapatmamalı.
const REQ: Record<string, unknown> = { skipAuthRedirect: true };

const greeting = (h = new Date().getHours()) =>
  h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : h < 22 ? 'İyi akşamlar' : 'İyi geceler';

const nn = (n?: number | null) => (n == null ? null : n.toLocaleString('tr-TR'));
const unwrap = (body: unknown) =>
  (body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : body) as Record<string, unknown> | null;

export default function Dashboard() {
  const { isAdmin, canAccess } = useRole();
  const user = useAuthStore((s) => s.user);

  return (
    <PageContainer sx={{ p: 0 }}>
      <PageHeader
        mb={3}
        title={`${greeting()}${user?.firstName ? `, ${user.firstName}` : ''}`}
        subtitle={new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })}
        actions={(
          <>
            {canAccess('/businesses/new') && <Button component={RouterLink} to="/businesses/new" variant="outlined">İşletme Ekle</Button>}
            {canAccess('/notifications') && <Button component={RouterLink} to="/notifications" variant="outlined">Bildirim Gönder</Button>}
            {canAccess('/event-creation') && <Button component={RouterLink} to="/event-creation" variant="contained">Yeni Etkinlik</Button>}
          </>
        )}
      />
      {isAdmin && <SystemAlerts />}
      {canAccess('/heritage/families') ? (
        <Box sx={{ display: { lg: 'flex' }, gap: 2.5, alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}><AttentionSection /></Box>
          <FamilyDailyCard sx={{ mb: 3, width: { lg: 460 }, flexShrink: 0 }} />
        </Box>
      ) : <AttentionSection />}
      {isAdmin ? <PlatformNumbers /> : <MyArea />}
    </PageContainer>
  );
}

/** Kapalı servis ve güvenlik uyarısı; sorun yoksa hiç yer kaplamaz. */
function SystemAlerts() {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const health = useQuery({ queryKey: ['dashboard', 'health'], queryFn: () => executiveService.getPlatformHealth(), staleTime: 60_000, retry: 1 });
  const alerts = useQuery({ queryKey: ['dashboard', 'alerts'], queryFn: () => adminLoginStatsService.getActiveAlerts(), staleTime: 60_000, retry: 1 });

  const down = (health.data?.services ?? []).filter((s) => s.status === 'down' || s.status === 'degraded');
  const top = (alerts.data ?? []).find((a) => a.severity === 'HIGH' && !dismissed.includes(a.code));

  return (
    <>
      {down.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {down.length} serviste sorun var: {down.map((s) => s.name).join(', ')}
        </Alert>
      )}
      {top && (
        <Alert severity="warning" sx={{ mb: 2 }} action={(
          <Stack direction="row" spacing={1}>
            <Button size="small" color="inherit" component={RouterLink} to="/security/anomalies">İncele</Button>
            <Button size="small" color="inherit" onClick={() => setDismissed((d) => [...d, top.code])}>Gizle</Button>
          </Stack>
        )}>
          <b>{top.title}:</b> {top.description}
        </Alert>
      )}
    </>
  );
}

const SHORT = 8;

function AttentionSection() {
  const { items, failed, loading, refetch } = useAttention();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHORT);

  return (
    <Paper variant="outlined" component="section" sx={{ mb: 3, overflow: 'hidden' }}>
      <Stack direction="row" alignItems="center" sx={{ px: 2.5, py: 1.75 }}>
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>Dikkat İsteyenler</Typography>
        <Button size="small" onClick={refetch}>Yenile</Button>
      </Stack>
      {loading ? (
        <Box sx={{ px: 2.5, pb: 2 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={44} />)}</Box>
      ) : items.length === 0 && failed.length === 0 ? (
        <Typography color="text.secondary" sx={{ px: 2.5, pb: 2.5 }}>Bekleyen iş yok.</Typography>
      ) : (
        <AttentionList items={shown} />
      )}
      {failed.length > 0 && (
        <Alert severity="warning" sx={{ borderRadius: 0 }} action={<Button size="small" color="inherit" onClick={refetch}>Tekrar Dene</Button>}>
          Şu bölümler okunamadı, bekleyen iş olabilir: {failed.join(', ')}
        </Alert>
      )}
      {items.length > SHORT && (
        <Box sx={{ borderTop: 1, borderColor: 'divider', px: 1.5, py: 0.75 }}>
          <Button size="small" onClick={() => setAll((v) => !v)}>
            {all ? 'Kısalt' : `${items.length - SHORT} Satır Daha`}
          </Button>
        </Box>
      )}
    </Paper>
  );
}

function PlatformNumbers() {
  const opts = { staleTime: 60_000, retry: 1 } as const;
  const users = useQuery({
    queryKey: ['dashboard', 'users'], ...opts,
    queryFn: async () => {
      const d = unwrap((await api.get('/auth/admin/users/stats', REQ)).data);
      return { total: Number(d?.total ?? 0), newThisMonth: Number(d?.newThisMonth ?? 0) };
    },
  });
  const logins = useQuery({ queryKey: ['dashboard', 'logins'], ...opts, queryFn: () => adminLoginStatsService.getLoginCounts() });
  const engagement = useQuery({ queryKey: ['dashboard', 'engagement'], ...opts, queryFn: () => adminLoginStatsService.getEngagementOverview(REQ) });
  const operational = useQuery({ queryKey: ['dashboard', 'operational'], ...opts, queryFn: () => executiveService.getOperational() });
  const revenue = useQuery({ queryKey: ['dashboard', 'revenue'], ...opts, queryFn: () => executiveService.getRevenue('30d') });
  const businesses = useQuery({
    queryKey: ['dashboard', 'businesses'], ...opts,
    queryFn: async () => Number(unwrap((await api.get('/businesses', { params: { page: 0, size: 1 }, ...REQ })).data)?.totalElements ?? 0),
  });
  // Bu iki uç sunucuda kapalıysa kart hiç çizilmez.
  const funnel = useQuery({ queryKey: ['dashboard', 'funnel'], ...opts, queryFn: () => dashboardStatsService.onboardingFunnel(30) });
  const heritage = useQuery({ queryKey: ['dashboard', 'heritage'], ...opts, queryFn: () => dashboardStatsService.heritageStats() });

  /** Yüklenirken `undefined`, alınamazsa `null`. */
  const v = <T,>(q: { data?: T; isPending: boolean }, pick: (d: NonNullable<T>) => string | null) => (q.isPending ? undefined : q.data == null ? null : pick(q.data));

  const items: NumberItem[] = [
    { label: 'Kullanıcı', value: v(users, (d) => nn(d.total)), hint: users.data ? `Bu ay ${nn(users.data.newThisMonth)} yeni` : undefined, to: '/users' },
    { label: 'Bugün Giriş Yapan', value: v(logins, (d) => nn(d.today)), hint: logins.data ? `Dün ${nn(logins.data.yesterday)}` : undefined, to: '/engagement/login-frequency' },
    { label: 'Bu Hafta Giriş Yapan', value: v(logins, (d) => nn(d.thisWeek)), hint: 'Pazartesiden bugüne', to: '/engagement/login-frequency' },
    { label: '72 Saat İçindeki Etkinlik', value: v(operational, (d) => nn(d.upcomingEvents72h)), to: '/events' },
    { label: 'Gelir', value: v(revenue, (d) => (d.gmvMonth?.value == null ? null : `${nn(Math.round(d.gmvMonth.value))} ₺`)), hint: 'Son 30 gün', to: '/finance/overview' },
    { label: 'İşletme', value: v(businesses, (d) => nn(d)), to: '/businesses' },
  ];

  return (
    <>
      <NumberStrip items={items} sx={{ mb: 3 }} />
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fit, minmax(320px, 1fr))' }, alignItems: 'start' }}>
        <AudienceHealth engagement={engagement.data ?? null} totalUsers={users.data?.total ?? null} />
        {funnel.data && <OnboardingFunnelCard data={funnel.data} />}
        {heritage.data && <HeritageStatsCard data={heritage.data} />}
      </Box>
    </>
  );
}

/** Yönetici olmayan kişinin ana sayfası. */
function MyArea() {
  const { canAccess, isOrganizer } = useRole();
  const sections = useMemo(() => nartgoNavSections
    .filter((s) => s.title !== 'Kontrol Paneli')
    .map((s) => ({ ...s, items: s.items.filter((i) => canAccess(i.path)) }))
    .filter((s) => s.items.length > 0), [canAccess]);

  return (
    <>
      {isOrganizer && <UpcomingEvents />}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {sections.map((s) => (
          <Paper key={s.title} variant="outlined" component="section" sx={{ p: 2.5 }}>
            <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{s.title}</Typography>
            <Stack spacing={0.75} alignItems="flex-start">
              {s.items.map((i) => (
                <Box key={i.path} component={RouterLink} to={i.path}
                  sx={{ color: 'primary.main', fontSize: 14, fontWeight: 600, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                  {i.text}
                </Box>
              ))}
            </Stack>
          </Paper>
        ))}
      </Box>
    </>
  );
}

function UpcomingEvents() {
  const { data, isPending, isError, refetch } = useMyEvents();
  const upcoming = useMemo(() => (data ?? [])
    .filter((e) => ['upcoming', 'ongoing'].includes(eventPhase(e)))
    .sort((a, b) => (parseDate(a.eventTime)?.getTime() ?? 0) - (parseDate(b.eventTime)?.getTime() ?? 0))
    .slice(0, 5), [data]);

  return (
    <Paper variant="outlined" component="section" sx={{ mb: 3, overflow: 'hidden' }}>
      <Typography variant="h6" component="h2" sx={{ px: 2.5, py: 1.75 }}>Yaklaşan Etkinlikleriniz</Typography>
      {isPending ? <Box sx={{ px: 2.5, pb: 2 }}><Skeleton height={44} /><Skeleton height={44} /></Box>
        : isError ? (
          <Alert severity="warning" action={<Button size="small" color="inherit" onClick={() => void refetch()}>Tekrar Dene</Button>}>Etkinlikler alınamadı.</Alert>
        ) : upcoming.length === 0 ? (
          <Typography color="text.secondary" sx={{ px: 2.5, pb: 2.5 }}>Yaklaşan etkinliğiniz yok.</Typography>
        ) : upcoming.map((e) => (
          <Box key={e.id} component={RouterLink} to={`/events/${e.id}`} sx={{
            display: 'block', px: 2.5, py: 1.25, borderTop: 1, borderColor: 'divider', color: 'text.primary', textDecoration: 'none', '&:hover': { bgcolor: 'action.hover' },
          }}>
            <Typography variant="body2" fontWeight={600}>{e.name}</Typography>
            <Typography variant="caption" color="text.secondary">
              {[formatEventDateTime(e.eventTime, e.eventTimeZone, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), eventPlace(e)].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        ))}
    </Paper>
  );
}
