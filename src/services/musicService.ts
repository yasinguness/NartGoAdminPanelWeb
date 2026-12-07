import { api } from './api';

/**
 * NartMusic yönetimi (music-service, `/api/v1/music/admin`). Bkz. docs/plan/nartmusic-uygulama-plani.md.
 * Rol ayrımını sunucu yapar (MusicRoles); panel yalnız `capabilities` ile düğmeleri açar.
 */

export type MusicCapability = 'edit' | 'rights';

export interface MusicOverview {
  /** Eser sayısı, duruma göre (draft, published, unpublished, archived). */
  works: Record<string, number>;
  /** Kayıt sayısı, duruma göre (draft, in_review, published, unpublished). */
  recordings: Record<string, number>;
  openDisputes: number;
  /** 30 gün içinde süresi dolan izinler. */
  expiringRights: number;
  capabilities: MusicCapability[];
}

const unwrap = <T,>(response: { data: unknown }): T => {
  const body = response.data as { data?: T } | T;
  return (body && typeof body === 'object' && 'data' in (body as object) ? (body as { data: T }).data : body) as T;
};

export const musicService = {
  async overview(): Promise<MusicOverview> {
    return unwrap<MusicOverview>(await api.get('/music/admin/overview'));
  },
};
