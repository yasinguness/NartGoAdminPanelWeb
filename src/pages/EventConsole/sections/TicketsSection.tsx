import { useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton,
  InputAdornment, LinearProgress, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import { Add as AddIcon, ConfirmationNumberOutlined as TicketIcon, DeleteOutline as DeleteIcon, EditOutlined as EditIcon } from '@mui/icons-material';
import { DateTimePicker, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useQueryClient } from '@tanstack/react-query';
import { tr } from 'date-fns/locale';
import { useSnackbar } from 'notistack';
import { EmptyState } from '../../../components/Data';
import { ConfirmDialog } from '../../../components/Feedback';
import { eventKeys, useEventCache, useEventTicketTypes } from '../../../hooks/useEventData';
import { adminOperationsService } from '../../../services/admin/adminOperationsService';
import { ticketService } from '../../../services/ticket/ticketService';
import { EventResponseDTO } from '../../../types/events/eventModel';
import { TicketTypeResponse, TicketTypeStatus } from '../../../types/tickets/ticketTypes';
import { apiErrorMessage } from '../../../utils/apiError';
import { eventZoneLabel, formatEventDateTime, parseDate } from '../../../utils/dateUtils';
import { eventPhase } from '../../../utils/eventStatus';
import { fromPickerDate, toPickerDate } from '../../../utils/zonedTime';
import { formatMoney } from '../../../utils/money';
import { SectionProps } from '../sections';
import { Metric, SectionError, SectionListSkeleton } from './_shared';

function ticketState(t: TicketTypeResponse): { label: string; color: 'success' | 'warning' | 'error' | 'default' } {
  if (t.status === TicketTypeStatus.ARCHIVED) return { label: 'Arşivde', color: 'default' };
  if (t.status === TicketTypeStatus.INACTIVE) return { label: 'Satışta Değil', color: 'default' };
  if (t.capacityTotal > 0 && t.availableCapacity <= 0) return { label: 'Tükendi', color: 'error' };
  const now = Date.now();
  const start = parseDate(t.saleStartAt);
  const end = parseDate(t.saleEndAt);
  if (start && start.getTime() > now) return { label: 'Satış Başlamadı', color: 'warning' };
  if (end && end.getTime() < now) return { label: 'Satış Bitti', color: 'default' };
  return { label: 'Satışta', color: 'success' };
}

export default function TicketsSection({ event }: SectionProps) {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const cache = useEventCache(event.id);
  const query = useEventTicketTypes(event.id);
  const [editing, setEditing] = useState<TicketTypeResponse | 'new' | null>(null);
  const [deleting, setDeleting] = useState<TicketTypeResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const types = (query.data ?? []).filter(t => t.status !== TicketTypeStatus.ARCHIVED);
  const currency = types[0]?.currency ?? event.currency;
  const sum = (pick: (t: TicketTypeResponse) => number) => types.reduce((total, t) => total + (pick(t) || 0), 0);

  /** Etkinlik kapasitesi bilet tiplerinin toplamıdır; her değişiklikten sonra eşitlenir. */
  const syncCapacity = async () => {
    const fresh = (await ticketService.getEventTicketTypes(event.id)).data ?? [];
    queryClient.setQueryData(eventKeys.ticketTypes(event.id), fresh);
    const total = fresh.filter(t => t.status !== TicketTypeStatus.ARCHIVED).reduce((s, t) => s + (t.capacityTotal || 0), 0);
    if (total < 1 || total === event.maxParticipants) return;
    await adminOperationsService.updateEventCapacity(event.id, { maxParticipants: total, reason: 'Bilet tiplerinin toplamı' });
    cache.apply({ maxParticipants: total });
  };

  const afterChange = async (message: string) => {
    enqueueSnackbar(message, { variant: 'success' });
    try {
      await syncCapacity();
    } catch (error) {
      void query.refetch();
      enqueueSnackbar(apiErrorMessage(error, 'Etkinlik kapasitesi bilet toplamına eşitlenemedi'), { variant: 'warning' });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await ticketService.deleteTicketType(deleting.id);
      setDeleting(null);
      await afterChange('Bilet tipi silindi');
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Bilet tipi silinemedi'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) return <SectionListSkeleton rows={4} />;
  if (query.isError) return <SectionError title="Bilet tipleri yüklenemedi" error={query.error} onRetry={() => { void query.refetch(); }} />;

  const addButton = (
    <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>Yeni Bilet Tipi</Button>
  );
  const saleDate = (iso: string) => formatEventDateTime(iso, event.eventTimeZone, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  return (
    <Stack spacing={2} useFlexGap>
      {types.length === 0 ? (
        <Paper variant="outlined">
          <EmptyState icon={<TicketIcon />} title="Henüz bilet tipi yok"
            description="Tam, öğrenci ya da VIP gibi bilet tipleri ekleyin. Her tipin fiyatı ve kapasitesi ayrıdır." action={addButton} />
        </Paper>
      ) : (
        <>
          <Grid container spacing={2}>
            <Metric md={4} label="Satılan" value={sum(t => t.capacitySold)} />
            <Metric md={4} label="Toplam kapasite" value={sum(t => t.capacityTotal)} />
            <Metric md={4} label="Kalan" value={sum(t => t.availableCapacity)} />
          </Grid>
          <Stack direction="row" justifyContent="flex-end">{addButton}</Stack>
          <Paper variant="outlined">
            {types.map((t, i) => {
              const state = ticketState(t);
              return (
                <Box key={t.id} sx={{
                  display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', p: 2,
                  borderTop: i > 0 ? 1 : 0, borderColor: 'divider',
                }}>
                  <Box sx={{ flex: '1 1 260px', minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                      <Typography fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>{t.name}</Typography>
                      <Chip size="small" variant="outlined" label={state.label} color={state.color} />
                    </Stack>
                    {t.description && <Typography variant="body2" color="text.secondary">{t.description}</Typography>}
                    {t.saleStartAt && t.saleEndAt && (
                      <Typography variant="caption" color="text.secondary">Satış: {saleDate(t.saleStartAt)} ile {saleDate(t.saleEndAt)} arası</Typography>
                    )}
                  </Box>
                  <Box sx={{ width: 160 }}>
                    <Typography variant="body2">{t.capacitySold} / {t.capacityTotal} satıldı</Typography>
                    <LinearProgress variant="determinate" aria-label={`${t.name} satış oranı`} sx={{ mt: 0.5, height: 6, borderRadius: 1 }}
                      value={t.capacityTotal > 0 ? Math.min(100, (t.capacitySold / t.capacityTotal) * 100) : 0} />
                  </Box>
                  <Typography fontWeight={600} sx={{ width: 90, textAlign: 'right' }}>
                    {t.basePrice > 0 ? formatMoney(t.basePrice, t.currency) : 'Ücretsiz'}
                  </Typography>
                  <Stack direction="row">
                    <IconButton aria-label={`${t.name} düzenle`} onClick={() => setEditing(t)}><EditIcon fontSize="small" /></IconButton>
                    <Tooltip title={t.capacitySold > 0 ? 'Satışı olan bilet tipi silinemez' : ''}>
                      <span>
                        <IconButton aria-label={`${t.name} sil`} color="error" disabled={t.capacitySold > 0} onClick={() => setDeleting(t)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </Box>
              );
            })}
          </Paper>
        </>
      )}

      {editing && (
        <TicketTypeDialog event={event} ticket={editing === 'new' ? null : editing} currency={currency}
          onClose={() => setEditing(null)}
          onSaved={isNew => { setEditing(null); void afterChange(isNew ? 'Bilet tipi eklendi' : 'Bilet tipi güncellendi'); }} />
      )}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => { void remove(); }} loading={busy} severity="error"
        title="Bilet Tipini Sil" message={`"${deleting?.name ?? ''}" silinecek. Bu işlem geri alınamaz.`} confirmText="Sil" cancelText="Vazgeç" />
    </Stack>
  );
}

function TicketTypeDialog({ event, ticket, currency, onClose, onSaved }: {
  event: EventResponseDTO; ticket: TicketTypeResponse | null; currency?: string;
  onClose: () => void; onSaved: (isNew: boolean) => void;
}) {
  const zone = event.eventTimeZone;
  const [name, setName] = useState(ticket?.name ?? '');
  const [description, setDescription] = useState(ticket?.description ?? '');
  const [price, setPrice] = useState(ticket ? String(ticket.basePrice).replace('.', ',') : '');
  const [capacity, setCapacity] = useState(ticket ? String(ticket.capacityTotal) : '');
  const [saleStart, setSaleStart] = useState<Date | null>(() => toPickerDate(ticket?.saleStartAt ?? new Date().toISOString(), zone));
  const [saleEnd, setSaleEnd] = useState<Date | null>(() => toPickerDate(
    // Etkinlik başladıysa satış ancak bitişe kadar sürebilir.
    ticket?.saleEndAt ?? (eventPhase(event) === 'ongoing' ? event.endTime ?? event.eventTime : event.eventTime), zone));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const priceValue = price.trim() === '' ? NaN : Number(price.trim().replace(',', '.'));
  const capacityValue = Number(capacity);
  const taken = (ticket?.capacitySold ?? 0) + (ticket?.capacityReserved ?? 0);
  const validDate = (d: Date | null): d is Date => !!d && !Number.isNaN(d.getTime());
  const errors = {
    name: name.trim() ? '' : 'Bilet adını yazın.',
    price: priceValue >= 0 ? '' : 'Fiyat yazın. Ücretsiz bilet için 0 yazın.',
    capacity: !Number.isInteger(capacityValue) || capacityValue < 1 ? 'En az 1 yazın.'
      : capacityValue < taken ? `${taken} bilet satılmış ya da ayrılmış, kapasite bundan az olamaz.` : '',
    saleStart: validDate(saleStart) ? '' : 'Satışın başlayacağı tarihi girin.',
    saleEnd: !validDate(saleEnd) ? 'Satışın biteceği tarihi girin.'
      : validDate(saleStart) && saleEnd <= saleStart ? 'Satış bitişi başlangıçtan sonra olmalı.' : '',
  };
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : '');

  const save = async () => {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || !validDate(saleStart) || !validDate(saleEnd)) return;
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        eventId: event.id, name: name.trim(), description: description.trim(), basePrice: priceValue,
        capacityTotal: capacityValue, currency: ticket?.currency ?? currency ?? 'TRY',
        saleStartAt: fromPickerDate(saleStart, zone), saleEndAt: fromPickerDate(saleEnd, zone),
      };
      if (ticket) await ticketService.updateTicketType(ticket.id, payload);
      else await ticketService.createTicketType(payload);
      onSaved(!ticket);
    } catch (error) {
      setSaveError(apiErrorMessage(error, 'Bilet tipi kaydedilemedi. Tekrar deneyin.'));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <Box component="form" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <DialogTitle>{ticket ? 'Bilet Tipini Düzenle' : 'Yeni Bilet Tipi'}</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={tr}>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {saveError && <Alert severity="error">{saveError}</Alert>}
              <TextField required autoFocus label="Bilet adı" value={name} disabled={saving} onChange={e => setName(e.target.value)}
                error={!!show('name')} helperText={show('name')} />
              <TextField label="Açıklama" value={description} disabled={saving} onChange={e => setDescription(e.target.value)} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField required fullWidth label="Fiyat" value={price} disabled={saving} onChange={e => setPrice(e.target.value)}
                  inputProps={{ inputMode: 'decimal' }} error={!!show('price')} helperText={show('price')}
                  InputProps={{ endAdornment: <InputAdornment position="end">{(ticket?.currency ?? currency ?? 'TRY') === 'TRY' ? '₺' : ticket?.currency ?? currency}</InputAdornment> }} />
                <TextField required fullWidth label="Kapasite" value={capacity} disabled={saving}
                  onChange={e => setCapacity(e.target.value.replace(/\D/g, ''))}
                  inputProps={{ inputMode: 'numeric' }} error={!!show('capacity')} helperText={show('capacity')} />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <DateTimePicker label="Satış başlangıcı" value={saleStart} onChange={setSaleStart} ampm={false} disabled={saving}
                  slotProps={{ textField: { fullWidth: true, required: true, error: !!show('saleStart'), helperText: show('saleStart') || eventZoneLabel(zone) } }} />
                <DateTimePicker label="Satış bitişi" value={saleEnd} onChange={setSaleEnd} ampm={false} disabled={saving}
                  slotProps={{ textField: { fullWidth: true, required: true, error: !!show('saleEnd'), helperText: show('saleEnd') || eventZoneLabel(zone) } }} />
              </Stack>
            </Stack>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" variant="contained" disabled={saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>
            Kaydet
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
