/**
 * Köy kayıtlarında kullanılan ülkeler ve Türkiye dışındaki bölge/şehirler. Tek kaynak: konum inceleme masası,
 * Köyler formu ve listeler buradan okur.
 *
 * Kayıtta yalnız iki harfli ülke kodu tutulur; bölge ve şehir serbest metindir, buradaki yerler öneridir.
 * Abhazya (XA) ve Güney Osetya'nın (XO) resmî kodu yok; Kosova'nın XK'sı gibi ayrılmış kod kullanılır.
 * Sunucu karşılığı: auth-service HeritageCountries.java; kodlar ve Rusya bölge adları iki yerde aynı olmalı.
 */

export interface Country { code: string; label: string }

export interface HeritagePlace {
  countryCode: string;
  province: string;
  /** Boşsa kayıt bölgenin kendisidir. */
  district: string;
  /** Şehir merkezi; köyün tam yeri bilinmiyorsa yaklaşık nokta olarak kullanılabilir. */
  lat?: number;
  lng?: number;
  /** Aramada tanınan diğer yazımlar. */
  alt?: string;
}

/** Köylerin ve diasporanın bulunduğu yerler; listelerde önce gelir. */
const FEATURED: Country[] = [
  { code: 'TR', label: 'Türkiye' },
  { code: 'RU', label: 'Rusya' }, { code: 'XA', label: 'Abhazya' }, { code: 'XO', label: 'Güney Osetya' }, { code: 'GE', label: 'Gürcistan' }, { code: 'AZ', label: 'Azerbaycan' },
  { code: 'SY', label: 'Suriye' }, { code: 'JO', label: 'Ürdün' }, { code: 'IL', label: 'İsrail' }, { code: 'IQ', label: 'Irak' }, { code: 'LB', label: 'Lübnan' }, { code: 'EG', label: 'Mısır' }, { code: 'LY', label: 'Libya' },
  { code: 'XK', label: 'Kosova' }, { code: 'MK', label: 'Kuzey Makedonya' }, { code: 'RS', label: 'Sırbistan' }, { code: 'BA', label: 'Bosna-Hersek' }, { code: 'AL', label: 'Arnavutluk' },
  { code: 'BG', label: 'Bulgaristan' }, { code: 'RO', label: 'Romanya' }, { code: 'GR', label: 'Yunanistan' }, { code: 'UA', label: 'Ukrayna' },
  { code: 'DE', label: 'Almanya' }, { code: 'NL', label: 'Hollanda' }, { code: 'FR', label: 'Fransa' }, { code: 'BE', label: 'Belçika' }, { code: 'AT', label: 'Avusturya' }, { code: 'US', label: 'ABD' },
];

/** Geri kalan bütün ülkeler (ISO 3166): listede olmayan bir yer için çıkmaz kalmasın. */
const REST = ('AD AE AF AG AI AM AO AR AS AU AW AX BB BD BF BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ '
  + 'DJ DK DM DO DZ EC EE EH ER ES ET FI FJ FK FM FO GA GB GD GF GG GH GI GL GM GN GP GQ GT GU GW GY HK HN HR HT HU ID IE IM IN IR IS IT JE JM JP KE KG KH KI KM KN KP KR KW KY KZ '
  + 'LA LC LI LK LR LS LT LU LV MA MC MD ME MF MG MH ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RW '
  + 'SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SZ TC TD TG TH TJ TL TM TN TO TT TV TW TZ UG UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
const regionNames = new Intl.DisplayNames(['tr'], { type: 'region' });

export const FEATURED_COUNTRIES = FEATURED;
export const OTHER_COUNTRIES: Country[] = REST.map((code) => ({ code, label: regionNames.of(code) ?? code }))
  .sort((a, b) => a.label.localeCompare(b.label, 'tr'));

const LABELS = new Map([...FEATURED, ...OTHER_COUNTRIES].map((c) => [c.code, c.label]));
export const countryLabel = (code: string) => LABELS.get(code) ?? code;

const city = (countryCode: string, province: string, district: string, lat: number, lng: number, alt?: string): HeritagePlace => ({ countryCode, province, district, lat, lng, alt });
const region = (countryCode: string, province: string, alt?: string): HeritagePlace => ({ countryCode, province, district: '', alt });

/** Koordinatlar OpenStreetMap'ten (2026-12-17). Yeni yer eklemek için bir satır yeter. */
export const PLACES: HeritagePlace[] = [
  region('RU', 'Adıgey', 'Adigey Adygea Adige Cumhuriyeti'),
  city('RU', 'Adıgey', 'Maykop', 44.6062, 40.1041, 'Maikop Miyekuape'),
  city('RU', 'Adıgey', 'Adıgeysk', 44.8834, 39.191, 'Adygeisk'),
  city('RU', 'Adıgey', 'Koşehabl', 44.8965, 40.4964, 'Koshekhabl'),
  city('RU', 'Adıgey', 'Tahtamukay', 44.9213, 38.9947, 'Takhtamukay'),
  city('RU', 'Adıgey', 'Ponejukay', 44.8877, 39.3829, 'Ponezhukay'),
  city('RU', 'Adıgey', 'Hakurinohabl', 45.0201, 40.2291, 'Khakurinokhabl'),
  region('RU', 'Kabardey-Balkar', 'Kabardino-Balkarya Kabardino-Balkaria'),
  city('RU', 'Kabardey-Balkar', 'Nalçik', 43.477, 43.5967, 'Nalchik'),
  city('RU', 'Kabardey-Balkar', 'Baksan', 43.6821, 43.5344),
  city('RU', 'Kabardey-Balkar', 'Terek', 43.4827, 44.1364),
  city('RU', 'Kabardey-Balkar', 'Çegem', 43.5707, 43.5928, 'Chegem'),
  city('RU', 'Kabardey-Balkar', 'Nartkala', 43.5561, 43.8617),
  city('RU', 'Kabardey-Balkar', 'Zalukokoaje', 43.896, 43.2226, 'Zalukokoazhe'),
  city('RU', 'Kabardey-Balkar', 'Prohladni', 43.759, 44.0104, 'Prokhladny'),
  city('RU', 'Kabardey-Balkar', 'Tırnıauz', 43.3959, 42.9231, 'Tyrnyauz'),
  region('RU', 'Karaçay-Çerkes', 'Karaçay-Çerkesya Karachay-Cherkessia'),
  city('RU', 'Karaçay-Çerkes', 'Çerkessk', 44.2285, 42.0483, 'Cherkessk'),
  city('RU', 'Karaçay-Çerkes', 'Habez', 44.0461, 41.7696, 'Khabez'),
  city('RU', 'Karaçay-Çerkes', 'Adige-Habl', 44.3314, 41.9371, 'Adyge-Khabl'),
  city('RU', 'Karaçay-Çerkes', 'Karaçayevsk', 43.7716, 41.912, 'Karachayevsk'),
  city('RU', 'Karaçay-Çerkes', 'Teberda', 43.4411, 41.7437),
  region('RU', 'Krasnodar', 'Krasnodar Krayı Kuban Şapsığ'),
  city('RU', 'Krasnodar', 'Krasnodar', 45.0352, 38.9772),
  city('RU', 'Krasnodar', 'Soçi', 43.5855, 39.7231, 'Sochi'),
  city('RU', 'Krasnodar', 'Lazarevskoye', 43.9103, 39.3318, 'Psışuape'),
  city('RU', 'Krasnodar', 'Tuapse', 44.0985, 39.0719),
  city('RU', 'Krasnodar', 'Anapa', 44.8943, 37.3169),
  city('RU', 'Krasnodar', 'Novorossiysk', 44.724, 37.7691),
  city('RU', 'Krasnodar', 'Armavir', 44.9994, 41.1294),
  city('RU', 'Krasnodar', 'Uspenskoye', 44.8349, 41.3867),
  region('RU', 'Stavropol', 'Stavropol Krayı'),
  city('RU', 'Stavropol', 'Stavropol', 45.0433, 41.9691),
  city('RU', 'Stavropol', 'Pyatigorsk', 44.0398, 43.0707, 'Beşdağ Beştav'),
  city('RU', 'Stavropol', 'Kislovodsk', 43.9055, 42.7157),
  region('RU', 'Kuzey Osetya', 'Kuzey Osetya-Alanya North Ossetia'),
  city('RU', 'Kuzey Osetya', 'Vladikavkaz', 43.0246, 44.6821),
  city('RU', 'Kuzey Osetya', 'Mozdok', 43.7356, 44.6536),
  city('RU', 'Kuzey Osetya', 'Beslan', 43.1918, 44.544),
  city('RU', 'Kuzey Osetya', 'Alagir', 43.0398, 44.2205),
  city('RU', 'Kuzey Osetya', 'Digora', 43.16, 44.1585),
  region('RU', 'İnguşetya', 'Ingushetia'),
  city('RU', 'İnguşetya', 'Magas', 43.1666, 44.8048),
  city('RU', 'İnguşetya', 'Nazran', 43.2319, 44.754),
  region('RU', 'Çeçenistan', 'Chechnya'),
  city('RU', 'Çeçenistan', 'Grozni', 43.3197, 45.6934, 'Grozny Caharkale'),
  city('RU', 'Çeçenistan', 'Gudermes', 43.3486, 46.0959),
  city('RU', 'Çeçenistan', 'Argun', 43.295, 45.8689),
  city('RU', 'Çeçenistan', 'Şali', 43.1539, 45.9066, 'Shali'),
  city('RU', 'Çeçenistan', 'Urus-Martan', 43.1302, 45.5422),
  region('RU', 'Dağıstan', 'Dagestan'),
  city('RU', 'Dağıstan', 'Mahaçkale', 42.983, 47.5049, 'Makhachkala'),
  city('RU', 'Dağıstan', 'Derbent', 42.0579, 48.2888, 'Derbend'),
  city('RU', 'Dağıstan', 'Buynaksk', 42.8261, 47.122),
  city('RU', 'Dağıstan', 'Hasavyurt', 43.2469, 46.5855, 'Khasavyurt'),
  city('XA', 'Sohum', 'Sohum', 43.0031, 41.0197, 'Sukhumi Akua'),
  city('XA', 'Gudauta', 'Gudauta', 43.1078, 40.616),
  city('XA', 'Gudauta', 'Yeni Afon', 43.0812, 40.8384, 'New Athos'),
  city('XA', 'Gagra', 'Gagra', 43.2965, 40.2582),
  city('XA', 'Gagra', 'Pitsunda', 43.1598, 40.3372, 'Bıçvınta'),
  city('XA', 'Oçamçıra', 'Oçamçıra', 42.7121, 41.4721, 'Ochamchire'),
  city('XA', 'Tkuarçal', 'Tkuarçal', 42.8471, 41.6826, 'Tkvarcheli'),
  city('XA', 'Gal', 'Gal', 42.6289, 41.7372, 'Gali'),
  city('XO', 'Tshinvali', 'Tshinvali', 42.2257, 43.97, 'Tskhinvali Chinval'),
  city('GE', 'Tiflis', 'Tiflis', 41.6935, 44.8014, 'Tbilisi'),
  city('GE', 'Acara', 'Batum', 41.651, 41.636, 'Batumi'),
  city('GE', 'Kaheti', 'Ahmeta', 42.0342, 45.2109, 'Akhmeta Pankisi'),
  city('JO', 'Amman', 'Amman', 31.9516, 35.924),
  city('JO', 'Amman', 'Vadi Sir', 31.9681, 35.8159, 'Wadi as-Seer'),
  city('JO', 'Amman', 'Süveyliha', 32.0161, 35.8305, 'Sweileh'),
  city('JO', 'Ceraş', 'Ceraş', 32.2812, 35.901, 'Jerash'),
  city('JO', 'Zerka', 'Zerka', 32.0668, 36.0886, 'Zarqa'),
  city('JO', 'Zerka', 'Ruseyfe', 32.0175, 36.0435, 'Russeifa'),
  city('JO', 'Zerka', 'Azrak', 31.8333, 36.8162, 'Azraq'),
  city('SY', 'Şam', 'Şam', 33.5131, 36.3096, 'Damascus'),
  region('SY', 'Kuneytire', 'Quneitra Golan Colan'),
  city('SY', 'Humus', 'Humus', 34.7333, 36.7167, 'Homs'),
  city('SY', 'Halep', 'Halep', 36.1992, 37.1637, 'Aleppo'),
  city('SY', 'Halep', 'Menbiç', 36.5269, 37.9559, 'Manbij'),
  city('SY', 'Rakka', 'Rakka', 35.9497, 39.0089, 'Raqqa'),
  city('IL', 'Kuzey', 'Kfar Kama', 32.7211, 35.4408, 'Kefr Kama'),
  city('IL', 'Kuzey', 'Reyhaniye', 33.0482, 35.4873, 'Rehaniya'),
  city('XK', 'Priştine', 'Priştine', 42.6639, 21.1641, 'Pristina'),
  city('XK', 'Priştine', 'Obiliq', 42.6864, 21.0689, 'Obiliç'),
  city('US', 'New Jersey', 'Paterson', 40.9168, -74.1718),
  city('US', 'New Jersey', 'Wayne', 40.9492, -74.2377),
];

/** Türkçe harf ve aksan farkını yok sayar: "nalcik" = "Nalçik", "ISTANBUL" = "İstanbul". */
export const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');

export const provincesOf = (countryCode: string) => [...new Set(PLACES.filter((p) => p.countryCode === countryCode).map((p) => p.province))];
export const districtsOf = (countryCode: string, province: string) => PLACES
  .filter((p) => p.countryCode === countryCode && p.district && (!province.trim() || fold(p.province) === fold(province.trim())))
  .map((p) => p.district);

/** Seçili yerin bilinen merkezi; elle yazılmış, listede olmayan şehirde yoktur. */
export const centerOf = (countryCode: string, province: string, district: string): { name: string; lat: number; lng: number } | null => {
  const d = fold(district.trim());
  const hit = d ? PLACES.find((p) => p.countryCode === countryCode && p.lat != null && fold(p.district) === d && (!province.trim() || fold(p.province) === fold(province.trim()))) : undefined;
  return hit && hit.lat != null && hit.lng != null ? { name: hit.district, lat: hit.lat, lng: hit.lng } : null;
};
