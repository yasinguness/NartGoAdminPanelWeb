import { api } from './api';

/** Söz Tarama (music-service `/music/admin/lyric-scan`): sözü olmayan şarkılar sırayla aranır, bulunan editöre gösterilir. */
export interface LyricScanState {
  on: boolean;
  /** Sunucuda hangi anahtarlar var. */
  claude: boolean; astra: boolean;
  /** Tarama kendiliğinden durduysa nedeni. */
  stopped?: string;
  /** Şu an aranan şarkı. */
  current?: string;
  waiting: number; found: number; notFound: number; today: number; dailySongs: number; monthUsd: number;
}

export interface LyricScanItem {
  workId: string; title: string; performer?: string; recordingId?: string; status: 'found' | 'not_found' | 'failed';
  finder?: 'claude' | 'astra'; sourceUrl?: string; note?: string; finishedAt?: string;
  /** Yalnız bulunanlarda; metin sayfadan alınamadıysa boş. */
  answer?: { lines?: { orig?: string; latn?: string; from?: 'web' | 'heard' }[] };
}

const unwrap = <T,>(response: { data: unknown }): T => (response.data as { data: T }).data;
const P = '/music/admin/lyric-scan';

export const musicLyricScanService = {
  async state(): Promise<LyricScanState> { return unwrap(await api.get(P)); },
  async count(config?: Record<string, unknown>): Promise<{ found: number }> { return unwrap(await api.get(`${P}/count`, config)); },
  async items(found: boolean, page: number): Promise<LyricScanItem[]> { return unwrap(await api.get(`${P}/items`, { params: { found, page } })); },
  async turn(on: boolean): Promise<LyricScanState> { return unwrap(await api.put(P, { on })); },
  async reject(workId: string): Promise<void> { await api.post(`${P}/${workId}/reject`); },
  async again(workId: string): Promise<void> { await api.post(`${P}/${workId}/again`); },
};
