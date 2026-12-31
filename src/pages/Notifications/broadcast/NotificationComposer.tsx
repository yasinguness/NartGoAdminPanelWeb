import { useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem,
  Radio, RadioGroup, Skeleton, Stack, TextField, Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useSnackbar } from 'notistack';
import LoadError from '../../../components/Feedback/LoadError';
import { askConfirm } from '../../../components/Feedback/confirm';
import { PageContainer, PageHeader, PageSection } from '../../../components/Page';
import { broadcastKeys, useBroadcast, useBroadcastAudience } from '../../../hooks/useBroadcasts';
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';
import {
  broadcastService, type Broadcast, type BroadcastAudience, type BroadcastPlatform, type BroadcastRequest,
} from '../../../services/notification/broadcastService';
import { apiErrorMessage } from '../../../utils/apiError';
import { formatDateTime } from '../../../utils/dateUtils';
import { AUDIENCE, PLATFORM, n, reachSentence } from './labels';
import PeoplePicker from './PeoplePicker';
import PhonePreview from './PhonePreview';
import ReachPanel from './ReachPanel';
import ScreenPicker, { HOME, linkAllowed, type ScreenTarget } from './ScreenPicker';

const TITLE_MAX = 100;
const BODY_MAX = 400;

interface Form {
  title: string;
  body: string;
  target: ScreenTarget;
  audience: BroadcastAudience;
  platform: BroadcastPlatform;
  emails: string[];
  urgent: boolean;
  when: 'now' | 'later';
  /** Yönetici bilgisayarının saatiyle, datetime-local biçiminde. */
  at: string;
}

const EMPTY: Form = { title: '', body: '', target: HOME, audience: 'EVERYONE', platform: 'ALL', emails: [], urgent: false, when: 'now', at: '' };

const fromBroadcast = (b: Broadcast, copy: boolean): Form => ({
  title: b.title,
  body: b.body,
  target: { link: b.link, label: b.linkLabel || b.link },
  audience: b.audience,
  platform: b.platform,
  emails: b.emails,
  // Acil işareti kopyaya geçmez; her seferinde bilerek konur.
  urgent: !copy && b.urgent,
  when: !copy && b.scheduledAt ? 'later' : 'now',
  at: !copy && b.scheduledAt ? format(new Date(b.scheduledAt), "yyyy-MM-dd'T'HH:mm") : '',
});

/** Türkiye saatiyle 22:00 ile 09:30 arası. */
const isNight = (d: Date) => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).split(':').map(Number);
  const minutes = h * 60 + m;
  return minutes >= 22 * 60 || minutes < 9 * 60 + 30;
};

/** /notifications/new, /notifications/new?from=:id ve /notifications/:id/edit */
export default function NotificationComposer() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const sourceId = id ?? params.get('from') ?? undefined;
  const source = useBroadcast(sourceId);

  if (sourceId && !source.data) {
    return (
      <PageContainer>
        <PageHeader title={id ? 'Bildirimi Düzenle' : 'Yeni Bildirim'} showBackButton backPath="/notifications" />
        {source.isError
          ? <LoadError message={apiErrorMessage(source.error, 'Bildirim şu an alınamadı.')} onRetry={() => void source.refetch()} />
          : <Stack spacing={2} aria-busy="true"><Skeleton variant="rounded" height={260} /><Skeleton variant="rounded" height={180} /></Stack>}
      </PageContainer>
    );
  }
  // Düzenlerken gönderimi başladıysa artık değiştirilemez; sonucu gösterilir.
  if (id && source.data && source.data.status !== 'DRAFT' && source.data.status !== 'SCHEDULED') return <Navigate to={`/notifications/${id}`} replace />;
  return <ComposerForm key={sourceId ?? 'new'} id={id ?? null} initial={source.data ? fromBroadcast(source.data, !id) : EMPTY} />;
}

function ComposerForm({ id, initial: loaded }: { id: string | null; initial: Form }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  // Kayıt arkada yenilense de yazılan metin değişmesin.
  const [initial] = useState(loaded);
  const [form, setForm] = useState<Form>(initial);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [repeat, setRepeat] = useState('');
  const [saved, setSaved] = useState(false);
  // Aynı istek yinelenirse (çift tıklama, kopan bağlantı) sunucu tek bildirim oluşturur.
  // İçerik ya da işlem değişince kimlik de değişir; yoksa sunucu eski kaydı döndürürdü.
  const request = useRef({ content: '', key: '' });
  const inFlight = useRef(false);
  const requestKeyFor = (content: string) => {
    if (request.current.content !== content) request.current = { content, key: crypto.randomUUID() };
    return request.current.key;
  };
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const scheduledAt = form.when === 'later' && form.at ? new Date(form.at) : null;
  const errors = {
    title: !form.title.trim() ? 'Başlık yazın.' : '',
    body: !form.body.trim() ? 'Metin yazın.' : '',
    target: !form.target.link.trim() ? 'Açılacak ekranı seçin.' : !linkAllowed(form.target.link) ? 'Yalnız nartgo.net sayfası ya da uygulama adresi açılabilir.' : '',
    emails: form.audience === 'SELECTED' && !form.emails.length ? 'En az bir kişi seçin.' : '',
    at: form.when === 'later' && !scheduledAt ? 'Tarih ve saat seçin.'
      : scheduledAt && scheduledAt.getTime() < Date.now() + 90_000 ? 'Birkaç dakika sonrası bir saat seçin.' : '',
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (e: string) => (touched ? e : '');

  const query = useMemo(() => ({
    audience: form.audience, platform: form.platform, urgent: form.urgent,
    emails: form.audience === 'SELECTED' ? form.emails : [],
    at: scheduledAt ? scheduledAt.toISOString() : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [form.audience, form.platform, form.urgent, form.emails, scheduledAt?.getTime()]);
  const idle = form.audience === 'SELECTED' && !form.emails.length;
  const reach = useBroadcastAudience(query, !idle);
  const counts = reach.data;

  const save = useMutation({
    mutationFn: ({ action, allowRepeat }: { action: BroadcastRequest['action']; allowRepeat?: boolean }) => broadcastService.save(id, {
      requestKey: requestKeyFor(JSON.stringify([action, form])),
      title: form.title.trim(), body: form.body.trim(), link: form.target.link.trim(), linkLabel: form.target.label.slice(0, 200),
      audience: form.audience, platform: form.platform, urgent: form.urgent, emails: query.emails,
      action, scheduledAt: action === 'SCHEDULE' ? query.at : null, allowRepeat: !!allowRepeat,
    }),
    onSuccess: (b, { action }) => {
      setSaved(true);
      setConfirming(false);
      queryClient.setQueryData(broadcastKeys.one(b.id), b);
      void queryClient.invalidateQueries({ queryKey: broadcastKeys.all });
      enqueueSnackbar(action === 'DRAFT' ? 'Taslak kaydedildi.' : action === 'SCHEDULE' ? `${formatDateTime(b.scheduledAt)} için planlandı.` : 'Gönderim başladı.', { variant: 'success' });
      setTimeout(() => navigate(action === 'DRAFT' ? '/notifications' : `/notifications/${b.id}`, { replace: true }));
    },
    onError: (e, { action }) => {
      const data = (e as { response?: { data?: { errors?: string[]; message?: string } } }).response?.data;
      if (data?.errors?.includes('REPEATED_TEXT')) { setRepeat(data.message ?? 'Aynı metin az önce gönderildi.'); return; }
      enqueueSnackbar(apiErrorMessage(e, action === 'DRAFT' ? 'Taslak kaydedilemedi.' : 'Bağlantı koptu. Gönderilip gönderilmediğini listeden kontrol edin.'), { variant: 'error' });
    },
  });

  const submit = (action: BroadcastRequest['action'], allowRepeat = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    save.mutate({ action, allowRepeat }, { onError: () => { inFlight.current = false; } });
  };

  const test = useMutation({
    mutationFn: () => broadcastService.test({ title: form.title.trim(), body: form.body.trim(), link: form.target.link.trim() }),
    onSuccess: (devices) => {
      const ok = devices.filter((d) => d.accepted).length;
      enqueueSnackbar(ok === devices.length ? `Test bildirimi ${n(ok)} telefonunuza gönderildi.`
        : ok > 0 ? `${n(devices.length)} telefonunuzdan ${n(ok)} tanesine gönderildi. Diğerlerinde uygulama silinmiş olabilir.`
          : 'Test bildirimi telefonlarınıza gönderilemedi. Uygulamayı açıp yeniden deneyin.', { variant: ok ? 'success' : 'error' });
    },
    onError: (e) => enqueueSnackbar(apiErrorMessage(e, 'Test bildirimi gönderilemedi.'), { variant: 'error' }),
  });

  const dirty = !saved && JSON.stringify(form) !== JSON.stringify(initial);
  const guard = useUnsavedChangesGuard(dirty);
  const later = form.when === 'later';
  const night = isNight(scheduledAt ?? new Date());

  const openConfirm = () => {
    setTouched(true);
    if (invalid) { enqueueSnackbar('Eksik alanları tamamlayın.', { variant: 'warning' }); return; }
    setRepeat('');
    setConfirming(true);
    if (!later) void reach.refetch();
  };
  const sendTest = () => {
    if (errors.title || errors.body || errors.target) { setTouched(true); enqueueSnackbar('Önce başlığı, metni ve açılacak ekranı doldurun.', { variant: 'warning' }); return; }
    test.mutate();
  };
  const toggleUrgent = async (on: boolean) => {
    if (on && !await askConfirm({
      title: 'Acil duyuru olarak işaretlensin mi?',
      message: 'Bildirimi uygulamadan kapatmış kişilere de gider. Yalnız gerçekten acil durumlarda kullanın (ör. iptal edilen etkinlik, güvenlik uyarısı).',
      confirmText: 'Acil Olarak İşaretle',
    })) return;
    set({ urgent: on });
  };

  return (
    <PageContainer>
      <PageHeader title={id ? 'Bildirimi Düzenle' : 'Yeni Bildirim'} showBackButton backPath="/notifications" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 380px' }, gap: 2.5, alignItems: 'start' }}>
        <Stack spacing={2.5}>
          <PageSection title="Metin">
            <Stack spacing={2}>
              <TextField label="Başlık" size="small" fullWidth value={form.title} onChange={(e) => set({ title: e.target.value })}
                inputProps={{ maxLength: TITLE_MAX }} error={!!show(errors.title)}
                helperText={show(errors.title) || `${form.title.length}/${TITLE_MAX}. Telefonda ilk 40 karakter kadarı görünür.`} />
              <TextField label="Metin" size="small" fullWidth multiline minRows={3} value={form.body} onChange={(e) => set({ body: e.target.value })}
                inputProps={{ maxLength: BODY_MAX }} error={!!show(errors.body)} helperText={show(errors.body) || `${form.body.length}/${BODY_MAX}`} />
              <ScreenPicker value={form.target} onChange={(target) => set({ target })} error={show(errors.target)} />
            </Stack>
          </PageSection>

          <PageSection title="Kime">
            <Stack spacing={2}>
              <RadioGroup value={form.audience} onChange={(e) => set({ audience: e.target.value as BroadcastAudience })}>
                {(Object.keys(AUDIENCE) as BroadcastAudience[]).map((a) => (
                  <FormControlLabel key={a} value={a} control={<Radio size="small" />} sx={{ py: 0.25 }}
                    label={<><Typography component="span" variant="body2" sx={{ fontWeight: 600 }}>{AUDIENCE[a].label}</Typography>
                      <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>{AUDIENCE[a].hint}</Typography></>} />
                ))}
              </RadioGroup>
              {form.audience === 'SELECTED' && <PeoplePicker value={form.emails} onChange={(emails) => set({ emails })} error={show(errors.emails)} />}
              <TextField select size="small" label="Telefon" value={form.platform} onChange={(e) => set({ platform: e.target.value as BroadcastPlatform })} sx={{ maxWidth: 260 }}>
                {(Object.keys(PLATFORM) as BroadcastPlatform[]).map((p) => <MenuItem key={p} value={p}>{PLATFORM[p]}</MenuItem>)}
              </TextField>
              <Box>
                <FormControlLabel control={<Checkbox size="small" checked={form.urgent} onChange={(e) => void toggleUrgent(e.target.checked)} />} label="Acil Duyuru" />
                <Typography variant="caption" color="text.secondary" component="p" sx={{ ml: 4 }}>
                  Bildirimi uygulamadan kapatanlara da gider. Kapatınca adresi silinen telefonlara ve telefon ayarından
                  kapatılan bildirimlere ulaşılamaz.
                </Typography>
              </Box>
            </Stack>
          </PageSection>

          <PageSection title="Ne Zaman">
            <Stack spacing={2}>
              <RadioGroup row value={form.when} onChange={(e) => set({ when: e.target.value as Form['when'] })}>
                <FormControlLabel value="now" control={<Radio size="small" />} label="Hemen" />
                <FormControlLabel value="later" control={<Radio size="small" />} label="İleri Bir Tarihte" />
              </RadioGroup>
              {later && (
                <TextField type="datetime-local" size="small" label="Tarih ve Saat" value={form.at} onChange={(e) => set({ at: e.target.value })}
                  InputLabelProps={{ shrink: true }} error={!!show(errors.at)} sx={{ maxWidth: 280 }}
                  helperText={show(errors.at) || 'Bilgisayarınızın saatiyle. Alıcılar o anda yeniden hesaplanır.'} />
              )}
              {night && (!later || scheduledAt) && (
                <Alert severity="warning">{later ? 'Seçtiğiniz saat' : 'Şu an'} Türkiye'de gece saatine denk geliyor (22:00 ile 09:30 arası). Telefonlar ses çıkarabilir.</Alert>
              )}
            </Stack>
          </PageSection>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="flex-end">
            <Button onClick={sendTest} disabled={test.isPending} startIcon={test.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}>
              {test.isPending ? 'Test Gönderiliyor' : 'Bana Test Gönder'}
            </Button>
            <Button variant="outlined" disabled={save.isPending || !form.title.trim() || !form.body.trim() || !!errors.target || !!errors.emails}
              onClick={() => submit('DRAFT')}>Taslak Olarak Kaydet</Button>
            <Button variant="contained" disabled={save.isPending} onClick={openConfirm}>{later ? 'Planla' : 'Gönder'}</Button>
          </Stack>
        </Stack>

        <Stack spacing={2.5} sx={{ position: { lg: 'sticky' }, top: { lg: 88 } }}>
          <PageSection title="Kaç Kişiye Gidecek">
            <ReachPanel counts={counts} loading={reach.isLoading} stale={!reach.current} idle={idle} urgent={form.urgent}
              error={reach.isError ? apiErrorMessage(reach.error, 'Sayı şu an hesaplanamıyor.') : undefined} onRetry={() => void reach.refetch()} />
          </PageSection>
          <PageSection title="Telefonda Görünüşü"><PhonePreview title={form.title} body={form.body} /></PageSection>
        </Stack>
      </Box>

      <Dialog open={confirming} onClose={() => !save.isPending && setConfirming(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{later ? 'Bildirim planlansın mı?' : 'Bildirim gönderilsin mi?'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {reach.isError ? (
              <LoadError message={apiErrorMessage(reach.error, 'Kaç kişiye gideceği hesaplanamadı.')} onRetry={() => void reach.refetch()} />
            ) : !reach.current || !counts ? (
              <Stack direction="row" spacing={1.5} alignItems="center"><CircularProgress size={18} /><Typography variant="body2">Kaç kişiye gideceği hesaplanıyor</Typography></Stack>
            ) : counts.devices === 0 ? (
              <Alert severity="info">Bu seçime uyan, bildirim alabilecek telefon yok.</Alert>
            ) : (
              <Typography><strong>{reachSentence(counts)}</strong> {later && scheduledAt ? `${formatDateTime(scheduledAt)} saatinde gidecek. Sayı o ana kadar biraz değişebilir.` : 'hemen gidecek. Gönderilen bildirim geri alınamaz.'}</Typography>
            )}
            <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{form.title}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{form.body}</Typography>
              <Typography variant="caption" color="text.secondary">Açılacak ekran: {form.target.label}</Typography>
            </Box>
            {form.urgent && (
              <Alert severity="warning">
                Acil duyuru: bildirimi uygulamadan kapatmış {counts && reach.current ? `${n(counts.optedOutPeople)} kişiye` : 'kişilere'} de gidecek.
              </Alert>
            )}
            {night && <Alert severity="warning">{later ? 'Seçilen saat' : 'Şu an'} Türkiye'de gece saatine denk geliyor.</Alert>}
            {repeat && <Alert severity="warning">{repeat} Yine de göndermek istiyorsanız "Yine de Gönder" düğmesine basın.</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={save.isPending}>Vazgeç</Button>
          <Button variant="contained" color={form.urgent || repeat ? 'warning' : 'primary'}
            disabled={save.isPending || !reach.current || !counts?.devices}
            startIcon={save.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}
            onClick={() => submit(later ? 'SCHEDULE' : 'SEND', !!repeat)}>
            {save.isPending ? 'Kaydediliyor' : repeat ? 'Yine de Gönder' : later ? 'Planla' : `${n(counts?.devices ?? 0)} Telefona Gönder`}
          </Button>
        </DialogActions>
      </Dialog>
      {guard}
    </PageContainer>
  );
}
