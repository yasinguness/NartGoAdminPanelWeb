import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Chip, LinearProgress, Paper, Skeleton, Stack, Typography, alpha,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/CloudUpload';
import QueueMusicIcon from '@mui/icons-material/QueueMusic';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import RuleIcon from '@mui/icons-material/Rule';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import PolicyIcon from '@mui/icons-material/Policy';
import HeadphonesIcon from '@mui/icons-material/Headphones';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { PageContainer, PageHeader } from '../../components/Page';
import { StatCard } from '../../components/Data';
import { ACCESS_MODE_LABEL, musicService, type MusicCapability } from '../../services/musicService';

/**
 * NartMusic › Genel Bakış: operasyonel özet, öncelikli iş kuyruğu, akış rehberi ve son 30 gün dinleme özeti.
 */

const capabilityLabel: Record<MusicCapability, string> = {
  edit: 'şarkı, söz ve zamanlama düzenleme',
  rights: 'hak kaydı ve yayın kararı',
  manage: 'kapalı deneme ve erişim',
};

const sum = (m?: Record<string, number>) => Object.values(m ?? {}).reduce((a, b) => a + b, 0);

interface Todo { count: number; text: string; action: string; to: string; tone?: 'error' | 'warning' }

const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Şarkıyı Ekleyin',
    desc: 'Latin ya da Kiril başlık ve halk yeter. Sözü olmayan şarkı için Müzik Yükle ile ses dosyasını doğrudan yükleyin.',
    to: '/music/works?yeni=1',
  },
  {
    step: '2',
    title: 'Sözleri Yapıştırın',
    desc: 'Latin, Kiril ya da ikisi. Okunuş ve çeviri isteğe bağlı; LRC/TTML/CSV de aktarılabilir.',
    to: '/music/works',
  },
  {
    step: '3',
    title: 'Sesi Yükleyin',
    desc: 'Şarkının Kayıt & Ses sekmesinden. Sesi olmayan şarkının yalnız sözü de yayınlanabilir.',
    to: '/music/works',
  },
  {
    step: '4',
    title: 'Önizleyip Yayına Alın',
    desc: 'Telefon Önizlemesi ile uygulamadaki görünümü deneyin, sonra Yayın sekmesinden yayına alın. Zamanlama, kaynak ve izin isteğe bağlı.',
    to: '/music/works',
  },
];

export default function NartMusicOverview() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ['music', 'overview'], queryFn: musicService.overview });
  const caps = data?.capabilities ?? [];
  const canEdit = caps.includes('edit');

  const { data: attention, isLoading: attLoading } = useQuery({
    queryKey: ['music', 'rights-attention'],
    queryFn: () => musicService.rightsAttention(),
    enabled: !!data,
  });
  const { data: pending = [], isLoading: pendLoading } = useQuery({
    queryKey: ['music', 'pending-layers', undefined, undefined],
    queryFn: () => musicService.pendingLayers({}),
    enabled: !!data,
  });
  const { data: access } = useQuery({
    queryKey: ['music', 'access'],
    queryFn: musicService.access,
    enabled: !!data,
  });
  const { data: plays = [], isLoading: playsLoading } = useQuery({
    queryKey: ['music', 'plays', 30],
    queryFn: () => musicService.plays(30),
    enabled: !!data,
  });

  const pendingLines = pending.reduce((a, p) => a + p.pending, 0);
  const pendingWorks = new Set(pending.map((p) => p.workId)).size;

  const todos = ([
    {
      count: attention?.publishedWithoutRights.length ?? 0,
      tone: 'error',
      to: '/music/rights',
      action: 'Hak Kontrolü',
      text: 'kayıt yayında ama geçerli izni yok. Dinleyici bu kayıtları açamıyor.',
    },
    {
      count: attention?.openDisputes.length ?? 0,
      tone: 'error',
      to: '/music/rights',
      action: 'Karar Ver',
      text: 'açık itiraz karar bekliyor.',
    },
    {
      count: attention?.expiringSoon.length ?? 0,
      tone: 'warning',
      to: '/music/rights',
      action: 'Hak Kontrolü',
      text: 'kaydın izni 30 gün içinde doluyor.',
    },
    {
      count: attention?.missingRights.length ?? 0,
      to: '/music/rights',
      action: 'Hak Kontrolü',
      text: 'kaydın sesi hazır, hak kaydı girilmedi.',
    },
    {
      count: pendingLines,
      to: '/music/approvals',
      action: 'Onaylara Git',
      text: `söz satırı onay bekliyor (${pendingWorks} şarkıda).`,
    },
    {
      count: data?.works?.draft ?? 0,
      to: '/music/works?durum=draft',
      action: 'Taslaklar',
      text: 'şarkı taslakta bekliyor.',
    },
  ] as Todo[]).filter((t) => t.count > 0);

  const listLoading = isLoading || attLoading || pendLoading;
  const topPlays = [...plays].sort((a, b) => b.plays - a.plays).slice(0, 5);
  const totalPlays = plays.reduce((a, p) => a + p.plays, 0);

  return (
    <PageContainer>
      <PageHeader
        title="NartMusic Stüdyo & Yönetim"
        subtitle="Şarkılar, çok katmanlı sözler, karaoke zamanlama, koleksiyonlar ve hak kontrolü."
        actions={(
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {canEdit ? (
              <>
                <Button variant="contained" startIcon={<UploadIcon />} onClick={() => navigate('/music/works?yukle=1')}>
                  Müzik Yükle
                </Button>
                <Button variant="outlined" startIcon={<AddIcon />} onClick={() => navigate('/music/works?yeni=1')}>
                  Sözlü Şarkı Ekle
                </Button>
              </>
            ) : null}
            <Button variant="outlined" startIcon={<QueueMusicIcon />} onClick={() => navigate('/music/works')}>
              Şarkılar
            </Button>
            <Button variant="outlined" startIcon={<RecordVoiceOverIcon />} onClick={() => navigate('/music/persons')}>
              Sanatçılar
            </Button>
          </Stack>
        )}
      />

      {error ? (
        <Alert severity="error" sx={{ mb: 3 }}>NartMusic servisine ulaşılamadı. Servis henüz açılmamış olabilir.</Alert>
      ) : null}

      {/* Hızlı Geçiş Kartları */}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 3 }}>
        <Chip
          icon={<RuleIcon />}
          label={`Onay Bekleyenler${pendingLines ? ` (${pendingLines})` : ''}`}
          color={pendingLines ? 'warning' : 'default'}
          variant="outlined"
          clickable
          onClick={() => navigate('/music/approvals')}
        />
        <Chip
          icon={<PolicyIcon />}
          label="Hak Kontrolü"
          color={(data?.openDisputes || data?.expiringRights) ? 'error' : 'default'}
          variant="outlined"
          clickable
          onClick={() => navigate('/music/rights')}
        />
        <Chip
          icon={<AccountTreeIcon />}
          label="Koleksiyonlar (Keşfet)"
          variant="outlined"
          clickable
          onClick={() => navigate('/music/collections')}
        />
        <Chip
          icon={<HeadphonesIcon />}
          label={access ? `Erişim: ${ACCESS_MODE_LABEL[access.mode]}` : 'Erişim & Analitik'}
          color={access?.mode === 'open' ? 'success' : 'default'}
          variant="outlined"
          clickable
          onClick={() => navigate('/music/access')}
        />
      </Stack>

      {/* KPI Kartları */}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard
          title="Şarkı"
          value={sum(data?.works)}
          subtitle={`${data?.works?.published ?? 0} yayında · ${data?.works?.draft ?? 0} taslak`}
          loading={isLoading}
          onClick={() => navigate('/music/works')}
        />
        <StatCard
          title="Kayıt"
          value={sum(data?.recordings)}
          subtitle={`${data?.recordings?.published ?? 0} yayında`}
          loading={isLoading}
          onClick={() => navigate('/music/works')}
        />
        <StatCard
          title="Açık İtiraz"
          value={data?.openDisputes ?? 0}
          color={data?.openDisputes ? 'error' : 'primary'}
          loading={isLoading}
          onClick={() => navigate('/music/rights')}
        />
        <StatCard
          title="Süresi Dolan İzin"
          value={data?.expiringRights ?? 0}
          subtitle="30 gün içinde"
          color={data?.expiringRights ? 'warning' : 'primary'}
          loading={isLoading}
          onClick={() => navigate('/music/rights')}
        />
      </Box>

      {/* Ana 2 Sütunlu Çalışma Alanı */}
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 3fr) minmax(300px, 2fr)' }, alignItems: 'start' }}>
        <Stack spacing={3}>
          {/* Öncelikli İş Kuyruğu */}
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 3, py: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>Dikkat İsteyenler</Typography>
                <Typography variant="caption" color="text.secondary">Yayını engelleyen veya onay bekleyen işler</Typography>
              </Box>
              {todos.length > 0 ? <Chip size="small" label={`${todos.length} başlık`} /> : null}
            </Stack>
            {listLoading ? (
              <Box sx={{ p: 3 }}><Skeleton height={32} /><Skeleton height={32} /><Skeleton height={32} /></Box>
            ) : todos.length === 0 ? (
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ p: 3, color: 'success.main' }}>
                <CheckCircleOutlineIcon />
                <Typography color="text.secondary">Acil müdahale bekleyen iş yok. Tüm akışlar yolunda.</Typography>
              </Stack>
            ) : (
              todos.map((t, idx) => (
                <Stack
                  key={t.text}
                  direction={{ xs: 'column', sm: 'row' }}
                  alignItems={{ sm: 'center' }}
                  spacing={2}
                  sx={{
                    px: 3,
                    py: 1.75,
                    borderTop: idx ? 1 : 0,
                    borderColor: 'divider',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box sx={{
                    minWidth: 42,
                    height: 32,
                    px: 1,
                    borderRadius: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    bgcolor: (theme) => alpha(
                      t.tone === 'error' ? theme.palette.error.main : t.tone === 'warning' ? theme.palette.warning.main : theme.palette.primary.main,
                      0.12,
                    ),
                    color: t.tone ? `${t.tone}.main` : 'primary.main',
                  }}>
                    {t.count}
                  </Box>
                  <Typography variant="body2" sx={{ flex: 1 }}>{t.text}</Typography>
                  <Button size="small" variant="outlined" endIcon={<ArrowForwardIcon />} component={RouterLink} to={t.to} sx={{ flexShrink: 0 }}>
                    {t.action}
                  </Button>
                </Stack>
              ))
            )}
          </Paper>

          {/* Son 30 Gün Dinleme Özeti */}
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 3, py: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>Son 30 Gün Dinleme Özeti</Typography>
                <Typography variant="caption" color="text.secondary">
                  Toplam {totalPlays.toLocaleString('tr-TR')} dinleme · En çok dinlenen şarkılar
                </Typography>
              </Box>
              <Button size="small" component={RouterLink} to="/music/access?sekme=istatistik">Tüm İstatistikler</Button>
            </Stack>
            {playsLoading ? (
              <Box sx={{ p: 3 }}><Skeleton height={28} /><Skeleton height={28} /></Box>
            ) : topPlays.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 3 }}>Son 30 günde dinleme kaydı yok.</Typography>
            ) : (
              <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
                {topPlays.map((p, i) => {
                  const pct = totalPlays ? Math.round((p.plays / totalPlays) * 100) : 0;
                  const completeRate = p.plays ? Math.round((p.completes / p.plays) * 100) : 0;
                  return (
                    <Box
                      key={p.workId}
                      onClick={() => navigate(`/music/works/${p.workId}`)}
                      sx={{ px: 3, py: 1.5, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.5 }}>
                        <Typography variant="body2" fontWeight={600}>
                          {i + 1}. {p.title}
                        </Typography>
                        <Typography variant="body2" fontWeight={600}>
                          {p.plays} dinleme <Typography component="span" variant="caption" color="text.secondary">(%{completeRate} tamamlama)</Typography>
                        </Typography>
                      </Stack>
                      <LinearProgress variant="determinate" value={pct} sx={{ height: 5, borderRadius: 2 }} />
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Paper>
        </Stack>

        {/* Sağ Sütun: Neyi Nereden Yaparım Rehberi */}
        <Stack spacing={3}>
          <Paper variant="outlined" sx={{ p: 3 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>Yayın Akışı Rehberi</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Bir şarkıyı dinleyiciye açmak için izlenen 5 adım. Her adım doğrudan ilgili ekrana gider.
            </Typography>
            <Stack spacing={1.75}>
              {WORKFLOW_STEPS.map((s) => (
                <Stack
                  key={s.step}
                  direction="row"
                  spacing={1.5}
                  alignItems="flex-start"
                  onClick={() => navigate(s.to)}
                  sx={{
                    p: 1.25,
                    borderRadius: 1.5,
                    border: 1,
                    borderColor: 'divider',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: 'action.hover', borderColor: 'primary.light' },
                  }}
                >
                  <Box sx={{
                    width: 26, height: 26, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0, mt: 0.2,
                  }}>
                    {s.step}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={600}>{s.title}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.45 }}>
                      {s.desc}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Paper>

          {caps.length ? (
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="body2" fontWeight={600} gutterBottom>Oturum Yetkileriniz</Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {caps.map((c) => (
                  <Chip key={c} size="small" variant="outlined" label={capabilityLabel[c] ?? c} />
                ))}
              </Stack>
            </Paper>
          ) : null}
        </Stack>
      </Box>
    </PageContainer>
  );
}
