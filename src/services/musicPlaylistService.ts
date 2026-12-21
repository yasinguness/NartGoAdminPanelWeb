import { api } from './api';

/**
 * Dinleyicilerin herkese açık çalma listeleri (music-service `/music/admin/playlists`).
 * Gizli listeler panele gelmez.
 */
export interface ListenerPlaylist {
  id: string; name: string; ownerName?: string; songCount: number; coverId?: string; coverUrl?: string;
  /** Kapağı dinleyici yükledi; değilse şarkılardan birinin kapağı. */
  ownCover: boolean;
  /** Henüz bakılmamış bildirim sayısı. */
  reports: number;
  hidden: boolean; updatedAt: string;
}

export interface ListenerPlaylistPage { items: ListenerPlaylist[]; page: number; size: number; total: number }

const unwrap = <T,>(response: { data: unknown }): T => (response.data as { data: T }).data;
const P = '/music/admin/playlists';

export const musicPlaylistService = {
  async list(reported: boolean, page: number, size: number): Promise<ListenerPlaylistPage> {
    return unwrap(await api.get(P, { params: { reported, page, size } }));
  },
  async count(config?: Record<string, unknown>): Promise<{ reported: number }> {
    return unwrap(await api.get(`${P}/count`, config));
  },
  /** hidden true: yayından kaldırır. false: yeniden açar ya da bildirimi sorun yok diye kapatır. */
  async setHidden(id: string, hidden: boolean): Promise<void> {
    await api.put(`${P}/${id}/hidden`, { hidden });
  },
};
