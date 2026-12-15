import { Box, Grid, Paper, Typography, Stack, CircularProgress, Skeleton } from '@mui/material';
import { InboxOutlined as InboxIcon } from '@mui/icons-material';
import { ErrorState } from '../../../components/Feedback';
import { apiErrorMessage } from '../../../utils/apiError';

/** Section loading state — her section'da tutarlı görünüm */
export function SectionLoading({ message = 'Yükleniyor...' }: { message?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 6, borderRadius: 2 }}>
      <Stack spacing={2} alignItems="center">
        <CircularProgress size={32} />
        <Typography variant="body2" color="text.secondary">{message}</Typography>
      </Stack>
    </Paper>
  );
}

/** Section empty state */
export function SectionEmpty({
  icon = <InboxIcon sx={{ fontSize: 40 }} />,
  title,
  message,
}: {
  icon?: React.ReactNode;
  title: string;
  message?: string;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 5, borderRadius: 2, textAlign: 'center' }}>
      <Stack spacing={1.5} alignItems="center">
        <Box sx={{ color: 'text.disabled' }}>{icon}</Box>
        <Typography variant="subtitle1" fontWeight={700}>{title}</Typography>
        {message && <Typography variant="body2" color="text.secondary">{message}</Typography>}
      </Stack>
    </Paper>
  );
}

/** Section list skeleton — satır bazlı loading */
export function SectionListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 'none' } }}>
          <Stack direction="row" spacing={2} alignItems="center">
            <Skeleton variant="circular" width={36} height={36} />
            <Box sx={{ flex: 1 }}>
              <Skeleton width="40%" height={18} />
              <Skeleton width="25%" height={14} />
            </Box>
            <Skeleton width={60} height={22} />
          </Stack>
        </Box>
      ))}
    </Paper>
  );
}

/** Bölüm verisi yüklenemedi. Boş ekranla karışmasın diye hata her zaman açıkça yazılır. */
export function SectionError({ title, error, onRetry }: { title: string; error: unknown; onRetry: () => void }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <ErrorState compact title={title} onRetry={onRetry}
        message={apiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')} />
    </Paper>
  );
}

/** Özet sayı kutusu; bütün bölümlerde aynı. `value` yoksa yükleniyor demektir. */
export function Metric({ label, value, hint, md = 3 }: {
  label: string; value: React.ReactNode | undefined; hint?: string; md?: number;
}) {
  return (
    <Grid item xs={6} md={md}>
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }}>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3, mt: 0.5, overflowWrap: 'anywhere' }}>
          {value === undefined ? <Skeleton width="60%" /> : value}
        </Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Paper>
    </Grid>
  );
}
