import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import LoadError from '../Feedback/LoadError';
import { readingService, type ReadingOverview } from '../../services/readingService';

const DAYS = 30;
const LIKE = '#2f7d43';
const COMMENT = '#c98a1b';
const nn = (n: number) => n.toLocaleString('tr-TR');
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

/** Kontrol Paneli: makalelere gelen beğeni ve yorum; satır makalenin yönetim sayfasını açar. */
export default function ReadingSection() {
  const axis = useTheme().palette;
  const q = useQuery({ queryKey: ['reading', 'overview', DAYS], queryFn: () => readingService.overview(DAYS), staleTime: 60_000, retry: 1 });
  if (q.isPending) return <Skeleton variant="rounded" height={320} sx={{ mb: 3 }} />;
  if (q.isError) return <LoadError message="Makale beğenileri ve yorumları alınamadı." onRetry={() => void q.refetch()} sx={{ mb: 3 }} />;
  const d = q.data;
  const tick = { fontSize: 12, fill: axis.text.secondary };

  return (
    <Paper variant="outlined" component="section" sx={{ mb: 3, p: 2.5 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" component="h2">Makaleler</Typography>
          <Typography variant="body2" color="text.secondary">
            {d.likes + d.comments === 0 ? `Son ${DAYS} günde makalelere beğeni ya da yorum gelmedi.` : `Son ${DAYS} günde ${nn(d.likes)} beğeni ve ${nn(d.comments)} yorum geldi.`}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <Button size="small" variant="outlined" component={RouterLink} to="/reading/comments?tum=1">Yorumları Yönet</Button>
          <Button size="small" variant="outlined" component={RouterLink} to="/editor-masasi?tab=makaleler">Tüm Makaleler</Button>
        </Stack>
      </Stack>
      {d.likes + d.comments > 0 ? (
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
          <Box>
            <Stack direction="row" spacing={2} sx={{ mb: 1 }}><Key color={LIKE}>Beğeni</Key><Key color={COMMENT}>Yorum</Key></Stack>
            <Box sx={{ height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={d.days} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={axis.divider} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={day} tick={tick} minTickGap={28} tickLine={false} />
                  <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
                  <Tooltip cursor={{ fill: axis.action.hover }} content={({ active, payload }) => {
                    const x = payload?.[0]?.payload as ReadingOverview['days'][number] | undefined;
                    return !active || !x ? null : (
                      <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
                        <Typography variant="body2" fontWeight={700}>{day(x.date)}</Typography>
                        <Typography variant="body2" color="text.secondary">{nn(x.likes)} beğeni, {nn(x.comments)} yorum</Typography>
                      </Paper>
                    );
                  }} />
                  <Bar dataKey="likes" stackId="a" fill={LIKE} maxBarSize={20} isAnimationActive={false} />
                  <Bar dataKey="comments" stackId="a" fill={COMMENT} stroke={axis.background.paper} strokeWidth={1} maxBarSize={20} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Box>
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>En çok beğeni ve yorum alanlar</Typography>
            {d.articles.map((a) => (
              <Box key={a.id} component={RouterLink} to={`/content/${a.id}`} sx={{
                display: 'block', py: 1, borderTop: 1, borderColor: 'divider', color: 'text.primary', textDecoration: 'none', '&:hover': { bgcolor: 'action.hover' },
              }}>
                <Typography variant="body2" fontWeight={600} noWrap>{a.title}</Typography>
                <Typography variant="caption" color="text.secondary">{nn(a.likes)} beğeni · {nn(a.comments)} yorum · toplam {nn(a.views)} görüntülenme</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      ) : null}
    </Paper>
  );
}

function Key({ color, children }: { color: string; children: string }) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: color }} />
      <Typography variant="caption" color="text.secondary">{children}</Typography>
    </Stack>
  );
}
