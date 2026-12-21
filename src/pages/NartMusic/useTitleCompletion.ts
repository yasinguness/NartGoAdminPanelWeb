import { useEffect, useState } from 'react';
import { musicError, musicService, type Script } from '../../services/musicService';
import { missingTitle, type TitlePair } from './musicTitles';

type Input = { title: string; target: Script };

/** Source-keyed suggestions never overwrite a later edit or a different dialect. */
export function useTitleCompletion(rows: TitlePair[], ethnos: string, dialect = '') {
  const [cache, setCache] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'off' | 'failed' | 'on'>('on');
  const [reason, setReason] = useState('');
  const key = (item: Input) => JSON.stringify([ethnos, dialect, item]);
  const missing = rows.map(missingTitle).filter((i): i is Input => !!i);
  const todo = [...new Map(missing.map((i) => [key(i), i])).values()].filter((i) => cache[key(i)] === undefined);
  const batch = JSON.stringify(todo.slice(0, 16));
  const pending = todo.length > 0 && status === 'on';
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const items: Input[] = JSON.parse(batch);
      try {
        const result = await musicService.transliterate(ethnos, dialect, items, controller.signal);
        if (controller.signal.aborted) return;
        if (!result.enabled) { setStatus('off'); return; }
        if (result.problem) { setReason(result.problem); setStatus('failed'); return; }
        const entries = items.map((item, i) => [JSON.stringify([ethnos, dialect, item]), result.titles[i] ?? '']);
        setCache((old) => ({ ...old, ...Object.fromEntries(entries) }));
      } catch (e) {
        if (controller.signal.aborted) return;
        setReason(musicError(e, 'Yazım servisine ulaşılamadı.'));
        setStatus('failed');
      }
    }, 650);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [pending, batch, ethnos, dialect]);

  function complete(row: TitlePair): TitlePair {
    const item = missingTitle(row);
    const value = item && cache[key(item)];
    if (!value || !item) return row;
    return item.target === 'latn' ? { ...row, titleLatn: value } : { ...row, titleCyrl: value };
  }
  const message = !missing.length ? '' : pending ? 'İkinci yazım hazırlanıyor…'
    : status === 'off' ? 'Gemini yapılandırılmadı. İkinci yazımı elle ekleyebilirsiniz.'
    : status === 'failed' ? `${reason} Tek yazımla da kaydedebilirsiniz.`
    : missing.some((i) => !cache[key(i)]) ? 'Bazı başlıklar için ikinci yazım bulunamadı.'
    : 'Gemini önerilerini kaydetmeden önce kontrol edin.';
  return { complete, pending, message, failed: status === 'failed', retry: () => setStatus('on') };
}
