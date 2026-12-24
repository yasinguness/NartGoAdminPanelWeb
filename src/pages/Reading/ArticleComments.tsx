import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Alert, Avatar, Box, Button, Chip, Divider, LinearProgress, Link, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { errorText } from '../../services/heritageReviewService';
import { readingService } from '../../services/readingService';

const when = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Makale yorumları: şikâyet alanlar önce. 3 şikâyette yorum kendiliğinden gizlenir, karar burada verilir. */
export default function ArticleComments() {
  const [reported, setReported] = useState(true);
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['reading', 'comments', reported], queryFn: () => readingService.comments(reported), refetchInterval: 60_000,
  });
  const moderate = useMutation({
    mutationFn: ({ id, hidden }: { id: number; hidden: boolean }) => readingService.setHidden(id, hidden),
    onSuccess: (_, { hidden }) => {
      enqueueSnackbar(hidden ? 'Yorum yayından kaldırıldı' : 'Yorum yayında', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['reading', 'comments'] });
      qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });

  return (
    <PageContainer>
      <PageHeader title="Makale Yorumları"
        subtitle="Üç farklı kişinin şikâyet ettiği yorum, siz bakana kadar kendiliğinden gizlenir."
        breadcrumbs={[{ label: 'İçerik', href: '/editor-masasi?tab=makaleler' }, { label: 'Makale Yorumları' }]} />
      <ToggleButtonGroup size="small" exclusive value={reported} sx={{ mb: 2 }} onChange={(_, v) => { if (v !== null) setReported(v); }}>
        <ToggleButton value={true}>Şikâyet Alanlar</ToggleButton>
        <ToggleButton value={false}>Tüm Yorumlar</ToggleButton>
      </ToggleButtonGroup>
      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{errorText(error)}</Alert> : null}
      {!isLoading && !error && !data.length
        ? <Alert severity="success">{reported ? 'Bakılmayı bekleyen şikâyet yok.' : 'Henüz yorum yazılmamış.'}</Alert> : null}
      {data.length ? (
        <Paper variant="outlined">
          {data.map((c, i) => (
            <Box key={c.id}>
              {i > 0 ? <Divider /> : null}
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2 }}>
                <Avatar src={c.author?.avatarUrl ?? undefined}>{c.author?.name?.charAt(0)}</Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography fontWeight={600}>{c.author?.name ?? 'NartGo Üyesi'}</Typography>
                    <Typography variant="caption" color="text.secondary">{when(c.createdAt)}</Typography>
                    {c.hidden ? <Chip size="small" color="warning" label={c.hiddenReason === 'REPORTS' ? 'Şikâyetle Gizlendi' : 'Yayından Kaldırıldı'} /> : null}
                    {c.reports > 0 ? <Chip size="small" color="error" variant="outlined" label={`${c.reports} Şikâyet`} /> : null}
                  </Stack>
                  <Typography sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.content}</Typography>
                  {c.reasons.length ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Şikâyet nedeni: {c.reasons.join(', ')}</Typography> : null}
                  {c.articleSlug ? (
                    <Link variant="caption" href={`https://nartgo.net/haberler/${encodeURIComponent(c.articleSlug)}`} target="_blank" rel="noopener noreferrer">{c.articleTitle}</Link>
                  ) : null}
                </Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  {c.hidden || c.reports > 0 ? (
                    <Button variant="outlined" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: c.id, hidden: false })}>
                      {c.hidden ? 'Yeniden Yayınla' : 'Sorun Yok'}
                    </Button>
                  ) : null}
                  {!c.hidden || c.reports > 0 ? (
                    <Button color="error" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: c.id, hidden: true })}>
                      {c.hidden ? 'Gizli Kalsın' : 'Yayından Kaldır'}
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            </Box>
          ))}
        </Paper>
      ) : null}
    </PageContainer>
  );
}
