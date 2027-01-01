import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import EmptyState from '../../components/Data/EmptyState';
import LoadError from '../../components/Feedback/LoadError';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError, type MusicCollection } from '../../services/musicService';
import NewListDialog, { type NewListPlace } from './collections/NewListDialog';
import { collectionHref, groupCollections, matches, type OrderGroup } from './collections/collectionModel';
import {
  CardGrid, CatalogMenu, CollectionBadge, CollectionCard, CollectionCover, CollectionSearch, ReorderDialog
} from './collections/collectionUi';
import { useCollections } from './collections/useCollections';
import { useMusicCaps } from './musicUi';

const songLine = (c: MusicCollection) => (c.selection === 'tag_rule' ? 'Kategoriye göre dolar' : c.itemCount ? `${c.itemCount} şarkı` : 'Şarkı yok');

/** NartMusic › Listeler: Keşfet'teki listeler kartlarla; halk sayfaları, altlarındaki listelerle birlikte. */
export default function NartMusicLists() {
  const { canCatalog: canEdit } = useMusicCaps();
  const { data = [], isLoading, error, refetch } = useCollections();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState<{ place: NewListPlace; parentId?: string } | null>(null);
  const [ordering, setOrdering] = useState<{ title: string; group: OrderGroup; items: MusicCollection[] } | null>(null);
  const q = params.get('ara') ?? '';
  const { lists, ethnosPages } = groupCollections(data);
  const childrenOf = (id: string) => data.filter((c) => c.parentId === id);
  const shownLists = lists.filter((c) => matches(c, q));
  // Halkın adı uyuyorsa bütün listeleri, uymuyorsa yalnız uyan listeleri görünür.
  const shownPages = ethnosPages.map((page) => ({ page, all: childrenOf(page.id), kids: childrenOf(page.id).filter((c) => matches(page, q) || matches(c, q)) }))
    .filter(({ page, kids }) => matches(page, q) || kids.length);
  const empty = !isLoading && !error && !lists.length && !ethnosPages.length;

  const orderButton = (title: string, group: OrderGroup, items: MusicCollection[]) => (canEdit && items.length > 1
    ? <Button size="small" startIcon={<SwapVertIcon />} onClick={() => setOrdering({ title, group, items })}>Sırayı Değiştir</Button> : null);

  return (
    <PageContainer>
      <PageHeader title="Listeler" subtitle="Yayında olan ve yayında şarkısı bulunan listeler uygulamada görünür."
        actions={canEdit ? (
          <>
            <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setAdding({ place: 'ethnosPage' })}>Halk Sayfası Ekle</Button>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding({ place: 'discover' })}>Liste Ekle</Button>
            <CatalogMenu />
          </>
        ) : undefined} />

      {error ? <LoadError message={musicError(error, 'Listeler alınamadı')} onRetry={() => void refetch()} /> : null}
      {isLoading ? <CardGrid wide>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="rounded" height={230} />)}</CardGrid> : null}
      {lists.length || ethnosPages.length ? (
        <Box sx={{ mb: 2.5 }}>
          <CollectionSearch value={q} label="Liste ara" onChange={(v) => setParams(v ? { ara: v } : {}, { replace: true })} />
        </Box>
      ) : null}
      {empty ? (
        <EmptyState title="Henüz liste yok" description="Liste taslak olarak açılır; şarkılarını ekleyip yayına alınca uygulamada görünür."
          action={canEdit ? <Button variant="contained" onClick={() => setAdding({ place: 'discover' })}>Liste Ekle</Button> : undefined} />
      ) : null}
      {!empty && q && !shownLists.length && !shownPages.length ? (
        <EmptyState compact title="Uyan liste yok" action={<Button onClick={() => setParams({}, { replace: true })}>Aramayı Temizle</Button>} />
      ) : null}

      {shownLists.length ? (
        <Box component="section" sx={{ mb: 4 }}>
          <Stack direction="row" alignItems="center" sx={{ mb: 1.5, minHeight: 32 }}>
            <Typography variant="h6" component="h2" sx={{ flex: 1 }}>Keşfet Listeleri</Typography>
            {orderButton('Keşfet Listelerinin Sırası', 'lists', lists)}
          </Stack>
          <CardGrid wide>
            {shownLists.map((c) => <CollectionCard key={c.id} collection={c} lines={[[songLine(c), c.showOnHome && "Keşfet'te ayrı bölüm"].filter(Boolean).join(' · ')]} />)}
          </CardGrid>
        </Box>
      ) : null}

      {shownPages.length ? (
        <Box component="section">
          <Stack direction="row" alignItems="center" sx={{ mb: 1.5, minHeight: 32 }}>
            <Typography variant="h6" component="h2" sx={{ flex: 1 }}>Halk Sayfaları</Typography>
            {orderButton('Halk Sayfalarının Sırası', 'ethnosPages', ethnosPages)}
          </Stack>
          <Stack spacing={1.5}>
            {shownPages.map(({ page, all, kids }) => (
              <Paper key={page.id} variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1} sx={{ px: 2, py: 1.25 }}>
                  <PublicOutlinedIcon fontSize="small" color="action" />
                  <Typography component={RouterLink} to={collectionHref(page)} fontWeight={600} color="inherit" sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                    {page.nameTr}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">{all.length ? `${all.length} liste` : 'Liste yok'}</Typography>
                  {page.status !== 'published' ? <CollectionBadge collection={page} /> : null}
                  <Box sx={{ flex: 1 }} />
                  {orderButton(`${page.nameTr}: Listelerin Sırası`, { parentId: page.id }, all)}
                  {canEdit ? <Button size="small" startIcon={<AddIcon />} onClick={() => setAdding({ place: 'ethnos', parentId: page.id })}>Liste Ekle</Button> : null}
                </Stack>
                {kids.map((c) => (
                  <Stack key={c.id} component={RouterLink} to={collectionHref(c)} direction="row" alignItems="center" spacing={1.5}
                    sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', color: 'inherit', textDecoration: 'none', '&:hover, &:focus-visible': { bgcolor: 'action.hover' } }}>
                    <Box sx={{ width: 72, flexShrink: 0, borderRadius: 1, overflow: 'hidden', '& svg': { fontSize: '20px !important' } }}>
                      <CollectionCover assetId={c.coverAssetId} album={false} />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>{c.nameTr}</Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>{songLine(c)}</Typography>
                    </Box>
                    <CollectionBadge collection={c} />
                    <ChevronRightIcon fontSize="small" color="action" />
                  </Stack>
                ))}
              </Paper>
            ))}
          </Stack>
        </Box>
      ) : null}

      {adding ? <NewListDialog {...adding} ethnosPages={ethnosPages} onClose={() => setAdding(null)} /> : null}
      {ordering ? <ReorderDialog {...ordering} all={data} onClose={() => setOrdering(null)} /> : null}
    </PageContainer>
  );
}
