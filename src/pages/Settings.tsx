import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import { PageContainer, PageHeader, PageSection } from '../components/Page';
import { ErrorState, LoadingState } from '../components/Feedback';
import { useRole } from '../hooks/useRole';
import { useAuthStore } from '../store/authStore';
import { executiveService } from '../services/executive/executiveService';
import { roleLabel } from '../utils/adminLabels';
import { serviceIssueText } from '../services/executive/serviceIssue';
import type { ServiceHealth } from '../services/executive/executiveTypes';

/**
 * Ayarlar.
 *
 * Yalnız gerçekten çalışan ayarlara götürür ve servislerin gerçek durumunu gösterir.
 * Burada kaydedilmeyen bir anahtar ya da sabit yazılmış bir durum bulunmaz.
 */

const LINKS = [
  { to: '/feature-flags', title: 'Özellik Açma / Kapama', text: 'Uygulamadaki bölümleri açar ya da kapatır.' },
  { to: '/security/rbac', title: 'Roller ve Yetkiler', text: 'Kimin hangi sayfaya girebildiğini belirler.' },
  { to: '/email-templates', title: 'E-posta Şablonları', text: 'Kullanıcılara giden e-postaların metinleri.' },
  { to: '/gamification', title: 'Puan ve Rozetler', text: 'Hangi hareketin kaç puan kazandırdığı.' },
  { to: '/ops/jobs', title: 'Zamanlanmış Görevler', text: 'Kendiliğinden çalışan işlerin son durumu.' },
  { to: '/audit-log', title: 'Panel İşlem Geçmişi', text: 'Panelde kimin neyi değiştirdiği.' },
];

const STATUS: Record<ServiceHealth['status'], { label: string; color: 'success' | 'warning' | 'error' | 'default' }> = {
  up: { label: 'Çalışıyor', color: 'success' },
  degraded: { label: 'Yavaş', color: 'warning' },
  down: { label: 'Sorunlu', color: 'error' },
  unknown: { label: 'Bilinmiyor', color: 'default' },
};

export default function Settings() {
  const { isAdmin, roles, userName } = useRole();
  const user = useAuthStore((s) => s.user);

  return (
    <PageContainer>
      <PageHeader title="Ayarlar" />

      <PageSection title="Hesabınız">
        <Typography fontWeight={600}>{userName || 'Adsız'}</Typography>
        {user?.email && <Typography variant="body2" color="text.secondary">{user.email}</Typography>}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {isAdmin ? 'Yönetici: bütün sayfaları açabilirsiniz.' : `Rolünüz: ${roles.map(roleLabel).filter((l, i) => l !== roles[i]).join(', ') || 'Panel Yetkilisi'}`}
        </Typography>
      </PageSection>

      {isAdmin && (
        <>
          <PageSection title="Uygulama Ayarları">
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } }}>
              {LINKS.map((l) => (
                <Card key={l.to} variant="outlined">
                  <CardActionArea component={RouterLink} to={l.to} sx={{ p: 2, height: '100%' }}>
                    <Typography fontWeight={600}>{l.title}</Typography>
                    <Typography variant="body2" color="text.secondary">{l.text}</Typography>
                  </CardActionArea>
                </Card>
              ))}
            </Box>
            <Alert severity="info" sx={{ mt: 2 }}>
              Bakım modu bu panelden açılmaz. Firebase konsolunda Remote Config bölümündeki
              &quot;maintenance_&quot; ile başlayan değerlerden yönetilir.
            </Alert>
          </PageSection>
          <ServiceStatus />
        </>
      )}
    </PageContainer>
  );
}

function ServiceStatus() {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['settings', 'service-health'],
    queryFn: () => executiveService.getPlatformHealth(),
    staleTime: 30_000,
  });
  const services = data?.services ?? [];

  return (
    <PageSection title="Servis Durumu"
      headerActions={<Button size="small" disabled={isFetching} onClick={() => { void refetch(); }}>Yenile</Button>}>
      {isLoading ? <LoadingState message="Servisler yoklanıyor" />
        : services.length === 0
          ? <ErrorState compact title="Servis durumu alınamadı" message="Durum bilgisi şu an gelmiyor. Servisler çalışıyor olabilir." onRetry={() => { void refetch(); }} />
          : (
            <Box>
              {services.map((s) => (
                <Stack key={s.name} direction="row" alignItems="center" spacing={2}
                  sx={{ py: 1.25, '&:not(:last-child)': { borderBottom: 1, borderColor: 'divider' } }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2">{s.name}</Typography>
                    {s.issue && <Typography variant="body2" color="text.secondary">{serviceIssueText(s)}</Typography>}
                  </Box>
                  {s.latencyMs != null && (
                    <Typography variant="body2" color="text.secondary">{s.latencyMs} ms</Typography>
                  )}
                  <Chip size="small" color={STATUS[s.status].color} label={STATUS[s.status].label} />
                </Stack>
              ))}
            </Box>
          )}
    </PageSection>
  );
}
