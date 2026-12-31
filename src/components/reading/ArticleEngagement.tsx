import { useMemo, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Avatar, Box, Button, Divider, Paper, Skeleton, Stack, Tab, Tabs, Typography } from '@mui/material';
import LoadError from '../Feedback/LoadError';
import { askConfirm } from '../Feedback/confirm';
import { errorText } from '../../services/heritageReviewService';
import { readingService, type ArticleCommentItem, type ReactionKind } from '../../services/readingService';
import CommentRow, { CommentBox, PersonLine } from './CommentRow';

type TabKey = 'comments' | ReactionKind;

/** Makale detayında yorumlar, beğenenler ve beğenmeyenler. */
export default function ArticleEngagement({ articleId, slug, published, likes, dislikes, comments }: {
  articleId: string; slug: string; published: boolean; likes: number; dislikes: number; comments: number;
}) {
  const [tab, setTab] = useState<TabKey>('comments');
  return (
    <Paper variant="outlined" component="section" sx={{ mt: 3, overflow: 'hidden' }}>
      <Tabs value={tab} onChange={(_, v: TabKey) => setTab(v)} variant="scrollable" sx={{ px: 1, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="comments" label={`Yorumlar (${comments})`} />
        <Tab value="LIKE" label={`Beğenenler (${likes})`} />
        <Tab value="DISLIKE" label={`Beğenmeyenler (${dislikes})`} />
      </Tabs>
      {tab === 'comments' ? <Comments articleId={articleId} slug={slug} published={published} /> : <Reactions key={tab} articleId={articleId} kind={tab} />}
    </Paper>
  );
}

const Loading = () => <Box sx={{ p: 2 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={56} />)}</Box>;
const Empty = ({ children }: { children: string }) => <Typography color="text.secondary" sx={{ p: 2.5 }}>{children}</Typography>;

function More({ q }: { q: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  return q.hasNextPage ? <Box sx={{ p: 1.5 }}><Button size="small" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Daha Fazla Göster</Button></Box> : null;
}

/** Yanıtlar üst yorumun altında, eskiden yeniye. Üst yorumu silinmiş ya da henüz yüklenmemiş yanıt kendi yerinde durur. */
function threaded(rows: ArticleCommentItem[]) {
  const ids = new Set(rows.map((r) => r.id));
  return rows.filter((r) => !r.parentId || !ids.has(r.parentId))
    .flatMap((r) => [r, ...rows.filter((x) => x.parentId === r.id).sort((a, b) => a.id - b.id)]);
}

function Comments({ articleId, slug, published }: { articleId: string; slug: string; published: boolean }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [sent, setSent] = useState(0);
  const q = useInfiniteQuery({
    queryKey: ['reading', 'article-comments', articleId], initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => readingService.articleComments(articleId, pageParam), getNextPageParam: (p) => p.nextBefore ?? undefined,
  });
  const rows = useMemo(() => threaded(q.data?.pages.flatMap((p) => p.items) ?? []), [q.data]);
  const write = useMutation({
    mutationFn: (text: string) => readingService.writeComment(slug, text),
    onSuccess: () => {
      enqueueSnackbar('Yorum yayında', { variant: 'success' });
      setSent((n) => n + 1);
      void qc.invalidateQueries({ queryKey: ['reading'] });
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  return (
    <>
      {published ? (
        <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <CommentBox key={sent} label="Yorumunuz kendi adınızla görünür" submit="Yorumu Yayınla" busy={write.isPending} onSend={(t) => write.mutate(t)} />
        </Box>
      ) : null}
      {q.isPending ? <Loading /> : q.isError ? <LoadError message="Yorumlar alınamadı." onRetry={() => void q.refetch()} />
        : rows.length === 0 ? <Empty>Henüz yorum yazılmamış.</Empty>
          : rows.map((c, i) => <Box key={c.id}>{i > 0 ? <Divider /> : null}<CommentRow comment={c} canReply={published} /></Box>)}
      <More q={q} />
    </>
  );
}

function Reactions({ articleId, kind }: { articleId: string; kind: ReactionKind }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const q = useInfiniteQuery({
    queryKey: ['reading', 'article-reactions', articleId, kind], initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => readingService.articleReactions(articleId, kind, pageParam), getNextPageParam: (p) => p.nextBefore ?? undefined,
  });
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const remove = useMutation({
    mutationFn: (id: number) => readingService.removeReaction(id),
    onSuccess: () => {
      enqueueSnackbar('Kaldırıldı', { variant: 'success' });
      void qc.invalidateQueries({ queryKey: ['reading'] });
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  const ask = async (id: number, name?: string) => {
    const what = kind === 'LIKE' ? 'beğenisi' : 'beğenmemesi';
    if (await askConfirm({ title: 'Kaldır', message: `${name ?? 'Bu üye'} adlı üyenin ${what} kaldırılsın mı? Üye isterse yeniden verebilir.`, confirmText: 'Kaldır', danger: true })) remove.mutate(id);
  };
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadError message="Liste alınamadı." onRetry={() => void q.refetch()} />;
  if (rows.length === 0) return <Empty>{kind === 'LIKE' ? 'Henüz beğenen yok.' : 'Beğenmeyen yok.'}</Empty>;
  return (
    <>
      {rows.map((r, i) => (
        <Box key={r.id}>
          {i > 0 ? <Divider /> : null}
          <Stack direction="row" spacing={2} alignItems="center" sx={{ px: 2, py: 1.25 }}>
            <Avatar src={r.person?.avatarUrl ?? undefined}>{r.person?.name?.charAt(0)}</Avatar>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ flex: 1, minWidth: 0 }}>
              <PersonLine person={r.person} date={r.createdAt} />
            </Stack>
            <Button size="small" color="error" disabled={remove.isPending} onClick={() => void ask(r.id, r.person?.userId ? r.person.name : undefined)}>Kaldır</Button>
          </Stack>
        </Box>
      ))}
      <More q={q} />
    </>
  );
}
