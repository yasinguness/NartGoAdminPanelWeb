import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { StatCard } from '../../components/Data';
import { musicService, type MusicCapability } from '../../services/musicService';

/**
 * NartMusic › Genel Bakış: sayılar ve "şimdi ne yapmalıyım" listesi. Liste yalnız bekleyen iş varsa satır gösterir;
 * her satır işin yapıldığı sayfaya götürür. Plan: docs/plan/nartmusic-admin-tasarim.md
 */

const capabilityLabel: Record<MusicCapability, string> = {
  edit: 'şarkı, söz ve zamanlama düzenleme',
  rights: 'hak kaydı ve yayın kararı',
  manage: 'kapalı deneme ve erişim',
};

const sum = (m?: Record<string, number>) => Object.values(m ?? {}).reduce((a, b) => a + b, 0);

interface Todo { count: number; text: string; action: string; to: string; tone?: 'error' | 'warning' }

export default function NartMusicOverview() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ['music', 'overview'], queryFn: musicService.overview });
  const caps = data?.capabilities ?? [];
  const { data: attention, isLoading: attLoading } = useQuery({
    queryKey: ['music', 'rights-attention'], queryFn: () => musicService.rightsAttention(), enabled: !!data,
  });
  const { data: pending = [], isLoading: pendLoading } = useQuery({
    queryKey: ['music', 'pending-layers', undefined, undefined], queryFn: () => musicService.pendingLayers({}), enabled: !!data,
  });

  const pendingLines = pending.reduce((a, p) => a + p.pending, 0);
  const pendingWorks = new Set(pending.map((p) => p.workId)).size;
  const todos = ([
    { count: attention?.publishedWithoutRights.length ?? 0, tone: 'error', to: '/music/rights', action: 'Hak Kontrolü',
      text: 'kayıt yayında ama geçerli izni yok. Dinleyici bu kayıtları açamıyor.' },
    { count: attention?.openDisputes.length ?? 0, tone: 'error', to: '/music/rights', action: 'Karar Ver', text: 'açık itiraz karar bekliyor.' },
    { count: attention?.expiringSoon.length ?? 0, tone: 'warning', to: '/music/rights', action: 'Hak Kontrolü',
      text: 'kaydın izni 30 gün içinde doluyor.' },
    { count: attention?.missingRights.length ?? 0, to: '/music/rights', action: 'Hak Kontrolü', text: 'kaydın sesi hazır, hak kaydı girilmedi.' },
    { count: pendingLines, to: '/music/approvals', action: 'Onaylara Git',
      text: `söz satırı onay bekliyor (${pendingWorks} şarkıda).` },
    { count: data?.works?.draft ?? 0, to: '/music/works?durum=draft', action: 'Taslaklar', text: 'şarkı taslakta.' },
  ] as Todo[]).filter((t) => t.count > 0);
  const listLoading = isLoading || attLoading || pendLoading;

  return (
    <PageContainer>
      <PageHeader title="NartMusic" subtitle="Şarkılar, sözler, kayıtlar ve hak durumu. Hakkı ve kaynağı girilmeyen kayıt yayına alınamaz." />

      {error ? (
        <Alert severity="error" sx={{ mb: 3 }}>NartMusic servisine ulaşılamadı. Servis henüz açılmamış olabilir.</Alert>
      ) : null}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard title="Şarkı" value={sum(data?.works)} subtitle={`${data?.works?.published ?? 0} yayında`} loading={isLoading}
          onClick={() => navigate('/music/works')} />
        <StatCard title="Kayıt" value={sum(data?.recordings)} subtitle={`${data?.recordings?.published ?? 0} yayında`} loading={isLoading}
          onClick={() => navigate('/music/works')} />
        <StatCard title="Açık İtiraz" value={data?.openDisputes ?? 0} color={data?.openDisputes ? 'error' : 'primary'} loading={isLoading}
          onClick={() => navigate('/music/rights')} />
        <StatCard title="Süresi Dolan İzin" value={data?.expiringRights ?? 0} subtitle="30 gün içinde"
          color={data?.expiringRights ? 'warning' : 'primary'} loading={isLoading} onClick={() => navigate('/music/rights')} />
      </Box>

      <Paper variant="outlined" sx={{ mb: 3 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ px: 3, pt: 2.5, pb: 1.5 }}>Dikkat İsteyenler</Typography>
        {listLoading ? (
          <Box sx={{ px: 3, pb: 2.5 }}><Skeleton height={28} /><Skeleton height={28} /></Box>
        ) : todos.length === 0 ? (
          <Typography color="text.secondary" sx={{ px: 3, pb: 2.5 }}>Bekleyen iş yok.</Typography>
        ) : (
          todos.map((t) => (
            <Stack key={t.text} direction="row" alignItems="center" spacing={2}
              sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
              <Typography fontWeight={700} sx={{ minWidth: 32, color: t.tone ? `${t.tone}.main` : 'text.primary' }}>{t.count}</Typography>
              <Typography sx={{ flex: 1 }}>{t.text}</Typography>
              <Button size="small" component={RouterLink} to={t.to}>{t.action}</Button>
            </Stack>
          ))
        )}
      </Paper>

      {caps.length ? (
        <Typography variant="body2" color="text.secondary">
          Yetkileriniz: {caps.map((c) => capabilityLabel[c] ?? c).join(', ')}.
        </Typography>
      ) : null}
    </PageContainer>
  );
}
