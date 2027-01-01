import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Button, Checkbox, FormControlLabel, Paper, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import EmptyState from '../../components/Data/EmptyState';
import LoadError from '../../components/Feedback/LoadError';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError, type MusicCollection } from '../../services/musicService';
import BulkPublishDialog from './collections/BulkPublishDialog';
import type { BulkAction } from './collections/bulkPublish';
import { groupCollections, liveState, matches, type LiveState } from './collections/collectionModel';
import { CardGrid, CatalogMenu, CollectionCard, CollectionSearch, ReorderDialog } from './collections/collectionUi';
import { useCollections } from './collections/useCollections';
import { useMusicCaps } from './musicUi';
import { PublicationHistory } from './PublicationJobs';

const FILTERS: { value: LiveState | 'all'; label: string }[] = [
  { value: 'all', label: 'Tümü' }, { value: 'live', label: 'Yayında' }, { value: 'partial', label: 'Kısmen Yayında' }, { value: 'off', label: 'Yayında Değil' },
];

const songLine = (c: MusicCollection) => {
  if (!c.itemCount) return 'Şarkı yok';
  const live = c.publishedAudioCount;
  return live === undefined || live === c.itemCount ? `${c.itemCount} şarkı` : `${c.itemCount} şarkı, ${live} ses yayında`;
};

/** NartMusic › Albümler: kapaklı kartlar. Arama ve durum adreste durur; albümden geri dönünce kaybolmaz. */
export default function NartMusicAlbums() {
  const { canCatalog: canEdit, canPublish: canRights, canAlbumUpload } = useMusicCaps();
  const { data = [], isLoading, error, refetch } = useCollections();
  const [params, setParams] = useSearchParams();
  const [ordering, setOrdering] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState<{ action: BulkAction; albums: MusicCollection[] } | null>(null);
  const q = params.get('ara') ?? '';
  const state = FILTERS.find((f) => f.value === params.get('durum'))?.value ?? 'all';
  const patch = (key: string, value: string) => setParams((old) => {
    const p = new URLSearchParams(old);
    if (value) p.set(key, value); else p.delete(key);
    return p;
  }, { replace: true });

  const { albums } = groupCollections(data);
  const found = albums.filter((c) => matches(c, q));
  const shown = found.filter((c) => state === 'all' || liveState(c).state === state);
  /** Seçim ekranda görünenlerle sınırlıdır; süzgeç değişince görünmeyen albüme işlem yapılmaz. */
  const selection = shown.filter((c) => picked.includes(c.id));
  const allPicked = !!shown.length && selection.length === shown.length;
  const count = (f: LiveState | 'all') => (f === 'all' ? found.length : found.filter((c) => liveState(c).state === f).length);
  const upload = <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/music/albums/yeni">Albüm Yükle</Button>;

  return (
    <PageContainer>
      <PageHeader title="Albümler" subtitle="Açık olan ve yayında şarkısı bulunan albümler uygulamada Keşfet'te görünür."
        actions={canEdit ? (
          <>
            <Button variant="outlined" startIcon={<SwapVertIcon />} disabled={albums.length < 2} onClick={() => setOrdering(true)}>Sırayı Değiştir</Button>
            {canAlbumUpload ? upload : null}
            <CatalogMenu />
          </>
        ) : undefined} />

      {error ? <LoadError message={musicError(error, 'Albümler alınamadı')} onRetry={() => void refetch()} /> : null}
      {albums.length ? (
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center" sx={{ mb: 2.5 }}>
          <CollectionSearch value={q} onChange={(v) => patch('ara', v)} label="Albüm ya da sanatçı ara" />
          <ToggleButtonGroup size="small" exclusive value={state} aria-label="Yayın durumu" sx={{ maxWidth: '100%', overflowX: 'auto' }} onChange={(_, v) => { if (v) patch('durum', v === 'all' ? '' : v); }}>
            {FILTERS.map((f) => <ToggleButton key={f.value} value={f.value} sx={{ textTransform: 'none', px: 1.5, whiteSpace: 'nowrap', flexShrink: 0 }}>{f.label} ({count(f.value)})</ToggleButton>)}
          </ToggleButtonGroup>
        </Stack>
      ) : null}

      <PublicationHistory />
      {canEdit && shown.length ? (
        <FormControlLabel sx={{ mb: 1 }} label={q || state !== 'all' ? `Süzülen ${shown.length} Albümün Hepsini Seç` : `${shown.length} Albümün Hepsini Seç`}
          control={<Checkbox checked={allPicked} indeterminate={!!selection.length && !allPicked} onChange={() => setPicked(allPicked ? [] : shown.map((c) => c.id))} />} />
      ) : null}

      {isLoading ? <CardGrid>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} variant="rounded" height={280} />)}</CardGrid> : null}
      <CardGrid>
        {shown.map((c) => <CollectionCard key={c.id} collection={c} lines={[[c.artistName, c.releaseYear].filter(Boolean).join(' · '), songLine(c)]}
          selected={picked.includes(c.id)} onSelect={canEdit ? (on) => setPicked((x) => (on ? [...x, c.id] : x.filter((id) => id !== c.id))) : undefined} />)}
      </CardGrid>
      {!isLoading && !error && !shown.length ? (
        albums.length
          ? <EmptyState compact title="Uyan albüm yok" action={<Button onClick={() => setParams({}, { replace: true })}>Filtreleri Temizle</Button>} />
          : <EmptyState title="Henüz albüm yok" description="Ses dosyalarını birlikte seçin; ad, sanatçı ve sıra dosyalardan okunur." action={canAlbumUpload ? upload : undefined} />
      ) : null}
      {selection.length ? (
        <Paper elevation={0} role="region" aria-label="Seçilen albümler" sx={{ position: 'sticky', bottom: 16, zIndex: 2, mt: 2, px: 2, py: 1.25, borderRadius: 2, border: 1, borderColor: 'primary.main' }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={600} sx={{ flex: 1, whiteSpace: 'nowrap' }}>{selection.length} albüm seçildi</Typography>
            <Button onClick={() => setPicked([])}>Seçimi Bırak</Button>
            <Button variant="outlined" color="warning" onClick={() => setBulk({ action: 'unpublish', albums: selection })}>Yayından Kaldır</Button>
            {canRights ? <Button variant="contained" onClick={() => setBulk({ action: 'publish', albums: selection })}>Yayına Al</Button> : null}
          </Stack>
        </Paper>
      ) : null}
      {bulk ? <BulkPublishDialog action={bulk.action} albums={bulk.albums} all={data} onStarted={() => setPicked([])} onClose={() => setBulk(null)} /> : null}
      {ordering ? <ReorderDialog title="Albümlerin Sırası" group="albums" items={albums} all={data} onClose={() => setOrdering(false)} /> : null}
    </PageContainer>
  );
}
