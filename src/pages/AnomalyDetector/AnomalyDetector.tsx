import AdminShell from '../../components/AdminShell';
import { useState, useMemo } from 'react';
import {
  Box, Typography, Stack, Chip, Grid, Paper, Skeleton,
  ToggleButtonGroup, ToggleButton, Accordion, AccordionSummary, AccordionDetails, TextField, InputAdornment,
} from '@mui/material';
import {
  ExpandMore as ExpandIcon,
  Warning as WarnIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Speed as FrequencyIcon,
  DeleteSweep as BulkDeleteIcon,
  Nightlight as NightIcon,
  Public as IpIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '../../hooks/useRole';
import { anomalyService, type Anomaly, type AnomalyScanResponse } from '../../services/anomaly/anomalyService';

const WINDOWS = [
  { key: 6, label: '6sa' },
  { key: 24, label: '24sa' },
  { key: 72, label: '3G' },
  { key: 168, label: '7 gün' },
];

const SEVERITY_COLOR: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#64748b',
};

const SEVERITY_LABEL: Record<string, string> = {
  high: 'KRİTİK',
  medium: 'ORTA',
  low: 'DÜŞÜK',
};

const TYPE_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  HIGH_FREQUENCY: { label: 'Yüksek Frekans', icon: <FrequencyIcon sx={{ fontSize: 16 }} />, color: '#ef4444' },
  BULK_DELETION: { label: 'Toplu Silme', icon: <BulkDeleteIcon sx={{ fontSize: 16 }} />, color: '#ef4444' },
  OFF_HOURS: { label: 'Mesai Dışı', icon: <NightIcon sx={{ fontSize: 16 }} />, color: '#f59e0b' },
  IP_DIVERGENCE: { label: 'IP Sapması', icon: <IpIcon sx={{ fontSize: 16 }} />, color: '#f59e0b' },
};

function safeDate(iso?: string): string {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  catch { return iso; }
}

export default function AnomalyDetector() {
  const { isAdmin } = useRole();
  const [hours, setHours] = useState(24);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading, isFetching, refetch } = useQuery<AnomalyScanResponse | null>({
    queryKey: ['anomaly-scan', hours],
    queryFn: () => anomalyService.scan(hours),
    staleTime: 60_000,
  });

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const anomalies = data?.anomalies || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return anomalies.filter(a => {
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      if (q && !(a.actorEmail || '').toLowerCase().includes(q) && !(a.message || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [anomalies, severityFilter, search]);

  return (
    <AdminShell
      title="Şüpheli Hareketler"
      subtitle="Alışılmışın dışındaki giriş ve hesap hareketleri."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
      actions={<>
            <ToggleButtonGroup
                size="small"
                value={hours}
                exclusive
                onChange={(_, v) => { if (typeof v === 'number') setHours(v); }}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.02)', border: '1px solid rgba(0,0,0,0.06)',
                  '& .MuiToggleButton-root': {
                    color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                    '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
                  },
                }}
              >
                {WINDOWS.map(w => <ToggleButton key={w.key} value={w.key}>{w.label}</ToggleButton>)}
              </ToggleButtonGroup>
      </>}
    >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}>
            <StatTile label="Toplam Anomali" value={data?.summary?.totalAnomalies ?? 0} color={(data?.summary?.totalAnomalies ?? 0) > 0 ? '#ef4444' : '#22c55e'} loading={isLoading} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile label="Kritik" value={data?.summary?.highSeverity ?? 0} color="#ef4444" loading={isLoading} icon={<ErrorIcon />} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile label="Orta / Düşük" value={(data?.summary?.mediumSeverity ?? 0) + (data?.summary?.lowSeverity ?? 0)} color="#f59e0b" loading={isLoading} icon={<WarnIcon />} />
          </Grid>
          <Grid item xs={6} md={3}>
            <StatTile label="Taranan Kayıt" value={data?.summary?.auditEventsScanned ?? 0} color="#3b82f6" loading={isLoading} icon={<InfoIcon />} />
          </Grid>
        </Grid>

        <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            value={severityFilter}
            exclusive
            onChange={(_, v) => v && setSeverityFilter(v)}
            sx={{
              bgcolor: 'rgba(0,0,0,0.02)', border: '1px solid rgba(0,0,0,0.06)',
              '& .MuiToggleButton-root': {
                color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
              },
            }}
          >
            <ToggleButton value="ALL">Tümü</ToggleButton>
            <ToggleButton value="high">Kritik</ToggleButton>
            <ToggleButton value="medium">Orta</ToggleButton>
            <ToggleButton value="low">Düşük</ToggleButton>
          </ToggleButtonGroup>
          <Box sx={{ flex: 1 }} />
          <TextField
            size="small"
            placeholder="Yönetici e-postası ya da açıklama ara"
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 16, color: 'rgba(30,41,59,0.45)' }} /></InputAdornment> }}
            sx={{ minWidth: 260, '& .MuiOutlinedInput-root': { bgcolor: 'rgba(0,0,0,0.02)', fontSize: 12, color: '#1E293B', '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' } } }}
          />
        </Stack>

        {isLoading ? (
          <Stack spacing={1.5}>
            {[1, 2, 3].map(i => <Skeleton key={i} variant="rectangular" height={72} sx={{ bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 2 }} />)}
          </Stack>
        ) : anomalies.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 8, textAlign: 'center', bgcolor: '#FFFFFF', borderColor: 'rgba(34,197,94,0.25)' }}>
            <Typography sx={{ fontSize: 16, color: '#22c55e', fontWeight: 700 }}>
              Anomali tespit edilmedi
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', mt: 1 }}>
              Son {hours} saatte admin aktivitesi normal seyirde
            </Typography>
          </Paper>
        ) : filtered.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 4, textAlign: 'center', bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)' }}>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
              Filtreyle eşleşen anomali yok
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={1.5}>
            {filtered.map((a, idx) => <AnomalyCard key={idx} anomaly={a} />)}
          </Stack>
        )}
    </AdminShell>
  );
}

function AnomalyCard({ anomaly }: { anomaly: Anomaly }) {
  const meta = TYPE_META[anomaly.type] || { label: anomaly.type, icon: <WarnIcon sx={{ fontSize: 16 }} />, color: '#1A5C28' };
  const severityColor = SEVERITY_COLOR[anomaly.severity] || '#64748b';

  return (
    <Accordion
      sx={{
        bgcolor: '#FFFFFF',
        border: `1px solid ${severityColor}33`,
        borderLeft: `4px solid ${severityColor}`,
        borderRadius: '8px !important',
        '&:before': { display: 'none' },
        '& .MuiAccordionSummary-root:hover': { bgcolor: 'rgba(26,92,40,0.04)' },
      }}
    >
      <AccordionSummary expandIcon={<ExpandIcon sx={{ color: 'rgba(30,41,59,0.55)' }} />}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ flex: 1 }}>
          <Box sx={{
            width: 36, height: 36, borderRadius: 1.5,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: `${meta.color}22`, color: meta.color,
          }}>
            {meta.icon}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.25 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#1E293B' }}>
                {meta.label}
              </Typography>
              <Chip
                label={SEVERITY_LABEL[anomaly.severity] || anomaly.severity}
                size="small"
                sx={{ bgcolor: `${severityColor}22`, color: severityColor, fontSize: 12, fontWeight: 700, height: 18 }}
              />
              {anomaly.actorEmail && (
                <Typography sx={{ fontSize: 12, color: '#1A5C28', fontWeight: 700 }}>
                  {anomaly.actorEmail}
                </Typography>
              )}
            </Stack>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.75)' }}>
              {anomaly.message}
            </Typography>
          </Box>
          <Stack sx={{ textAlign: 'right' }}>
            {anomaly.eventCount !== undefined && (
              <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 18, fontWeight: 700, color: severityColor, lineHeight: 1 }}>
                {anomaly.eventCount}
              </Typography>
            )}
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)' }}>kayıt</Typography>
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ borderTop: '1px solid rgba(0,0,0,0.05)', bgcolor: 'rgba(0,0,0,0.15)' }}>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={3}>
            <InfoRow label="İlk Görülen" value={safeDate(anomaly.firstSeen)} />
            <InfoRow label="Son Görülen" value={safeDate(anomaly.lastSeen)} />
            {anomaly.eventCount !== undefined && <InfoRow label="Kayıt Sayısı" value={String(anomaly.eventCount)} />}
          </Stack>
          {anomaly.sampleDetails && anomaly.sampleDetails.length > 0 && (
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55)', mb: 1 }}>
                Örnekler
              </Typography>
              <Stack spacing={0.5}>
                {anomaly.sampleDetails.map((s, i) => (
                  <Typography key={i} sx={{ fontSize: 12, color: 'rgba(30,41,59,0.70)' }}>
                    · {s}
                  </Typography>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.45)' }}>{label}</Typography>
      <Typography sx={{ fontSize: 12, color: '#1E293B' }}>{value}</Typography>
    </Box>
  );
}

function StatTile({ label, value, color, loading, icon }: { label: string; value: number; color: string; loading?: boolean; icon?: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
      <Stack direction="row" spacing={1} alignItems="center">
        {icon && <Box sx={{ color }}>{icon}</Box>}
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
          {label}
        </Typography>
      </Stack>
      {loading ? (
        <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
      ) : (
        <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 26, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5 }}>
          {value.toLocaleString('tr-TR')}
        </Typography>
      )}
    </Paper>
  );
}
