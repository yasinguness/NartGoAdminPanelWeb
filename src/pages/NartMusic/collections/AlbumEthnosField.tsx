import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { MenuItem, TextField, Tooltip } from '@mui/material';
import { ConfirmDialog } from '../../../components/Actions';
import { musicError, musicService, type CollectionDetail } from '../../../services/musicService';
import { useDictionaries } from '../musicUi';

/** Albümdeki bütün şarkıların halkı. Halk şarkıda durduğu için şarkılar farklıysa dağılımı gösterir; seçim onaydan sonra hepsine yazılır. */
export default function AlbumEthnosField({ detail, disabled }: { detail: CollectionDetail; disabled: boolean }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const [next, setNext] = useState<string | null>(null);
  const nameOf = (code: string) => (code ? dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code : 'Belirtilmedi');
  const counts = new Map<string, number>();
  detail.items.forEach((i) => counts.set(i.ethnosCode ?? '', (counts.get(i.ethnosCode ?? '') ?? 0) + 1));
  const mixed = counts.size > 1;

  const save = useMutation({
    mutationFn: (code: string) => musicService.setAlbumEthnos(detail.collection.id, code || null),
    onSuccess: (d) => {
      qc.setQueryData(['music', 'collection', detail.collection.id], d);
      ['works', 'work', 'works-missing'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      setNext(null);
      enqueueSnackbar('Şarkıların halkı değişti', { variant: 'success' });
    },
    onError: (e) => { setNext(null); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  return (
    <>
      <Tooltip title={mixed ? 'Şarkılar farklı halklara ait. Seçerseniz hepsi aynı olur.' : 'Albümdeki bütün şarkılara yazılır'} placement="top">
        <TextField select size="small" sx={{ width: 210 }} label="Şarkıların Halkı" disabled={disabled || save.isPending || !dict}
          value={!dict ? '' : mixed ? 'mixed' : [...counts.keys()][0]} onChange={(e) => setNext(e.target.value)}>
          {mixed ? <MenuItem value="mixed" disabled>{[...counts].map(([code, n]) => `${nameOf(code)} (${n})`).join(', ')}</MenuItem> : null}
          <MenuItem value="">Belirtilmedi</MenuItem>
          {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
        </TextField>
      </Tooltip>
      <ConfirmDialog
        open={next !== null}
        onClose={() => setNext(null)}
        onConfirm={() => { if (next !== null) save.mutate(next); }}
        title="Şarkıların Halkını Değiştir"
        message={`Albümdeki ${detail.items.length} şarkının halkı "${nameOf(next ?? '')}" olacak. Halkı değişen şarkıların lehçe bilgisi silinir. Şarkı başka listelerde de varsa orada da değişir.`}
        confirmText="Değiştir"
        loading={save.isPending}
      />
    </>
  );
}
