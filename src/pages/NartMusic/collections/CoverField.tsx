import { useState } from 'react';
import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { ImagePickerDialog, useImageUpload } from '../ImageSlot';
import { CollectionCover } from './collectionUi';

const HINT = {
  album: 'Kare görsel, en az 1000×1000. Kaydedince kapağı olmayan ve eski kapağı taşıyan şarkılara da yazılır.',
  list: 'Yatay görsel, en az 1200×675. Listenin adı görselin üstüne yazılır.',
  ethnos: 'Yatay görsel, en az 1200×675. Yalnız uygulamanın önceki sürümlerindeki halk kartında görünür.',
};

/** Kapak: yükle, kadrajla ya da yüklenenlerden seç. Seçim, formun Kaydet düğmesiyle geçerli olur. */
export default function CoverField({ value, name, kind, disabled, onChange, onBusy }: {
  value: string | null; name: string; kind: keyof typeof HINT; disabled?: boolean; onChange: (id: string | null) => void; onBusy: (busy: boolean) => void;
}) {
  const album = kind === 'album';
  const { pct, open, input, edit } = useImageUpload((id) => onChange(id), onBusy, album ? 'cover' : 'wide');
  const [picking, setPicking] = useState(false);
  const off = disabled || pct !== null;
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Kapak</Typography>
      <Stack direction={album ? 'row' : 'column'} spacing={2}>
        <Box sx={{ position: 'relative', width: album ? 132 : '100%', maxWidth: 320, flexShrink: 0, borderRadius: 2, overflow: 'hidden', alignSelf: 'flex-start' }}>
          <CollectionCover key={value ?? 'none'} assetId={value} album={album} />
          {value && !album ? (
            // Uygulamadaki kart gibi: ad, görselin altındaki koyulukta durur.
            <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', p: 1.5, background: 'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.72) 100%)' }}>
              <Typography sx={{ color: 'common.white', fontWeight: 700 }}>{name}</Typography>
            </Box>
          ) : null}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{HINT[kind]}</Typography>
          {pct !== null ? <LinearProgress variant="determinate" value={pct} sx={{ mb: 1 }} /> : null}
          {input}
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" disabled={off} onClick={open}>{value ? 'Görseli Değiştir' : 'Görsel Yükle'}</Button>
            <Button size="small" disabled={off} onClick={() => setPicking(true)}>Yüklenenlerden Seç</Button>
            {value ? <Button size="small" disabled={off} onClick={() => edit(value)}>Kadrajı Düzenle</Button> : null}
            {value ? <Button size="small" color="error" disabled={off} onClick={() => onChange(null)}>Kaldır</Button> : null}
          </Stack>
        </Box>
      </Stack>
      {picking ? <ImagePickerDialog onClose={() => setPicking(false)} onPick={(img) => { onChange(img.id); setPicking(false); }} /> : null}
    </Box>
  );
}
