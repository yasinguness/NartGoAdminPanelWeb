import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Stack, Typography } from '@mui/material';
import { Add, Remove } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { articleService } from '../../services/article/articleService';
import { readingService } from '../../services/readingService';
import { errorText } from '../../services/heritageReviewService';
import { useArticleStore } from '../../store/article/articleStore';
import { ArticleStatus } from '../../types/article/articleModel';
import LoadError from '../Feedback/LoadError';
import ArticleEngagement from './ArticleEngagement';

export default function EngagementDialog({ articleId, onClose }: { articleId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const query = useQuery({
    queryKey: ['reading', 'article-counts', articleId],
    queryFn: () => articleService.getArticle(articleId),
  });
  const article = query.data;
  useEffect(() => {
    if (!article) return;
    const { likeCount, commentCount, dislikeCount, recordedLikes, recordedComments } = article;
    useArticleStore.setState(({ articles }) => ({
      articles: articles.map(row => row.id === articleId
        ? { ...row, likeCount, commentCount, dislikeCount, recordedLikes, recordedComments } : row),
    }));
  }, [article, articleId]);

  const adjust = useMutation({
    mutationFn: ({ counter, change }: { counter: 'LIKES' | 'COMMENTS'; change: 'INCREASE' | 'DECREASE' | 'RESET' }) =>
      readingService.adjustCounter(articleId, counter, change),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reading', 'article-counts', articleId] }),
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  const reaction = useQuery({
    queryKey: ['reading', 'my-reaction', articleId],
    queryFn: () => readingService.myReaction(article!.slug),
    enabled: article?.status === ArticleStatus.PUBLISHED,
  });
  const like = useMutation({
    mutationFn: (slug: string) => readingService.setLike(slug, reaction.data !== 'LIKE'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reading'] }),
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  const busy = adjust.isPending || like.isPending;
  const counters = [
    { counter: 'LIKES', label: 'Beğeni', shown: article?.likeCount ?? 0, actual: article?.recordedLikes },
    { counter: 'COMMENTS', label: 'Yorum', shown: article?.commentCount ?? 0, actual: article?.recordedComments },
  ] as const;

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : onClose} aria-labelledby="engagement-title">
      <DialogTitle id="engagement-title">Etkileşimi yönet</DialogTitle>
      <DialogContent dividers>
        {query.isPending ? <LinearProgress /> : query.isError ? (
          <LoadError message="Makale alınamadı." onRetry={() => void query.refetch()} />
        ) : article && (
          <>
            <Typography fontWeight={700} mb={2}>{article.title}</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              {counters.map(({ counter, label, shown, actual }) => (
                <Box key={counter} sx={{ flex: 1, border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                  <Typography variant="subtitle2">{label} sayısı</Typography>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <IconButton aria-label={label + ' sayısını azalt'} disabled={busy || !shown}
                      onClick={() => adjust.mutate({ counter, change: 'DECREASE' })}><Remove /></IconButton>
                    <Typography variant="h6" aria-live="polite">{shown.toLocaleString('tr-TR')}</Typography>
                    <IconButton aria-label={label + ' sayısını artır'} disabled={busy}
                      onClick={() => adjust.mutate({ counter, change: 'INCREASE' })}><Add /></IconButton>
                  </Stack>
                  {actual != null && <Button fullWidth size="small" disabled={busy || (shown === actual && shown > 0)}
                    onClick={() => adjust.mutate({ counter, change: 'RESET' })}>
                    {shown === actual && shown > 0 ? 'Kayıtlı sayı' : 'Kayıtlı sayıya dön'} ({actual})
                  </Button>}
                </Box>
              ))}
            </Stack>
            <Typography variant="body2" color="text.secondary" mt={1.5}>
              + ve − yalnızca okura gösterilen sayıyı değiştirir. Üye beğenilerini ve yorumları aşağıdan yönetebilirsiniz.
            </Typography>
            {article.status === ArticleStatus.PUBLISHED && (
              <Button sx={{ mt: 1 }} disabled={busy || reaction.isPending}
                onClick={() => reaction.isError ? void reaction.refetch() : like.mutate(article.slug)}>
                {reaction.isError ? 'Beğeni durumunu yeniden yükle' : reaction.data === 'LIKE'
                  ? 'Beğenimi kaldır' : reaction.data === 'DISLIKE' ? 'Tepkimi beğeniye çevir' : 'Kendi adıma beğen'}
              </Button>
            )}
            <ArticleEngagement articleId={articleId} slug={article.slug} published={article.status === ArticleStatus.PUBLISHED}
              likes={article.recordedLikes ?? article.likeCount ?? 0} dislikes={article.dislikeCount ?? 0}
              comments={article.recordedComments ?? article.commentCount ?? 0} />
          </>
        )}
      </DialogContent>
      <DialogActions><Button disabled={busy} onClick={onClose}>Kapat</Button></DialogActions>
    </Dialog>
  );
}
