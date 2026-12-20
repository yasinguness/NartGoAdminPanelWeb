import { musicService, type Recording } from '../../../services/musicService';
import { buildTimes, lrcTime, type StampedLine } from './lyricTime';

/** Kaydın yalnız söz sürümünü değiştirir; öbür alanlar olduğu gibi gider (sunucu bütün kaydı bekler). */
export const linkRecordingLyrics = (r: Recording, lyricVersionId: string | null) => musicService.updateRecording(r.id, {
  kind: r.kind,
  instrumentalOfId: r.instrumentalOfId ?? null,
  titleNote: r.titleNote ?? null,
  year: r.year ?? null,
  originalAssetId: r.originalAssetId ?? null,
  coverAssetId: r.coverAssetId ?? null,
  lyricVersionId,
  downloadable: r.downloadable,
});

/** Sözü hiç olmayan şarkı kayıtları: dinleyici bunlarda yalnız sesi duyar. */
export const withoutLyrics = (recordings: Recording[]) => recordings.filter((r) => r.kind === 'original' && !r.lyricVersionId);

/**
 * Yeni girilen sözü, şarkının sözü olmayan kayıtlarına bağlar. Başka bir söz sürümünü kullanan kayda dokunmaz;
 * sözü olmayan kaydın zamanlaması da olamayacağı için hiçbir zamanlama silinmez.
 */
export async function linkToBareRecordings(workId: string, versionId: string): Promise<Recording[]> {
  const bare = withoutLyrics(await musicService.recordings(workId));
  const linked: Recording[] = [];
  for (const r of bare) linked.push(await linkRecordingLyrics(r, versionId));
  return linked;
}

/** LRC'den gelen satır başlangıçlarını kayda yazar; satır sonu bir sonraki satırın başıdır. */
export async function saveLineTimes(recordingId: string, versionId: string, times: StampedLine[]) {
  const [timing, version] = await Promise.all([musicService.timing(recordingId), musicService.lyricVersion(versionId)]);
  const rows = version.lines.map((l) => ({ key: l.id, id: l.id, latn: l.latn?.text ?? '', orig: l.orig?.text ?? '' }));
  const edits = Object.fromEntries(rows.flatMap((r, i) => (times[i] == null ? [] : [[r.key, lrcTime(times[i].ms)]])));
  await musicService.saveStudio(versionId, version.updatedAt, null, {
    recordingId, lockVersion: timing.lockVersion, rows: buildTimes(timing, rows, edits, Object.fromEntries(rows.map((r, i) => [r.key, times[i]]))),
  });
}

/** Bağlama sonrası bildirim: yayındaki kayıtta değişiklik yeniden yayınlanınca görünür. */
export const linkedMessage = (linked: Recording[]) => {
  if (!linked.length) return 'Söz kaydedildi';
  return linked.some((r) => r.status === 'published')
    ? 'Söz kaydedildi ve ses kaydına bağlandı. Dinleyicinin görmesi için Yayın sekmesinden yeniden yayınlayın.'
    : 'Söz kaydedildi ve ses kaydına bağlandı';
};
