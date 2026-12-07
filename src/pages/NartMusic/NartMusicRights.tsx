import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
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

  const Row = ({ i, detail }: { i: AttentionItem; detail: string }) => (
    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 1 }}>
      <Box>
        <Typography fontWeight={600}>{i.workTitle}</Typography>
        <Typography variant="body2" color="text.secondary">{detail}</Typography>
      </Box>
      <Button size="small" onClick={() => open(i)}>Aç</Button>
    </Stack>
  );

  return (
    <PageContainer>
      <PageHeader title="Hak Kontrolü" subtitle="Hak kaydı eksik ya da süresi dolmak üzere olan kayıtlar ve açık itirazlar." loading={isLoading} />
      {error ? <Alert severity="error" sx={{ mb: 3 }}>{musicError(error, 'NartMusic servisine ulaşılamadı')}</Alert> : null}
      {data ? (
        <Stack spacing={3}>
          <PageSection title={`Hakkı eksik yayındaki kayıt (${data.publishedWithoutRights.length})`}>
            {data.publishedWithoutRights.length === 0 ? <Typography color="text.secondary">Yok.</Typography> : null}
            {data.publishedWithoutRights.map((i) => (
              <Row key={i.recordingId} i={i}
                detail={`Hak durumu: ${RIGHTS_STATUS_LABEL[i.detail as RightsStatus] ?? i.detail}${i.date ? `, geçerlilik ${fmtDate(i.date)}` : ''}. Dinleyici bu kaydı açamıyor; izni yenileyin ya da yayından kaldırın.`} />
            ))}
          </PageSection>
          <PageSection title={`İzni 30 gün içinde dolan kayıt (${data.expiringSoon.length})`}>
            {data.expiringSoon.length === 0 ? <Typography color="text.secondary">Yok.</Typography> : null}
            {data.expiringSoon.map((i) => (
              <Row key={i.recordingId} i={i} detail={`${i.detail ? `${i.detail}, ` : ''}son gün ${fmtDate(i.date)}`} />
            ))}
          </PageSection>
          <PageSection title={`Açık itiraz (${data.openDisputes.length})`}>
            {data.openDisputes.length === 0 ? <Typography color="text.secondary">Yok.</Typography> : null}
            <Stack spacing={1.5}>
              {data.openDisputes.map((d) => <DisputeRow key={d.id} d={d} onDecide={() => setDeciding(d)} />)}
            </Stack>
          </PageSection>
          <PageSection title={`Sesi hazır, hakkı girilmemiş kayıt (${data.missingRights.length})`}>
            {data.missingRights.length === 0 ? <Typography color="text.secondary">Yok.</Typography> : null}
            {data.missingRights.map((i) => (
              <Row key={i.recordingId} i={i} detail={`Hak durumu: ${RIGHTS_STATUS_LABEL[i.detail as RightsStatus] ?? i.detail}`} />
            ))}
          </PageSection>
        </Stack>
      ) : null}
      {deciding ? <DecideDialog d={deciding} onClose={() => setDeciding(null)} /> : null}
    </PageContainer>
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
        <Stack direction="row" spacing={1} alignItems="flex-start">
          {d.workId ? <Button size="small" onClick={() => navigate(`/music/works/${d.workId}?sekme=yayin`)}>Şarkıyı Aç</Button> : null}
          {canRights ? <Button size="small" variant="outlined" onClick={onDecide}>Karar Ver</Button> : null}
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
