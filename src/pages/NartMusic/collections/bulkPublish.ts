import type { CollectionDetail, CollectionItem, MusicCollection, PublicationJob, PublicationRequest } from '../../../services/musicService';
import { isAlbum } from './collectionModel';

export type BulkAction = PublicationRequest['action'];
export interface SongNote { workId: string; title: string; reason: string }
/** Tek albümün işi. İstek kimlikleri baştan verilir; yeniden denemede aynı iş ikinci kez açılmaz. */
export interface AlbumTask { album: MusicCollection; hide: boolean; requests: PublicationRequest[] }
export interface BulkPlan { tasks: AlbumTask[]; songs: SongNote[]; skipped: SongNote[]; idle: { album: MusicCollection; reason: string }[] }

/** Sunucudaki yayın işi tek seferde en çok bu kadar şarkı alır. */
const JOB_LIMIT = 200;

const isLive = (i: CollectionItem) => (i.publishedRecordings ?? 0) > 0;

/** Sunucunun toplu yayında geri çevireceği şarkı ve nedeni. Kuralın aslı sunucudadır; burası yalnız önceden haber verir. */
function blockReason(i: CollectionItem): string | null {
  if (i.status === 'archived') return 'Şarkı arşivde';
  if (!i.recordings) return 'Ses kaydı yok';
  if (i.recordings > 1) return 'Birden çok ses kaydı var, şarkının sayfasından seçilmeli';
  if (!i.draftRecordings) return 'Daha önce yayından kaldırılmış, şarkının sayfasından yeniden yayına alınmalı';
  if (!i.hasAudio) return i.processing ? 'Ses dosyası hâlâ işleniyor' : 'Ses dosyası eksik';
  return null;
}

const unique = (songs: SongNote[]) => [...new Map(songs.map((s) => [s.workId, s])).values()];
const note = (i: CollectionItem, reason = ''): SongNote => ({ workId: i.workId, title: i.title, reason });

function requests(action: BulkAction, albumId: string, workIds: string[], publishAlbum: boolean): PublicationRequest[] {
  const out: PublicationRequest[] = [];
  for (let at = 0; at < workIds.length; at += JOB_LIMIT) {
    out.push({ requestId: crypto.randomUUID(), action, albumId, workIds: workIds.slice(at, at + JOB_LIMIT), publishAlbum });
  }
  return out;
}

export function planPublish(details: CollectionDetail[]): BulkPlan {
  const plan: BulkPlan = { tasks: [], songs: [], skipped: [], idle: [] };
  for (const { collection: album, items } of details) {
    const open = album.status === 'published';
    const live = items.filter(isLive);
    const waiting = items.filter((i) => !isLive(i));
    const ready = waiting.filter((i) => !blockReason(i));
    plan.skipped.push(...waiting.flatMap((i) => { const reason = blockReason(i); return reason ? [note(i, reason)] : []; }));
    if (!ready.length && (open || !live.length)) {
      plan.idle.push({ album, reason: !items.length ? 'Şarkısı yok' : live.length ? 'Zaten yayında' : 'Yayına alınabilecek şarkısı yok' });
      continue;
    }
    plan.songs.push(...ready.map((i) => note(i)));
    // Sunucu albümü, gönderilen şarkılardan biri yayındaysa açar; yayındakiler de bu yüzden gönderilir.
    const ids = [...ready, ...(open ? [] : live)].map((i) => i.workId);
    plan.tasks.push({ album, hide: false, requests: requests('publish', album.id, ids, !open) });
  }
  return { ...plan, songs: unique(plan.songs), skipped: unique(plan.skipped) };
}

export function planUnpublish(details: CollectionDetail[], withSongs: boolean): BulkPlan {
  const plan: BulkPlan = { tasks: [], songs: [], skipped: [], idle: [] };
  for (const { collection: album, items } of details) {
    const hide = album.status === 'published';
    const live = items.filter(isLive);
    plan.songs.push(...live.map((i) => note(i)));
    if (hide || (withSongs && live.length)) {
      plan.tasks.push({ album, hide, requests: withSongs ? requests('unpublish', album.id, live.map((i) => i.workId), false) : [] });
    } else plan.idle.push({ album, reason: 'Zaten yayında değil' });
  }
  return { ...plan, songs: unique(plan.songs) };
}

/** Şarkıları da kaldırırken bakılacak yerler: seçilmeyen, yayındaki, şarkıları elle seçilen albüm ve listeler. */
export const otherPlaces = (all: MusicCollection[], selected: Set<string>) => all.filter((c) => (
  !selected.has(c.id) && c.status === 'published' && c.selection === 'manual' && c.itemCount > 0 && (isAlbum(c) || !c.sameAsAlbum)));

export const jobActive = (j: PublicationJob) => j.status === 'pending' || j.status === 'running';

/** Aynı şarkı iki albümdeyse bir kez sayılır; birinde başarılıysa başarılıdır. `ids` dışındakiler (zaten yayındakiler) sayılmaz. */
export function songResults(jobs: PublicationJob[], ids: Set<string>) {
  const rank = { succeeded: 3, failed: 2, skipped: 1, pending: 0 };
  const best = new Map<string, PublicationJob['items'][number]>();
  jobs.forEach((j) => j.items.forEach((i) => {
    const old = best.get(i.workId);
    if (ids.has(i.workId) && (!old || rank[i.status] > rank[old.status])) best.set(i.workId, i);
  }));
  const pick = (status: 'succeeded' | 'failed' | 'skipped'): SongNote[] => [...best.values()].filter((i) => i.status === status)
    .map((i) => ({ workId: i.workId, title: i.title, reason: (i.message ?? '').replace(/\.$/, '') }));
  return { succeeded: pick('succeeded').length, failed: pick('failed'), skipped: pick('skipped') };
}

/** Çok albüm seçilince sunucuya aynı anda yüzlerce istek gitmesin. */
export async function mapLimit<T, R>(list: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) { const at = next; next += 1; out[at] = await run(list[at]); }
  }));
  return out;
}
