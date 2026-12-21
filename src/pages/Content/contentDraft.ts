/**
 * Makale editörünün kayıt yardımcıları: tek düzenleme rotası, bu cihazdaki otomatik taslak,
 * sürüm çakışması (409) ve Blok ↔ HTML geçişinde veri kaybı denetimi.
 */
import axios from 'axios';
import type { ArticleCreateRequest } from '../../types/article/articleModel';
import type { ContentBlock } from '../../types/notification.types';
import { blocksToHtml, htmlToBlocks } from './contentEditorUtils';

/** Makale listesi artık Editör Masası'nın sekmesi; geri dönüşler buraya gider. */
export const ARTICLES_HOME = '/editor-masasi?tab=makaleler';

/** App.tsx'teki `content/:id/edit` rotası; düzenleme adresi yalnız buradan üretilir. */
export const contentEditPath = (id: string) => `/content/${encodeURIComponent(id)}/edit`;

// ─── Bu cihazdaki otomatik taslak ───────────────────
export interface LocalDraft {
  savedAt: number;
  /** Taslağın üzerine yazıldığı sunucu sürümü; yeni içerikte null. */
  baseVersion: number | null;
  form: ArticleCreateRequest;
  richBlocks: ContentBlock[];
  editorMode: 'blocks' | 'html';
}

const draftKey = (id?: string) => `nartgo.contentDraft.${id || 'new'}`;

export function saveLocalDraft(id: string | undefined, draft: Omit<LocalDraft, 'savedAt'>): number | null {
  const savedAt = Date.now();
  try {
    localStorage.setItem(draftKey(id), JSON.stringify({ ...draft, savedAt }));
    return savedAt;
  } catch {
    return null; // kota dolu ya da gizli mod: gösterge "saklanamadı" der
  }
}

export function loadLocalDraft(id?: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    if (!raw) return null;
    const d = JSON.parse(raw) as LocalDraft;
    return d && d.form && Array.isArray(d.richBlocks) ? d : null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(id?: string) {
  try { localStorage.removeItem(draftKey(id)); } catch { /* yok say */ }
}

/** Taslak, sunucudan açılan içerikten farklı mı (aynıysa kurtarma bandı gösterilmez). */
export function draftDiffers(draft: LocalDraft, form: ArticleCreateRequest, richBlocks: ContentBlock[]): boolean {
  return JSON.stringify({ f: draft.form, b: draft.richBlocks }) !== JSON.stringify({ f: form, b: richBlocks });
}

// ─── Sürüm çakışması ────────────────────────────────
export function isStaleVersionError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 409
    && (error.response?.data as { code?: string } | undefined)?.code === 'stale_version';
}

// ─── Blok ↔ HTML geçişi ─────────────────────────────
const UNSUPPORTED = 'table, iframe, video, audio, pre, h4, h5, h6, form, embed, object, svg, details, dl';

const normalizeText = (s: string) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

function textOf(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return normalizeText(doc.body.textContent || '');
}

/**
 * HTML blok editöre kayıpsız taşınamıyorsa Türkçe nedeni döner, taşınabiliyorsa null.
 * Blok editör başlık, liste ve alıntıda biçimi tutmaz; tablo, video gibi öğeleri hiç tutmaz.
 */
export function htmlToBlocksIssue(html: string): string | null {
  if (!html.trim()) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  const unsupported = body.querySelector(UNSUPPORTED);
  if (unsupported) return `Blok editör <${unsupported.tagName.toLowerCase()}> öğesini desteklemiyor.`;
  if (body.querySelector('li ul, li ol')) return 'İç içe listeler blok editörde tek düzeye iner.';
  if (body.querySelector('li *, h1 *, h2 *, h3 *')) return 'Liste ve başlıklardaki biçim (kalın, bağlantı) blok editörde kaybolur.';
  for (const q of Array.from(body.querySelectorAll('blockquote'))) {
    if (q.querySelector('a, strong, b, em, i, u, img, ul, ol')) return 'Alıntı içindeki biçim blok editörde kaybolur.';
  }
  for (const el of Array.from(body.children)) {
    if (el.tagName === 'DIV' && el.querySelector('p, h1, h2, h3, ul, ol, figure, blockquote')) {
      return 'İç içe bölümler blok editörde tek paragrafa iner.';
    }
  }
  const images = body.querySelectorAll('img').length;
  const roundTrip = blocksToHtml(htmlToBlocks(html));
  if (new DOMParser().parseFromString(roundTrip, 'text/html').body.querySelectorAll('img').length !== images) {
    return 'Bazı görseller blok editöre taşınamıyor.';
  }
  if (textOf(roundTrip) !== textOf(html)) return 'Metnin bir kısmı blok editöre taşınamıyor.';
  return null;
}
