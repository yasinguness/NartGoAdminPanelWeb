import type { AddressValue } from '../../components/GooglePlacesInput';
import { EventLink, EventResponseDTO } from '../../types/events/eventModel';
import { EventSaleKind, eventSaleKind } from '../../utils/eventStatus';
import { fromPickerDate, toPickerDate } from '../../utils/zonedTime';

/**
 * "Bilgiler" formunun veri tarafı: kayıttan forma, formdan değişikliğe ve
 * doğrulamaya. Ekrandan bağımsızdır.
 */
export interface EventForm {
  name: string;
  categoryId: string;
  description: string;
  /** Etkinliğin kendi saat dilimindeki duvar saati. */
  start: Date | null;
  end: Date | null;
  address: AddressValue | null;
  addressDirections: string;
  cover: string;
  sale: EventSaleKind;
  price: string;
  capacity: string;
  instagram: string;
  website: string;
}

export type EventFormErrors = Partial<Record<keyof EventForm, string>>;

const linkValue = (links: EventLink[] | undefined, type: EventLink['type']) =>
  links?.find(l => l.type === type)?.value ?? '';

/** Eski kayıtlarda açık adres boş olabilir; kutu o zaman il ve ilçeyle dolar. */
function toAddressValue(address: EventResponseDTO['address'] | null | undefined): AddressValue | null {
  if (!address) return null;
  const description = address.description
    || [address.street, address.district, address.city].filter(Boolean).join(', ');
  return description ? { ...address, description } : null;
}

export function toEventForm(event: EventResponseDTO): EventForm {
  return {
    name: event.name ?? '',
    categoryId: event.category?.id ?? '',
    description: event.description ?? '',
    start: toPickerDate(event.eventTime, event.eventTimeZone),
    end: toPickerDate(event.endTime, event.eventTimeZone),
    address: toAddressValue(event.address),
    addressDirections: event.address?.addressDirections ?? '',
    cover: event.image ?? '',
    sale: eventSaleKind(event),
    price: event.ticketPrice ? String(event.ticketPrice).replace('.', ',') : '',
    capacity: event.maxParticipants ? String(event.maxParticipants) : '',
    instagram: linkValue(event.links, 'INSTAGRAM'),
    website: linkValue(event.links, 'WEBSITE'),
  };
}

const comparable = (value: EventForm[keyof EventForm]) => {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value === 'object') return `${value.description}|${value.latitude}|${value.longitude}`;
  return typeof value === 'string' ? value.trim() : value;
};

export function changedFields(form: EventForm, base: EventForm): (keyof EventForm)[] {
  return (Object.keys(form) as (keyof EventForm)[]).filter(key => comparable(form[key]) !== comparable(base[key]));
}

const parsePrice = (value: string) => Number(value.trim().replace(',', '.'));

export function validateEventForm(
  form: EventForm,
  base: EventForm,
  context: { sold: number; ticketsSold: number; now: number; zone?: string | null },
): EventFormErrors {
  const errors: EventFormErrors = {};
  const changed = new Set(changedFields(form, base));
  const valid = (date: Date | null): date is Date => !!date && !Number.isNaN(date.getTime());

  if (!form.name.trim()) errors.name = 'Etkinlik adını yazın.';
  else if (form.name.trim().length > 200) errors.name = 'Etkinlik adı en fazla 200 karakter olabilir.';

  if (!form.categoryId && base.categoryId) errors.categoryId = 'Kategori seçin.';
  if (!form.description.trim() && base.description.trim()) errors.description = 'Açıklama boş bırakılamaz.';

  // Geçmiş tarih yalnız başlangıç değiştirildiyse hatadır: başlamış etkinliğin açıklaması düzenlenebilmeli.
  if (!valid(form.start)) errors.start = 'Başlangıç tarihini ve saatini girin.';
  else if (changed.has('start') && Date.parse(fromPickerDate(form.start, context.zone)) < context.now) {
    errors.start = 'Yeni başlangıç geçmiş bir tarih olamaz.';
  }
  if (form.end && !valid(form.end)) errors.end = 'Geçerli bir bitiş tarihi girin.';
  else if (!form.end && base.end) errors.end = 'Bitiş tarihini girin.';
  else if (form.end && valid(form.start) && form.end <= form.start) errors.end = 'Bitiş, başlangıçtan sonra olmalı.';

  if (changed.has('address')) {
    if (!form.address) errors.address = 'Listeden bir yer seçin.';
    else if (!form.address.city) errors.address = 'Seçilen yerin şehri bulunamadı. Daha açık bir adres seçin.';
  } else if (changed.has('addressDirections') && !form.address) {
    errors.address = 'Yol tarifi için önce yer seçin.';
  }

  if (form.sale === 'external' || form.sale === 'unknown') {
    const price = parsePrice(form.price);
    if ((changed.has('price') || changed.has('sale')) && !(price > 0)) errors.price = 'Sıfırdan büyük bir fiyat yazın.';
  }
  if (changed.has('sale') && context.ticketsSold > 0) {
    errors.sale = 'Bileti satılmış etkinliğin ödeme şekli değiştirilemez.';
  }

  if (changed.has('capacity')) {
    const capacity = Number(form.capacity);
    if (!Number.isInteger(capacity) || capacity < 1) errors.capacity = 'En az 1 kişilik bir sayı yazın.';
    else if (capacity < context.sold) errors.capacity = `Şu an ${context.sold} katılımcı var, kapasite bundan az olamaz.`;
  }

  return errors;
}

/** `PUT /events/{id}` gövdesi. Yalnız değişen alanlar gider; bağlantıların ucu ayrıdır. */
export function eventUpdatePayload(form: EventForm, base: EventForm, zone?: string | null): Record<string, unknown> {
  const changed = new Set(changedFields(form, base));
  const payload: Record<string, unknown> = {};

  if (changed.has('name')) payload.name = form.name.trim();
  if (changed.has('categoryId')) payload.categoryId = form.categoryId;
  if (changed.has('description')) payload.description = form.description.trim();
  if (changed.has('start') && form.start) payload.eventTime = fromPickerDate(form.start, zone);
  if (changed.has('end') && form.end) payload.endTime = fromPickerDate(form.end, zone);
  if (changed.has('capacity')) payload.maxParticipants = Number(form.capacity);

  if (changed.has('address') && form.address) {
    const { city, district, country, countryCode, street, postalCode, description, latitude, longitude } = form.address;
    payload.address = {
      city, country, countryCode, description, latitude, longitude,
      // İlçesi olmayan yerde (çoğu yurt dışı adresi) sunucu alanı boş kabul etmiyor.
      district: district || city,
      street: street ?? null,
      postalCode: postalCode ?? null,
    };
  }
  if (changed.has('addressDirections')) {
    payload.address = { ...(payload.address as object | undefined), addressDirections: form.addressDirections.trim() || null };
  }

  if (changed.has('sale')) {
    payload.isPaid = form.sale !== 'free';
    payload.ticketsSoldOnNartgo = form.sale === 'nartgo';
    if (form.sale === 'free') payload.ticketPrice = 0;
  }
  if ((changed.has('price') || changed.has('sale')) && (form.sale === 'external' || form.sale === 'unknown')) {
    payload.ticketPrice = parsePrice(form.price);
  }
  return payload;
}

export const linksChanged = (form: EventForm, base: EventForm) =>
  changedFields(form, base).some(key => key === 'instagram' || key === 'website');
