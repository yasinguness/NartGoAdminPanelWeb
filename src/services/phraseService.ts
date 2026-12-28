import { api } from './api';

/** Çerkesçe Söyle hazır cümleleri (content-service). Bkz. docs/plan/nartgo-cerkesce-soyle.md */
export type PhraseDialect = 'KABARDIAN' | 'ADYGHE';
export type PhraseTopic = 'FAMILY' | 'HOLIDAY' | 'WEDDING' | 'CONDOLENCE';

export interface PhraseTranslation {
  dialect: PhraseDialect; text: string; reading: string | null; status: 'DRAFT' | 'APPROVED';
  /** Makine taslağı: dili bilen biri kaydetmeden onaylanamaz. */
  machine: boolean;
  writtenBy: string | null; writtenAt: string; approvedBy: string | null; approvedAt: string | null;
  /** Bakan kişi yazdı; onaylayamaz. */
  mine: boolean;
  version: number;
}

export interface AdminPhrase { id: number; turkish: string; topic: PhraseTopic; position: number; active: boolean; translations: PhraseTranslation[] }
export interface PhraseDay { day: string; phraseId: number | null; turkish: string | null }
export interface PhraseStatus {
  phrasesOpen: boolean; translateOpen: boolean; configured: boolean;
  /** null: Tarmash'tan öğrenilemedi. */
  contentLogging: boolean | null;
  paused: boolean; requestsToday: number; requestLimit: number; charsToday: number; charLimit: number; problem: string | null;
}

const P = '/content/admin/phrases';
const unwrap = <T,>(response: { data: unknown }): T => (response.data as { data: T }).data;

/** Ses istenirken gelen hata da dosya olarak okunur; içindeki açıklama çıkarılır. */
async function blobMessage(error: unknown): Promise<string | undefined> {
  const body = (error as { response?: { data?: unknown } })?.response?.data;
  if (!(body instanceof Blob)) return undefined;
  try { return (JSON.parse(await body.text()) as { message?: string }).message; } catch { return undefined; }
}

export const phraseService = {
  async all(): Promise<AdminPhrase[]> { return unwrap(await api.get(P)); },
  async pending(config?: Record<string, unknown>): Promise<{ pending: number }> { return unwrap(await api.get(`${P}/pending`, config)); },
  async status(): Promise<PhraseStatus> { return unwrap(await api.get(`${P}/status`)); },
  async add(topic: PhraseTopic, sentences: string[]): Promise<{ added: number }> { return unwrap(await api.post(P, { topic, sentences })); },
  async update(id: number, patch: Partial<Pick<AdminPhrase, 'turkish' | 'topic' | 'position' | 'active'>>): Promise<void> { await api.put(`${P}/${id}`, patch); },
  async write(id: number, dialect: PhraseDialect, text: string, reading: string, version: number | null): Promise<void> {
    await api.put(`${P}/${id}/translations/${dialect}`, { text, reading, version });
  },
  async approve(id: number, dialect: PhraseDialect, version: number): Promise<void> { await api.post(`${P}/${id}/translations/${dialect}/approve`, { version }); },
  async withdraw(id: number, dialect: PhraseDialect): Promise<void> { await api.post(`${P}/${id}/translations/${dialect}/withdraw`); },
  async drafts(ids: number[], dialect: PhraseDialect): Promise<{ saved: number }> {
    return unwrap(await api.post(`${P}/drafts`, { ids, dialect }, { timeout: 70_000 }));
  },
  async days(count: number): Promise<PhraseDay[]> { return unwrap(await api.get(`${P}/days`, { params: { count } })); },
  async setDay(day: string, phraseId: number | null): Promise<void> { await api.put(`${P}/days/${day}`, { phraseId }); },
  async tryOut(text: string, dialect: PhraseDialect): Promise<{ text: string }> { return unwrap(await api.post(`${P}/try`, { text, dialect })); },
  async speech(text: string, dialect: PhraseDialect, voice: 'female' | 'male'): Promise<Blob> {
    try {
      return (await api.post<Blob>(`${P}/speech`, { text, dialect, voice }, { responseType: 'blob', timeout: 70_000 })).data;
    } catch (e) {
      const message = await blobMessage(e);
      throw message ? new Error(message) : e;
    }
  },
};
