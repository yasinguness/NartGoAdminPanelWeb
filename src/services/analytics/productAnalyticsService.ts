/**
 * Ürün Kullanım Analitiği servisi — mobile SDK event'lerinin aggregate okumaları.
 *
 * Backend admin endpoint'leri:
 *   GET /analytics/admin/events/top
 *   GET /analytics/admin/events/by-platform
 *   GET /analytics/admin/events/daily-trend
 *   GET /analytics/admin/events/first-screen-distribution
 */
import { api } from '../api';
import type {
  AppUsageDto,
  TopEventDto,
  PlatformBreakdownDto,
  DailyTrendPointDto,
  FirstScreenDistributionDto,
} from '../../types/analytics/productAnalytics';

function unwrap<T>(body: any): T | null {
  if (!body) return null;
  if (typeof body === 'object' && 'data' in body && 'success' in body) {
    return (body.data ?? null) as T | null;
  }
  return body as T;
}

async function safeArray<T>(path: string, params?: Record<string, any>): Promise<T[]> {
  try {
    const res = await api.get<any>(path, { params, skipAuthRedirect: true } as any);
    const data = unwrap<T[]>(res.data);
    return Array.isArray(data) ? data : [];
  } catch (err: any) {
    const code = err?.response?.status;
    if (code === 401 || code === 403 || code === 404 || code === 501) return [];
    throw err;
  }
}

async function getTopEvents(days: number = 7, limit: number = 20): Promise<TopEventDto[]> {
  return safeArray<TopEventDto>('/analytics/admin/events/top', { days, limit });
}

async function getEventsByPlatform(days: number = 7): Promise<PlatformBreakdownDto[]> {
  const rows = await safeArray<{ platform: string; distinctUsers: number }>('/analytics/admin/events/by-platform', { days });
  return rows.map((r) => ({ platform: r.platform, userCount: r.distinctUsers ?? 0 }));
}

async function getDailyTrend(eventName: string, days: number = 30): Promise<DailyTrendPointDto[]> {
  if (!eventName) return [];
  return safeArray<DailyTrendPointDto>('/analytics/admin/events/daily-trend', {
    eventName,
    days,
  });
}

async function getFirstScreenDistribution(days: number = 7): Promise<FirstScreenDistributionDto[]> {
  const rows = await safeArray<{ eventName: string; count: number }>(
    '/analytics/admin/events/first-screen-distribution',
    { days },
  );
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return rows.map((r) => ({ screenName: r.eventName, userCount: r.count, percentage: total ? (r.count / total) * 100 : 0 }));
}

/** Uygulamada geçirilen süre; [userId] verilirse tek kişinin. */
async function getUsage(days: number, userId?: string): Promise<AppUsageDto | null> {
  const res = await api.get<unknown>('/analytics/admin/events/usage', { params: { days, userId } });
  return unwrap<AppUsageDto>(res.data);
}

export const productAnalyticsService = {
  getTopEvents,
  getEventsByPlatform,
  getDailyTrend,
  getFirstScreenDistribution,
  getUsage,
};
