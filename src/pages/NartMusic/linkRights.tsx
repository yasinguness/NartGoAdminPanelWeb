/** SoundCloud'da yükleyenin seçtiği lisans; parça bilgisinde gösterilir. */
export const LICENSES: Record<string, string> = {
  'all-rights-reserved': 'Tüm hakları saklı',
  'no-rights-reserved': 'Hak talep edilmiyor',
  'cc-by': 'CC BY',
  'cc-by-sa': 'CC BY-SA',
  'cc-by-nd': 'CC BY-ND',
  'cc-by-nc': 'CC BY-NC',
  'cc-by-nc-sa': 'CC BY-NC-SA',
  'cc-by-nc-nd': 'CC BY-NC-ND',
};

export const licenseLabel = (l?: string | null) => (l ? LICENSES[l] ?? l : 'belirtilmemiş');
