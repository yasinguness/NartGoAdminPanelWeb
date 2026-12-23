import { api } from './api';
import type { PageOf, WorkPlays } from './musicService';

/** NartMusic dinleme verisi (music-service `/music/admin`). Kişi bilgisi taşıyan uçlar yalnız müzik yöneticisine açık. */

export interface SongRef { workId: string; title: string; artistName?: string; coverUrl?: string }
interface Count { key: string; label: string; count: number; minutes: number }

export interface ListeningOverview {
  days: number; listeners: number; plays: number; completes: number; lyricsOnPlays: number; activeDays: number;
  minutes: number; minutesPerListener: number; previousListeners: number; previousMinutes: number; previousPlays: number;
  daily: { day: string; listeners: number; plays: number; minutes: number }[];
  sources: { source: string; plays: number; minutes: number }[];
  hourly: { hour: number; count: number }[];
}
export interface SongListening { song: SongRef; overview: ListeningOverview }

export interface Listener {
  userId: string; displayName?: string; photoUrl?: string; plays: number; completes: number; uniqueWorks: number;
  estimatedMinutes: number; activeDays: number; topArtist?: string; topGenre?: string; lastPlayedAt: string;
}
export interface ListenerDetail {
  userId: string; displayName?: string; photoUrl?: string;
  /** Kullanıcı sayfasının kimliği; hesabı bulunamadıysa boş. */
  accountId?: string;
  lastPlayedAt?: string; uniqueWorks: number; uniqueArtists: number; overview: ListeningOverview;
  topSongs: (SongRef & { plays: number; completes: number; minutes: number })[];
  topArtists: Count[]; topGenres: Count[]; topEthnos: Count[];
}

export interface HistoryRow {
  id: string; userId: string; displayName?: string; photoUrl?: string; song?: SongRef; playedAt: string;
  /** Boşsa eski uygulama sürümü süre bildirmemiştir. */
  listenedMs?: number; songMs?: number; completed: boolean; lyricsOn: boolean; source?: string;
}
export interface HistoryFilter {
  userId?: string; workId?: string; completed?: boolean; lyricsOn?: boolean; source?: string; days: number; page: number;
}

export interface RecapPeriod { periodKey: string; listeners: number; publishedListeners: number; updatedAt: string }
export interface Recap {
  persona: string; totalPlays: number; estimatedMinutes: number; longestStreakDays: number; published: boolean;
  topWorks: { workId: string; title: string; plays: number }[]; topArtists: Count[]; topGenres: Count[];
}

const SOURCE_LABEL: Record<string, string> = {
  discover: 'Keşfet', search: 'Arama', library: 'Kitaplığım', playlist: 'Çalma Listesi', album: 'Albüm',
  collection: 'NartMusic Listesi', artist: 'Sanatçı Sayfası', song: 'Şarkı Sayfası', radio: 'Otomatik Devam', car: 'Araç Ekranı',
  other: 'Diğer', mobile: 'Bilinmiyor (Eski Sürüm)', unknown: 'Bilinmiyor',
};
export const SOURCES = Object.entries(SOURCE_LABEL).filter(([k]) => k !== 'unknown');
export const sourceLabel = (source?: string | null) => (source ? SOURCE_LABEL[source] ?? 'Diğer' : SOURCE_LABEL.unknown);

const A = '/music/admin';
const get = async <T>(path: string, params?: object): Promise<T> => (await api.get(A + path, { params })).data.data;
const id = encodeURIComponent;

export const listeningService = {
  overview: (days: number) => get<ListeningOverview>('/listening/overview', { days }),
  songs: (days: number) => get<WorkPlays[]>('/plays', { days }),
  song: (workId: string, days: number) => get<SongListening>(`/listening/songs/${id(workId)}`, { days }),
  listeners: (p: { q?: string; workId?: string; sort?: 'minutes' | 'recent'; days: number; page: number; size?: number }) =>
    get<PageOf<Listener>>('/listeners', p),
  listener: (userId: string, days: number) => get<ListenerDetail>(`/listening/listeners/${id(userId)}`, { days }),
  history: (f: HistoryFilter) => get<PageOf<HistoryRow>>('/listening/history', f),
  recaps: () => get<RecapPeriod[]>('/wrapped'),
  recap: (userId: string, period: string) => get<Recap>(`/wrapped/${id(userId)}`, { period }),
  publishRecap: async (input: { periodKey: string; published: boolean }): Promise<{ listeners: number }> =>
    (await api.post(`${A}/wrapped/publish`, input)).data.data,
};
