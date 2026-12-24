import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Alert, Avatar, Box, Button, Chip, LinearProgress, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { errorText } from '../../services/heritageReviewService';
import { readingService, type ApplicationStatus, type EditorApplicationItem } from '../../services/readingService';
import { CATEGORY_LABELS, type ArticleCategory } from '../../types/article/articleModel';

const TABS: { key: ApplicationStatus; label: string }[] = [
  { key: 'PENDING', label: 'Bekleyen' }, { key: 'ACCEPTED', label: 'Kabul Edilen' }, { key: 'REJECTED', label: 'Geri Çevrilen' },
];
const when = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

function Card({ a }: { a: EditorApplicationItem }) {
  const [note, setNote] = useState('');
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const decide = useMutation({
    mutationFn: (accept: boolean) => readingService.decide(a.id, accept, note),
    onSuccess: (_, accept) => {
      enqueueSnackbar(accept ? 'Başvuru kabul edildi, kişiye bildirim gitti' : 'Başvuru geri çevrildi, kişiye bildirim gitti', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['reading', 'applications'] });
      qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Avatar src={a.person?.avatarUrl ?? undefined}>{a.person?.name?.charAt(0)}</Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={700}>{a.person?.name ?? 'NartGo Üyesi'}</Typography>
          <Typography variant="body2" color="text.secondary">{a.email} · {when(a.createdAt)}</Typography>
        </Box>
        {a.person?.userId ? <Button size="small" component={RouterLink} to={`/users/${a.person.userId}`}>Kullanıcıyı Aç</Button> : null}
      </Stack>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
        {a.topics.map((t) => <Chip key={t} size="small" label={CATEGORY_LABELS[t as ArticleCategory] ?? t} />)}
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>Kendini tanıtımı</Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.about}</Typography>
      {a.sample ? (
        <>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>Örnek yazı ya da bağlantı</Typography>
          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflow: 'auto' }}>{a.sample}</Typography>
        </>
      ) : null}
      {a.status === 'PENDING' ? (
        <>
          <TextField fullWidth multiline minRows={2} size="small" sx={{ mt: 2 }} value={note} onChange={(e) => setNote(e.target.value)}
            inputProps={{ maxLength: 500 }} placeholder="Başvurana not (isteğe bağlı, uygulamada görünür)" />
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <Button variant="contained" disableElevation disabled={decide.isPending} onClick={() => decide.mutate(true)}>Kabul Et</Button>
            <Button variant="outlined" color="inherit" disabled={decide.isPending} onClick={() => decide.mutate(false)}>Geri Çevir</Button>
          </Stack>
        </>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          {a.decidedAt ? `Karar: ${when(a.decidedAt)}` : ''}{a.reviewNote ? ` · Not: ${a.reviewNote}` : ''}
        </Typography>
      )}
    </Paper>
  );
}

/** "Editör Ol" başvuruları. Kabul panel yetkisi vermez; editör rolü ayrıca verilir. */
export default function EditorApplications() {
  const [status, setStatus] = useState<ApplicationStatus>('PENDING');
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['reading', 'applications', status], queryFn: () => readingService.applications(status),
  });
  return (
    <PageContainer>
      <PageHeader title="Editör Başvuruları"
        subtitle="Uygulamadaki Editör Ol formundan gelir. Kabul edince kişiye bildirim gider; onunla iletişime geçmek size kalır."
        breadcrumbs={[{ label: 'İçerik', href: '/editor-masasi?tab=makaleler' }, { label: 'Editör Başvuruları' }]} />
      <Alert severity="info" sx={{ mb: 2 }}>
        Kabul etmek panel girişi vermez. Editör rolü Instagram paylaşımını da açtığı için ayrıca verilir.
      </Alert>
      <ToggleButtonGroup size="small" exclusive value={status} sx={{ mb: 2 }} onChange={(_, v) => { if (v) setStatus(v); }}>
        {TABS.map((t) => <ToggleButton key={t.key} value={t.key}>{t.label}</ToggleButton>)}
      </ToggleButtonGroup>
      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{errorText(error)}</Alert> : null}
      {!isLoading && !error && !data.length ? <Alert severity="success">Bu bölümde başvuru yok.</Alert> : null}
      <Stack spacing={2}>{data.map((a) => <Card key={a.id} a={a} />)}</Stack>
    </PageContainer>
  );
}
