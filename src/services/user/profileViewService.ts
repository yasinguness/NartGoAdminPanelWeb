import { api } from '../api';

/** Kullanıcının profiline bakanlar (content-service, yalnız yönetici). Bkz. docs/plan/admin-kullanicilar.md */
export type ProfileViewSource = 'ROOM' | 'VILLAGE' | 'NARTLIVE' | 'SEARCH' | 'FEED' | 'EVENT' | 'CHAT' | 'OTHER';

export interface ProfileViewer {
  userId: string | null; email: string; name: string | null; avatarUrl: string | null;
  /** Kaç ayrı günde baktı (aynı gün bir kez sayılır). */
  days: number;
  lastViewedAt: string; source: ProfileViewSource | null; sourceLabel: string | null;
}

export interface ProfileViews {
  days: number;
  /** daily dizisinin ilk günü (yyyy-aa-gg). */
  from: string;
  viewers: number; viewersThisWeek: number; daily: number[];
  /** Bu kullanıcı baktığı profillerde görünmemeyi seçmiş. */
  hidden: boolean;
  items: ProfileViewer[]; hasMore: boolean;
}

export const profileViewService = {
  async list(userId: string, days: number, page: number): Promise<ProfileViews> {
    const r = await api.get(`/content/admin/profile-views/${userId}`, { params: { days, page, size: 20 } });
    return (r.data as { data: ProfileViews }).data;
  },
};
