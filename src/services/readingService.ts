import { api } from './api';

/** Makale yorumları ve editörlük başvuruları (content-service; docs/plan/nartgo-okuma-etkilesim.md). */
export interface ReadingPerson { userId: string | null; name: string; avatarUrl: string | null }

export interface ArticleCommentItem {
  id: number; articleId: string; articleTitle: string | null; articleSlug: string | null; author: ReadingPerson | null;
  content: string; hidden: boolean; hiddenReason: 'REPORTS' | 'MODERATOR' | null; reports: number; reasons: string[]; createdAt: string;
}

export type ApplicationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface EditorApplicationItem {
  id: number; person: ReadingPerson | null; email: string; topics: string[]; about: string; sample: string | null;
  status: ApplicationStatus; reviewNote: string | null; createdAt: string; decidedAt: string | null;
}

const unwrap = <T,>(response: { data: unknown }): T => (response.data as { data: T }).data;
const P = '/content/admin';

export const readingService = {
  async pending(config?: Record<string, unknown>): Promise<{ reportedComments: number; editorApplications: number }> {
    return unwrap(await api.get(`${P}/reading/pending`, config));
  },
  async comments(reported: boolean): Promise<ArticleCommentItem[]> {
    return unwrap(await api.get(`${P}/article-comments`, { params: { reported, limit: 200 } }));
  },
  /** hidden false: yeniden açar ya da şikâyeti sorun yok diye kapatır. */
  async setHidden(id: number, hidden: boolean): Promise<void> {
    await api.put(`${P}/article-comments/${id}/hidden`, { hidden });
  },
  async applications(status: ApplicationStatus): Promise<EditorApplicationItem[]> {
    return unwrap(await api.get(`${P}/editor-applications`, { params: { status } }));
  },
  async decide(id: number, accept: boolean, note: string): Promise<void> {
    await api.post(`${P}/editor-applications/${id}/decision`, { accept, note });
  },
};
