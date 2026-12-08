import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import {
  DISPUTE_DECISION_LABEL, musicError, musicService, RIGHTS_STATUS_LABEL, RIGHTS_SUBJECT_LABEL,
  type AttentionItem, type Dispute, type DisputeDecision, type RightsStatus,
} from '../../services/musicService';
import { fmtDate, useMusicCaps } from './musicUi';

/**
 * NartMusic › Hak Kontrolü: hakkı eksik yayındaki kayıt, 30 gün içinde dolan izin, hakkı girilmemiş kayıt, açık itiraz.
 * Hukuki görüş değildir; izin metinleri yayından önce avukata onaylatılır.
 */
export default function NartMusicRights() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ['music', 'rights-attention'], queryFn: () => musicService.rightsAttention() });
  const [deciding, setDeciding] = useState<Dispute | null>(null);
  const open = (i: AttentionItem) => navigate(`/music/works/${i.workId}?sekme=kaynak`);
  const status = (i: AttentionItem) => RIGHTS_STATUS_LABEL[i.detail as RightsStatus] ?? i.detail;

  const sections = data ? [
    {
      key: 'published', tone: 'error.main', items: data.publishedWithoutRights,
      title: 'Yayında ama geçerli izni yok',
      hint: 'Dinleyici bu kayıtları açamıyor. İzni yenileyin ya da kaydı yayından kaldırın.',
      detail: (i: AttentionItem) => `Hak durumu: ${status(i)}${i.date ? `, geçerlilik ${fmtDate(i.date)}` : ''}`,
    },
    {
      key: 'expiring', tone: 'warning.dark', items: data.expiringSoon,
      title: 'İzni 30 gün içinde doluyor',
      hint: 'Süre dolunca kayıt dinleyiciden kendiliğinden çekilir.',
      detail: (i: AttentionItem) => `${i.detail ? `${i.detail}, ` : ''}son gün ${fmtDate(i.date)}`,
    },
    {
      key: 'missing', tone: 'text.primary', items: data.missingRights,
      title: 'Sesi hazır, hak kaydı girilmedi',
      hint: 'Hak kaydı girilmeden yayına alınamaz.',
      detail: (i: AttentionItem) => `Hak durumu: ${status(i)}`,
    },
  ] : [];
  const empty = !!data && data.openDisputes.length === 0 && sections.every((x) => x.items.length === 0);

  return (
    <PageContainer>
      <PageHeader title="Hak Kontrolü" subtitle="Hak kaydı eksik ya da süresi dolmak üzere olan kayıtlar ve itirazlar." loading={isLoading} />
      {error ? <Alert severity="error" sx={{ mb: 3 }}>{musicError(error, 'NartMusic servisine ulaşılamadı')}</Alert> : null}
      {empty ? <Alert severity="success" sx={{ mb: 3 }}>Bekleyen hak işi yok.</Alert> : null}
      {data ? (
        <Stack spacing={3}>
          {data.openDisputes.length ? (
            <Box>
              <SectionTitle title="Açık itiraz" count={data.openDisputes.length} tone="error.main"
                hint="Karar verilene kadar itiraz edilen kayıt yeniden yayına alınamaz." />
              <Stack spacing={1.5}>
                {data.openDisputes.map((d) => <DisputeRow key={d.id} d={d} onDecide={() => setDeciding(d)} />)}
              </Stack>
            </Box>
          ) : null}
          {sections.filter((x) => x.items.length).map((x) => (
            <Box key={x.key}>
              <SectionTitle title={x.title} count={x.items.length} tone={x.tone} hint={x.hint} />
              <Paper variant="outlined">
                {x.items.map((i, k) => (
                  <Stack key={`${i.recordingId}-${k}`} direction="row" alignItems="center" spacing={2} onClick={() => open(i)}
                    sx={{ px: 2.5, py: 1.5, cursor: 'pointer', borderTop: k ? 1 : 0, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography fontWeight={600} noWrap>{i.workTitle}</Typography>
                      <Typography variant="body2" color="text.secondary">{x.detail(i)}</Typography>
                    </Box>
                    <Button size="small" onClick={(e) => { e.stopPropagation(); open(i); }}>Hak Kaydına Git</Button>
                  </Stack>
                ))}
              </Paper>
            </Box>
          ))}
          <ClosedDisputes />
        </Stack>
      ) : null}
      {deciding ? <DecideDialog d={deciding} onClose={() => setDeciding(null)} /> : null}
    </PageContainer>
  );
}

function SectionTitle({ title, count, tone, hint }: { title: string; count: number; tone: string; hint: string }) {
  return (
    <Box sx={{ mb: 1.25 }}>
      <Stack direction="row" spacing={1} alignItems="baseline">
        <Typography variant="subtitle1" fontWeight={600}>{title}</Typography>
        <Typography fontWeight={700} sx={{ color: tone }}>{count}</Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary">{hint}</Typography>
    </Box>
  );
}

/** Sonuçlanan itirazlar: kayıt için geçmiş; varsayılan kapalı, açılınca yüklenir. */
function ClosedDisputes() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data = [], isLoading } = useQuery({
    queryKey: ['music', 'disputes', 'all'], queryFn: () => musicService.disputes({}), enabled: open,
  });
  const closed = data.filter((d) => d.decision !== 'open');
  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} onClick={() => setOpen((v) => !v)} sx={{ cursor: 'pointer', width: 'fit-content' }}>
        <Typography variant="subtitle1" fontWeight={600}>Sonuçlanan itirazlar</Typography>
        <ExpandIcon sx={{ color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </Stack>
      {open ? (
        <Paper variant="outlined" sx={{ mt: 1.25 }}>
          {isLoading ? <Box sx={{ p: 2 }}><Typography color="text.secondary">Yükleniyor</Typography></Box> : null}
          {!isLoading && closed.length === 0 ? <Box sx={{ p: 2 }}><Typography color="text.secondary">Sonuçlanan itiraz yok.</Typography></Box> : null}
          {closed.map((d, k) => (
            <Stack key={d.id} direction="row" spacing={2} alignItems="center"
              sx={{ px: 2.5, py: 1.5, borderTop: k ? 1 : 0, borderColor: 'divider', cursor: d.workId ? 'pointer' : 'default' }}
              onClick={() => d.workId && navigate(`/music/works/${d.workId}?sekme=kaynak`)}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontWeight={600}>{d.workTitle ?? 'Şarkı'}: {RIGHTS_SUBJECT_LABEL[d.subjectType]}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {d.complainant}, {fmtDate(d.receivedAt)}. {d.reason}
                </Typography>
                {d.decisionNote ? <Typography variant="body2" sx={{ mt: 0.25 }}>Karar notu: {d.decisionNote}</Typography> : null}
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                <Typography variant="body2" fontWeight={600}>{DISPUTE_DECISION_LABEL[d.decision]}</Typography>
                <Typography variant="caption" color="text.secondary">{fmtDate(d.decidedAt)}</Typography>
              </Box>
            </Stack>
          ))}
        </Paper>
      ) : null}
    </Box>
  );
}

function DisputeRow({ d, onDecide }: { d: Dispute; onDecide: () => void }) {
  const navigate = useNavigate();
  const { canRights } = useMusicCaps();
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
        <Box>
          <Typography fontWeight={600}>{d.workTitle ?? 'Şarkı'}: {RIGHTS_SUBJECT_LABEL[d.subjectType]}</Typography>
          <Typography variant="body2" color="text.secondary">{d.complainant}, {fmtDate(d.receivedAt)}</Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>{d.reason}</Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
          {d.workId ? <Button size="small" onClick={() => navigate(`/music/works/${d.workId}?sekme=kaynak`)}>Şarkıyı Aç</Button> : null}
          {canRights ? <Button size="small" variant="contained" onClick={onDecide}>Karar Ver</Button> : null}
        </Stack>
      </Stack>
    </Paper>
  );
}

function DecideDialog({ d, onClose }: { d: Dispute; onClose: () => void }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [decision, setDecision] = useState<DisputeDecision>('upheld');
  const [note, setNote] = useState('');
  const save = useMutation({
    mutationFn: () => musicService.decideDispute(d.id, decision, note.trim()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['music'] }); enqueueSnackbar('Karar kaydedildi', { variant: 'success' }); onClose(); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>İtiraz Kararı</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2">{d.complainant}: {d.reason}</Typography>
          <TextField select label="Karar" value={decision} onChange={(e) => setDecision(e.target.value as DisputeDecision)}>
            {(['upheld', 'rejected', 'withdrawn'] as DisputeDecision[]).map((k) => <MenuItem key={k} value={k}>{DISPUTE_DECISION_LABEL[k]}</MenuItem>)}
          </TextField>
          {decision === 'upheld' ? (
            <Alert severity="warning">Karar yayını kendiliğinden kaldırmaz. Kayıt yayındaysa şarkının Yayın sekmesinden kaldırın.</Alert>
          ) : null}
          <TextField label="Karar notu" required multiline minRows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!note.trim() || save.isPending} onClick={() => save.mutate()}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}
