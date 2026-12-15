import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, FormControl, FormControlLabel, FormHelperText, FormLabel, Grid,
  InputAdornment, Link, MenuItem, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import { Instagram as InstagramIcon, Language as WebIcon } from '@mui/icons-material';
import { DateTimePicker, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useAuthStore } from '../../../store/authStore';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tr } from 'date-fns/locale';
import { useSnackbar } from 'notistack';
import { Link as RouterLink } from 'react-router-dom';
import GooglePlacesInput from '../../../components/GooglePlacesInput';
import EventCover from '../../../components/event/EventCover';
import { useEventCache, useEventTicketTypes } from '../../../hooks/useEventData';
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';
import { api } from '../../../services/api';
import { eventService } from '../../../services/event/eventService';
import { TicketTypeStatus } from '../../../types/tickets/ticketTypes';
import { apiErrorMessage } from '../../../utils/apiError';
import { eventZoneLabel } from '../../../utils/dateUtils';
import { EventSaleKind } from '../../../utils/eventStatus';
import {
  EventForm, EventFormErrors, changedFields, eventUpdatePayload, linksChanged, toEventForm, validateEventForm,
} from '../eventForm';
import { SectionProps, sectionPath } from '../sections';

const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const COVER_MAX_MB = 10;

async function uploadCover(file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  body.append('path', `events/covers/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
  const res = await api.post('/media/upload', body, { headers: { 'Content-Type': undefined } });
  const data = res.data?.data;
  const url = data?.cdnUrl || data?.originalUrl || data?.url || data?.mediaUrl;
  if (!url) throw new Error('Görsel adresi gelmedi');
  return url;
}

export default function EditSection({ event, ownerOnly = false }: SectionProps & { ownerOnly?: boolean }) {
  const { enqueueSnackbar } = useSnackbar();
  const cache = useEventCache(event.id);
  const queryClient = useQueryClient();
  const account = useAuthStore(s => s.user?.id);
  const formRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // `base` sunucudaki hal, `form` ekrandaki hal. Aradaki fark kaydedilmemiş değişikliktir.
  const [base, setBase] = useState<EventForm>(() => toEventForm(event));
  const [form, setForm] = useState<EventForm>(base);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const changed = changedFields(form, base);
  const dirty = changed.length > 0;
  const guard = useUnsavedChangesGuard(dirty);

  // Kayıt arkada yenilenirse form da yenilenir; kullanıcının yazdığının üstüne yazılmaz.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (dirtyRef.current) return;
    const next = toEventForm(event);
    setBase(next);
    setForm(next);
  }, [event]);

  useEffect(() => {
    if (!coverFile) return undefined;
    return () => URL.revokeObjectURL(form.cover);
    // Önizleme adresi yalnız dosya değişince bırakılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverFile]);

  const categories = useQuery({
    queryKey: ['event-categories'],
    queryFn: async () => (await eventService.getAllCategories()).data ?? [],
  });
  const ticketTypes = useEventTicketTypes(event.id, !ownerOnly);
  const activeTypes = (ticketTypes.data ?? []).filter(t => t.status !== TicketTypeStatus.ARCHIVED);
  const hasTicketTypes = activeTypes.length > 0;
  const typesSold = activeTypes.reduce((sum, t) => sum + (t.capacitySold || 0), 0);
  const sold = Math.max(event.currentParticipants ?? 0, typesSold);
  // Ücretsiz ya da dışarıda satılan etkinliğin katılımcısı NartGo'dan bilet almamıştır; ödeme şekli değişebilir.
  const ticketsSold = base.sale === 'nartgo' ? sold : typesSold;
  // Bilet tipi varsa ödeme şekli ve kapasite oradan gelir; okunamadıysa da değiştirilmez.
  const capacityLocked = !ticketTypes.isSuccess || hasTicketTypes;
  // Satışı NartGo'da görünmeyen ama bilet tipi olan eski kayıt düzeltilebilsin diye o durumda açık kalır.
  const saleLocked = !ticketTypes.isSuccess || (hasTicketTypes && base.sale === 'nartgo');

  const categoryOptions = useMemo(() => {
    const list = categories.data ?? [];
    const current = event.category;
    return current && !list.some(c => c.id === current.id) ? [current, ...list] : list;
  }, [categories.data, event.category]);

  const set = <K extends keyof EventForm>(key: K, value: EventForm[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setErrors(prev => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const reset = () => {
    setForm(base);
    setCoverFile(null);
    setErrors({});
    setSaveError(null);
  };

  const pickCover = (file: File | undefined) => {
    if (!file) return;
    if (!COVER_TYPES.includes(file.type)) {
      setErrors(prev => ({ ...prev, cover: 'JPG, PNG ya da WEBP bir görsel seçin.' }));
      return;
    }
    if (file.size > COVER_MAX_MB * 1024 * 1024) {
      setErrors(prev => ({ ...prev, cover: `Görsel ${COVER_MAX_MB} MB'tan büyük olamaz.` }));
      return;
    }
    set('cover', URL.createObjectURL(file));
    setCoverFile(file);
  };

  const save = async () => {
    const found = validateEventForm(form, base, { sold, ticketsSold, now: Date.now(), zone: event.eventTimeZone });
    setErrors(found);
    setSaveError(null);
    const firstInvalid = (Object.keys(form) as (keyof EventForm)[]).find(key => found[key]);
    if (firstInvalid) {
      const field = formRef.current?.querySelector<HTMLElement>(`[data-field="${firstInvalid}"]`);
      field?.scrollIntoView({ block: 'center' });
      field?.querySelector<HTMLElement>('input, textarea, [role="combobox"]')?.focus({ preventScroll: true });
      return;
    }

    setSaving(true);
    let current = form;
    let saved = base;
    try {
      const payload = eventUpdatePayload(form, base, event.eventTimeZone);
      if (changed.includes('cover')) {
        const url = coverFile ? await uploadCover(coverFile) : form.cover;
        payload.thumbnailUrl = url || null;
        current = { ...current, cover: url };
        // Yüklenen görsel saklanır; kayıt hata verirse yeniden yüklenmez.
        setCoverFile(null);
        setForm(current);
      }
      if (ownerOnly) {
        if (linksChanged(current, base)) {
          payload.links = [{ type: 'INSTAGRAM', value: current.instagram }, { type: 'WEBSITE', value: current.website }];
        }
        const updated = (await eventService.updateOwnedEvent(event.id, payload)).data;
        const next = toEventForm(updated);
        setForm(next);
        setBase(next);
        queryClient.setQueryData(['owned-events', account, event.id], updated);
        void queryClient.invalidateQueries({ queryKey: ['owned-events', account], exact: true });
        enqueueSnackbar('Değişiklikler kaydedildi', { variant: 'success' });
        return;
      }
      if (Object.keys(payload).length > 0) {
        const updated = (await eventService.updateEventFields(event.id, payload)).data;
        // Bağlantılar ayrı uçtan gider; ikinci istek düşerse yalnız onlar kaydedilmemiş kalır.
        saved = { ...current, instagram: base.instagram, website: base.website };
        setBase(saved);
        cache.apply(updated);
      }
      if (linksChanged(current, saved)) {
        const links = (await eventService.updateEventLinks(event.id, [
          { type: 'INSTAGRAM', value: current.instagram },
          { type: 'WEBSITE', value: current.website },
        ])).data ?? [];
        const { instagram, website } = toEventForm({ ...event, links });
        const next = { ...current, instagram, website };
        setBase(next);
        setForm(next);
        cache.apply({ links });
      }
      enqueueSnackbar('Değişiklikler kaydedildi', { variant: 'success' });
    } catch (error) {
      setSaveError(apiErrorMessage(error, 'Değişiklikler kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.'));
    } finally {
      setSaving(false);
    }
  };

  const zone = event.eventTimeZone;
  const dateHelper = eventZoneLabel(zone) || ' ';

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={tr}>
      {guard}
      <Box ref={formRef} component="form" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <Box component="fieldset" disabled={saving} aria-busy={saving}
          sx={{ border: 0, p: 0, m: 0, minWidth: 0, ...(saving && { pointerEvents: 'none', opacity: 0.6 }) }}>
          <Grid container spacing={2}>
            <Grid item xs={12} lg={8}>
              <Stack spacing={2}>
                <Block title="Temel bilgiler">
                  <TextField data-field="name" required fullWidth label="Etkinlik adı" value={form.name}
                    onChange={e => set('name', e.target.value)} error={!!errors.name} helperText={errors.name} />
                  <TextField data-field="categoryId" select fullWidth label="Kategori" value={form.categoryId}
                    onChange={e => set('categoryId', e.target.value)} error={!!errors.categoryId}
                    helperText={errors.categoryId ?? (categories.isError ? 'Kategoriler yüklenemedi, şu an değiştirilemez.' : undefined)}
                    disabled={saving || (categoryOptions.length === 0)}>
                    {categoryOptions.map(c => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                  </TextField>
                  <TextField data-field="description" fullWidth multiline minRows={5} maxRows={16} label="Açıklama"
                    value={form.description} onChange={e => set('description', e.target.value)}
                    error={!!errors.description} helperText={errors.description} />
                </Block>

                <Block title="Tarih ve yer">
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <Box data-field="start" sx={{ flex: 1 }}>
                      <DateTimePicker label="Başlangıç" value={form.start} onChange={date => set('start', date)} ampm={false}
                        disabled={saving} slotProps={{ textField: { fullWidth: true, required: true, error: !!errors.start, helperText: errors.start ?? dateHelper } }} />
                    </Box>
                    <Box data-field="end" sx={{ flex: 1 }}>
                      <DateTimePicker label="Bitiş" value={form.end} onChange={date => set('end', date)} ampm={false}
                        minDateTime={form.start ?? undefined} disabled={saving}
                        slotProps={{ textField: { fullWidth: true, error: !!errors.end, helperText: errors.end ?? dateHelper } }} />
                    </Box>
                  </Stack>
                  <Box data-field="address">
                    <GooglePlacesInput label="Yer" placeholder="Mekân ya da adres yazın, listeden seçin" fullWidth size="medium"
                      value={form.address} onChange={value => set('address', value)}
                      error={!!errors.address} helperText={errors.address} />
                  </Box>
                  <TextField data-field="addressDirections" fullWidth label="Yol tarifi" value={form.addressDirections}
                    onChange={e => set('addressDirections', e.target.value)} placeholder="Kat, salon, giriş kapısı" />
                </Block>

                {!ownerOnly && <Block title="Ödeme ve kapasite">
                  {ticketTypes.isError && (
                    <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => { void ticketTypes.refetch(); }}>Tekrar Dene</Button>}>
                      Bilet tipleri okunamadı. Ödeme şekli ve kapasite şu an değiştirilemez.
                    </Alert>
                  )}
                  {hasTicketTypes && (
                    <Alert severity="info">
                      Fiyat ve kapasite bilet tiplerinden gelir.{' '}
                      <Link component={RouterLink} to={sectionPath(event.id, 'tickets')}>Bilet Tiplerini Aç</Link>
                    </Alert>
                  )}
                  <FormControl data-field="sale" error={!!errors.sale} disabled={saving || saleLocked}>
                    <FormLabel id="event-sale">Ödeme şekli</FormLabel>
                    <RadioGroup aria-labelledby="event-sale" value={form.sale === 'unknown' ? '' : form.sale}
                      onChange={(_, value) => set('sale', value as EventSaleKind)}>
                      <FormControlLabel value="free" control={<Radio />} label="Ücretsiz" />
                      <FormControlLabel value="nartgo" control={<Radio />} label="Ücretli, bilet NartGo'da satılıyor" />
                      <FormControlLabel value="external" control={<Radio />} label="Ücretli, bilet başka yerde satılıyor" />
                    </RadioGroup>
                    <FormHelperText>
                      {errors.sale
                        ?? (form.sale === 'unknown' ? 'Bu etkinlikte biletin nerede satıldığı seçilmemiş.'
                          : form.sale === 'nartgo' && !hasTicketTypes && ticketTypes.isSuccess
                            ? 'Kaydettikten sonra Biletler bölümünden bilet tipi ekleyin.' : '')}
                    </FormHelperText>
                  </FormControl>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    {(form.sale === 'external' || form.sale === 'unknown') && (
                      <TextField data-field="price" fullWidth label="Bilet fiyatı" value={form.price} inputProps={{ inputMode: 'decimal' }}
                        onChange={e => set('price', e.target.value)} error={!!errors.price} helperText={errors.price}
                        disabled={saving || saleLocked}
                        InputProps={{ endAdornment: <InputAdornment position="end">{event.currency && event.currency !== 'TRY' ? event.currency : '₺'}</InputAdornment> }} />
                    )}
                    <TextField data-field="capacity" fullWidth label="Kapasite" value={form.capacity} inputProps={{ inputMode: 'numeric' }}
                      onChange={e => set('capacity', e.target.value.replace(/\D/g, ''))} error={!!errors.capacity}
                      disabled={saving || capacityLocked}
                      helperText={errors.capacity ?? `Şu an ${event.currentParticipants ?? 0} katılımcı var.`} />
                  </Stack>
                </Block>}

                <Block title="Bağlantılar" description="Etkinlik sayfasında düzenleyenin altında görünür. Boş bırakılan gösterilmez.">
                  <TextField fullWidth label="Instagram hesabı" placeholder="kisnisevent" value={form.instagram}
                    onChange={e => set('instagram', e.target.value)}
                    InputProps={{ startAdornment: <InputAdornment position="start"><InstagramIcon fontSize="small" /></InputAdornment> }} />
                  <TextField fullWidth label="Web sitesi" placeholder="https://ornek.com" value={form.website}
                    onChange={e => set('website', e.target.value)}
                    InputProps={{ startAdornment: <InputAdornment position="start"><WebIcon fontSize="small" /></InputAdornment> }} />
                </Block>
              </Stack>
            </Grid>

            <Grid item xs={12} lg={4}>
              <Block title="Kapak görseli">
                <Box data-field="cover">
                  <EventCover src={form.cover} width="100%" height={200} />
                  <input ref={fileRef} type="file" accept={COVER_TYPES.join(',')} hidden aria-label="Kapak görseli seç"
                    onChange={e => { pickCover(e.target.files?.[0]); e.target.value = ''; }} />
                  <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                    <Button variant="outlined" size="small" onClick={() => fileRef.current?.click()}>
                      {form.cover ? 'Görseli Değiştir' : 'Görsel Yükle'}
                    </Button>
                    {form.cover && (
                      <Button size="small" color="error" onClick={() => { set('cover', ''); setCoverFile(null); }}>Kaldır</Button>
                    )}
                  </Stack>
                  <FormHelperText error={!!errors.cover}>
                    {errors.cover ?? `JPG, PNG ya da WEBP, en fazla ${COVER_MAX_MB} MB. Önerilen boyut 1600 x 900.`}
                  </FormHelperText>
                </Box>
              </Block>
            </Grid>
          </Grid>
        </Box>

        {saveError && <Alert severity="error" sx={{ mt: 2 }} onClose={() => setSaveError(null)}>{saveError}</Alert>}

        <Paper variant="outlined" sx={{
          position: 'sticky', bottom: 0, zIndex: 2, mt: 2, px: 2, py: 1.5,
          display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'flex-end',
        }}>
          <Typography variant="body2" color="text.secondary" role="status" sx={{ flex: '1 1 160px' }}>
            {saving ? 'Kaydediliyor' : dirty ? 'Kaydedilmemiş değişiklikler var' : 'Bütün değişiklikler kayıtlı'}
          </Typography>
          <Button onClick={reset} disabled={!dirty || saving}>Geri Al</Button>
          <Button type="submit" variant="contained" disabled={!dirty || saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>
            Kaydet
          </Button>
        </Paper>
      </Box>
    </LocalizationProvider>
  );
}

function Block({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="subtitle1" component="h2" fontWeight={600}>{title}</Typography>
      {description && <Typography variant="body2" color="text.secondary">{description}</Typography>}
      <Stack spacing={2} sx={{ mt: 2 }}>{children}</Stack>
    </Paper>
  );
}
