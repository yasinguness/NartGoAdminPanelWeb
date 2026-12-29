import { api } from './api';

/**
 * Sülale kayıtları (auth-service `HeritageFamilyAdminService`): ekle, düzenle, sil, geri al.
 * Birleştirme familyAtlasService.decide, köy bağları heritageVillageService üzerinden.
 * Bkz. docs/plan/nartgo-koy-sulale-duzenleme.md
 */
export interface FamilyRow {
  id: number;
  slug: string;
  name: string;
  race: string;
  cyrillic: string | null;
  villages: number;
  /** Virgülle ayrılmış diğer yazılışlar. */
  spellings: string | null;
}
export interface FamilyPage { total: number; page: number; size: number; items: FamilyRow[] }

export interface FamilyRecordVillage { linkId: string; id: string; name: string; province: string; district: string; trust: string; source: string }
export interface FamilyChange {
  batchId: string;
  type: string;
  old: { name?: string; race?: string; cyrillic?: string | null; spellings?: Record<string, string> };
  new: { name?: string; race?: string; cyrillic?: string | null; spellings?: Record<string, string> };
  createdAt: string;
  undoneAt: string | null;
  admin: string;
  canUndo: boolean;
}
export interface FamilyRecord {
  id: number;
  slug: string;
  name: string;
  race: string;
  cyrillic: string | null;
  spellings: string[];
  villages: FamilyRecordVillage[];
  /** Sülaleyi profiline yazmış üye sayısı. */
  people: number;
  deleted: boolean;
  /** Adı kaynakta geçen ama köyü henüz sistemde olmayan kayıtlar. */
  unplaced: { name: string; province: string; district: string }[];
  log: FamilyChange[];
}
export interface FamilyBody { name: string; race: string; cyrillic: string; spellings: string[]; keepOldName?: boolean; duplicateReviewed?: boolean }
export interface SameNameFamily { familyId: number; name: string; villages: number }

const ROOT = '/auth/heritage/admin/family-desk';
const unwrap = <T,>(response: { data: unknown }): T => {
  const body = response.data as { data?: T } | T;
  return (body && typeof body === 'object' && 'data' in (body as object) ? (body as { data: T }).data : body) as T;
};

export const heritageFamilyService = {
  async list(params: { q?: string; race?: string; status?: 'active' | 'deleted'; page?: number; size?: number }): Promise<FamilyPage> {
    return unwrap(await api.get(ROOT, { params }));
  },
  /** Birleştirilmiş kayıt istenirse kalan kaydı getirir. */
  async detail(id: number): Promise<FamilyRecord> {
    let r = unwrap<FamilyRecord & { mergedInto?: number }>(await api.get(`${ROOT}/${id}`));
    for (let hop = 0; r.mergedInto && hop < 5; hop++) r = unwrap(await api.get(`${ROOT}/${r.mergedInto}`));
    return r;
  },
  async sameName(name: string, exclude?: number): Promise<SameNameFamily[]> {
    return unwrap(await api.get(`${ROOT}/same-name`, { params: { name, exclude } }));
  },
  async create(body: FamilyBody): Promise<{ id: number; slug: string }> { return unwrap(await api.post(ROOT, body)); },
  async update(id: number, body: FamilyBody): Promise<{ changed: boolean; batchId?: string }> { return unwrap(await api.put(`${ROOT}/${id}`, body)); },
  async undo(batchId: string): Promise<void> { await api.post(`${ROOT}/changes/${encodeURIComponent(batchId)}/undo`); },
  async remove(id: number): Promise<void> { await api.delete(`${ROOT}/${id}`); },
  async restore(id: number): Promise<void> { await api.post(`${ROOT}/${id}/restore`); },
};

export const FAMILY_RACES: [string, string][] = [['adige', 'Çerkes (Adige)'], ['abhaz', 'Abhaz / Abaza'], ['cecen', 'Çeçen'], ['oset', 'Oset'], ['dagistan', 'Dağıstan'], ['karacay', 'Karaçay']];
/** Halk kodunu okunur ada çevirir (adige → Çerkes (Adige)). */
export const familyRaceLabel = (race?: string | null): string => (race ? FAMILY_RACES.find(([v]) => v === race.toLowerCase())?.[1] ?? race : 'Halk Belirtilmemiş');
