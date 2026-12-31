import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Divider, Paper, Skeleton, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import LoadError from '../../components/Feedback/LoadError';
import CommentRow from '../../components/reading/CommentRow';
import { readingService } from '../../services/readingService';

/** Makale yorumları: şikâyet alanlar önce. 3 şikâyette yorum kendiliğinden gizlenir, karar burada verilir. */
export default function ArticleComments() {
  const [params, setParams] = useSearchParams();
  const reported = params.get('tum') !== '1';
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['reading', 'comments', reported], queryFn: () => readingService.comments(reported), refetchInterval: 60_000,
  });

  return (
    <PageContainer>
      <PageHeader title="Makale Yorumları"
        subtitle="Üç farklı kişinin şikâyet ettiği yorum, siz bakana kadar kendiliğinden gizlenir." />
      <ToggleButtonGroup size="small" exclusive value={reported} sx={{ mb: 2 }}
        onChange={(_, v) => { if (v !== null) setParams(v ? {} : { tum: '1' }, { replace: true }); }}>
        <ToggleButton value={true}>Şikâyet Alanlar</ToggleButton>
        <ToggleButton value={false}>Tüm Yorumlar</ToggleButton>
      </ToggleButtonGroup>
      {isLoading ? <Box>{[0, 1, 2].map((i) => <Skeleton key={i} height={72} />)}</Box> : null}
      {error ? <LoadError message="Yorumlar alınamadı." onRetry={() => void refetch()} /> : null}
      {!isLoading && !error && !data.length
        ? <Alert severity="success">{reported ? 'Bakılmayı bekleyen şikâyet yok.' : 'Henüz yorum yazılmamış.'}</Alert> : null}
      {data.length ? (
        <Paper variant="outlined">
          {data.map((c, i) => <Box key={c.id}>{i > 0 ? <Divider /> : null}<CommentRow comment={c} showArticle canReply /></Box>)}
        </Paper>
      ) : null}
    </PageContainer>
  );
}
