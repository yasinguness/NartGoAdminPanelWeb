import PublishSwitch from '../PublishSwitch';
import { useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, List, ListItem, ListItemIcon, ListItemText,
  MenuItem, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import MissingIcon from '@mui/icons-material/RadioButtonUnchecked';
import BlockIcon from '@mui/icons-material/Block';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { ConfirmDialog } from '../../../components/Actions';
import {
  musicError, musicService, type GateCheck, type Publication, type Recording, type Work, type WorkSummary,
} from '../../../services/musicService';
import { planSong } from './publishSong';
import { usePublishSong } from './usePublishSong';
import { fmtDateTime, recordingLabel, RecordingStatusChip, useMusicCaps } from '../musicUi';

/**
 * Yayın: her kaydın yayın şartları, yayına alma, tek tık kaldırma, önceki yayına dönüş; ayrıca yalnız söz yayını.
 * Yalnız gerçek engeller (ör. ses yok) yayını durdurur; kaynak ve zamanlama isteğe bağlı eksik olarak altta listelenir.
 * İzin kaydı ve itiraz 2026-12-21'de kaldırıldı.
 */
export default function PublishTab({ work }: { work: Work }) {
  const { data: recordings = [] } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  return (
    <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))' }}>
      {recordings.map((r) => <RecordingPublish key={r.id} r={r} />)}
      <LyricsOnlyPublish work={work} />
    </Box>
  );
}

/** Düzenleyiciden ayrılmadan aynı yayın kontrollerini aç. Yalnız kaydedilmiş veri yayınlanır. */
export function QuickPublish({ work, summary, recording, disabled }: {
  work?: Work; summary?: Pick<WorkSummary, 'id' | 'title' | 'status'>; recording?: Recording; disabled?: boolean;
}) {
  const { canPublish: canRights } = useMusicCaps();
  const workId = summary?.id;
  const location = useLocation();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === location.key && !disabled;
  const detail = useQuery({
    queryKey: ['music', 'work', workId], queryFn: () => musicService.work(workId!), enabled: !!workId && open && canRights,
  });
  const selected = work ?? detail.data;
  if (!canRights || work?.status === 'archived' || (!work && !workId && !recording)) return null;
  const close = () => setOpenedAt(null);
  return (
    <>
      <PublishSwitch opensDialog disabled={disabled} onToggle={() => setOpenedAt(location.key)}
        live={(recording ?? work ?? summary)?.status === 'published'}
        label={recording ? recordingLabel(recording) : work?.title ?? summary?.title ?? 'Şarkı'} />
      {open && <Dialog open onClose={close} fullWidth maxWidth="md">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box component="span" sx={{ flex: 1, overflowWrap: 'anywhere' }}>{selected ? `${selected.title}: yayın` : 'Yayın'}</Box>
          <IconButton aria-label="Yayın kontrolünü kapat" onClick={close}><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {recording ? <RecordingPublish r={recording} /> : selected ? <PublishTab work={selected} />
            : detail.isError ? <Alert severity="error">{musicError(detail.error)}</Alert> : 'Şarkı yükleniyor…'}
        </DialogContent>
        <DialogActions><Button onClick={close}>{workId ? 'Listeye Dön' : 'Düzenlemeye Dön'}</Button></DialogActions>
      </Dialog>}
    </>
  );
}

/**
 * Şarkı sayfasının başlığı, her sekmede: ses ve söz tek düğmeyle yayınlanır. Yanındaki anahtar kaldırma ve ayrıntı penceresidir.
 * Birden çok yayınlanmamış kayıt varsa yalnız anahtar görünür, hangisi olacağı pencerede seçilir.
 */
export function SongPublish({ work, unsaved }: { work: Work; unsaved: boolean }) {
  const { canPublish: canRights } = useMusicCaps();
  const { data: recordings } = useQuery({ queryKey: ['music', 'recordings', work.id], queryFn: () => musicService.recordings(work.id) });
  const { data: versions } = useQuery({ queryKey: ['music', 'lyric-versions', work.id], queryFn: () => musicService.lyricVersions(work.id) });
  const publish = usePublishSong(work.id);
  if (!canRights || work.status === 'archived') return null;
  const plan = recordings && versions ? planSong(work, recordings, versions) : null;
  const empty = !!plan && !plan.recordings.length && plan.lyrics !== 'publish';
  const lyricsOnly = !!plan && !plan.recordings.length && plan.lyrics === 'publish';
  const live = !!plan && (plan.live || (lyricsOnly && !!work.lyricsPublishedAt));
  return (
    <>
      {work.status === 'published' || plan?.choose ? <QuickPublish work={work} disabled={unsaved || publish.isPending} /> : null}
      {plan?.choose ? null : (
        <Tooltip title={unsaved ? 'Önce değişiklikleri kaydedin' : empty ? 'Yayınlanacak hazır ses ya da söz yok'
          : lyricsOnly ? 'Şarkının sözünü yayınlar' : plan?.lyrics === 'publish' ? 'Ses ve sözü birlikte yayınlar' : ''}>
          <span>
            <Button variant="contained" disabled={!plan || empty || unsaved || publish.isPending} onClick={() => publish.mutate()}>
              {publish.isPending ? 'Yayınlanıyor…' : live ? 'Değişiklikleri Yayınla' : lyricsOnly ? 'Sözü Yayına Al' : 'Yayına Al'}
            </Button>
          </span>
        </Tooltip>
      )}
    </>
  );
}

/** Eksik şartın düzeltileceği yer: sekme ya da zamanlama editörü. */
function fixTarget(code: string, recordingId?: string): { label: string; to: string } | null {
  if ((code === 'timing_not_previewed' || code === 'timing_missing') && recordingId) {
    return { label: 'Zamanlamayı Aç', to: `/music/recordings/${recordingId}/timing` };
  }
  if (code === 'base_script_empty') return { label: 'Sözler', to: '?sekme=sozler' };
  if (code === 'audio_missing' || (code === 'lyrics_missing' && recordingId)) return { label: 'Kayıtlar', to: '?sekme=kayitlar' };
  if (code.startsWith('lyrics_') || code === 'pron_word_count') return { label: 'Sözler', to: '?sekme=sozler' };
  if (code === 'lyric_source') return { label: 'Kaynak', to: '?sekme=kaynak' };
  return null;
}

function GateItems({ items, recordingId, blocking, workId }: { workId?: string; items: GateCheck['missing']; recordingId?: string; blocking: boolean }) {
  return (
    <List dense disablePadding>
      {items.map((m) => {
        const fix = fixTarget(m.code, recordingId);
        return (
          <ListItem key={m.code + m.message} disableGutters
            secondaryAction={fix ? (
              <Button size="small" variant={blocking ? 'outlined' : 'text'} endIcon={<ArrowForwardIcon />} component={RouterLink} to={workId && fix.to.startsWith('?') ? '/music/works/' + workId + fix.to : fix.to}>
                {fix.label}
              </Button>
            ) : undefined}>
            <ListItemIcon sx={{ minWidth: 28 }}>
              {blocking ? <BlockIcon fontSize="small" color="error" /> : <MissingIcon fontSize="small" color="disabled" />}
            </ListItemIcon>
            <ListItemText primary={m.message} primaryTypographyProps={{ color: blocking ? 'text.primary' : 'text.secondary' }}
              sx={{ pr: fix ? 14 : 0 }} />
          </ListItem>
        );
      })}
    </List>
  );
}

function GateList({ check, recordingId, workId, live }: { live: boolean; workId?: string; check?: GateCheck; recordingId?: string }) {
  if (!check) return null;
  const warnings = check.warnings ?? [];
  return (
    <Box sx={{ mt: 2 }}>
      {check.ok ? (
        <Alert severity="success">{live ? 'Yayın için eksik yok.' : 'Yayına alınabilir.'}</Alert>
      ) : (
        <>
          <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>Yayını durduran ({check.missing.length})</Typography>
          <GateItems items={check.missing} workId={workId} recordingId={recordingId} blocking />
        </>
      )}
      {warnings.length ? (
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>İsteğe bağlı, yayını durdurmaz</Typography>
          <GateItems items={warnings} workId={workId} recordingId={recordingId} blocking={false} />
        </Box>
      ) : null}
    </Box>
  );
}

function History({ pub, onRollback, canRollback, busy }: {
  pub?: Publication; onRollback: (v: number) => void; canRollback: boolean; busy?: boolean;
}) {
  const [version, setVersion] = useState<number | ''>('');
  const [confirmVersion, setConfirmVersion] = useState<number | null>(null);
  if (!pub || pub.history.length === 0) return null;
  const older = pub.history.filter((h) => !h.current);
  return (
    <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>Yayınlanan sürümler</Typography>
      {pub.history.slice(0, 5).map((h) => (
        <Typography key={h.version} variant="body2" color={h.current ? 'text.primary' : 'text.secondary'}>
          Sürüm {h.version}, {fmtDateTime(h.publishedAt)}{h.current ? ' (şu an yayında)' : ''}
        </Typography>
      ))}
      {canRollback && older.length ? (
        <Stack direction="row" spacing={1} sx={{ mt: 1.25 }} alignItems="center">
          <TextField select size="small" label="Önceki sürüm" value={version} onChange={(e) => setVersion(Number(e.target.value))} sx={{ minWidth: 160 }}>
            {older.map((h) => <MenuItem key={h.version} value={h.version}>Sürüm {h.version}</MenuItem>)}
          </TextField>
          <Button size="small" variant="outlined" disabled={version === ''} onClick={() => version !== '' && setConfirmVersion(version)}>
            Bu Sürüme Dön
          </Button>
        </Stack>
      ) : null}
      <ConfirmDialog
        open={confirmVersion !== null}
        onClose={() => setConfirmVersion(null)}
        onConfirm={() => {
          if (confirmVersion !== null) {
            onRollback(confirmVersion);
            setConfirmVersion(null);
          }
        }}
        title="Önceki Sürüme Dön"
        message={`Sürüm ${confirmVersion ?? ''} yeniden yayınlanacak. Devam edilsin mi?`}
        confirmText="Yeniden Yayınla"
        severity="warning"
        loading={busy}
      />
    </Box>
  );
}

function ReasonDialog({ title, onClose, onConfirm, busy }: { title: string; onClose: () => void; onConfirm: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Dinleyicide çalma hemen durur, söz kaybolur. Gerekçe şarkının geçmişine yazılır.
        </Typography>
        <TextField label="Gerekçe" required fullWidth multiline minRows={2} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button color="error" variant="contained" disabled={!reason.trim() || busy} onClick={() => onConfirm(reason.trim())}>Yayından Kaldır</Button>
      </DialogActions>
    </Dialog>
  );
}

function RecordingPublish({ r }: { r: Recording }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canPublish: canRights } = useMusicCaps();
  const [asking, setAsking] = useState(false);
  const { data: check, isFetching, isError, refetch } = useQuery({ staleTime: 0, queryKey: ['music', 'gate', r.id, r.updatedAt], queryFn: () => musicService.publishCheck(r.id) });
  const { data: pub } = useQuery({ queryKey: ['music', 'publication', r.id, r.updatedAt], queryFn: () => musicService.publication(r.id) });
  const done = (msg: string) => async () => {
    setAsking(false);
    enqueueSnackbar(msg, { variant: 'success' });
    await qc.invalidateQueries({ queryKey: ['music'] });
  };
  const fail = (e: unknown) => enqueueSnackbar(musicError(e), { variant: 'error' });
  const publish = useMutation({ mutationFn: () => musicService.publish(r.id), onSuccess: done('Yayına alındı'), onError: fail });
  const unpublish = useMutation({ mutationFn: (reason: string) => musicService.unpublish(r.id, reason), onSuccess: done('Yayından kaldırıldı'), onError: fail });
  const rollback = useMutation({ mutationFn: (v: number) => musicService.rollback(r.id, v), onSuccess: done('Önceki sürüm yayında'), onError: fail });
  const live = r.status === 'published';
  const busy = publish.isPending || unpublish.isPending || rollback.isPending;
  const canPublish = !!check?.ok && !isFetching && !isError;

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Typography fontWeight={700}>{recordingLabel(r)}</Typography>
          {canRights && live ? null : <RecordingStatusChip status={r.status} />}
        </Stack>
        {canRights ? (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {live && check?.ok && <Button size="small" variant="outlined" disabled={busy || !canPublish} onClick={() => publish.mutate()}>
              Yeniden Yayınla
            </Button>}
            <PublishSwitch live={live} label={recordingLabel(r) + ' yayını'} busy={busy}
              disabled={(!live && !canPublish)}
              onToggle={() => live ? setAsking(true) : publish.mutate()} />
          </Stack>
        ) : null}
      </Stack>
      {r.status === 'published' ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Ses, söz ve zamanlamada yaptığınız değişiklik “Yeniden Yayınla” dediğinizde dinleyiciye ulaşır.
        </Typography>
      ) : null}
      {isError && <Alert severity="error" action={<Button onClick={() => void refetch()}>Tekrar Dene</Button>}>Yayın şartları alınamadı.</Alert>}
      <GateList live={live} check={check} workId={r.workId} recordingId={r.id} />
      <History pub={pub} canRollback={canRights} onRollback={(v) => rollback.mutate(v)} busy={busy} />
      {!canRights ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Yayına almak için yayın yetkisi gerekir.</Typography> : null}
      {asking ? <ReasonDialog title="Kaydı Yayından Kaldır" busy={unpublish.isPending} onClose={() => setAsking(false)} onConfirm={(x) => unpublish.mutate(x)} /> : null}
    </Paper>
  );
}

function LyricsOnlyPublish({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canPublish: canRights } = useMusicCaps();
  const [asking, setAsking] = useState(false);
  const { data: check, isFetching, isError, refetch } = useQuery({ staleTime: 0, queryKey: ['music', 'lyrics-gate', work.id, work.updatedAt], queryFn: () => musicService.lyricsPublishCheck(work.id) });
  const { data: pub, isError: pubError, refetch: reloadPub } = useQuery({ queryKey: ['music', 'lyrics-pub', work.id, work.updatedAt], queryFn: () => musicService.lyricsPublication(work.id) });
  const done = (msg: string) => async () => {
    setAsking(false);
    enqueueSnackbar(msg, { variant: 'success' });
    await qc.invalidateQueries({ queryKey: ['music'] });
  };
  const fail = (e: unknown) => enqueueSnackbar(musicError(e), { variant: 'error' });
  const publish = useMutation({ mutationFn: () => musicService.publishLyrics(work.id), onSuccess: done('Söz yayında'), onError: fail });
  const unpublish = useMutation({ mutationFn: (reason: string) => musicService.unpublishLyrics(work.id, reason), onSuccess: done('Söz yayından kaldırıldı'), onError: fail });
  const live = pub?.status === 'published';
  const busy = publish.isPending || unpublish.isPending;
  const canPublish = !!check?.ok && !isFetching && !isError;

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
        <Box>
          <Typography fontWeight={700}>Yalnız Söz Yayını</Typography>
          <Typography variant="body2" color="text.secondary">
            Sesi olmayan şarkının sözü de uygulamada okunabilir.
          </Typography>
        </Box>
        {canRights ? (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {live && check?.ok && <Button size="small" variant="outlined" disabled={busy || !canPublish} onClick={() => publish.mutate()}>
              Yeniden Yayınla
            </Button>}
            <PublishSwitch live={live} label="Söz yayını" busy={busy}
              disabled={!pub || pubError || (!live && !canPublish)}
              onToggle={() => live ? setAsking(true) : publish.mutate()} />
          </Stack>
        ) : null}
      </Stack>
      {pubError && <Alert severity="error" action={<Button onClick={() => void reloadPub()}>Tekrar Dene</Button>}>Sözün yayın durumu alınamadı.</Alert>}
      {isError && <Alert severity="error" action={<Button onClick={() => void refetch()}>Tekrar Dene</Button>}>Yayın şartları alınamadı.</Alert>}
      <GateList live={live} check={check} workId={work.id} />
      <History pub={pub} canRollback={false} onRollback={() => undefined} />
      {asking ? <ReasonDialog title="Sözü Yayından Kaldır" busy={unpublish.isPending} onClose={() => setAsking(false)} onConfirm={(x) => unpublish.mutate(x)} /> : null}
    </Paper>
  );
}
