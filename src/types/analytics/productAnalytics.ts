/**
 * Ürün kullanım analitiği (mobile SDK → /analytics/events/track).
 * Admin panel sadece aggregate read endpoint'lerini kullanır.
 */

/** Mobil uygulamada geçirilen süre (/usage). */
export interface AppUsageDto {
  days: number;
  users: number;
  sessions: number;
  minutes: number;
  minutesPerSession: number;
  minutesPerUserDay: number;
  daily: { day: string; users: number; sessions: number; minutes: number }[];
  screens: { screen: string; minutes: number; users: number }[];
}

export interface TopEventDto {
  eventName: string;
  count: number;
}

export interface PlatformBreakdownDto {
  platform: string;
  userCount: number;
}

export interface DailyTrendPointDto {
  date: string; // ISO date (yyyy-MM-dd)
  count: number;
}

export interface FirstScreenDistributionDto {
  screenName: string;
  userCount: number;
  percentage: number;
}
