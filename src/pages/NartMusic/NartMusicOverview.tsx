import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
import { StatCard } from '../../components/Data';
import { musicService, type MusicCapability } from '../../services/musicService';

/**
 * NartMusic › Genel Bakış (teslimat 1). Sonraki teslimatların ekranları (şarkılar, zamanlama editörü,
 * kaynak defteri, hak kontrolü, koleksiyonlar) bu gruba eklenir. Plan: docs/plan/nartmusic-uygulama-plani.md
 */

const capabilityLabel: Record<MusicCapability, string> = {
  edit: 'Şarkı, Söz ve Zamanlama Düzenleme',
  rights: 'Hak Kaydı ve Yayın Kararı',
  manage: 'Kapalı Deneme ve Erişim',
};

const sum = (m?: Record<string, number>) => Object.values(m ?? {}).reduce((a, b) => a + b, 0);

export default function NartMusicOverview() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['music', 'overview'],
    queryFn: musicService.overview,
  });

  return (
    <PageContainer>
      <PageHeader
        title="NartMusic"
        subtitle="Şarkılar, sözler, kayıtlar ve hak durumu. Hakkı ve kaynağı girilmeyen kayıt yayına alınamaz."
      />

      {error ? (
        <Alert severity="error" sx={{ mb: 3 }}>
          NartMusic servisine ulaşılamadı. Servis henüz açılmamış olabilir.
        </Alert>
      ) : null}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard title="Şarkı" value={sum(data?.works)} subtitle={`${data?.works?.published ?? 0} yayında`} loading={isLoading} />
        <StatCard title="Kayıt" value={sum(data?.recordings)} subtitle={`${data?.recordings?.published ?? 0} yayında`} loading={isLoading} />
        <StatCard
          title="Açık İtiraz"
          value={data?.openDisputes ?? 0}
          color={data?.openDisputes ? 'error' : 'primary'}
          loading={isLoading}
        />
        <StatCard
          title="Süresi Dolan İzin"
          value={data?.expiringRights ?? 0}
          subtitle="30 gün içinde"
          color={data?.expiringRights ? 'warning' : 'primary'}
          loading={isLoading}
        />
      </Box>

      <PageSection title="Yetkileriniz">
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          {(data?.capabilities ?? []).map((c) => (
            <Chip key={c} label={capabilityLabel[c] ?? c} color="primary" variant="outlined" />
          ))}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Müzik editörü şarkı, söz, çeviri ve zamanlamayı düzenler. Hak sorumlusu hak kaydını girer ve yayına alır.
          Roller Keycloak'ta verilir: music_editor, rights_officer, music_admin.
        </Typography>
      </PageSection>
    </PageContainer>
  );
}
