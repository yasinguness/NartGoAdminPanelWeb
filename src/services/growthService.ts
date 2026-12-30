import { api } from './api';

/**
 * Kontrol paneli kullanım sayıları (auth-service GrowthInsightsService).
 * "Açan kişi": o gün uygulamada en az bir ekran gören kişi. Arka planda uyanma ve giriş kaydı sayılmaz.
 */
export interface Metric { value: number; previous: number | null }
export interface GrowthDay { day: string; returning: number; fresh: number }
export interface GrowthCohort { week: string; size: number; w1: number | null; w2: number | null; w4: number | null; w8: number | null; w12: number | null }

export interface GrowthOverview {
  measuredSince: string | null;
  today: string;
  totalUsers: number;
  daily: Metric;
  weekly: Metric;
  monthly: Metric;
  signups: Metric;
  firstWeek: { signedUp: number; returned: number; previousSignedUp: number | null; previousReturned: number | null };
  days: GrowthDay[];
  cohorts: GrowthCohort[];
  weekdays: { isoDay: number; people: number }[];
  platforms: { platform: string; people30: number; people7: number }[];
  actions: { key: string; people: number; previousPeople: number | null }[];
  lastSeen: { bucket: 'D7' | 'D30' | 'D60' | 'D90' | 'OLDER'; people: number }[];
  pushes: { campaign: string; sent: number; returned: number }[];
  /** Uygulamanın yeni sürümünden gelir; eski sürümde boş. */
  signupSteps?: { step: 'identity' | 'race' | 'family'; viewed: number; completed: number; skipped: number; noResult: number }[];
}

export interface RecallPreview {
  from: string;
  to: string;
  silentDays: number;
  people: number;
  withoutNews: number;
  alreadySent: number;
  samples: { variant: string; people: number; title: string; body: string }[];
}

const data = <T,>(body: unknown): T => (body as { data: T }).data;

export const growthService = {
  async overview(): Promise<GrowthOverview> {
    // Süs değil ama 401'i oturumu kapatmamalı.
    const res = await api.get('/auth/admin/growth/overview', { skipAuthRedirect: true } as Record<string, unknown>);
    return data<GrowthOverview>(res.data);
  },
  async recallPreview(from: string, to: string, silentDays: number): Promise<RecallPreview> {
    return data<RecallPreview>((await api.get('/auth/admin/growth/recall', { params: { from, to, silentDays } })).data);
  },
  async recallSend(p: RecallPreview): Promise<number> {
    const res = await api.post('/auth/admin/growth/recall', { from: p.from, to: p.to, silentDays: p.silentDays, expected: p.people });
    return data<{ sent: number }>(res.data).sent;
  },
};
