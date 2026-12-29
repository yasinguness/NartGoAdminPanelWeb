import { useCallback, useState, type ReactNode } from 'react';
import { useSnackbar } from 'notistack';
import VillageEditor from '../../pages/HeritageVillages/VillageEditor';
import FamilyEditor from './FamilyEditor';
import { heritageVillageService } from '../../services/heritageVillageService';
import { errorText } from '../../services/heritageReviewService';

type Entry =
  | { kind: 'village'; id: string; tab?: number; queue?: string[] }
  | { kind: 'family'; id: number | 'new'; name?: string; village?: string };

/**
 * Köy ve sülale düzenleme pencereleri. Pencereden pencereye geçilir (köy içinden sülale, sülale içinden köy);
 * üstteki kapanınca alttaki kaldığı yerden, güncel bilgiyle devam eder. Sayfa yalnız `editors`'ı çizer.
 */
export function useRecordEditors(onChanged: () => void): {
  openVillage: (id: string, options?: { tab?: number; queue?: string[] }) => void;
  openFamily: (id: number | 'new', name?: string) => void;
  editors: ReactNode;
  /** Bir düzenleme penceresi açık: sayfanın klavye kısayolları durmalı. */
  editorOpen: boolean;
} {
  const { enqueueSnackbar } = useSnackbar();
  const [stack, setStack] = useState<Entry[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const push = (entry: Entry) => {
    if (entry.id !== 'new' && stack.some((e) => e.kind === entry.kind && e.id === entry.id)) {
      enqueueSnackbar('Bu kayıt alttaki pencerede zaten açık.', { variant: 'info' });
      return;
    }
    setStack((s) => [...s, entry]);
  };
  const pop = () => { setStack((s) => s.slice(0, -1)); setRefreshKey((k) => k + 1); };

  const openVillage = useCallback((id: string, options?: { tab?: number; queue?: string[] }) => setStack([{ kind: 'village', id, ...options }]), []);
  const openFamily = useCallback((id: number | 'new', name?: string) => setStack([{ kind: 'family', id, name }]), []);

  const editors = stack.map((e, i) => (e.kind === 'village' ? (
    <VillageEditor key={i} villageId={e.id} initialTab={e.tab} queue={e.queue} refreshKey={refreshKey} onClose={pop} onChanged={onChanged}
      onOpen={(id) => setStack((s) => s.map((x, j) => (j === i && x.kind === 'village' ? { ...x, id } : x)))}
      onOpenFamily={(id, name) => push({ kind: 'family', id, name, village: id === 'new' ? e.id : undefined })} />
  ) : (
    <FamilyEditor key={i} familyId={e.id} initialName={e.name} refreshKey={refreshKey} onClose={pop} onChanged={onChanged}
      onOpenVillage={(id) => push({ kind: 'village', id })}
      onCreated={e.village ? async (id) => {
        // Köyün içinden açılan yeni sülale o köye bağlanır.
        try { await heritageVillageService.addFamily(e.village!, id); } catch (err) { enqueueSnackbar(`Sülale açıldı ama köye bağlanamadı: ${errorText(err)}`, { variant: 'error' }); }
      } : undefined} />
  )));
  return { openVillage, openFamily, editors: <>{editors}</>, editorOpen: stack.length > 0 };
}
