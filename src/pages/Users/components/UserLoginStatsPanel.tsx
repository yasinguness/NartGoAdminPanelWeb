import { orUnknown } from '../../../utils/adminLabels';
import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Grid,
  LinearProgress,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Stack,
  TextField,
  Typography,
  alpha,
} from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format, subDays } from 'date-fns';
import { useSnackbar } from 'notistack';
import { PageSection } from '../../../components/Page';
import { StatCard } from '../../../components/Data';
import { adminLoginStatsService } from '../../../services/auth/adminLoginStatsService';
import { UserLoginStatsDto } from '../../../types/security/loginStats';

interface UserLoginStatsPanelProps {
  userId: string;
}

const getDefaultRange = () => {
  const today = new Date();
  return {
    startDate: format(subDays(today, 29), 'yyyy-MM-dd'),
    endDate: format(today, 'yyyy-MM-dd'),
  };
};

export default function UserLoginStatsPanel({ userId }: UserLoginStatsPanelProps) {
  const defaultRange = getDefaultRange();
  const [startDate, setStartDate] = useState<string>(defaultRange.startDate);
  const [endDate, setEndDate] = useState<string>(defaultRange.endDate);
  const [sourceLimit, setSourceLimit] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<UserLoginStatsDto | null>(null);
  const { enqueueSnackbar } = useSnackbar();

  const fetchUserStats = async (options?: { sourceLimit?: number }) => {
    if (!startDate || !endDate) {
      enqueueSnackbar('Başlangıç ve bitiş tarihini seçin.', { variant: 'warning' });
      return;
    }

    if (startDate > endDate) {
      enqueueSnackbar('Başlangıç, bitişten sonra olamaz.', { variant: 'warning' });
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await adminLoginStatsService.getUserLoginStats(userId, {
        startDate,
        endDate,
        sourceLimit: options?.sourceLimit ?? sourceLimit,
      });

      // Dizi alanlarını girişte garanti altına al.
      //
      // Render tarafı `stats.X.length === 0 ? ... : stats.X.map(...)` deseniyle
      // yazılmış. Sunucu alanı göndermezse `.length` undefined oluyor,
      // `undefined === 0` kontrolü geçiyor ve `.map` üzerinde sayfa komple
      // çöküyordu. Dört alanı tek yerde normalize etmek, dört ayrı render
      // korumasından daha güvenli: yeni bir dizi alanı eklenince de burası
      // tek elden kapsar.
      const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
      // Sayılar da garanti altına alınıyor: `successRate.toFixed(...)` alan
      // eksik gelince sayfayı düşürüyordu.
      const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      setStats(response ? {
        ...response,
        totalAttempts: num(response.totalAttempts),
        successfulLogins: num(response.successfulLogins),
        failedLogins: num(response.failedLogins),
        successRate: num(response.successRate),
        dailyTrend: arr(response.dailyTrend),
        ipBreakdown: arr(response.ipBreakdown),
        deviceBreakdown: arr(response.deviceBreakdown),
        failureReasons: arr<{ reason: string; count: number; ratio: number }>(response.failureReasons)
          .map((r) => ({ ...r, count: num(r.count), ratio: num(r.ratio) })),
      } : null);
    } catch (fetchError: any) {
      const message = fetchError.response?.data?.message || fetchError.message || 'Giriş bilgileri alınamadı.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchUserStats();
  }, [userId]);

  return (
    <PageSection
      title="Giriş Bilgileri"
      subtitle="Bu üyenin girişleri, cihazları ve başarısız denemeleri"
      headerActions={
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ xs: 'stretch', md: 'center' }}>
          <TextField
            label="Başlangıç"
            type="date"
            size="small"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            label="Bitiş"
            type="date"
            size="small"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel id="source-limit-label">Kaynak Sayısı</InputLabel>
            <Select
              labelId="source-limit-label"
              value={sourceLimit}
              label="Kaynak Sayısı"
              onChange={(event) => {
                const value = Number(event.target.value);
                setSourceLimit(value);
                void fetchUserStats({ sourceLimit: value });
              }}
            >
              {[5, 10, 15, 20].map((limit) => (
                <MenuItem key={limit} value={limit}>{limit}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button variant="outlined" onClick={() => fetchUserStats()} disabled={loading}>
            Uygula
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => fetchUserStats()}
            disabled={loading}
          >
            Yenile
          </Button>
        </Stack>
      }
    >
      {loading ? (
        <LinearProgress />
      ) : error ? (
        <Typography color="error" variant="body2">{error}</Typography>
      ) : !stats ? (
        <Typography color="text.secondary" variant="body2">Giriş kaydı yok.</Typography>
      ) : (
        <Stack spacing={3}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={3}>
              <StatCard title="Toplam Deneme" value={stats.totalAttempts} subtitle="Seçilen dönem" />
            </Grid>
            <Grid item xs={12} md={3}>
              <StatCard title="Başarılı" value={stats.successfulLogins} color="success" subtitle={`%${stats.successRate.toFixed(0)}`} />
            </Grid>
            <Grid item xs={12} md={3}>
              <StatCard title="Başarısız" value={stats.failedLogins} color="error" />
            </Grid>
            <Grid item xs={12} md={3}>
              <StatCard title="Son Giriş IP Adresi" value={orUnknown(stats.lastLoginIp)} color="info" />
            </Grid>
          </Grid>

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Günlere Göre</Typography>
            {stats.dailyTrend.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Bu dönemde giriş yok.</Typography>
            ) : (
              <Box sx={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <LineChart data={stats.dailyTrend} margin={{ top: 8, right: 20, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eceff3" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="successfulLogins" name="Başarılı" stroke="#10b981" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="failedLogins" name="Başarısız" stroke="#ef4444" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="totalAttempts" name="Toplam" stroke="#2563eb" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Box>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>IP Adresleri</Typography>
              <Stack spacing={1.25}>
                {stats.ipBreakdown.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">IP kaydı yok.</Typography>
                ) : (
                  stats.ipBreakdown.map((item) => (
                    <Box key={`ip-${item.source}`} sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                      <Stack direction="row" justifyContent="space-between" spacing={2}>
                        <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-all' }}>{orUnknown(item.source)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.failedAttempts}/{item.totalAttempts} başarısız
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        Son görülme: {new Date(item.lastSeenAt).toLocaleString('tr-TR')}
                      </Typography>
                    </Box>
                  ))
                )}
              </Stack>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Cihazlar</Typography>
              <Stack spacing={1.25}>
                {stats.deviceBreakdown.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">Cihaz kaydı yok.</Typography>
                ) : (
                  stats.deviceBreakdown.map((item) => (
                    <Box key={`device-${item.source}`} sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                      <Stack direction="row" justifyContent="space-between" spacing={2}>
                        <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{orUnknown(item.source)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.failedAttempts}/{item.totalAttempts} başarısız
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        Son görülme: {new Date(item.lastSeenAt).toLocaleString('tr-TR')}
                      </Typography>
                    </Box>
                  ))
                )}
              </Stack>
            </Grid>
          </Grid>

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Başarısızlık Nedenleri</Typography>
            <Stack spacing={1.2}>
              {stats.failureReasons.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Bu dönemde başarısız deneme yok.</Typography>
              ) : (
                stats.failureReasons.map((reason) => (
                  <Box key={reason.reason}>
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{orUnknown(reason.reason)}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {reason.count} (%{reason.ratio.toFixed(1)})
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(reason.ratio, 100)}
                      sx={{
                        height: 7,
                        borderRadius: 8,
                        bgcolor: alpha('#ef4444', 0.1),
                        '& .MuiLinearProgress-bar': {
                          bgcolor: '#ef4444',
                        },
                      }}
                    />
                  </Box>
                ))
              )}
            </Stack>
          </Box>
        </Stack>
      )}
    </PageSection>
  );
}
