/**
 * Alt üye işyeri kaydı ve düzenlemesi.
 *
 * Sahip adıyla aranır, bilinen bilgiler kaydından gelir. Kaydet düğmesi kaydı oluşturur ve iyzico'ya gönderir;
 * iyzico reddederse kayıt durur ve aynı form düzenleme halinde, iyzico'nun açıklamasıyla açılır.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Alert, Avatar, Box, Button, CircularProgress, FormControlLabel, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
import { FormGrid } from '../../components/Form';
import {
  useCreateSubMerchant, useSubMerchantById, useSyncSubMerchantIyzico, useUpdateSubMerchant,
} from '../../hooks/subMerchants/useSubMerchants';
import { subMerchantOwnerService } from '../../services/subMerchant/subMerchantOwnerService';
import { subMerchantService } from '../../services/subMerchant/subMerchantService';
import {
  IyzicoSubMerchantType, SubMerchantDetail, SubMerchantOwner, SubMerchantOwnerType, SubMerchantSummary,
} from '../../types/subMerchant';
import OwnerPicker from './OwnerPicker';
import {
  ACCOUNT_TYPE_LABELS, apiErrorText, cleanIban, isValidIdentityNumber, isValidPhone, isValidTrIban, normalizeIban,
  normalizePhone, normalizeTaxLikeNumber, OWNER_TYPE_LABELS,
} from './subMerchantUtils';

interface FormValues {
  accountType: IyzicoSubMerchantType;
  name: string;
  email: string;
  phone: string;
  iban: string;
  address: string;
  contactName: string;
  contactSurname: string;
  identityNumber: string;
  taxNumber: string;
  taxOffice: string;
  legalCompanyTitle: string;
}

type FormErrors = Partial<Record<keyof FormValues, string>>;

const EMPTY: FormValues = {
  accountType: 'LIMITED_OR_JOINT_STOCK_COMPANY',
  name: '', email: '', phone: '', iban: '', address: '',
  contactName: '', contactSurname: '', identityNumber: '', taxNumber: '', taxOffice: '', legalCompanyTitle: '',
};

const ACCOUNT_TYPE_HELP: Record<IyzicoSubMerchantType, string> = {
  PERSONAL: 'Şirketi olmayan kişi. T.C. kimlik numarası istenir.',
  PRIVATE_COMPANY: 'Vergi mükellefi gerçek kişi. Unvan, vergi dairesi ve T.C. kimlik numarası istenir.',
  LIMITED_OR_JOINT_STOCK_COMPANY: 'Limited, anonim şirket ya da dernek. Unvan, vergi dairesi ve vergi numarası istenir.',
};

/** iyzico'nun hesap türüne göre istediği alanlar. */
const TYPE_FIELDS: Record<IyzicoSubMerchantType, (keyof FormValues)[]> = {
  PERSONAL: ['contactName', 'contactSurname', 'identityNumber'],
  PRIVATE_COMPANY: ['legalCompanyTitle', 'taxOffice', 'identityNumber'],
  LIMITED_OR_JOINT_STOCK_COMPANY: ['legalCompanyTitle', 'taxOffice', 'taxNumber'],
};

const fromOwner = (owner: SubMerchantOwner): FormValues => ({
  ...EMPTY,
  accountType: owner.ownerType === 'INDIVIDUAL' ? 'PERSONAL' : 'LIMITED_OR_JOINT_STOCK_COMPANY',
  name: owner.displayName,
  email: owner.email ?? '',
  phone: owner.phone ? normalizePhone(owner.phone) : '',
  iban: owner.iban ? normalizeIban(owner.iban) : '',
  address: owner.address ?? '',
  contactName: owner.firstName ?? '',
  contactSurname: owner.lastName ?? '',
  taxNumber: normalizeTaxLikeNumber(owner.taxNumber ?? '', 10),
});

const fromDetail = (detail: SubMerchantDetail): FormValues => ({
  accountType: detail.iyzicoSubMerchantType ?? 'PERSONAL',
  name: detail.name ?? '',
  email: detail.email ?? '',
  phone: detail.contactPhone ?? '',
  iban: normalizeIban(detail.iban ?? ''),
  address: detail.address ?? '',
  contactName: detail.contactName ?? '',
  contactSurname: detail.contactSurname ?? '',
  identityNumber: detail.identityNumber ?? '',
  taxNumber: detail.taxNumber ?? '',
  taxOffice: detail.taxOffice ?? '',
  legalCompanyTitle: detail.legalCompanyTitle ?? '',
});

const validate = (values: FormValues): FormErrors => {
  const errors: FormErrors = {};
  const fields = TYPE_FIELDS[values.accountType];
  if (!values.name.trim()) errors.name = 'Kayıt adını yazın.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Geçerli bir e-posta yazın.';
  if (!isValidPhone(values.phone)) errors.phone = 'Geçerli bir telefon yazın. Örnek: 0555 111 22 33';
  if (!isValidTrIban(values.iban)) errors.iban = 'IBAN hatalı. TR ile başlayan 26 karakteri kontrol edin.';
  if (!values.address.trim()) errors.address = 'Adresi yazın.';
  if (fields.includes('contactName') && !values.contactName.trim()) errors.contactName = 'Adı yazın.';
  if (fields.includes('contactSurname') && !values.contactSurname.trim()) errors.contactSurname = 'Soyadı yazın.';
  if (fields.includes('identityNumber') && !isValidIdentityNumber(values.identityNumber)) {
    errors.identityNumber = 'T.C. kimlik numarası hatalı. 11 haneyi kontrol edin.';
  }
  if (fields.includes('taxNumber') && !/^\d{10}$/.test(values.taxNumber)) errors.taxNumber = 'Vergi numarası 10 hane olmalı.';
  if (fields.includes('taxOffice') && !values.taxOffice.trim()) errors.taxOffice = 'Vergi dairesini yazın.';
  if (fields.includes('legalCompanyTitle') && !values.legalCompanyTitle.trim()) errors.legalCompanyTitle = 'Resmi unvanı yazın.';
  return errors;
};

/** Seçilen hesap türünde sorulmayan alanlar boş gider; eski türden kalan bilgi iyzico'ya taşınmaz. */
const toPayload = (values: FormValues) => {
  const typed = (field: keyof FormValues) =>
    TYPE_FIELDS[values.accountType].includes(field) ? values[field].trim() : '';
  return {
    iyzicoSubMerchantType: values.accountType,
    name: values.name.trim(),
    email: values.email.trim(),
    contactPhone: normalizePhone(values.phone),
    iban: cleanIban(values.iban),
    address: values.address.trim(),
    contactName: typed('contactName'),
    contactSurname: typed('contactSurname'),
    identityNumber: typed('identityNumber'),
    taxNumber: typed('taxNumber'),
    taxOffice: typed('taxOffice'),
    legalCompanyTitle: typed('legalCompanyTitle'),
  };
};

/** Yalnız etkinlik sayfasına (eski adresi `event-console`) dönülür; adres çubuğundan gelen başka bir yol dikkate alınmaz. */
const safeReturnPath = (value: string | null) => (value && /^\/(?:events|event-console)\/[\w-]+(\?[\w=&-]*)?$/.test(value) ? value : null);

export default function SubMerchantForm() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { enqueueSnackbar } = useSnackbar();
  const returnTo = safeReturnPath(searchParams.get('returnTo'));
  const organizerId = editing ? null : searchParams.get('organizerId');

  const detailQuery = useSubMerchantById(id);
  const createMutation = useCreateSubMerchant();
  const updateMutation = useUpdateSubMerchant();
  const syncMutation = useSyncSubMerchantIyzico();

  const [ownerType, setOwnerType] = useState<SubMerchantOwnerType>('ASSOCIATION');
  const [owner, setOwner] = useState<SubMerchantOwner | null>(null);
  const [organizer, setOrganizer] = useState<SubMerchantOwner | null>(null);
  const [existing, setExisting] = useState<SubMerchantSummary | null>(null);
  const [loadingOwner, setLoadingOwner] = useState(false);
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(
    (location.state as { iyzicoError?: string } | null)?.iyzicoError ?? null
  );
  const [saving, setSaving] = useState(false);
  const selection = useRef(0);
  const filledFrom = useRef<string | null>(null);

  useEffect(() => {
    if (detailQuery.data && id && filledFrom.current !== id) {
      filledFrom.current = id;
      setValues(fromDetail(detailQuery.data));
      setErrors({});
    }
  }, [detailQuery.data, id]);

  useEffect(() => {
    if (!organizerId) return;
    let cancelled = false;
    subMerchantOwnerService.getById('INDIVIDUAL', organizerId)
      .then((found) => { if (!cancelled) setOrganizer(found); })
      .catch(() => undefined); // Öneri gelmezse arama yeter.
    return () => { cancelled = true; };
  }, [organizerId]);

  const set = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const selectOwner = async (picked: SubMerchantOwner) => {
    const current = ++selection.current;
    setOwnerType(picked.ownerType);
    setOwner(picked);
    setExisting(null);
    setFormError(null);
    setErrors({});
    setLoadingOwner(true);
    // Liste ya da ayrıntı gelmezse form aramadaki bilgiyle açılır; çift kaydı sunucu da engeller.
    const [full, registered] = await Promise.all([
      subMerchantOwnerService.getById(picked.ownerType, picked.ownerId).catch(() => picked),
      subMerchantService.listSubMerchants({ page: 0, size: 1, ownerType: picked.ownerType, ownerId: picked.ownerId })
        .then((response) => response.data?.content?.[0] ?? null)
        .catch(() => null),
    ]);
    if (current !== selection.current) return;
    setOwner(full);
    setExisting(registered);
    setValues(fromOwner(full));
    setLoadingOwner(false);
  };

  const clearOwner = () => {
    selection.current += 1;
    setOwner(null);
    setExisting(null);
    setLoadingOwner(false);
    setFormError(null);
  };

  const query = searchParams.toString();
  const withQuery = (path: string) => (query ? `${path}?${query}` : path);

  const submit = async () => {
    const nextErrors = validate(values);
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('İşaretli alanları düzeltin.');
      return;
    }

    setSaving(true);
    let savedId = id;
    try {
      const payload = toPayload(values);
      if (id) {
        await updateMutation.mutateAsync({ id, payload, idempotencyKey: crypto.randomUUID() });
      } else if (owner) {
        const response = await createMutation.mutateAsync({
          payload: { ...payload, ownerType: owner.ownerType, ownerId: owner.ownerId },
          idempotencyKey: crypto.randomUUID(),
        });
        savedId = response.data.id;
      }
    } catch (error) {
      setFormError(apiErrorText(error, 'Kayıt yapılamadı. Biraz sonra yeniden deneyin.'));
      setSaving(false);
      return;
    }

    if (!savedId) {
      setSaving(false);
      return;
    }
    try {
      await syncMutation.mutateAsync({ id: savedId, idempotencyKey: crypto.randomUUID() });
      enqueueSnackbar('Kaydedildi ve iyzico\'ya gönderildi.', { variant: 'success' });
      navigate(returnTo ?? `/sub-merchants/${savedId}`);
    } catch (error) {
      const message = `Bilgiler kaydedildi ama iyzico kabul etmedi: ${apiErrorText(error, 'iyzico\'ya ulaşılamadı.')}`;
      setFormError(message);
      if (!id) {
        navigate(withQuery(`/sub-merchants/${savedId}/edit`), { replace: true, state: { iyzicoError: message } });
      }
    } finally {
      setSaving(false);
    }
  };

  const detail = detailQuery.data;
  const registeredAtIyzico = Boolean(detail?.iyzicoSubMerchantKey);
  const showFields = editing ? Boolean(detail) : Boolean(owner) && !existing && !loadingOwner;
  const backPath = returnTo ?? (editing ? `/sub-merchants/${id}` : '/sub-merchants');
  const title = editing ? 'Alt Üye İşyerini Düzenle' : 'Yeni Alt Üye İşyeri';

  const field = (name: Exclude<keyof FormValues, 'accountType'>, label: string, help?: string) => ({
    fullWidth: true,
    label,
    value: values[name],
    error: Boolean(errors[name]),
    helperText: errors[name] || help,
    onChange: (event: { target: { value: string } }) => set(name, event.target.value),
  });

  return (
    <PageContainer>
      <PageHeader
        title={title}
        subtitle="Bilet satışından düzenleyenin payı, burada kaydedilen hesaba geçer."
        showBackButton
        backPath={backPath}
        breadcrumbs={[
          { label: 'Kontrol Paneli', href: '/dashboard' },
          { label: 'Alt Üye İşyerleri', href: '/sub-merchants' },
          { label: editing ? 'Düzenle' : 'Yeni', active: true },
        ]}
      />

      {!editing && (
        <PageSection title="Para Kime Geçecek?" subtitle="Dernek, işletme ya da kişiyi adıyla arayın.">
          {!owner && (
            <Stack spacing={2}>
              {organizer && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                  <Typography variant="body2">Etkinliği düzenleyen: <strong>{organizer.displayName}</strong></Typography>
                  <Button size="small" variant="outlined" onClick={() => selectOwner(organizer)}>Bu Kişiyi Seç</Button>
                </Stack>
              )}
              <OwnerPicker ownerType={ownerType} onOwnerTypeChange={setOwnerType} onSelect={selectOwner} />
            </Stack>
          )}
          {owner && (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar src={owner.imageUrl}>{owner.displayName[0]}</Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" fontWeight={600}>{owner.displayName}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {[OWNER_TYPE_LABELS[owner.ownerType], owner.subtitle].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                {loadingOwner && <CircularProgress size={20} />}
                <Button onClick={clearOwner} disabled={saving}>Değiştir</Button>
              </Stack>
            </Paper>
          )}
          {existing && (
            <Alert
              severity="info"
              sx={{ mt: 2 }}
              action={<Button color="inherit" size="small" onClick={() => navigate(withQuery(`/sub-merchants/${existing.id}/edit`))}>Kaydı Aç</Button>}
            >
              {owner?.displayName} zaten kayıtlı. Yeni kayıt açmadan mevcut kaydı düzenleyebilirsiniz.
            </Alert>
          )}
        </PageSection>
      )}

      {editing && detailQuery.isLoading && <CircularProgress />}
      {editing && detailQuery.error && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => detailQuery.refetch()}>Yeniden Dene</Button>}>
          Kayıt yüklenemedi.
        </Alert>
      )}

      {showFields && (
        <>
          <PageSection
            title="Hesap Türü"
            subtitle={registeredAtIyzico ? 'iyzico\'ya gönderilen kaydın hesap türü değiştirilemez.' : undefined}
          >
            <RadioGroup
              value={values.accountType}
              onChange={(event) => {
                set('accountType', event.target.value as IyzicoSubMerchantType);
                setErrors({});
              }}
            >
              {(Object.keys(TYPE_FIELDS) as IyzicoSubMerchantType[]).map((type) => (
                <FormControlLabel
                  key={type}
                  value={type}
                  disabled={registeredAtIyzico}
                  control={<Radio />}
                  sx={{ alignItems: 'flex-start', mb: 1, '& .MuiRadio-root': { pt: 0.25 } }}
                  label={
                    <>
                      <Typography variant="body1">{ACCOUNT_TYPE_LABELS[type]}</Typography>
                      <Typography variant="body2" color="text.secondary">{ACCOUNT_TYPE_HELP[type]}</Typography>
                    </>
                  }
                />
              ))}
            </RadioGroup>
            <Box sx={{ mt: 2 }}>
              {values.accountType === 'PERSONAL' ? (
                <FormGrid>
                  <TextField {...field('contactName', 'Ad')} />
                  <TextField {...field('contactSurname', 'Soyad')} />
                  <TextField
                    {...field('identityNumber', 'T.C. Kimlik Numarası')}
                    inputProps={{ inputMode: 'numeric' }}
                    onChange={(event) => set('identityNumber', normalizeTaxLikeNumber(event.target.value, 11))}
                  />
                </FormGrid>
              ) : (
                <FormGrid>
                  <TextField {...field('legalCompanyTitle', 'Resmi Unvan', 'Vergi levhasında yazdığı gibi.')} />
                  <TextField {...field('taxOffice', 'Vergi Dairesi')} />
                  {values.accountType === 'PRIVATE_COMPANY' ? (
                    <TextField
                      {...field('identityNumber', 'T.C. Kimlik Numarası')}
                      inputProps={{ inputMode: 'numeric' }}
                      onChange={(event) => set('identityNumber', normalizeTaxLikeNumber(event.target.value, 11))}
                    />
                  ) : (
                    <TextField
                      {...field('taxNumber', 'Vergi Numarası')}
                      inputProps={{ inputMode: 'numeric' }}
                      onChange={(event) => set('taxNumber', normalizeTaxLikeNumber(event.target.value, 10))}
                    />
                  )}
                </FormGrid>
              )}
            </Box>
          </PageSection>

          <PageSection
            title="Banka ve İletişim"
            subtitle={editing ? undefined : 'Kayıtta bulunan bilgiler dolduruldu. Kaydetmeden önce kontrol edin.'}
          >
            <FormGrid>
              <TextField
                {...field('iban', 'IBAN', 'Hesap, yukarıdaki kişi ya da kurumun adına olmalı.')}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
                onChange={(event) => set('iban', normalizeIban(event.target.value))}
              />
              <TextField {...field('name', 'Kayıt Adı', 'Pazar Yeri listesinde bu adla görünür.')} />
              <TextField {...field('email', 'E-posta')} type="email" />
              <TextField
                {...field('phone', 'Telefon')}
                placeholder="0555 111 22 33"
                onBlur={() => { if (isValidPhone(values.phone)) set('phone', normalizePhone(values.phone)); }}
              />
            </FormGrid>
            <TextField {...field('address', 'Adres')} multiline minRows={2} sx={{ mt: 2 }} />
          </PageSection>

          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack direction="row" spacing={1.5} justifyContent="flex-end">
            <Button onClick={() => navigate(backPath)} disabled={saving}>Vazgeç</Button>
            <Button variant="contained" onClick={submit} disabled={saving}>
              {saving ? 'Gönderiliyor' : 'Kaydet ve iyzico\'ya Gönder'}
            </Button>
          </Stack>
        </>
      )}
    </PageContainer>
  );
}
