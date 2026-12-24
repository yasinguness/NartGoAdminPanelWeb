import type { LyricVersionSummary, Recording, Work } from '../../../services/musicService';

export interface SongPlan {
  /** Yayınlanacak kayıtlar; sözlü kayıt önce (altyapı onun yayında olmasını ister). */
  recordings: Recording[];
  /** Yayında kayıt yok ve birden çok hazır kayıt var: hangisi olacağını kişi seçer. */
  choose: boolean;
  live: boolean;
  /**
   * publish: esas söz de yayınlanır · none: söz yok · other: kayıt başka bir söz sürümünü kullanıyor, esas söz ona uymaz
   * · removed: söz bilerek yayından kaldırılmış, değişiklik yayınlamak onu geri getirmez.
   */
  lyrics: 'publish' | 'none' | 'other' | 'removed';
}

/** Tek düğmeyle neyin yayınlanacağı. `only`: zamanlama sayfasındaki kayıt. */
export function planSong(work: Work, recordings: readonly Recording[], versions: readonly LyricVersionSummary[], only?: string): SongPlan {
  const scope = recordings.filter((r) => (only ? r.id === only : true));
  const live = scope.filter((r) => r.status === 'published');
  const ready = scope.filter((r) => only || (r.kind === 'original' && r.originalStatus === 'ready'));
  const choose = !live.length && ready.length > 1;
  const targets = live.length ? live : choose ? [] : ready;
  const main = versions.find((v) => v.workDefault);
  const used = targets.flatMap((r) => (r.lyricVersionId ? [r.lyricVersionId] : []));
  const lyrics = !main?.lines ? 'none'
    : used.length && !used.includes(main.id) ? 'other'
      : live.length && !work.lyricsPublishedAt && work.lyricsContentVersion > 0 ? 'removed' : 'publish';
  return {
    recordings: [...targets].sort((a, b) => Number(a.kind === 'instrumental') - Number(b.kind === 'instrumental')),
    choose, live: live.length > 0, lyrics,
  };
}
