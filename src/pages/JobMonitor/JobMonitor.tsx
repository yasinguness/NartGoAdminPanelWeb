import AdminShell from '../../components/AdminShell';
import { useState, useMemo } from 'react';
import {
  Box, Typography, Stack, Tooltip, Chip, Alert, Grid, Paper, Skeleton,
  Table, TableHead, TableRow, TableCell, TableBody,
  ToggleButtonGroup, ToggleButton, TextField, InputAdornment,
  Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import {
  ExpandMore as ExpandIcon,
  Search as SearchIcon,
  FiberManualRecord as HealthDot,
} from '@mui/icons-material';
import { Navigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useJobMonitor } from './useJobMonitor';
import type { ScheduledJob, ServiceJobs } from '../../services/jobMonitor/jobMonitorTypes';

const TYPE_COLOR: Record<string, string> = {
  cron: '#3b82f6',
  fixedRate: '#22c55e',
  fixedDelay: '#1A5C28',
};

const TYPE_FILTERS = [
  { key: 'ALL', label: 'Tümü' },
  { key: 'cron', label: 'Saatli' },
  { key: 'fixedRate', label: 'Sabit Aralıklı' },
  { key: 'fixedDelay', label: 'Beklemeli' },
  { key: 'ERROR', label: 'Son çalışması hatalı' },
];

const STATUS_STYLE: Record<string, { label: string; color: string }> = {
  SUCCESS: { label: 'Başarılı', color: '#16a34a' },
  ERROR: { label: 'Hata', color: '#dc2626' },
  RUNNING: { label: 'Çalışıyor', color: '#2563eb' },
  NEVER: { label: 'Çalışmadı', color: '#64748b' },
};

function formatWhen(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return 'az önce';
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} dk önce`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} sa önce`;
  return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatInterval(ms?: number): string {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(0)}sn`;
  if (ms < 3_600_000) return `${(ms / 60_000).toFixed(0)}dk`;
  if (ms < 86_400_000) return `${(ms / 3_600_000).toFixed(1)}sa`;
  return `${(ms / 86_400_000).toFixed(1)}g`;
}

function shortName(runnable?: string): string {
  if (!runnable) return '—';
  const m = runnable.match(/([a-zA-Z0-9_.]+\.[a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
  if (m) {
    const parts = m[1].split('.');
    return `${parts[parts.length - 1]}.${m[2]}()`;
  }
  return runnable.slice(0, 80);
}

export default function JobMonitor() {
  const { isAdmin } = useRole();
  const { data, isLoading, isFetching, refetch } = useJobMonitor();
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const services = data?.services || [];

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.map(svc => {
      const filterJobs = (jobs: ScheduledJob[], type: string) => {
        if (typeFilter === 'ERROR') {
          jobs = jobs.filter(j => j.lastStatus === 'ERROR');
        } else if (typeFilter !== 'ALL' && typeFilter !== type) return [];
        if (!q) return jobs;
        return jobs.filter(j => (j.runnable || '').toLowerCase().includes(q));
      };
      return {
        ...svc,
        cron: filterJobs(svc.cron || [], 'cron'),
        fixedRate: filterJobs(svc.fixedRate || [], 'fixedRate'),
        fixedDelay: filterJobs(svc.fixedDelay || [], 'fixedDelay'),
      };
    }).map(svc => ({
      ...svc,
      visibleJobCount: svc.cron.length + svc.fixedRate.length + svc.fixedDelay.length,
    })).filter(svc => svc.visibleJobCount > 0 || svc.status !== 'up');
  }, [services, typeFilter, search]);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const downServices = services.filter(s => s.status !== 'up').length;

  return (
    <AdminShell
      title="Zamanlanmış Görevler"
      subtitle="Sunucuda belirli aralıklarla kendiliğinden çalışan işler ve sıradaki zamanları."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
    >
        {downServices > 0 && (
          <Alert severity="error" icon={false} sx={{ mb: 3, bgcolor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#1E293B' }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#ef4444', mb: 0.5 }}>
              {downServices} SERVİS ULAŞILAMIYOR
            </Typography>
            <Typography sx={{ fontSize: 12 }}>
              {services.filter(s => s.status !== 'up').map(s => s.serviceName).join(', ')} servisinden görev bilgisi alınamadı. Servis kapalı olabilir.
            </Typography>
          </Alert>
        )}

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <StatCard label="Toplam Görev" value={data?.totalJobs ?? 0} loading={isLoading} />
          <StatCard label="Çalışan Servis" value={`${data?.activeServices ?? 0} / ${services.length}`} loading={isLoading} />
          <StatCard label="Son çalışması hatalı" value={data?.failingJobs ?? 0} loading={isLoading} />
          <StatCard label="Aralıklı Görev" value={services.reduce((s, v) => s + (v.fixedRate?.length || 0) + (v.fixedDelay?.length || 0), 0)} loading={isLoading} />
        </Grid>

        <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            value={typeFilter}
            exclusive
            onChange={(_, v) => v && setTypeFilter(v)}
            sx={{
              bgcolor: 'rgba(0,0,0,0.02)',
              border: '1px solid rgba(0,0,0,0.06)',
              '& .MuiToggleButton-root': {
                color: 'rgba(30,41,59,0.60)', fontSize: 12, fontWeight: 700, px: 1.5, py: 0.5, border: 'none', textTransform: 'none',
                '&.Mui-selected': { bgcolor: 'rgba(26,92,40,0.18)', color: '#1A5C28' },
              },
            }}
          >
            {TYPE_FILTERS.map(f => <ToggleButton key={f.key} value={f.key}>{f.label}</ToggleButton>)}
          </ToggleButtonGroup>

          <Box sx={{ flex: 1 }} />
          <TextField
            size="small"
            placeholder="Görev adı ara"
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 16, color: 'rgba(30,41,59,0.45)' }} /></InputAdornment> }}
            sx={{
              minWidth: 280,
              '& .MuiOutlinedInput-root': {
                bgcolor: 'rgba(0,0,0,0.02)', fontSize: 12, color: '#1E293B',
                '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' },
              },
            }}
          />
        </Stack>

        {isLoading ? (
          <Stack spacing={1.5}>
            {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={60} sx={{ bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }} />)}
          </Stack>
        ) : filteredServices.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 6, textAlign: 'center', bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)' }}>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
              Aramanıza uyan görev yok
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={1}>
            {filteredServices.map(svc => (
              <ServiceAccordion key={svc.serviceName} service={svc} />
            ))}
          </Stack>
        )}
    </AdminShell>
  );
}

function StatCard({ label, value, loading }: { label: string; value: number | string; loading?: boolean }) {
  return (
    <Grid item xs={6} md={3}>
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', borderColor: 'rgba(26,92,40,0.18)' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)' }}>
          {label}
        </Typography>
        {loading ? (
          <Skeleton variant="text" width="60%" height={32} sx={{ bgcolor: 'rgba(0,0,0,0.06)' }} />
        ) : (
          <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 26, fontWeight: 700, color: 'text.primary', lineHeight: 1.1, mt: 0.5 }}>
            {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
          </Typography>
        )}
      </Paper>
    </Grid>
  );
}

function ServiceAccordion({ service }: { service: ServiceJobs & { visibleJobCount?: number } }) {
  const allJobs = [
    ...service.cron.map(j => ({ ...j, _type: 'cron' as const })),
    ...service.fixedRate.map(j => ({ ...j, _type: 'fixedRate' as const })),
    ...service.fixedDelay.map(j => ({ ...j, _type: 'fixedDelay' as const })),
  ];
  const healthColor = service.status === 'up' ? '#22c55e' : '#ef4444';

  return (
    <Accordion
      defaultExpanded={(service.failingJobs ?? 0) > 0}
      sx={{
        bgcolor: '#FFFFFF',
        border: '1px solid rgba(26,92,40,0.12)',
        borderRadius: '8px !important',
        '&:before': { display: 'none' },
        '& .MuiAccordionSummary-root:hover': { bgcolor: 'rgba(26,92,40,0.04)' },
      }}
    >
      <AccordionSummary expandIcon={<ExpandIcon sx={{ color: 'rgba(30,41,59,0.55)' }} />}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ flex: 1 }}>
          <HealthDot sx={{ fontSize: 12, color: healthColor }} />
          <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 16, fontWeight: 700, color: '#1E293B' }}>
            {service.serviceName}
          </Typography>
          {service.status !== 'up' && (
            <Chip label="Yanıt Yok" size="small" sx={{ bgcolor: 'rgba(239,68,68,0.15)', color: '#ef4444', fontSize: 12, fontWeight: 700, height: 22 }} />
          )}
          {(service.failingJobs ?? 0) > 0 && (
            <Chip label={`${service.failingJobs} iş hatalı`} size="small" sx={{ bgcolor: 'rgba(220,38,38,0.12)', color: '#dc2626', fontSize: 12, fontWeight: 700, height: 20 }} />
          )}
          <Box sx={{ flex: 1 }} />
          <Stack direction="row" spacing={1.5}>
            {service.cron.length > 0 && <TypeChip type="cron" count={service.cron.length} />}
            {service.fixedRate.length > 0 && <TypeChip type="fixedRate" count={service.fixedRate.length} />}
            {service.fixedDelay.length > 0 && <TypeChip type="fixedDelay" count={service.fixedDelay.length} />}
            {allJobs.length === 0 && service.status === 'up' && (
              <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', fontStyle: 'normal' }}>görev yok</Typography>
            )}
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 0, borderTop: '1px solid rgba(0,0,0,0.05)' }}>
        {service.error && (
          <Box sx={{ p: 2, bgcolor: 'rgba(239,68,68,0.08)' }}>
            <Typography sx={{ fontSize: 12, color: '#ef4444' }}>
              Hata: {service.error}
            </Typography>
          </Box>
        )}
        {allJobs.length === 0 ? (
          <Box sx={{ py: 3, textAlign: 'center' }}>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
              Kayıtlı scheduled task yok
            </Typography>
          </Box>
        ) : (
          <Table size="small" sx={{ '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B', py: 1 } }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'rgba(0,0,0,0.15)' }}>
                <HeaderCell>Tip</HeaderCell>
                <HeaderCell>Method</HeaderCell>
                <HeaderCell>Expression / Interval</HeaderCell>
                <HeaderCell>Son çalışma</HeaderCell>
                <HeaderCell align="right">İlk Gecikme</HeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {allJobs.map((j, idx) => (
                <TableRow key={idx} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.03) !important' } }}>
                  <TableCell>
                    <Chip
                      label={j._type}
                      size="small"
                      sx={{
                        bgcolor: `${TYPE_COLOR[j._type] || '#64748b'}22`,
                        color: TYPE_COLOR[j._type] || '#64748b',
                        fontSize: 12, fontWeight: 700, height: 18,
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ fontSize: 12 }}>
                    <Tooltip title={j.runnable || ''} arrow>
                      <Box component="span">{shortName(j.runnable)}</Box>
                    </Tooltip>
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, color: '#1A5C28' }}>
                    {j.expression ? j.expression : formatInterval(j.intervalMs)}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, maxWidth: 380 }}>
                    <LastRun job={j} />
                  </TableCell>
                  <TableCell align="right" sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }}>
                    {formatInterval(j.initialDelayMs)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </AccordionDetails>
    </Accordion>
  );
}

function LastRun({ job }: { job: ScheduledJob }) {
  if (!job.lastStatus) {
    return <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)' }}>Kayıt yok</Typography>;
  }
  const st = STATUS_STYLE[job.lastStatus] || { label: job.lastStatus, color: '#64748b' };
  return (
    <Stack spacing={0.25}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip label={st.label} size="small" sx={{ bgcolor: `${st.color}1f`, color: st.color, fontSize: 12, fontWeight: 700, height: 22 }} />
        <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.70)' }}>
          {formatWhen(job.lastFinishedAt)}
          {job.lastDurationMs != null ? ` · ${formatInterval(job.lastDurationMs)}` : ''}
          {job.failures ? ` · ${job.failures}/${job.runs} hata` : ''}
        </Typography>
      </Stack>
      {job.lastStatus === 'ERROR' && job.lastError && (
        <Typography sx={{ fontSize: 12, color: '#dc2626', wordBreak: 'break-word' }}>
          {job.lastError}
        </Typography>
      )}
      {job.lastStatus === 'ERROR' && job.lastSuccessAt && (
        <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }}>
          Son başarılı: {formatWhen(job.lastSuccessAt)}
        </Typography>
      )}
    </Stack>
  );
}

function TypeChip({ type, count }: { type: string; count: number }) {
  return (
    <Chip
      label={`${type}: ${count}`}
      size="small"
      sx={{
        bgcolor: `${TYPE_COLOR[type] || '#64748b'}22`,
        color: TYPE_COLOR[type] || '#64748b',
        fontSize: 12, fontWeight: 700, height: 20,
      }}
    />
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}
