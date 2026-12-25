import { useEffect, useState } from 'react';
import { useSnackbar } from 'notistack';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { ErrorState, LoadingState } from '../../../components/Feedback';
import { useAssociationById, useUpdateAssociation } from '../../../hooks/associations/useAssociations';
import type { AssociationDto } from '../../../types/association/associationDto';
import { apiErrorMessage } from '../../../utils/apiError';

const FIELDS = [
  { key: 'name', label: 'Dernek Adı' },
  { key: 'shortDescription', label: 'Kısa Açıklama' },
  { key: 'description', label: 'Açıklama', rows: 4 },
  { key: 'taxNumber', label: 'Vergi Numarası' },
  { key: 'email', label: 'E-posta', type: 'email' },
  { key: 'phoneNumber', label: 'Telefon', type: 'tel' },
  { key: 'whatsappNumber', label: 'WhatsApp', type: 'tel' },
  { key: 'website', label: 'Web Sitesi' },
] as const;

type FormState = Record<(typeof FIELDS)[number]['key'], string>;

const toForm = (a: AssociationDto): FormState =>
  Object.fromEntries(FIELDS.map((f) => [f.key, a[f.key] ?? ''])) as FormState;

/** Dernek bilgilerini düzenler. `associationId` null iken kapalıdır. */
export default function AssociationEditDialog({ associationId, onClose }: { associationId: string | null; onClose: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const { data, isFetching, error, refetch } = useAssociationById(associationId ?? undefined);
  const update = useUpdateAssociation();
  const [form, setForm] = useState<FormState | null>(null);

  // Form yalnız taze kayıtla dolar; önbellekteki eski görsel adresi yeni yüklenen görseli sildirmesin.
  useEffect(() => { if (!associationId) setForm(null); }, [associationId]);
  useEffect(() => { if (associationId) void refetch(); }, [associationId, refetch]);
  useEffect(() => { if (associationId && data && !isFetching) setForm((prev) => prev ?? toForm(data)); }, [associationId, data, isFetching]);

  const save = () => {
    if (!data || !form) return;
    update.mutate({
      id: data.id,
      request: {
        ...form,
        name: form.name.trim(),
        // Sunucu gönderilmeyen görselleri siler, gönderilmeyen anahtarları kapatır; hepsi olduğu gibi geri gider.
        logoUrl: data.logoUrl,
        coverImageUrl: data.coverImageUrl,
        galleryImages: data.galleryImages ?? [],
        hasOnlinePayment: data.hasOnlinePayment,
        hasSubscriptionSystem: data.hasSubscriptionSystem,
      },
    }, {
      onSuccess: () => { enqueueSnackbar('Dernek bilgileri kaydedildi.', { variant: 'success' }); onClose(); },
      onError: (e) => enqueueSnackbar(apiErrorMessage(e, 'Dernek bilgileri kaydedilemedi.'), { variant: 'error' }),
    });
  };

  return (
    <Dialog open={!!associationId} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Derneği Düzenle</DialogTitle>
      <DialogContent dividers>
        {form ? (
          <Stack spacing={2}>
            {FIELDS.map((f) => (
              <TextField key={f.key} fullWidth size="small" label={f.label} value={form[f.key]}
                type={'type' in f ? f.type : 'text'} multiline={'rows' in f} minRows={'rows' in f ? f.rows : undefined}
                required={f.key === 'name'}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ))}
          </Stack>
        ) : error && !isFetching ? (
          <ErrorState compact title="Dernek bilgileri yüklenemedi" onRetry={() => { void refetch(); }} />
        ) : <LoadingState message="Dernek bilgileri yükleniyor" />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">Vazgeç</Button>
        <Button variant="contained" onClick={save} disabled={!form?.name.trim() || update.isPending}>
          {update.isPending ? 'Kaydediliyor' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
