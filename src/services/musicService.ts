import { api } from './api';

/**
 * NartMusic yönetimi (music-service, `/api/v1/music/admin`). Bkz. docs/plan/nartmusic-uygulama-plani.md.
 * Rol ayrımını sunucu yapar (MusicRoles); panel yalnız `capabilities` ile düğmeleri açar.
 */

export type MusicCapability = 'edit' | 'rights' | 'manage';

export interface MusicOverview {
  /** Eser sayısı, duruma göre (draft, published, unpublished, archived). */
  works: Record<string, number>;
  /** Kayıt sayısı, duruma göre (draft, in_review, published, unpublished). */
  recordings: Record<string, number>;
  openDisputes: number;
  /** 30 gün içinde süresi dolan izinler. */
  expiringRights: number;
  capabilities: MusicCapability[];
}

export interface PageOf<T> { items: T[]; page: number; size: number; total: number }

export interface DictItem { code: string; name_tr: string; name_en?: string; ethnos_code?: string }
export interface Dictionaries { ethnos: DictItem[]; dialects: DictItem[]; genres: DictItem[] }

export type WorkStatus = 'draft' | 'published' | 'unpublished' | 'archived';
export type TitleScript = 'cyrl' | 'latn' | 'pron_tr';

/** Uygulamada ve panelde önce gösterilen yazı (söz ve başlık). */
export type Script = 'latn' | 'cyrl';
export const SCRIPT_LABEL: Record<Script, string> = { latn: 'Latin', cyrl: 'Kiril' };

/** Uygulamada şarkının altında görünen sanatçı. */
export interface SongArtist { id: string; name: string }

/** `null` ya da hiç gönderilmeyen alan değişmez; boş metin ve boş liste değeri siler. */
export interface QuickEditInput {
  titleLatn?: string; titleCyrl?: string; ethnosCode?: string; genres?: string[]; artistIds?: string[]; coverAssetId?: string;
}

/** Şarkılar listesinde süzülen eksikler. */
export type MissingKind = 'artist' | 'cover' | 'ethnos' | 'audio' | 'lyrics' | 'lyrics_unpublished';

/** `title`: ayardaki yazıya göre gösterilen başlık (Latin önce, yoksa Kiril). */
export interface WorkSummary {
  id: string; slug: string; title: string; titleCyrl?: string; titleLatn?: string; ethnosCode?: string; status: WorkStatus;
  genres: string[]; recordings: number; publishedRecordings: number; hasAudio: boolean; audioRightsOk: boolean;
  lyricsPublished: boolean; hasLyrics?: boolean; hasArtist?: boolean; hasDuration?: boolean; processing?: boolean; draftRecordings?: number; coverId?: string; coverUrl?: string; updatedAt: string;
  artists?: SongArtist[];
}

/** Şarkı kapağı (liste ve oynatıcı) ve arka plan (oynatıcı ve söz ekranı); bağlantılar süreli imzalı. */
export interface WorkVisuals { coverId?: string; coverUrl?: string; backgroundId?: string; backgroundUrl?: string }

export interface Title { script: TitleScript; text: string; canonical: boolean }
export interface Credit { personId: string; displayName: string; role: CreditRole; sort: number }
export type CreditRole = 'ozan' | 'derleyen' | 'icraci' | 'cevirmen' | 'danisman' | 'zamanlayici' | 'duzenleyen';

export interface Work {
  id: string; slug: string; title: string; titleCyrl?: string; titleLatn?: string; visuals?: WorkVisuals; ethnosCode?: string; languageCode?: string; dialectCode?: string;
  subdialect?: string; storyTr?: string; storyEn?: string; heritageVillageId?: string; region?: string; era?: string;
  context?: string; isTraditional: boolean; infoCertainty: 'certain' | 'probable' | 'uncertain'; status: WorkStatus;
  lyricVersionId?: string; lyricsContentVersion: number; lyricsPublishedAt?: string; genres: string[]; titles: Title[];
  credits: Credit[]; createdAt: string; updatedAt: string; artists?: SongArtist[];
}

/** Başlık: Kiril (`titleCyrl`) ya da `titles` içindeki esas Latin başlıktan en az biri. */
export interface WorkInput {
  titleCyrl?: string | null; ethnosCode?: string | null; dialectCode?: string | null; subdialect?: string | null;
  heritageVillageId?: string | null; storyTr?: string | null; storyEn?: string | null; region?: string | null; era?: string | null; context?: string | null;
  isTraditional?: boolean; infoCertainty?: string; genres?: string[]; titles?: Title[];
}

export interface Person { id: string; displayName: string; nameCyrl?: string; nameLatn?: string; bioTr?: string; bioEn?: string; creditCount: number; photoAssetId?: string; photoUrl?: string }
export interface PersonInput { displayName: string; nameCyrl?: string | null; nameLatn?: string | null; bioTr?: string | null; bioEn?: string | null; photoAssetId?: string | null }

/** Daha önce yüklenen görsel; `usedIn` kullanıldığı şarkı, sanatçı ve koleksiyon adları. */
export interface MusicImage { id: string; filename?: string; url?: string; usedIn: string[]; createdAt: string }

/** Kategori (sunucuda tür). `works` taslak dahil, `publishedWorks` uygulamada görünen şarkı sayısı. */
export interface MusicGenre { code: string; nameTr: string; nameEn: string; works: number; publishedWorks: number }

export type RecordingStatus = 'draft' | 'in_review' | 'published' | 'unpublished';
export type MediaStatus = 'pending' | 'uploaded' | 'processing' | 'ready' | 'failed';

export interface Recording {
  id: string; workId: string; kind: 'original' | 'instrumental'; instrumentalOfId?: string; titleNote?: string; year?: number;
  durationMs?: number; originalAssetId?: string; originalStatus?: MediaStatus; deliveryAssetId?: string; coverAssetId?: string;
  lyricVersionId?: string; downloadable: boolean; status: RecordingStatus; contentVersion: number; publishedAt?: string;
  unpublishedReason?: string; unpublishedAt?: string; rightsStatus: RightsStatus; credits: Credit[];
  createdAt: string; updatedAt: string;
}

export interface RecordingInput {
  kind?: 'original' | 'instrumental'; instrumentalOfId?: string | null; titleNote?: string | null; year?: number | null;
  originalAssetId?: string | null; coverAssetId?: string | null; lyricVersionId?: string | null; downloadable?: boolean;
}

export type MediaKind = 'audio_original' | 'cover' | 'evidence';
export interface LinkInfo {
  source: 'youtube' | 'soundcloud'; url: string; title: string | null; uploader: string | null;
  durationMs: number | null; license: string | null; blocked: string | null;
}

export interface SoundCloudCollection {
  url: string; kind: 'set' | 'profile'; title: string; uploader?: string; truncated: boolean;
  tracks: (Omit<LinkInfo, 'source'> & { existingAssetId?: string })[];
}

export interface MediaAsset {
  id: string; kind: string; status: MediaStatus; originalFilename?: string; contentType?: string; durationMs?: number;
  sizeBytes?: number; loudnessLufs?: number; processingError?: string; createdAt: string;
}
interface UploadTicket { assetId: string; uploadUrl: string; headers: Record<string, string>; expiresAt: string }

export type SourceKind = 'book' | 'archive' | 'field' | 'artist' | 'community' | 'web' | 'own';
export type SourceAspect = 'lyric' | 'audio' | 'latin' | 'pronunciation' | 'translation' | 'story';
export type SubjectType = 'work' | 'recording' | 'lyric_version' | 'lyric_layer';
export interface SourceLink { subjectType: SubjectType; subjectId: string; aspect: SourceAspect }
export interface Source {
  id: string; kind: SourceKind; citation: string; url?: string; rightsHolder?: string; license?: string;
  evidenceAssetId?: string; note?: string; links: SourceLink[]; createdAt: string;
}
export interface SourceInput {
  kind: SourceKind; citation: string; url?: string | null; rightsHolder?: string | null; license?: string | null;
  evidenceAssetId?: string | null; note?: string | null;
}

export type RightsSubject = 'recording_audio' | 'lyric_orig' | 'lyric_latn' | 'lyric_pron' | 'translation';
export type RightsStatus = 'unknown' | 'requested' | 'granted' | 'public_domain' | 'own_production' | 'rejected';
export type RightsScope = 'app_stream' | 'web_stream' | 'offline' | 'social' | 'karaoke' | 'user_recording' | 'commercial';
export interface Rights {
  id: string; subjectType: RightsSubject; subjectId: string; status: RightsStatus; holder?: string; scope: RightsScope[];
  region?: string; validUntil?: string; publicDomainReason?: string; evidenceAssetId?: string; checkedBy?: string;
  checkedAt?: string; note?: string; usable: boolean;
}
export interface RightsInput {
  status: RightsStatus; holder?: string | null; scope: RightsScope[]; region?: string | null; validUntil?: string | null;
  publicDomainReason?: string | null; evidenceAssetId?: string | null; note?: string | null;
}

export type DisputeDecision = 'open' | 'upheld' | 'rejected' | 'withdrawn';
export interface Dispute {
  id: string; subjectType: RightsSubject; subjectId: string; complainant: string; reason: string; receivedAt: string;
  reviewer?: string; decision: DisputeDecision; decisionNote?: string; decidedAt?: string; workTitle?: string; workId?: string;
}
export interface AttentionItem { kind: string; recordingId: string; workId: string; workTitle: string; detail?: string; date?: string }
export interface RightsAttention {
  publishedWithoutRights: AttentionItem[]; expiringSoon: AttentionItem[]; missingRights: AttentionItem[]; openDisputes: Dispute[];
}

export interface GateMissing { code: string; message: string }
/** `missing` yayını durdurur; `warnings` isteğe bağlı eksiklerdir, yayını durdurmaz. */
export interface GateCheck { ok: boolean; missing: GateMissing[]; warnings?: GateMissing[] }
export interface Publication {
  subjectType: 'recording' | 'work'; subjectId: string; status: string; version: number;
  history: { version: number; publishedBy: string; publishedAt: string; current: boolean }[];
}
export interface AuditEntry {
  id: number; actorId: string; actorRole?: string; entityType: string; entityId?: string; action: string;
  before?: string; after?: string; note?: string; at: string;
}

// ── söz ve zamanlama (Teslimat 3) ──
/** `latn` Latin harfli söz, `orig` Kiril, `pron` Türkçe okunuş, `trans` çeviri. */
export type LayerKind = 'latn' | 'orig' | 'pron' | 'trans';
export type LayerStatus = 'draft' | 'approved';
export interface LyricLayer {
  id: string; kind: LayerKind; lang?: string; text: string; wordCount: number; status: LayerStatus; approvedBy?: string; approvedAt?: string;
}
export interface LyricLine {
  id: string; seq: number; section?: string; latn?: LyricLayer; orig?: LyricLayer; pron?: LyricLayer; tr?: LyricLayer; en?: LyricLayer;
}
export interface LayerSummary { kind: LayerKind; lang?: string; filled: number; approved: number }
export interface LyricVersion {
  id: string; workId: string; label: string; status: string; basedOnId?: string; workDefault: boolean;
  usedByRecordings: string[]; lines: LyricLine[]; layers: LayerSummary[]; warnings: string[]; updatedAt: string;
  /** Ana yazı: kelime zamanlaması bu yazının kelimelerine bağlı. */
  baseScript: Script;
}
export interface LyricVersionSummary {
  id: string; label: string; status: string; lines: number; workDefault: boolean; recordings: number; updatedAt: string; baseScript: Script;
}
export interface LineInput {
  id?: string; section?: string | null; latn?: string | null; orig?: string | null; pron?: string | null; tr?: string | null; en?: string | null;
}

export interface WordTime { i: number; s: number; e: number }
/** `text` ve `words`: ana yazının metni ve kelimeleri; `orig` Kiril, `latn` Latin metin. */
export interface TimedLine {
  lineId: string; seq: number; section?: string; text: string; orig?: string; latn?: string; pron?: string; words: string[];
  pronWords: string[]; startMs?: number; endMs?: number; wordTimes?: WordTime[];
}
export type SyncLevel = 'none' | 'line' | 'word';
export interface Timing {
  recordingId: string; lyricVersionId: string; durationMs?: number; sync: SyncLevel; status: 'draft' | 'previewed';
  lockVersion: number; previewedBy?: string; previewedAt?: string; lines: TimedLine[]; warnings: string[]; baseScript: Script;
}
export interface LineTimingInput { lineId: string; startMs: number; endMs: number; words: WordTime[] }

/** Sunucudaki yapay zekâ ile zamanlama. `enabled`: sunucuda OpenAI anahtarı var. */
/** `prompt`: tek düğme kapalıyken ChatGPT'ye elle verilecek metin. Arama sunucudadır, şarkı başına bir tane sürer. */
export interface LyricFindState {
  enabled: boolean; prompt: string; status: 'none' | 'running' | 'done' | 'failed'; answer?: unknown; message?: string;
}
export interface AutoTimingStatus { enabled: boolean }
export interface AutoTimingJob { jobId: string; lineIds: string[] }
export interface AutoTimingResult {
  status: 'running' | 'done' | 'failed'; message?: string;
  segments?: { line: number; start: number; end: number; confidence: 'high' | 'medium' | 'low'; heard: string }[];
}

export type ImportFormat = 'lrc' | 'ttml' | 'csv';
export interface ImportedLine {
  sourceLine: number; section?: string; orig?: string; pron?: string; tr?: string; en?: string;
  startMs?: number; endMs?: number; words?: { text: string; s: number; e?: number }[];
}
export interface ImportPreview { lines: ImportedLine[]; createsLines: boolean; appliesTiming: boolean; hasWords: boolean; warnings: string[] }

const unwrap = <T,>(response: { data: unknown }): T => {
  const body = response.data as { data?: T } | T;
  return (body && typeof body === 'object' && 'data' in (body as object) ? (body as { data: T }).data : body) as T;
};

const A = '/music/admin';

/** Sunucu hata kodları (MusicException) ve kullanıcıya gösterilecek metin. */
const CODE_TEXT: Record<string, string> = {
  MUSIC_PUBLISH_GATE: 'Yayın şartları eksik',
  MUSIC_LIVE_DELETE: 'Bu içerik yayında; silmek için yayın yetkisi gerekir',
  MUSIC_STILL_PUBLISHED: 'Önce yayındaki kayıtları yayından kaldırın',
  MUSIC_IN_USE: 'Bu kayıt başka yerde kullanılıyor',
  MUSIC_STORAGE_OFF: 'Ses deposu henüz bağlanmadı (MUSIC_R2_* ayarları)',
  MUSIC_TOO_LARGE: 'Dosya çok büyük',
  MUSIC_UPLOAD_MISSING: 'Dosya depoya ulaşmadı; yeniden yükleyin',
  MUSIC_CONFLICT: 'Kayıt veri kurallarına uymuyor',
  MUSIC_STATE: 'Bu işlem şu an yapılamaz',
  MUSIC_VERSION_CONFLICT: 'Bu zamanlama siz açtıktan sonra başka biri tarafından kaydedildi',
  MUSIC_TIMING_INVALID: 'Zamanlama kurallara uymuyor',
  MUSIC_WORD_COUNT_MISMATCH: 'Kelime sayısı tutmuyor',
  MUSIC_AI_OFF: 'OpenAI anahtarı sunucuya eklenmemiş (MUSIC_OPENAI_API_KEY)',
  MUSIC_AI_FAILED: 'OpenAI isteği tamamlanmadı',
  MUSIC_IMPORT_PARSE: 'Dosya okunamadı',
  MUSIC_COLLECTION_HAS_CHILDREN: 'Önce altındaki listeleri silin ya da taşıyın',
  MUSIC_FAVORITES_FULL: 'Kitaplık dolu',
};

export type CollectionStatus = 'draft' | 'published' | 'hidden';
export interface CollectionRule { genres?: string[]; ethnos?: string | null; language?: string | null }
export interface MusicCollection {
  id: string; parentId?: string; ethnosCode?: string; nameTr: string; nameNative?: string; nameEn?: string;
  selection: 'manual' | 'tag_rule'; rule?: CollectionRule; sort: number; status: CollectionStatus; showOnHome: boolean; itemCount: number; publishedItemCount?: number; publishedAudioCount?: number;
  /** Kapak görseli (cover türünde, hazır dosya). */
  coverAssetId?: string | null;
  /** Albümde sanatçı, yıl ve açıklama da olur; albüm halka bağlanmaz. */
  kind?: 'list' | 'album'; artistId?: string | null; artistName?: string | null; releaseYear?: number | null; description?: string | null;
}
export interface CollectionItem {
  workId: string; title: string; status: WorkStatus; sort: number; recordings?: number; publishedRecordings?: number; draftRecordings?: number;
  hasAudio?: boolean; audioRightsOk?: boolean; lyricsPublished?: boolean; hasLyrics?: boolean; hasArtist?: boolean; hasDuration?: boolean;
  hasCover?: boolean; processing?: boolean; ethnosCode?: string | null;
}
export interface CollectionDetail { collection: MusicCollection; items: CollectionItem[] }
/** Albüme sunucuda aktarılacak parça: ses ya SoundCloud adresi ya da yüklenmiş dosyadır. */
export interface AlbumImportTrack {
  url?: string; assetId?: string; artistId?: string | null; ethnosCode?: string | null; titleCyrl?: string | null; titleLatn?: string | null;
  traditional: boolean; genres: string[]; listIds: string[];
}
export interface AlbumImportRow {
  batch: string; position: number; title: string | null; state: 'queued' | 'running' | 'done' | 'reused' | 'failed'; message?: string | null; workId?: string | null;
}

/** Yayın işi sunucuda sırayla yürür; sayfa kapansa da sürer. */
export interface PublicationRequest {
  requestId: string; action: 'publish' | 'unpublish'; workIds: string[]; albumId?: string; publishAlbum: boolean; reason?: string;
}
export interface PublicationJob {
  id: string; albumId?: string; action: PublicationRequest['action']; publishAlbum: boolean; status: 'pending' | 'running' | 'completed' | 'partial' | 'failed';
  total: number; succeeded: number; failed: number; skipped: number; createdAt: string; error?: string | null;
  items: { workId: string; title: string; status: 'pending' | 'succeeded' | 'failed' | 'skipped'; message?: string | null }[];
}

export interface CollectionInput {
  parentId?: string | null; ethnosCode?: string | null; nameTr: string; nameNative?: string | null; nameEn?: string | null;
  selection: 'manual' | 'tag_rule'; rule?: CollectionRule | null; status: CollectionStatus; showOnHome: boolean;
  coverAssetId?: string | null;
  kind?: 'list' | 'album'; artistId?: string | null; releaseYear?: number | null; description?: string | null;
}

export function musicError(e: unknown, fallback = 'İşlem yapılamadı'): string {
  const res = (e as { response?: { status?: number; data?: { message?: string; errors?: string[] } } })?.response;
  if (res?.status === 403) return 'Bu işlem için yetkiniz yok';
  const errors = res?.data?.errors ?? [];
  const [code, ...details] = errors;
  const head = (code && CODE_TEXT[code]) || res?.data?.message || fallback;
  return details.length ? `${head}: ${details.join(' · ')}` : head;
}

/** Sunucu hata kodu (errors[0]); yoksa boş. */
export function musicErrorCode(e: unknown): string | undefined {
  return (e as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0];
}

function putWithProgress(url: string, file: File, contentType: string, onProgress?: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable && onProgress) onProgress(Math.round((ev.loaded / ev.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Yükleme başarısız (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Yükleme sırasında bağlantı koptu'));
    xhr.send(file);
  });
}

export const musicService = {
  async overview(): Promise<MusicOverview> {
    return unwrap<MusicOverview>(await api.get(`${A}/overview`));
  },

  async dictionaries(): Promise<Dictionaries> {
    const raw = unwrap<Record<string, DictItem[]>[]>(await api.get(`${A}/dictionaries`));
    const out: Dictionaries = { ethnos: [], dialects: [], genres: [] };
    raw.forEach((m) => Object.assign(out, m));
    return out;
  },

  // ── şarkı ──
  async works(params: { q?: string; ethnos?: string; status?: string; lyrics?: 'with' | 'without'; genre?: string; albumId?: string; artistId?: string; missing?: MissingKind; sort?: 'created' | 'updated'; page?: number; size?: number }): Promise<PageOf<WorkSummary>> {
    return unwrap(await api.get(`${A}/works`, { params }));
  },
  /** Eksik türüne göre şarkı sayısı (arşiv hariç). */
  async missingCounts(): Promise<Record<MissingKind, number>> {
    return unwrap(await api.get(`${A}/works/missing`));
  },
  async work(id: string): Promise<Work> {
    return unwrap(await api.get(`${A}/works/${id}`));
  },
  async createWork(input: WorkInput): Promise<Work> {
    return unwrap(await api.post(`${A}/works`, input));
  },
  async updateWork(id: string, input: WorkInput): Promise<Work> {
    return unwrap(await api.put(`${A}/works/${id}`, input));
  },
  /** Listeden hızlı ve toplu düzenleme; başlık yalnız tek şarkıda. Hepsi ya da hiçbiri. */
  async quickEdit(workIds: string[], input: QuickEditInput): Promise<void> {
    await api.post(`${A}/works/quick-edit`, { workIds, ...input });
  },
  async deleteWork(id: string): Promise<void> {
    await api.delete(`${A}/works/${id}`);
  },
  /** Hepsi ya da hiçbiri; bir seferde en çok 200. */
  async deleteWorks(workIds: string[]): Promise<void> {
    await api.post(`${A}/works/delete`, { workIds });
  },
  async archiveWork(id: string, archived: boolean): Promise<Work> {
    return unwrap(await api.post(`${A}/works/${id}/archive`, null, { params: { archived } }));
  },
  async setWorkVisuals(id: string, input: { coverAssetId: string | null; backgroundAssetId: string | null }): Promise<Work> {
    return unwrap(await api.put(`${A}/works/${id}/visuals`, input));
  },
  async workPreview(id: string, recordingId?: string): Promise<WorkPreview> {
    return unwrap(await api.get(`${A}/works/${id}/preview`, { params: recordingId ? { recordingId } : undefined }));
  },
  async setWorkCredits(id: string, credits: { personId: string; role: CreditRole }[]): Promise<Credit[]> {
    return unwrap(await api.put(`${A}/works/${id}/credits`, credits));
  },
  async workAudit(id: string): Promise<AuditEntry[]> {
    return unwrap(await api.get(`${A}/works/${id}/audit`));
  },

  // ── kategori (tür) ──
  async genres(): Promise<MusicGenre[]> {
    return unwrap(await api.get(`${A}/genres`));
  },
  async createGenre(input: { nameTr: string; nameEn?: string | null }): Promise<MusicGenre> {
    return unwrap(await api.post(`${A}/genres`, input));
  },
  async updateGenre(code: string, input: { nameTr: string; nameEn?: string | null }): Promise<MusicGenre> {
    return unwrap(await api.put(`${A}/genres/${code}`, input));
  },
  async deleteGenre(code: string): Promise<void> {
    await api.delete(`${A}/genres/${code}`);
  },
  async reorderGenres(codes: string[]): Promise<MusicGenre[]> {
    return unwrap(await api.put(`${A}/genres/order`, codes));
  },
  /** Şarkıları kategoriye ekler (add) ya da çıkarır; şarkıların öbür kategorileri değişmez. */
  async setGenreWorks(code: string, workIds: string[], add: boolean): Promise<MusicGenre> {
    return unwrap(await api.post(`${A}/genres/${code}/works`, { workIds, add }));
  },

  // ── kişi ──
  async persons(q?: string, page = 0, size = 20): Promise<PageOf<Person>> {
    return unwrap(await api.get(`${A}/persons`, { params: { q, page, size } }));
  },
  async createPerson(input: PersonInput): Promise<Person> {
    return unwrap(await api.post(`${A}/persons`, input));
  },
  async updatePerson(id: string, input: PersonInput): Promise<Person> {
    return unwrap(await api.put(`${A}/persons/${id}`, input));
  },
  async deletePerson(id: string): Promise<void> {
    await api.delete(`${A}/persons/${id}`);
  },

  // ── kayıt ──
  async recordings(workId: string): Promise<Recording[]> {
    return unwrap(await api.get(`${A}/works/${workId}/recordings`));
  },
  async recording(id: string): Promise<Recording> {
    return unwrap(await api.get(`${A}/recordings/${id}`));
  },
  async createRecording(workId: string, input: RecordingInput): Promise<Recording> {
    return unwrap(await api.post(`${A}/works/${workId}/recordings`, input));
  },
  async updateRecording(id: string, input: RecordingInput): Promise<Recording> {
    return unwrap(await api.put(`${A}/recordings/${id}`, input));
  },
  async deleteRecording(id: string): Promise<void> {
    await api.delete(`${A}/recordings/${id}`);
  },
  async updateRecordingCredits(id: string, credits: { personId: string; role: CreditRole }[]): Promise<Credit[]> {
    return unwrap(await api.put(`${A}/recordings/${id}/credits`, credits));
  },
  async recordingAudioUrl(id: string): Promise<string> {
    return unwrap<{ url: string }>(await api.get(`${A}/recordings/${id}/audio`)).url;
  },

  // ── dosya ──
  /** İmzalı bağlantı al → dosyayı doğrudan özel bucket'a yükle → tamamla. Ses ise ardından dönüştürme başlar. */
  async upload(file: File, kind: MediaKind, onProgress?: (pct: number) => void): Promise<MediaAsset> {
    const contentType = file.type || (kind === 'evidence' ? 'application/pdf' : 'audio/mpeg');
    const ticket = unwrap<UploadTicket>(await api.post(`${A}/media/upload-url`, {
      kind, filename: file.name, contentType, sizeBytes: file.size,
    }));
    await putWithProgress(ticket.uploadUrl, file, contentType, onProgress);
    return unwrap(await api.post(`${A}/media/${ticket.assetId}/complete`));
  },
  /** Başlığın öbür yazıyla önerisi. `problem` doluysa öneri alınamamıştır. */
  async transliterate(ethnos: string, dialect: string, items: { title: string; target: Script }[], signal: AbortSignal) {
    return unwrap<{ enabled: boolean; titles: string[]; problem?: string | null }>(await api.post(
      `${A}/media/transliterate`, { ethnos, dialect, items }, { signal, timeout: 30_000 },
    ));
  },
  async soundCloudCollection(url: string): Promise<SoundCloudCollection> {
    return unwrap(await api.get(`${A}/media/collection-info`, { params: { url }, timeout: 150_000 }));
  },
  /** İndirmeden önce bağlantının bilgisi; SoundCloud'da parça adı, lisans ve alınamıyorsa nedeni gelir. */
  async linkInfo(url: string): Promise<LinkInfo> {
    return unwrap(await api.get(`${A}/media/link-info`, { params: { url } }));
  },
  /** YouTube ya da SoundCloud bağlantısından ses: hak durumu zorunlu; indirme arka planda, durum media(id) ile izlenir. */
  async fromLink(input: {
    url: string; rightsStatus?: 'granted' | 'own_production' | 'public_domain'; rightsHolder?: string | null; publicDomainReason?: string | null;
  }): Promise<MediaAsset> {
    return unwrap(await api.post(`${A}/media/from-link`, input));
  },
  async media(id: string): Promise<MediaAsset> {
    return unwrap(await api.get(`${A}/media/${id}`));
  },
  async retryMedia(id: string): Promise<MediaAsset> {
    return unwrap(await api.post(`${A}/media/${id}/retry`));
  },
  /** Daha önce yüklenen görseller, yeni önce. */
  async images(q?: string, page = 0, size = 18): Promise<PageOf<MusicImage>> {
    return unwrap(await api.get(`${A}/media/images`, { params: { q, page, size } }));
  },
  async imageFile(id: string): Promise<Blob> {
    return (await api.get<Blob>(`${A}/media/${id}/image`, { responseType: 'blob', timeout: 60_000 })).data;
  },
  async mediaUrl(id: string): Promise<string> {
    return unwrap<{ url: string }>(await api.get(`${A}/media/${id}/url`)).url;
  },

  // ── kaynak ──
  async workSources(workId: string): Promise<Source[]> {
    return unwrap(await api.get(`${A}/works/${workId}/sources`));
  },
  async sources(q?: string): Promise<Source[]> {
    return unwrap(await api.get(`${A}/sources`, { params: { q } }));
  },
  async createSource(input: SourceInput): Promise<Source> {
    return unwrap(await api.post(`${A}/sources`, input));
  },
  async updateSource(id: string, input: SourceInput): Promise<Source> {
    return unwrap(await api.put(`${A}/sources/${id}`, input));
  },
  async deleteSource(id: string): Promise<void> {
    await api.delete(`${A}/sources/${id}`);
  },
  async linkSource(id: string, link: SourceLink): Promise<Source> {
    return unwrap(await api.post(`${A}/sources/${id}/links`, link));
  },
  async unlinkSource(id: string, link: SourceLink): Promise<Source> {
    return unwrap(await api.delete(`${A}/sources/${id}/links`, { data: link }));
  },

  // ── hak ──
  async workRights(workId: string): Promise<Rights[]> {
    return unwrap(await api.get(`${A}/works/${workId}/rights`));
  },
  async putRights(subjectType: RightsSubject, subjectId: string, input: RightsInput): Promise<Rights> {
    return unwrap(await api.put(`${A}/rights/${subjectType}/${subjectId}`, input));
  },
  async rightsAttention(config?: Record<string, unknown>): Promise<RightsAttention> {
    return unwrap(await api.get(`${A}/rights/attention`, config));
  },
  async disputes(params: { decision?: string; workId?: string }): Promise<Dispute[]> {
    return unwrap(await api.get(`${A}/disputes`, { params }));
  },
  async openDispute(input: { subjectType: RightsSubject; subjectId: string; complainant: string; reason: string }): Promise<Dispute> {
    return unwrap(await api.post(`${A}/disputes`, input));
  },
  async decideDispute(id: string, decision: DisputeDecision, note: string): Promise<Dispute> {
    return unwrap(await api.post(`${A}/disputes/${id}/decision`, { decision, note }));
  },

  // ── söz ──
  async lyricVersions(workId: string): Promise<LyricVersionSummary[]> {
    return unwrap(await api.get(`${A}/works/${workId}/lyric-versions`));
  },
  async lyricVersion(id: string): Promise<LyricVersion> {
    return unwrap(await api.get(`${A}/lyric-versions/${id}`));
  },
  async createLyricVersion(workId: string, input: { label: string; basedOnId?: string | null; baseScript?: Script }): Promise<LyricVersion> {
    return unwrap(await api.post(`${A}/works/${workId}/lyric-versions`, input));
  },
  async setLyricBaseScript(id: string, baseScript: Script): Promise<LyricVersion> {
    return unwrap(await api.put(`${A}/lyric-versions/${id}/base-script`, { baseScript }));
  },
  async renameLyricVersion(id: string, label: string): Promise<LyricVersion> {
    return unwrap(await api.put(`${A}/lyric-versions/${id}`, { label }));
  },
  async deleteLyricVersion(id: string): Promise<void> {
    await api.delete(`${A}/lyric-versions/${id}`);
  },
  async makeDefaultLyricVersion(id: string): Promise<LyricVersion> {
    return unwrap(await api.post(`${A}/lyric-versions/${id}/default`));
  },
  async saveStudio(id: string, expectedUpdate: string, lines: LineInput[] | null, timing?: {
    recordingId: string; lockVersion: number; rows: { row: number; startMs: number; endMs: number; words: WordTime[] }[];
  }, baseScript?: Script): Promise<LyricVersion> {
    return unwrap(await api.put(`${A}/lyric-versions/${id}/studio`, { expectedUpdate, lines, timing, baseScript }));
  },
  async saveLyricLines(id: string, lines: LineInput[]): Promise<LyricVersion> {
    return unwrap(await api.put(`${A}/lyric-versions/${id}/lines`, { lines }));
  },
  /** Bir katmanın bütün satırlarını onayla ya da onayı geri al. Çeviride lang zorunlu (tr, en). */
  async approveLayerKind(id: string, kind: LayerKind, lang: string | undefined, approved: boolean): Promise<LyricVersion> {
    return unwrap(await api.post(`${A}/lyric-versions/${id}/approve`, { kind, lang, approved }));
  },
  async approveLayer(layerId: string, approved: boolean): Promise<LyricVersion> {
    return unwrap(await api.post(`${A}/lyric-layers/${layerId}/approve`, null, { params: { approved } }));
  },

  // ── zamanlama (iyimser kilit: ETag / If-Match = lockVersion) ──
  async timing(recordingId: string): Promise<Timing> {
    return unwrap(await api.get(`${A}/recordings/${recordingId}/timing`));
  },
  async saveTiming(recordingId: string, lockVersion: number, lines: LineTimingInput[]): Promise<Timing> {
    return unwrap(await api.put(`${A}/recordings/${recordingId}/timing`, { lines }, { headers: { 'If-Match': `"${lockVersion}"` } }));
  },
  async markTimingPreviewed(recordingId: string, lockVersion: number): Promise<Timing> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/timing/previewed`, null, { headers: { 'If-Match': `"${lockVersion}"` } }));
  },
  /** Uç henüz yayında değilse (404) kapalı sayılır; ChatGPT ile elle zamanlama yine çalışır. */
  async autoTimingStatus(recordingId: string): Promise<AutoTimingStatus> {
    try {
      return unwrap(await api.get(`${A}/recordings/${recordingId}/timing/auto`));
    } catch (e) {
      if ((e as { response?: { status?: number } })?.response?.status === 404) return { enabled: false };
      throw e;
    }
  },
  async startAutoTiming(recordingId: string): Promise<AutoTimingJob> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/timing/auto`, null, { timeout: 120_000 }));
  },
  async autoTimingResult(recordingId: string, jobId: string): Promise<AutoTimingResult> {
    return unwrap(await api.get(`${A}/recordings/${recordingId}/timing/auto/${jobId}`));
  },

  // ── Sözü Bul ──
  async lyricFind(recordingId: string): Promise<LyricFindState> {
    return unwrap(await api.get(`${A}/recordings/${recordingId}/lyrics/find`));
  },
  async startLyricFind(recordingId: string): Promise<LyricFindState> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/lyrics/find`, null, { timeout: 120_000 }));
  },

  // ── içe aktarma (LRC, TTML, CSV); dryRun yalnız önizler ──
  async importLyrics(input: { format: ImportFormat; content: string; lyricVersionId: string; recordingId?: string | null }, dryRun: boolean): Promise<ImportPreview> {
    return unwrap(await api.post(`${A}/import`, input, { params: { dryRun } }));
  },

  // ── albüm aktarımı ve toplu yayın (sunucuda sürer) ──
  async startAlbumImport(albumId: string, input: { requestId: string; tracks: AlbumImportTrack[] }): Promise<AlbumImportRow[]> {
    return unwrap(await api.post(`${A}/collections/${albumId}/imports`, input, { timeout: 60_000 }));
  },
  async albumImports(albumId: string): Promise<AlbumImportRow[]> {
    return unwrap(await api.get(`${A}/collections/${albumId}/imports`));
  },
  async retryAlbumImport(albumId: string, batch: string): Promise<AlbumImportRow[]> {
    return unwrap(await api.post(`${A}/collections/${albumId}/imports/${batch}/retry`));
  },
  async removeAlbumImportTrack(albumId: string, batch: string, position: number): Promise<AlbumImportRow[]> {
    return unwrap(await api.delete(`${A}/collections/${albumId}/imports/${batch}/${position}`));
  },
  async startPublicationJob(input: PublicationRequest): Promise<PublicationJob> {
    return unwrap(await api.post(`${A}/publication-jobs`, input));
  },
  async publicationJobs(albumId?: string): Promise<PublicationJob[]> {
    return unwrap(await api.get(`${A}/publication-jobs`, { params: { albumId } }));
  },
  async retryPublicationJob(id: string): Promise<PublicationJob> {
    return unwrap(await api.post(`${A}/publication-jobs/${id}/retry`));
  },

  // ── yayın ──
  async publishCheck(recordingId: string): Promise<GateCheck> {
    return unwrap(await api.get(`${A}/recordings/${recordingId}/publish-check`));
  },
  async publication(recordingId: string): Promise<Publication> {
    return unwrap(await api.get(`${A}/recordings/${recordingId}/publication`));
  },
  async publish(recordingId: string): Promise<Publication> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/publish`));
  },
  async unpublish(recordingId: string, reason: string): Promise<Publication> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/unpublish`, { reason }));
  },
  async rollback(recordingId: string, version: number): Promise<Publication> {
    return unwrap(await api.post(`${A}/recordings/${recordingId}/rollback`, null, { params: { version } }));
  },
  async lyricsPublishCheck(workId: string): Promise<GateCheck> {
    return unwrap(await api.get(`${A}/works/${workId}/lyrics/publish-check`));
  },
  async lyricsPublication(workId: string): Promise<Publication> {
    return unwrap(await api.get(`${A}/works/${workId}/lyrics/publication`));
  },
  async publishLyrics(workId: string): Promise<Publication> {
    return unwrap(await api.post(`${A}/works/${workId}/lyrics/publish`));
  },
  async unpublishLyrics(workId: string, reason: string): Promise<Publication> {
    return unwrap(await api.post(`${A}/works/${workId}/lyrics/unpublish`, { reason }));
  },
  // ── koleksiyon (Keşfet düzeni) ──
  async collections(): Promise<MusicCollection[]> {
    return unwrap(await api.get(`${A}/collections`));
  },
  async collection(id: string): Promise<CollectionDetail> {
    return unwrap(await api.get(`${A}/collections/${id}`));
  },
  async createCollection(input: CollectionInput): Promise<CollectionDetail> {
    return unwrap(await api.post(`${A}/collections`, input));
  },
  async updateCollection(id: string, input: CollectionInput): Promise<CollectionDetail> {
    return unwrap(await api.put(`${A}/collections/${id}`, input));
  },
  /** `withSongs`: albümün şarkıları da silinir; başka albümde de olanlar kalır. */
  async deleteCollection(id: string, withSongs = false): Promise<void> {
    await api.delete(`${A}/collections/${id}`, { params: { songs: withSongs } });
  },
  async reorderCollections(parentId: string | null, ids: string[]): Promise<MusicCollection[]> {
    return unwrap(await api.post(`${A}/collections/reorder`, { parentId, ids }));
  },
  async setCollectionItems(id: string, workIds: string[]): Promise<CollectionDetail> {
    return unwrap(await api.put(`${A}/collections/${id}/items`, { workIds }));
  },
  /** Şarkıları listenin ya da albümün sonuna ekler; zaten içinde olan atlanır. */
  /** Albümdeki bütün şarkıların halkı; `null` kaldırır. */
  async setAlbumEthnos(id: string, ethnosCode: string | null): Promise<CollectionDetail> {
    return unwrap(await api.put(`${A}/collections/${id}/ethnos`, { ethnosCode }));
  },
  async addCollectionItems(id: string, workIds: string[]): Promise<CollectionDetail> {
    return unwrap(await api.post(`${A}/collections/${id}/items`, { workIds }));
  },
  async reindexSearch(): Promise<{ works: number }> {
    return unwrap(await api.post(`${A}/search/reindex`));
  },
  // ── kapalı deneme (pilot) ve dinleme sayıları ──
  async access(): Promise<MusicAccessState> {
    return unwrap(await api.get(`${A}/access`));
  },
  async settings(): Promise<MusicSettings> {
    return unwrap(await api.get(`${A}/settings`));
  },
  async setSettings(input: MusicSettings): Promise<MusicSettings> {
    return unwrap(await api.put(`${A}/settings`, input));
  },
  async setAccessMode(mode: AccessMode): Promise<{ mode: AccessMode }> {
    return unwrap(await api.put(`${A}/access`, { mode }));
  },
  async addPilotMember(input: { userId: string; displayName?: string; note?: string }): Promise<PilotMember[]> {
    return unwrap(await api.post(`${A}/pilot`, input));
  },
  async removePilotMember(userId: string): Promise<PilotMember[]> {
    return unwrap(await api.delete(`${A}/pilot/${encodeURIComponent(userId)}`));
  },
  async listeners(q: string, days: number, page: number): Promise<PageOf<Listener>> {
    return unwrap(await api.get(`${A}/listeners`, { params: { q, days, page } }));
  },
  async listener(userId: string, days: number): Promise<ListenerStats> {
    return unwrap(await api.get(`${A}/listeners/${encodeURIComponent(userId)}`, { params: { days } }));
  },
  async playLogs(params: { userId?: string; eventType?: string; lyricsOn?: boolean; from: string; page: number }): Promise<PageOf<PlayLog>> {
    return unwrap(await api.get(`${A}/play-logs`, { params }));
  },
  async wrappedPeriods(): Promise<WrappedPeriod[]> {
    return unwrap(await api.get(`${A}/wrapped`));
  },
  async previewWrapped(userId: string, period: string): Promise<MusicWrapped> {
    return unwrap(await api.get(`${A}/wrapped/${encodeURIComponent(userId)}`, { params: { period } }));
  },
  async publishWrapped(input: { periodKey: string; published: boolean }): Promise<{ listeners: number }> {
    return unwrap(await api.post(`${A}/wrapped/publish`, input));
  },
  async listeningOverview(days: number): Promise<ListeningOverviewData> {
    return unwrap(await api.get(`${A}/listening/overview`, { params: { days } }));
  },
  async plays(days = 30): Promise<WorkPlays[]> {
    return unwrap(await api.get(`${A}/plays`, { params: { days } }));
  },
};

/** Telefon önizlemesi: taslaktan derlenmiş söz (yayındakiyle aynı biçim) ve kısa süreli imzalı ses. */
export interface PreviewWord { s: number; e: number; latn?: string; orig?: string; pron?: string }
export interface PreviewLine {
  id: string; section?: string; startMs?: number; endMs?: number; latn?: string; orig?: string; pron?: string; tr?: string; en?: string;
  words?: PreviewWord[];
}
export interface PreviewLyrics { sync: SyncLevel; baseScript: Script; scripts: string[]; translations: string[]; lines: PreviewLine[]; durationMs?: number }
export interface WorkPreview {
  work: { id: string; title: string; titleCyrl?: string; titleLatn?: string; ethnosCode?: string; storyTr?: string; credits: Credit[]; visuals: WorkVisuals };
  recordings: { id: string; kind: 'original' | 'instrumental'; titleNote?: string; year?: number; hasAudio: boolean }[];
  recordingId?: string; audioUrl?: string; lyrics?: PreviewLyrics;
}
export interface MusicSettings { primaryScript: Script }

export type AccessMode = 'pilot' | 'open';
export interface PilotMember { userId: string; displayName?: string; note?: string; addedBy?: string; addedAt?: string }
export interface MusicAccessState { mode: AccessMode; members: PilotMember[] }
export interface WorkPlays { workId: string; title: string; plays: number; completes: number; lyricsOnPlays: number }
export const ACCESS_MODE_LABEL: Record<AccessMode, string> = { pilot: 'Kapalı Deneme', open: 'Herkese Açık' };

// ── etiketler (durum etiketleri her kelime büyük harfle) ──

export const WORK_STATUS_LABEL: Record<WorkStatus, string> = {
  draft: 'Taslak', published: 'Yayında', unpublished: 'Yayından Kaldırıldı', archived: 'Arşivde',
};
export const RECORDING_STATUS_LABEL: Record<RecordingStatus, string> = {
  draft: 'Taslak', in_review: 'İncelemede', published: 'Yayında', unpublished: 'Yayından Kaldırıldı',
};
export const MEDIA_STATUS_LABEL: Record<MediaStatus, string> = {
  pending: 'Yükleniyor', uploaded: 'Sırada', processing: 'Dönüştürülüyor', ready: 'Hazır', failed: 'Hatalı',
};
export const RIGHTS_STATUS_LABEL: Record<RightsStatus, string> = {
  unknown: 'Bilinmiyor', requested: 'İzin İstendi', granted: 'İzin Var', public_domain: 'Kamu Malı',
  own_production: 'Kendi Üretimimiz', rejected: 'Reddedildi',
};
export const RIGHTS_SCOPE_LABEL: Record<RightsScope, string> = {
  app_stream: 'Uygulamada dinleme', web_stream: 'Web sitesinde dinleme', offline: 'Çevrimdışı indirme',
  social: 'Sosyal medya paylaşımı', karaoke: 'Karaoke', user_recording: 'Kullanıcı kaydı', commercial: 'Ticari kullanım',
};
export const RIGHTS_SUBJECT_LABEL: Record<RightsSubject, string> = {
  recording_audio: 'Kayıt sesi', lyric_orig: 'Orijinal söz', lyric_latn: 'Latin harfli söz', lyric_pron: 'Türkçe okunuş',
  translation: 'Çeviri',
};
export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  book: 'Kitap', archive: 'Arşiv', field: 'Alan derlemesi', artist: 'Sanatçı', community: 'Topluluk', web: 'İnternet',
  own: 'Kendi üretimimiz',
};
export const SOURCE_ASPECT_LABEL: Record<SourceAspect, string> = {
  lyric: 'Söz', audio: 'Ses', latin: 'Latin harfli yazım', pronunciation: 'Okunuş', translation: 'Çeviri', story: 'Hikâye',
};
export const CREDIT_ROLE_LABEL: Record<CreditRole, string> = {
  ozan: 'Söz yazarı / ozan', derleyen: 'Derleyen', icraci: 'Seslendiren', cevirmen: 'Çevirmen', danisman: 'Dil danışmanı',
  zamanlayici: 'Zamanlayan', duzenleyen: 'Düzenleyen',
};
export const DISPUTE_DECISION_LABEL: Record<DisputeDecision, string> = {
  open: 'Açık', upheld: 'Haklı Bulundu', rejected: 'Reddedildi', withdrawn: 'Geri Çekildi',
};
export const CERTAINTY_LABEL: Record<string, string> = { certain: 'Kesin', probable: 'Büyük olasılıkla', uncertain: 'Belirsiz' };

export const fmtDuration = (ms?: number) => {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const SECTION_LABEL: Record<string, string> = { intro: 'Başlık / Giriş', verse: 'Kıta', chorus: 'Nakarat', bridge: 'Köprü', spoken: 'Konuşma' };
export const LAYER_LABEL: Record<string, string> = {
  latn: 'Latin harfle', orig: 'Kiril', pron: 'Türkçe okunuş', tr: 'Türkçe çeviri', en: 'İngilizce çeviri',
};
export const layerKey = (kind: LayerKind, lang?: string) => (kind === 'trans' ? (lang ?? 'tr') : kind);
/** 83450 → "1:23.45" (dakika:saniye.salise). Boşsa boş metin. */
export const fmtMs = (ms?: number | null) => {
  if (ms == null) return '';
  const cs = Math.round(ms / 10);
  const m = Math.floor(cs / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};
export const COLLECTION_STATUS_LABEL: Record<CollectionStatus, string> = { draft: 'Taslak', published: 'Yayında', hidden: 'Gizli' };

interface ListeningCounts {
  userId: string; displayName?: string; plays: number; completes: number; lyricsOnPlays: number;
  uniqueWorks: number; estimatedMinutes: number; activeDays: number; lastPlayedAt: string;
}
export interface Listener extends ListeningCounts { topGenre?: string; topEthnos?: string }
interface ListeningTops {
  topWorks: { workId: string; title: string; plays: number }[];
  topArtists: { label: string; count: number }[];
  topGenres: { label: string; count: number }[];
}
export interface ListenerStats extends ListeningCounts, ListeningTops { uniqueArtists: number }
/** repeat: 10 dakika içinde yeniden dinleme; sayıya girmez, süresi sayılır. */
export type PlayEventType = 'play' | 'complete' | 'repeat';
export const PLAY_EVENT_LABEL: Record<PlayEventType, string> = { play: 'Dinleme', complete: 'Tamamlama', repeat: 'Tekrar' };
const PLAY_SOURCE_LABEL: Record<string, string> = {
  discover: 'Keşfet', search: 'Arama', library: 'Kitaplığım', playlist: 'Oynatma Listesi', album: 'Albüm',
  collection: 'NartMusic Listesi', artist: 'Sanatçı Sayfası', song: 'Şarkı Sayfası', radio: 'Otomatik Devam', car: 'Araç',
  other: 'Diğer', mobile: 'Eski Uygulama Sürümü', unknown: 'Bilinmiyor',
};
export const playSourceLabel = (source?: string | null) => (source ? PLAY_SOURCE_LABEL[source] ?? source : '—');
export interface ListeningOverviewData {
  days: number; listeners: number; plays: number; completes: number; minutes: number; minutesPerListener: number;
  previousListeners: number; previousMinutes: number;
  daily: { day: string; listeners: number; plays: number; minutes: number }[];
  sources: { source: string; plays: number; minutes: number }[];
  hourly: { hour: number; count: number }[];
}
export interface PlayLog {
  id: string; userId: string; displayName?: string; workId: string; workTitle: string; recordingId: string;
  eventType: PlayEventType; lyricsOn: boolean; playedAt: string; durationMs?: number; source?: string;
}
export interface WrappedPeriod { periodKey: string; listeners: number; publishedListeners: number; updatedAt: string }
export interface MusicWrapped extends ListeningTops {
  periodLabel: string; persona: string; totalPlays: number; estimatedMinutes: number;
  longestStreakDays: number; published: boolean; topHour?: number;
}
