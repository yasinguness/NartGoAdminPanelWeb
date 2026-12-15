import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Paper,
  Stack, Switch, TextField, Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import EventStatusChip from '../../../components/event/EventStatusChip';
import { ConfirmDialog } from '../../../components/Feedback';
import { useEventCache, useEventOrders } from '../../../hooks/useEventData';
import { adminOperationsService } from '../../../services/admin/adminOperationsService';
import { eventService } from '../../../services/event/eventService';
import { useAuthStore } from '../../../store/authStore';
import { EventResponseDTO, EventStatus } from '../../../types/events/eventModel';
import { apiErrorMessage } from '../../../utils/apiError';
import { eventSaleKind } from '../../../utils/eventStatus';
import { summarizeOrders } from '../orders';
import { SectionProps } from '../sections';

type Action = 'pause' | 'resume' | 'complete' | 'private' | 'registration';

const STATUS_TEXT: Record<EventStatus, string> = {
  [EventStatus.ACTIVE]: 'Etkinlik uygulamada ve web sitesinde görünüyor.',
  [EventStatus.PASSIVE]: 'Etkinlik yayından kaldırılmış, kayıt ve satış kapalı.',
  [EventStatus.COMPLETED]: 'Etkinlik tamamlandı olarak işaretlenmiş.',
  [EventStatus.CANCELLED]: 'Etkinlik iptal edilmiş. Bu durum geri alınamaz.',
};

export default function SettingsSection({ event }: SectionProps) {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const cache = useEventCache(event.id);
  const userId = useAuthStore(s => s.user?.id);
  const orders = useEventOrders(event.id);

  const [busy, setBusy] = useState<Action | null>(null);
  const [confirm, setConfirm] = useState<'pause' | 'complete' | null>(null);
  const [dialog, setDialog] = useState<'cancel' | 'delete' | null>(null);

  const cancelled = event.status === EventStatus.CANCELLED;
  const active = event.status === EventStatus.ACTIVE;
  const sellsHere = eventSaleKind(event) === 'nartgo';
  // Silmek iade başlatmaz: ödenmiş siparişi olan etkinlik önce iptal edilir.
  const paidOrders = orders.data ? summarizeOrders(orders.data).byGroup.paid : 0;

  const run = async (action: Action, request: () => Promise<unknown>, change: Partial<EventResponseDTO>, message: string) => {
    setBusy(action);
    try {
      await request();
      cache.apply(change);
      enqueueSnackbar(message, { variant: 'success' });
      setConfirm(null);
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Değişiklik kaydedilemedi'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const pause = () => run('pause', () => adminOperationsService.pauseEvent(event.id),
    { status: EventStatus.PASSIVE, isRegistrationOpen: false }, 'Etkinlik yayından kaldırıldı');
  const resume = () => run('resume', () => adminOperationsService.resumeEvent(event.id),
    { status: EventStatus.ACTIVE, isRegistrationOpen: true }, 'Etkinlik yayına alındı');
  const complete = () => run('complete', () => eventService.updateEventStatus(event.id, EventStatus.COMPLETED),
    { status: EventStatus.COMPLETED }, 'Etkinlik tamamlandı olarak işaretlendi');

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="subtitle1" component="h2" fontWeight={600} gutterBottom>Yayın durumu</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <Box sx={{ flex: 1 }}>
            <EventStatusChip event={event} />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{STATUS_TEXT[event.status]}</Typography>
          </Box>
          {active && (
            <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1}>
              <Button variant="outlined" disabled={!!busy} onClick={() => setConfirm('complete')}>Tamamlandı İşaretle</Button>
              <Button variant="outlined" disabled={!!busy} onClick={() => setConfirm('pause')}>Yayından Kaldır</Button>
            </Stack>
          )}
          {(event.status === EventStatus.PASSIVE || event.status === EventStatus.COMPLETED) && (
            <Button variant="contained" disabled={!!busy} onClick={() => { void resume(); }}>Yayına Al</Button>
          )}
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ px: { xs: 2, sm: 3 }, py: 1 }}>
        <ToggleRow title="Herkese açık" checked={!event.isPrivate} disabled={cancelled || !!busy}
          description="Kapatılırsa etkinlik arama ve keşfette görünmez, yalnız bağlantısı olanlar açar."
          onChange={open => { void run('private', () => eventService.updateEventFields(event.id, { isPrivate: !open }), { isPrivate: !open }, open ? 'Etkinlik herkese açıldı' : 'Etkinlik gizlendi'); }} />
        <ToggleRow divided title={sellsHere ? 'Bilet satışı açık' : 'Kayıt açık'} checked={event.isRegistrationOpen !== false} disabled={!active || !!busy}
          description={sellsHere ? 'Kapatılırsa yeni bilet alınamaz, alınmış biletler geçerli kalır.' : 'Kapatılırsa yeni katılımcı eklenemez, kayıtlı olanlar kalır.'}
          onChange={open => { void run('registration', () => eventService.updateEventFields(event.id, { isRegistrationOpen: open }), { isRegistrationOpen: open }, open ? 'Açıldı' : 'Kapatıldı'); }} />
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="subtitle1" component="h2" fontWeight={600}>İptal ve silme</Typography>
        <Stack spacing={2} sx={{ mt: 2 }}>
          <DangerRow text="İptal edilen etkinliğin biletleri geçersiz olur ve kartla ödeyenler için iade başlatılır."
            action={<Button variant="outlined" color="error" disabled={cancelled} onClick={() => setDialog('cancel')}>Etkinliği İptal Et</Button>} />
          <DangerRow
            text={paidOrders > 0
              ? `${paidOrders} ödenmiş sipariş var. Silmek iade başlatmadığı için önce etkinliği iptal edin.`
              : 'Deneme ya da yanlış açılmış kayıtlar için. Açıklama ve görseller de silinir.'}
            action={<Button color="error" disabled={orders.isLoading || paidOrders > 0} onClick={() => setDialog('delete')}>Etkinliği Sil</Button>} />
        </Stack>
      </Paper>

      <ConfirmDialog open={confirm === 'pause'} onClose={() => setConfirm(null)} onConfirm={() => { void pause(); }} loading={busy === 'pause'}
        title="Etkinliği Yayından Kaldır" cancelText="Vazgeç" confirmText="Yayından Kaldır"
        message="Etkinlik uygulamada ve web sitesinde görünmez, kayıt ve satış kapanır. Alınmış biletler geçerli kalır. İstediğiniz zaman yeniden yayına alabilirsiniz." />
      <ConfirmDialog open={confirm === 'complete'} onClose={() => setConfirm(null)} onConfirm={() => { void complete(); }} loading={busy === 'complete'}
        title="Tamamlandı Olarak İşaretle" cancelText="Vazgeç" confirmText="İşaretle"
        message="Etkinlik geçmiş etkinlikler arasına taşınır. Gerekirse yeniden yayına alabilirsiniz." />

      {dialog === 'cancel' && (
        <CancelDialog event={event} onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); cache.apply({ status: EventStatus.CANCELLED, isRegistrationOpen: false }); enqueueSnackbar('Etkinlik iptal edildi', { variant: 'success' }); }} />
      )}
      {dialog === 'delete' && userId && (
        <DeleteDialog event={event} userId={userId} onClose={() => setDialog(null)}
          onDone={() => { cache.remove(); enqueueSnackbar('Etkinlik silindi', { variant: 'success' }); navigate('/events', { replace: true }); }} />
      )}
    </Stack>
  );
}

function ToggleRow({ title, description, checked, disabled, divided, onChange }: {
  title: string; description: string; checked: boolean; disabled: boolean; divided?: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <Stack direction="row" spacing={2} alignItems="center" sx={{ py: 1.5, borderTop: divided ? 1 : 0, borderColor: 'divider' }}>
      <Box sx={{ flex: 1 }}>
        <Typography variant="body1" fontWeight={500}>{title}</Typography>
        <Typography variant="body2" color="text.secondary">{description}</Typography>
      </Box>
      <Switch checked={checked} disabled={disabled} inputProps={{ 'aria-label': title }} onChange={e => onChange(e.target.checked)} />
    </Stack>
  );
}

function DangerRow({ text, action }: { text: string; action: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{text}</Typography>
      <Box sx={{ flexShrink: 0 }}>{action}</Box>
    </Stack>
  );
}

function CancelDialog({ event, onClose, onDone }: { event: EventResponseDTO; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await adminOperationsService.cancelEvent(event.id, { reason: reason.trim() });
      onDone();
    } catch (e) {
      setError(apiErrorMessage(e, 'Etkinlik iptal edilemedi. Tekrar deneyin.'));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Etkinliği İptal Et</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          "{event.name}" iptal edilecek. Bütün biletler geçersiz olur ve bilet sahiplerine haber verilir. Kartla ödeyenler
          için iade başlatılır, havaleyle ödeyenlere iadeyi sizin yapmanız gerekir. Bu işlem geri alınamaz.
        </DialogContentText>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField fullWidth autoFocus multiline minRows={2} label="İptal nedeni" value={reason} disabled={saving} onChange={e => setReason(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Vazgeç</Button>
        <Button color="error" variant="contained" disabled={saving || !reason.trim()} onClick={() => { void submit(); }}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>Etkinliği İptal Et</Button>
      </DialogActions>
    </Dialog>
  );
}

function DeleteDialog({ event, userId, onClose, onDone }: { event: EventResponseDTO; userId: string; onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await eventService.deleteEvent(userId, event.id);
      onDone();
    } catch (e) {
      setError(apiErrorMessage(e, 'Etkinlik silinemedi. Tekrar deneyin.'));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Etkinliği Sil</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          Bu işlem geri alınamaz. Onaylamak için etkinliğin adını yazın: <strong>{event.name}</strong>
        </DialogContentText>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField fullWidth autoFocus label="Etkinlik adı" value={typed} disabled={saving} onChange={e => setTyped(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Vazgeç</Button>
        <Button color="error" variant="contained" disabled={saving || typed.trim() !== event.name.trim()} onClick={() => { void submit(); }}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>Etkinliği Sil</Button>
      </DialogActions>
    </Dialog>
  );
}
