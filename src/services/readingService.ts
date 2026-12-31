import { api } from './api';

/** Makale yorumları ve editörlük başvuruları (content-service; docs/plan/nartgo-okuma-etkilesim.md). */
export interface ReadingPerson { userId: string | null; name: string; avatarUrl: string | null }

export interface ArticleCommentItem {
  id: number; articleId: string; articleTitle: string | null; articleSlug: string | null; author: ReadingPerson | null;
  content: string; hidden: boolean; hiddenReason: 'REPORTS' | 'MODERATOR' | null; reports: number; reasons: string[]; createdAt: string;
  /** Yanıtsa üst yorum. */
  parentId: number | null;
  /** Bu panel kullanıcısının kendi yorumu; yalnız o düzenlenebilir. */
  mine: boolean;
}

export type ReactionKind = 'LIKE' | 'DISLIKE';
export interface ArticleReactionItem { id: number; person: ReadingPerson | null; kind: ReactionKind; createdAt: string }
export interface Paged<T> { items: T[]; nextBefore: number | null }

export interface ReadingOverview {
  likes: number; comments: number;
  days: { date: string; likes: number; comments: number }[];
  articles: { id: string; title: string; likes: number; comments: number; views: number }[];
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
  async myReaction(slug: string): Promise<ReactionKind | null> {
    const result = unwrap<{ myReaction?: ReactionKind }>(await api.get(`/content/articles/${encodeURIComponent(slug)}/engagement`));
    return result.myReaction ?? null;
  },
  async setLike(slug: string, liked: boolean): Promise<void> {
    await api.put(`/content/articles/${encodeURIComponent(slug)}/reaction`, { kind: liked ? 'LIKE' : null });
  },
  async adjustCounter(articleId: string, counter: 'LIKES' | 'COMMENTS', change: 'INCREASE' | 'DECREASE' | 'RESET'): Promise<void> {
    await api.post(`${P}/articles/${articleId}/engagement`, { counter, change });
  },
  async articleComments(articleId: string, before?: number): Promise<Paged<ArticleCommentItem>> {
    return unwrap(await api.get(`${P}/articles/${articleId}/comments`, { params: { before } }));
  },
  async articleReactions(articleId: string, kind: ReactionKind, before?: number): Promise<Paged<ArticleReactionItem>> {
    return unwrap(await api.get(`${P}/articles/${articleId}/reactions`, { params: { kind, before } }));
  },
  async removeReaction(id: number): Promise<void> {
    await api.delete(`${P}/article-reactions/${id}`);
  },
  /** Yorum, giriş yapan panel kullanıcısının kendi adıyla yayınlanır. */
  async writeComment(slug: string, content: string, replyToId?: number): Promise<void> {
    await api.post(`/content/articles/${encodeURIComponent(slug)}/comments`, { content, replyToId, clientMessageId: crypto.randomUUID() });
  },
  async editComment(id: number, content: string): Promise<void> {
    await api.put(`${P}/article-comments/${id}`, { content });
  },
  async removeComment(id: number): Promise<void> {
    await api.delete(`${P}/article-comments/${id}`);
  },
  async overview(days: number): Promise<ReadingOverview> {
    return unwrap(await api.get(`${P}/reading/overview`, { params: { days }, skipAuthRedirect: true } as Record<string, unknown>));
  },
  async applications(status: ApplicationStatus): Promise<EditorApplicationItem[]> {
    return unwrap(await api.get(`${P}/editor-applications`, { params: { status } }));
  },
  async decide(id: number, accept: boolean, note: string): Promise<void> {
    await api.post(`${P}/editor-applications/${id}/decision`, { accept, note });
  },
};
