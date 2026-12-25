import AdminShell from '../../components/AdminShell';
import { useMemo } from 'react';
import {
  Box, Typography, Stack, Chip, Button, Grid, Paper, Skeleton, LinearProgress,
} from '@mui/material';
import {
  OpenInNew as OpenIcon,
  NotificationsActive as NotifyIcon,
} from '@mui/icons-material';
import { Navigate, useNavigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';
import { useSegments } from './useSegments';
import type { SegmentItem } from '../../services/segments/segmentTypes';

const CATEGORY_COLOR: Record<string, string> = {
  'Temel': '#3b82f6',
  'Moderasyon': '#f59e0b',
  'Büyüme': '#22c55e',
  'Ticaret': '#1A5C28',
  'Churn': '#ef4444',
};

export default function Segments() {
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const { data, isLoading, isFetching, refetch } = useSegments();

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const segments = data?.segments || [];

  const grouped = useMemo(() => {
    const map = new Map<string, SegmentItem[]>();
    for (const s of segments) {
      const cat = s.category || 'Diğer';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(s);
    }
    return Array.from(map.entries());
  }, [segments]);

  return (
    <AdminShell
      title="Kullanıcı Grupları"
      subtitle="Davranışlarına göre gruplanan üyeler. Bildirim ve e-posta gönderirken kitle olarak seçilebilir."
      isFetching={isFetching}
      onRefresh={() => refetch()}
      showEmptyDataAlert={!isLoading && !data}
      onEmptyDataRetry={() => refetch()}
    >
        {isLoading ? (
          <Grid container spacing={2}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
              <Grid item xs={12} sm={6} md={4} lg={3} key={i}>
                <Skeleton variant="rectangular" height={160} sx={{ bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 2 }} />
              </Grid>
            ))}
          </Grid>
        ) : grouped.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 6, textAlign: 'center', bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)' }}>
            <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
              Grup bilgisi yok
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={4}>
            {grouped.map(([category, items]) => (
              <Box key={category}>
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
                  <Box sx={{ width: 4, height: 24, borderRadius: 0.5, bgcolor: CATEGORY_COLOR[category] || '#1A5C28' }} />
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.70)' }}>
                    {category}
                  </Typography>
                  <Chip label={items.length} size="small" sx={{ bgcolor: 'rgba(0,0,0,0.05)', color: 'rgba(30,41,59,0.70)', fontSize: 12, fontWeight: 700, height: 22 }} />
                </Stack>

                <Grid container spacing={2}>
                  {items.map(segment => (
                    <Grid item xs={12} sm={6} md={4} lg={3} key={segment.key}>
                      <SegmentCard
                        segment={segment}
                        color={CATEGORY_COLOR[category] || '#1A5C28'}
                        onOpen={() => {
                          if (segment.filterUrl) navigate(segment.filterUrl);
                          else navigate('/users');
                        }}
                        onNotify={() => navigate(`/notifications?segment=${segment.key}`)}
                      />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            ))}
          </Stack>
        )}
    </AdminShell>
  );
}

function SegmentCard({
  segment, color, onOpen, onNotify,
}: {
  segment: SegmentItem; color: string; onOpen: () => void; onNotify: () => void;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.5, borderRadius: 2,
        bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)',
        display: 'flex', flexDirection: 'column',
        height: '100%',
        '&:hover': { borderColor: `${color}66`, bgcolor: 'rgba(26,92,40,0.03)' },
        transition: 'border-color 200ms, background-color 200ms',
      }}
    >
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.70)', mb: 0.5 }}>
        {segment.label}
      </Typography>
      <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.50)', fontStyle: 'normal', minHeight: 30 }}>
        {segment.description || ''}
      </Typography>

      <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mt: 1.5 }}>
        <Typography sx={{
          fontFamily: 'inherit', fontStyle: 'normal',
          fontSize: 32, fontWeight: 700, color, lineHeight: 1,
        }}>
          {segment.count.toLocaleString('tr-TR')}
        </Typography>
        {segment.percentOfTotal !== undefined && (
          <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }}>
            %{segment.percentOfTotal.toFixed(1)}
          </Typography>
        )}
      </Stack>

      {segment.percentOfTotal !== undefined && (
        <LinearProgress
          variant="determinate"
          value={Math.min(100, segment.percentOfTotal)}
          sx={{
            mt: 1, height: 4, borderRadius: 2,
            bgcolor: 'rgba(0,0,0,0.05)',
            '& .MuiLinearProgress-bar': { bgcolor: color },
          }}
        />
      )}

      <Box sx={{ flex: 1 }} />

      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<OpenIcon sx={{ fontSize: 12 }} />}
          onClick={onOpen}
          disabled={segment.count === 0}
          sx={{
            flex: 1,
            borderColor: 'rgba(0,0,0,0.08)',
            color: 'rgba(30,41,59,0.80)',
            fontSize: 12, fontWeight: 700,
            '&:hover': { borderColor: color, color, bgcolor: `${color}15` },
          }}
        >
          Göster
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<NotifyIcon sx={{ fontSize: 12 }} />}
          onClick={onNotify}
          disabled={segment.count === 0}
          sx={{
            flex: 1,
            borderColor: 'rgba(26,92,40,0.3)',
            color: '#1A5C28',
            fontSize: 12, fontWeight: 700,
            '&:hover': { borderColor: '#1A5C28', bgcolor: 'rgba(26,92,40,0.08)' },
          }}
        >
          Bildirim
        </Button>
      </Stack>
    </Paper>
  );
}
