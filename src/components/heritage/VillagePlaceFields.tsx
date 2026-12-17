import { useMemo, useState } from 'react';
import { Autocomplete, Box, Button, TextField } from '@mui/material';
import {
  FEATURED_COUNTRIES, OTHER_COUNTRIES, PLACES, centerOf, countryLabel, districtsOf, fold, provincesOf, type HeritagePlace,
} from '../../data/heritagePlaces';

export interface PlaceValue { countryCode: string; province: string; district: string }

interface Option { key: string; group: string; label: string; detail: string; search: string; countryCode: string; place?: HeritagePlace }

const countryOption = (group: string) => (c: { code: string; label: string }): Option => ({
  key: c.code, group, label: c.label, detail: '', search: fold(c.label), countryCode: c.code,
});
const OPTIONS: Option[] = [
  ...FEATURED_COUNTRIES.map(countryOption('Ülkeler')),
  ...PLACES.map((p): Option => ({
    key: `${p.countryCode}/${p.province}/${p.district}`, group: 'Bölgeler ve Şehirler', label: p.district || p.province,
    detail: [p.district && p.district !== p.province ? p.province : '', countryLabel(p.countryCode)].filter(Boolean).join(', '),
    search: fold(`${p.district} ${p.province} ${p.alt ?? ''}`), countryCode: p.countryCode, place: p,
  })),
  ...OTHER_COUNTRIES.map(countryOption('Diğer Ülkeler')),
];
const ABROAD = OPTIONS.filter((o) => o.countryCode !== 'TR');

/** Önce adıyla başlayan, sonra içinde geçen; grup sırası korunur. "Maykop" yazınca Adıgey'in diğer şehirleri gelmez. */
const filter = (options: Option[], input: string) => {
  const q = fold(input.trim());
  if (!q) return options;
  const own = (o: Option) => fold(o.label).includes(q) || (o.place ? fold(o.place.alt ?? '').includes(q) : false);
  const direct = options.filter(own);
  return direct.length ? direct : options.filter((o) => o.search.includes(q));
};

/**
 * Köyün bulunduğu yer: ülke, bölge, şehir. Ülke kutusunda Abhazya gibi ülkeler, Adıgey gibi bölgeler ve Maykop, Nalçik
 * gibi şehirler aranır; şehir seçilince üçü birden dolar. Bölge ve şehir listede yoksa elle yazılır.
 */
export default function VillagePlaceFields({ value, onChange, abroadOnly = false, onCenter, centerLabel }: {
  value: PlaceValue;
  onChange: (next: PlaceValue) => void;
  abroadOnly?: boolean;
  /** Verilirse, seçili şehrin merkezi bilinince "yaklaşık nokta" düğmesi çıkar. */
  onCenter?: (point: { lat: number; lng: number }) => void;
  centerLabel?: (name: string) => string;
}) {
  const options = abroadOnly ? ABROAD : OPTIONS;
  // Yazılırken yazılan metin, yoksa seçili ülkenin adı görünür (şehir seçilince kutuda şehir adı kalmasın).
  const [typed, setTyped] = useState<string | null>(null);
  const selected = useMemo<Option | null>(() => (value.countryCode
    ? options.find((o) => !o.place && o.countryCode === value.countryCode) ?? countryOption('Diğer Ülkeler')({ code: value.countryCode, label: countryLabel(value.countryCode) })
    : null), [options, value.countryCode]);
  const turkey = value.countryCode === 'TR';
  const center = turkey ? null : centerOf(value.countryCode, value.province, value.district);

  const setDistrict = (district: string) => {
    const province = value.province.trim() ? value.province : PLACES.find((p) => p.countryCode === value.countryCode && p.district && fold(p.district) === fold(district.trim()))?.province ?? value.province;
    onChange({ ...value, province, district });
  };

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Autocomplete<Option>
        size={abroadOnly ? 'small' : 'medium'} options={options} value={selected} groupBy={(o) => o.group} getOptionLabel={(o) => o.label}
        isOptionEqualToValue={(a, b) => a.key === b.key} filterOptions={(o) => filter(o, typed ?? '')} inputValue={typed ?? selected?.label ?? ''} noOptionsText="Bulunamadı. Ülkeyi seçip bölge ve şehri elle yazın."
        onInputChange={(_, v, reason) => setTyped(reason === 'input' ? v : null)}
        onChange={(_, o) => {
          if (!o) onChange({ ...value, countryCode: abroadOnly ? '' : 'TR' });
          else if (o.place) onChange({ countryCode: o.countryCode, province: o.place.province, district: o.place.district });
          else if (o.countryCode !== value.countryCode) onChange({ countryCode: o.countryCode, province: '', district: '' });
        }}
        renderOption={(props, o) => (
          <li {...props} key={o.key}><span>{o.label}{o.detail && <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>{`  ${o.detail}`}</Box>}</span></li>
        )}
        renderInput={(p) => <TextField {...p} label="Ülke" helperText="Abhazya gibi bir ülke ya da Adıgey, Maykop, Nalçik gibi bir yer adı yazın." />}
      />
      {turkey ? (
        <>
          <TextField label="İl" required value={value.province} onChange={(e) => onChange({ ...value, province: e.target.value })} />
          <TextField label="İlçe" required value={value.district} onChange={(e) => onChange({ ...value, district: e.target.value })} />
        </>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          <Autocomplete freeSolo size={abroadOnly ? 'small' : 'medium'} options={provincesOf(value.countryCode)} inputValue={value.province} value={value.province}
            onInputChange={(_, v) => { if (v !== value.province) onChange({ ...value, province: v }); }}
            renderInput={(p) => <TextField {...p} label="Bölge" required />} />
          <Autocomplete freeSolo size={abroadOnly ? 'small' : 'medium'} options={districtsOf(value.countryCode, value.province)} inputValue={value.district} value={value.district}
            onInputChange={(_, v) => { if (v !== value.district) setDistrict(v); }}
            renderInput={(p) => <TextField {...p} label="Şehir / İlçe" required />} />
        </Box>
      )}
      {center && onCenter && (
        <Button size="small" variant="outlined" sx={{ justifySelf: 'start', textTransform: 'none' }} onClick={() => onCenter({ lat: center.lat, lng: center.lng })}>
          {centerLabel ? centerLabel(center.name) : `${center.name} Merkezini Yaklaşık Nokta Yap`}
        </Button>
      )}
    </Box>
  );
}
