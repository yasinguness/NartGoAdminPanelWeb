import { api } from './api';

/**
 * NartMusic topluluk katkıları (music-service `/music/admin/contributions`).
 * Plan: docs/plan/nartmusic-topluluk-katki.md. Kabul türe göre sunucuda uygulanır.
 */

export type ContributionKind = 'lyrics' | 'info' | 'timing' | 'audio';
export type ContributionStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

export const CONTRIBUTION_KIND_LABEL: Record<ContributionKind, string> = {
  lyrics: 'Söz', info: 'Bilgi', timing: 'Zamanlama', audio: 'Müzik',
};
export const CONTRIBUTION_STATUS_LABEL: Record<ContributionStatus, string> = {
  pending: 'Bekliyor', accepted: 'Kabul Edildi', rejected: 'Kabul Edilmedi', withdrawn: 'Geri Çekildi',
};
export const LYRIC_SCRIPT_LABEL: Record<string, string> = { latn: 'Latin Harfleri', cyrl: 'Kiril Harfleri', pron: 'Türkçe Okunuş' };
export const AUDIO_SOURCE_LABEL: Record<string, string> = {
  own: 'Kendi Kaydı', permission: 'İzin Alındı', traditional: 'Halk Kaydı', unknown: 'Bilmiyor',
};

export interface Contribution {
  id: string; kind: ContributionKind; status: ContributionStatus; workId?: string; workTitle?: string;
  recordingId?: string; lyricVersionId?: string; assetId?: string; contributorId: string; contributorName?: string;
  showName: boolean; payload: Record<string, unknown>; note?: string; reviewerId?: string; reviewNote?: string;
  reviewedAt?: string; resultId?: string; createdAt: string;
}

export interface ContributionDetail {
  item: Contribution;
  currentLyrics: string[];
  currentScript?: string;
  audioUrl?: string;
  assetStatus?: string;
  timing: { seq: number; text: string; startMs?: number }[];
}

const unwrap = <T,>(response: { data: unknown }): T => {
  const body = response.data as { data?: T } | T;
  return (body && typeof body === 'object' && 'data' in (body as object) ? (body as { data: T }).data : body) as T;
};

const C = '/music/admin/contributions';

/** Katkıcı sayacı: gönderi silinse de kalır (ileride topluluk elçisi seçimi). */
export interface AcceptResult {
  item: Contribution;
  published: boolean;
  warnings: string[];
}

export interface Contributor {
  contributorId: string; displayName?: string; submitted: number; accepted: number; rejected: number;
  lyrics: number; timing: number; info: number; audio: number; firstAt: string; lastAt: string;
}

export const musicContributionService = {
  async list(params: { status?: ContributionStatus; kind?: ContributionKind | '' }): Promise<Contribution[]> {
    return unwrap(await api.get(C, { params: { status: params.status, kind: params.kind || undefined } }));
  },
  async count(config?: Record<string, unknown>): Promise<{ pending: number }> {
    return unwrap(await api.get(`${C}/count`, config));
  },
  async contributors(limit = 100): Promise<Contributor[]> {
    return unwrap(await api.get(`${C}/contributors`, { params: { limit } }));
  },
  async detail(id: string): Promise<ContributionDetail> {
    return unwrap(await api.get(`${C}/${id}`));
  },
  /** publish: kabulle birlikte dinleyiciye aç (izin yetkisi ister). Şart eksikse kabul yine geçer, eksikler warnings'te. */
  async accept(id: string, note: string, publish = false): Promise<AcceptResult> {
    return unwrap(await api.post(`${C}/${id}/accept`, { note, publish }));
  },
  async reject(id: string, note: string): Promise<Contribution> {
    return unwrap(await api.post(`${C}/${id}/reject`, { note }));
  },
};
