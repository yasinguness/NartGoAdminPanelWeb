import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Avatar, Box, Button, Chip, Link, Stack, TextField, Typography } from '@mui/material';
import { askConfirm } from '../Feedback/confirm';
import { errorText } from '../../services/heritageReviewService';
import { readingService, type ArticleCommentItem, type ReadingPerson } from '../../services/readingService';

const when = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Ad, üyenin sayfasına gider; hesabı silinmiş ya da okunamayan kişide bağlantı olmaz. */
export function PersonLine({ person, date }: { person: ReadingPerson | null; date: string }) {
  return (
    <>
      {person?.userId
        ? <Link data-people="text" component={RouterLink} to={`/users/${person.userId}`} color="text.primary" underline="hover" fontWeight={600}>{person.name}</Link>
        : <Typography fontWeight={600}>Adı Okunamayan Üye</Typography>}
      <Typography variant="caption" color="text.secondary">{when(date)}</Typography>
    </>
  );
}

const COMMENT_MAX = 1000;

/** Yorum kutusu: yeni yorum, yanıt ve kendi yorumunu düzeltme. */
export function CommentBox({ label, submit, initial = '', busy, onSend, onCancel }: {
  label: string; submit: string; initial?: string; busy: boolean; onSend: (text: string) => void; onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      <TextField size="small" multiline minRows={2} fullWidth label={label} value={text} onChange={(e) => setText(e.target.value)}
        inputProps={{ maxLength: COMMENT_MAX }} />
      <Stack direction="row" spacing={1}>
        <Button size="small" variant="contained" disabled={busy || !text.trim()} onClick={() => onSend(text.trim())}>{submit}</Button>
        {onCancel ? <Button size="small" disabled={busy} onClick={onCancel}>Vazgeç</Button> : null}
      </Stack>
    </Stack>
  );
}

/** Tek yorum ve işlemleri; Makale Yorumları sayfası ile makale detayı aynı satırı kullanır. */
export default function CommentRow({ comment: c, showArticle, canReply }: { comment: ArticleCommentItem; showArticle?: boolean; canReply?: boolean }) {
  const [mode, setMode] = useState<'reply' | 'edit' | null>(null);
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const act = useMutation({
    mutationFn: ({ run }: { run: () => Promise<void>; done: string }) => run(),
    onSuccess: (_, { done }) => {
      enqueueSnackbar(done, { variant: 'success' });
      setMode(null);
      void qc.invalidateQueries({ queryKey: ['reading'] });
      void qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  const busy = act.isPending;
  const hide = (hidden: boolean) => act.mutate({ run: () => readingService.setHidden(c.id, hidden), done: hidden ? 'Yorum yayından kaldırıldı' : 'Yorum yayında' });
  const remove = async () => {
    if (!(await askConfirm({ title: 'Yorumu sil', message: 'Yorum silinsin mi? Bu işlem geri alınamaz. Altındaki yanıtlar kalır.', confirmText: 'Sil', danger: true }))) return;
    act.mutate({ run: () => readingService.removeComment(c.id), done: 'Yorum silindi' });
  };

  return (
    <Stack direction="row" spacing={2} sx={{ p: 2, pl: c.parentId && !showArticle ? 7 : 2 }}>
      <Avatar src={c.author?.avatarUrl ?? undefined}>{c.author?.name?.charAt(0)}</Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <PersonLine person={c.author} date={c.createdAt} />
          {c.parentId ? <Chip size="small" variant="outlined" label="Yanıt" /> : null}
          {c.hidden ? <Chip size="small" color="warning" label={c.hiddenReason === 'REPORTS' ? 'Şikâyetle Gizlendi' : 'Yayından Kaldırıldı'} /> : null}
          {c.reports > 0 ? <Chip size="small" color="error" variant="outlined" label={`${c.reports} Şikâyet`} /> : null}
        </Stack>
        {mode === 'edit' ? (
          <CommentBox label="Yorumunuz" submit="Kaydet" initial={c.content} busy={busy} onCancel={() => setMode(null)}
            onSend={(t) => act.mutate({ run: () => readingService.editComment(c.id, t), done: 'Yorum güncellendi' })} />
        ) : <Typography sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.content}</Typography>}
        {c.reasons.length ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Şikâyet nedeni: {c.reasons.join(', ')}</Typography> : null}
        {showArticle && c.articleTitle ? (
          <Link component={RouterLink} variant="caption" to={`/content/${c.articleId}`}>{c.articleTitle}</Link>
        ) : null}
        {mode === 'reply' && c.articleSlug ? (
          <CommentBox label="Yanıtınız kendi adınızla görünür" submit="Yanıtı Yayınla" busy={busy} onCancel={() => setMode(null)}
            onSend={(t) => act.mutate({ run: () => readingService.writeComment(c.articleSlug!, t, c.id), done: 'Yanıt yayında' })} />
        ) : null}
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5} sx={{ mt: 0.5, ml: -0.75 }}>
          {canReply && !c.hidden ? <Button size="small" disabled={busy} onClick={() => setMode('reply')}>Yanıtla</Button> : null}
          {c.mine ? <Button size="small" disabled={busy} onClick={() => setMode('edit')}>Düzenle</Button> : null}
          {c.hidden || c.reports > 0 ? <Button size="small" disabled={busy} onClick={() => hide(false)}>{c.hidden ? 'Yeniden Yayınla' : 'Sorun Yok'}</Button> : null}
          {!c.hidden || c.reports > 0 ? <Button size="small" color="warning" disabled={busy} onClick={() => hide(true)}>{c.hidden ? 'Gizli Kalsın' : 'Yayından Kaldır'}</Button> : null}
          <Button size="small" color="error" disabled={busy} onClick={() => void remove()}>Sil</Button>
        </Stack>
      </Box>
    </Stack>
  );
}
