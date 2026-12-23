import { useEffect, useRef, useState } from 'react';
import { musicError, musicService } from '../../../services/musicService';
import { convertLine } from './lyricScript';
import { BLANK_LINE } from './lyricTime';

/** Kiril dizeye karşılık gelen taslaklar; boş metin "öneri yok" demektir. */
export type LyricDrafts = Map<string, { latn: string; tr: string }>;
export interface DraftResult { drafts: LyricDrafts; problem?: string }

const BATCH = 30;
const isCyrillic = (t: string) => /[Ѐ-ӿ]/.test(t);
export const draftable = (t: string) => t.trim() !== BLANK_LINE && isCyrillic(t);

/**
 * Kirilden Latin yazı ve Türkçe çeviri. Kuralı olan yazımda (`rules`) Latin burada üretilir; öbür dillerin Latini ve
 * bütün Türkçe çeviriler yapay zekâdan gelir. Aynı dize (nakarat) bir kez sorulur. Hiçbir şey kaydedilmez.
 */
export function useLyricDraft(ethnosCode?: string, dialectCode?: string | null) {
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  /** Ekran kapanırsa null döner. */
  async function prepare(lines: string[], want: { latn: boolean; tr: boolean }, rules: boolean, song = lines): Promise<DraftResult | null> {
    const sources = [...new Set(lines.map((l) => l.trim()).filter(draftable))];
    const drafts: LyricDrafts = new Map(sources.map((l) => [l, { latn: want.latn && rules ? convertLine(l, 'latn') : '', tr: '' }]));
    const latn = want.latn && !rules;
    if (!latn && !want.tr) return { drafts };
    const abort = new AbortController();
    controller.current?.abort();
    controller.current = abort;
    setRunning(true);
    try {
      for (let i = 0; i < sources.length; i += BATCH) {
        const batch = sources.slice(i, i + BATCH);
        const r = await musicService.draftLyrics({
          ethnos: ethnosCode, dialect: dialectCode ?? undefined, latn, tr: want.tr, lines: batch, song: song.join('\n').slice(0, 20_000),
        }, abort.signal);
        if (abort.signal.aborted) return null;
        if (!r.enabled) return { drafts, problem: 'Yapay zekâ bağlantısı kurulu değil. Sunucudaki MUSIC_GEMINI_API_KEY ayarını kontrol edin.' };
        if (r.problem) return { drafts, problem: r.problem };
        batch.forEach((l, k) => {
          const d = drafts.get(l)!;
          if (latn) d.latn = r.latn[k] ?? '';
          d.tr = r.tr[k] ?? '';
        });
      }
      return { drafts };
    } catch (e) {
      return abort.signal.aborted ? null : { drafts, problem: musicError(e, 'Yapay zekâ servisine ulaşılamadı.') };
    } finally {
      if (controller.current === abort) { controller.current = null; setRunning(false); }
    }
  }
  return { running, prepare };
}

export const draftLabel = (want: { latn: boolean; tr: boolean }) =>
  want.latn && want.tr ? 'Latin ve Türkçeyi Hazırla' : want.latn ? 'Latin Yazıyı Hazırla' : 'Türkçe Çeviriyi Hazırla';

/** Editöre sonuç: ne yazıldı, ne eksik kaldı. */
export function draftMessage({ drafts, problem }: DraftResult, want: { latn: boolean; tr: boolean }): { text: string; ok: boolean } {
  const all = [...drafts.values()];
  const parts: string[] = [];
  const say = (name: string, got: number) => {
    if (got) parts.push(`${name}: ${got === all.length ? 'bütün dizeler yazıldı' : `${got} dize yazıldı, ${all.length - got} dize boş kaldı`}.`);
    else if (!problem) parts.push(`${name} için öneri gelmedi.`);
  };
  if (want.latn) say('Latin yazı', all.filter((d) => d.latn).length);
  if (want.tr) say('Türkçe çeviri', all.filter((d) => d.tr).length);
  if (problem) parts.push(problem);
  if (all.some((d) => d.latn || d.tr)) {
    parts.push('Bunlar taslaktır, çeviri yanlış olabilir. Kaydetmeden önce okuyup düzeltin; kaydettiğiniz metin söz yayındayken dinleyiciye görünür.');
  }
  return { text: parts.join(' '), ok: !problem };
}
