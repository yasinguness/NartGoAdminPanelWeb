/**
 * Panel yetkileri. Anahtarlar sunucudaki `PanelPermission` ile aynıdır; ad ve açıklamalar sunucudan gelir
 * (`/auth/admin/access/catalog`). Kişinin yetkileri giriş bilgisindeki rollerden okunur: panelden verilen her
 * yetki Keycloak'ta `perm:<anahtar>` rolüdür, hazır rollerin karşılığı aşağıdadır.
 *
 * Bu dosya yalnız neyin gösterileceğini belirler; asıl denetim sunucudadır. Bkz. docs/plan/nartgo-rol-yetki-yonetimi.md
 */
const MUSIC_KEYS = [
  'music.songs.edit', 'music.lyrics.edit', 'music.lyrics.approve', 'music.catalog.edit', 'music.publish',
  'music.rights', 'music.delete', 'music.community', 'music.listening', 'music.settings',
] as const;

const HERITAGE_KEYS = [
  'heritage.family.latin', 'heritage.family.cyrillic', 'heritage.family.spellings', 'heritage.family.villages',
  'heritage.family.create', 'heritage.family.merge', 'heritage.family.delete',
  'heritage.village.info', 'heritage.village.location', 'heritage.village.create', 'heritage.village.delete',
  'heritage.review', 'heritage.community', 'heritage.migration',
] as const;

const SECTION_KEYS = [
  'content.view', 'content.manage', 'events.view', 'events.manage', 'businesses.view', 'businesses.manage',
  'associations.view', 'associations.manage', 'users.view', 'users.manage', 'notifications.view', 'notifications.manage',
  'email.view', 'email.manage', 'payments.view', 'payments.manage', 'store.view', 'store.manage',
  'campaigns.view', 'campaigns.manage', 'support.view', 'support.manage', 'security.view', 'reports.view',
  'system.view', 'system.manage',
] as const;

const ALL_KEYS = [...MUSIC_KEYS, ...HERITAGE_KEYS, ...SECTION_KEYS] as const;
export type Permission = (typeof ALL_KEYS)[number];

/** Sunucudaki `PanelAccess.READY_ROLES` ile aynı. */
const READY_ROLES: Record<string, readonly Permission[]> = {
  ADMIN: ALL_KEYS,
  MUSIC_ADMIN: MUSIC_KEYS,
  MUSIC_EDITOR: ['music.songs.edit', 'music.lyrics.edit', 'music.lyrics.approve', 'music.catalog.edit', 'music.community', 'music.delete'],
  RIGHTS_OFFICER: ['music.publish', 'music.rights'],
  NART_VILLAGE_EDITOR: HERITAGE_KEYS,
};

const PREFIX = 'perm:';
const KNOWN = new Set<string>(ALL_KEYS);

/** Rollerden etkin yetkiler; yönetme yetkisi görmeyi de içerir. */
export function permissionsOf(roles: string[]): Set<Permission> {
  const out = new Set<Permission>();
  for (const role of roles) {
    READY_ROLES[role.toUpperCase()]?.forEach((p) => out.add(p));
    const key = role.toLowerCase();
    if (!key.startsWith(PREFIX) || !KNOWN.has(key.slice(PREFIX.length))) continue;
    const p = key.slice(PREFIX.length) as Permission;
    out.add(p);
    if (p.endsWith('.manage')) out.add(p.replace(/\.manage$/, '.view') as Permission);
  }
  return out;
}

const FAMILY: Permission[] = HERITAGE_KEYS.filter((k) => k.startsWith('heritage.family.'));
const VILLAGE: Permission[] = [...HERITAGE_KEYS.filter((k) => k.startsWith('heritage.village.')), 'heritage.family.villages', 'heritage.review'];
const LYRICS: Permission[] = ['music.lyrics.edit', 'music.lyrics.approve'];
const CATALOG: Permission[] = ['music.catalog.edit'];

/**
 * Adres → bu sayfayı açan yetkiler (biri yeter). En uzun eşleşen adres geçerlidir; burada olmayan adresi
 * yalnız `ROLE_ROUTE_MAP`'teki roller açar.
 */
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  '/music': [...MUSIC_KEYS],
  '/music/works': ['music.songs.edit', ...LYRICS, 'music.publish', 'music.rights', 'music.delete'],
  '/music/works/aktar': ['music.songs.edit'],
  '/music/persons': CATALOG,
  '/music/albums': CATALOG,
  '/music/lists': CATALOG,
  '/music/collections': CATALOG,
  '/music/genres': CATALOG,
  '/music/lyric-scan': [...LYRICS, 'music.settings'],
  '/music/recordings': ['music.lyrics.edit'],
  '/music/contributions': ['music.community'],
  '/music/playlists': ['music.community'],
  '/music/listening': ['music.listening'],

  '/heritage/families': [...FAMILY, 'heritage.review'],
  '/heritage/villages': VILLAGE,
  '/heritage/locations': ['heritage.village.location'],
  '/heritage/desk': ['heritage.community'],
  '/heritage/announcements': ['heritage.community'],
  '/heritage/voices': ['heritage.community'],
  '/heritage/photos': ['heritage.community'],
  '/heritage/migration': ['heritage.migration'],

  '/editor-masasi': ['content.view'],
  '/icerik-merkezi': ['content.view'],
  '/editors-desk': ['content.view'],
  '/instagram-queue': ['content.view'],
  '/instagram-analytics': ['content.view'],
  '/content': ['content.view'],
  '/content/new': ['content.manage'],
  '/articles': ['content.view'],
  '/reading/comments': ['content.view'],
  '/reading/editor-applications': ['content.view'],
  '/phrases': ['content.view'],
  '/feeds': ['content.view'],
  '/featured-stories': ['content.view'],
  '/bulletins': ['content.view'],
  '/community/rooms': ['content.view'],

  '/events': ['events.view'],
  '/events/instagram-candidates': ['events.view'],
  '/event-categories': ['events.view'],
  '/event-creation': ['events.manage'],
  '/event-console': ['events.view'],
  '/event-operations': ['events.view'],
  '/tickets': ['events.view', 'payments.view'],
  '/seat-templates': ['events.view'],
  '/seat-templates/new': ['events.manage'],
  '/gate-ops': ['events.view'],

  '/businesses': ['businesses.view'],
  '/businesses/new': ['businesses.manage'],
  '/businesses/promotions': ['businesses.view'],
  '/business-claims': ['businesses.view'],
  '/business-categories': ['businesses.view'],
  '/associations': ['associations.view'],
  '/associations/new': [], // dernek açma yalnız yöneticide
  '/nartstore-interest': ['store.view'],

  '/users': ['users.view'],
  '/user-activity': ['users.view'],
  '/user-cards': ['users.view'],

  '/notifications': ['notifications.view'],
  '/notifications/new': ['notifications.manage'],
  '/notification-calendar': ['notifications.view'],
  '/manual-email': ['email.manage'],
  '/email-templates': ['email.view'],
  '/email-logs': ['email.view'],

  '/sales-command': ['payments.view'],
  '/finance': ['payments.view'],
  '/settlement-finance': ['payments.view'],
  '/sub-merchants': ['payments.view'],
  '/sub-merchants/new': ['payments.manage'],

  '/growth/coupons': ['campaigns.view'],
  '/growth/referrals': ['campaigns.view'],
  '/growth/segments': ['campaigns.view'],
  '/raffle': ['campaigns.view'],
  '/gamification': ['campaigns.view'],

  '/executive': ['reports.view'],
  '/engagement': ['reports.view'],
  '/growth/funnel': ['reports.view'],
  '/growth/cohorts': ['reports.view'],
  '/growth/churn': ['reports.view'],

  '/support/contact': ['support.view'],
  '/security/sessions': ['security.view'],
  '/security/anomalies': ['security.view'],
  '/security/fraud': ['security.view'],
  '/audit-log': ['security.view'],
  '/feature-flags': ['system.view'],
  '/ops/dlq': ['system.view'],
  '/ops/jobs': ['system.view'],
};

/** Düzenleme adresleri: listeyi görebilen kişi bunları açamaz. */
const EDIT_ROUTES: [RegExp, Permission][] = [
  [/^\/content\/[^/]+\/edit$/, 'content.manage'],
  [/^\/notifications\/[^/]+\/edit$/, 'notifications.manage'],
  [/^\/sub-merchants\/[^/]+\/edit$/, 'payments.manage'],
];

const BY_LENGTH = Object.keys(ROUTE_PERMISSIONS).sort((a, b) => b.length - a.length);

export function routePermissions(path: string): Permission[] {
  const edit = EDIT_ROUTES.find(([re]) => re.test(path));
  if (edit) return [edit[1]];
  const hit = BY_LENGTH.find((p) => path === p || path.startsWith(`${p}/`));
  return hit ? ROUTE_PERMISSIONS[hit] : [];
}

/** Görmeyle açılan bölümde değişiklik yapmak için gereken yetkiler (biri yeter); müzik ve sülalede ayrım sayfa içindedir. */
export function managePermissions(path: string): Permission[] {
  return routePermissions(path)
    .filter((p) => p.endsWith('.view'))
    .map((p) => p.replace(/\.view$/, '.manage'))
    .filter((p): p is Permission => KNOWN.has(p));
}
