import {
  COLLECTION_STATUS_LABEL, type CollectionInput, type MusicCollection,
} from '../../../services/musicService';

/** Albüm, liste ve halk sayfası sunucuda aynı kayıttır (koleksiyon); ayrımı buradaki kurallar yapar. */
export const isAlbum = (c: MusicCollection) => c.kind === 'album';
export const isEthnosPage = (c: MusicCollection) => !isAlbum(c) && !c.parentId && !!c.ethnosCode;

export const collectionHref = (c: MusicCollection) => `/music/${isAlbum(c) ? 'albums' : 'lists'}/${c.id}`;

export const groupCollections = (all: MusicCollection[]) => ({
  lists: all.filter((c) => !isAlbum(c) && !c.parentId && !c.ethnosCode),
  albums: all.filter(isAlbum),
  ethnosPages: all.filter(isEthnosPage),
});

export type OrderGroup = 'lists' | 'albums' | 'ethnosPages' | { parentId: string };

/** Üst düzeyde listeler, albümler ve halklar ayrı gösterilir ama sunucu hepsinin sırasını birlikte ister. */
export function orderRequest(all: MusicCollection[], group: OrderGroup, ids: string[]) {
  if (typeof group === 'object') return { parentId: group.parentId, ids };
  const g = groupCollections(all);
  const part = (key: 'lists' | 'albums' | 'ethnosPages') => (key === group ? ids : g[key].map((c) => c.id));
  return { parentId: null, ids: [...part('lists'), ...part('albums'), ...part('ethnosPages')] };
}

export const toInput = (c: MusicCollection): CollectionInput => ({
  parentId: c.parentId ?? null,
  ethnosCode: c.ethnosCode ?? null,
  nameTr: c.nameTr,
  nameNative: c.nameNative ?? '',
  nameEn: c.nameEn ?? '',
  selection: c.selection,
  rule: c.selection === 'tag_rule' ? c.rule ?? { genres: [] } : null,
  status: c.status,
  showOnHome: c.showOnHome,
  coverAssetId: c.coverAssetId ?? null,
  kind: c.kind ?? 'list',
  artistId: c.artistId ?? null,
  releaseYear: c.releaseYear ?? null,
  description: c.description ?? '',
});

export type LiveState = 'live' | 'partial' | 'off';

/** Albüm açık olsa da yayında şarkısı yoksa uygulamada görünmez; durum buna göre yazılır. */
export function liveState(c: MusicCollection): { state: LiveState; label: string } {
  if (c.status !== 'published') return { state: 'off', label: COLLECTION_STATUS_LABEL[c.status] };
  if (!isAlbum(c) || c.publishedItemCount === undefined) return { state: 'live', label: 'Yayında' };
  if (c.publishedItemCount === 0) return { state: 'off', label: 'Yayında Şarkı Yok' };
  return c.publishedItemCount < c.itemCount ? { state: 'partial', label: 'Kısmen Yayında' } : { state: 'live', label: 'Yayında' };
}

export const matches = (c: MusicCollection, q: string) => {
  const term = q.trim().toLocaleLowerCase('tr');
  return !term || [c.nameTr, c.nameNative, c.nameEn, c.artistName, c.releaseYear?.toString()]
    .some((v) => v?.toLocaleLowerCase('tr').includes(term));
};

export const moveItem = <T,>(list: T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
};
