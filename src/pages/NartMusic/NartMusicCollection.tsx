import { useCallback, useState } from 'react';
import { Link as RouterLink, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, LinearProgress, Link, ListItemText, Menu, MenuItem, Paper, Skeleton, Stack, Switch,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/EditOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { ConfirmDialog } from '../../components/Actions';
import LoadError from '../../components/Feedback/LoadError';
import { PageContainer } from '../../components/Page';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import {
  musicError, musicService, type CollectionDetail, type CollectionItem, type MusicCollection,
} from '../../services/musicService';
import AlbumImportStatus from './AlbumImportStatus';
import CollectionForm from './collections/CollectionForm';
import CollectionSongs from './collections/CollectionSongs';
import { collectionHref, groupCollections, isAlbum, isEthnosPage, toInput } from './collections/collectionModel';
import { CollectionBadge, CollectionCover } from './collections/collectionUi';
import { useCollections } from './collections/useCollections';
import { useDictionaries, useMusicCaps } from './musicUi';
import { PublicationActions, PublicationHistory } from './PublicationJobs';
import { QUICK_PANEL_WIDTH } from './QuickEditPanel';

/** NartMusic › tek albüm, liste ya da halk sayfası: başlık, yayın satırı, şarkılar. Bilgiler yandan açılır. */
export default function NartMusicCollection({ section }: { section: 'albums' | 'lists' }) {
  const { id = '' } = useParams();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['music', 'collection', id], queryFn: () => musicService.collection(id) });
  const back = section === 'albums' ? { label: 'Albümler', to: '/music/albums' } : { label: 'Listeler', to: '/music/lists' };
  if (data && isAlbum(data.collection) !== (section === 'albums')) return <Navigate to={collectionHref(data.collection)} replace />;
  return (
    <>
      <Button size="small" startIcon={<ArrowBackIcon />} component={RouterLink} to={back.to} sx={{ mb: 1.5, ml: -0.5 }}>{back.label}</Button>
      {isLoading ? <Stack direction="row" spacing={3}><Skeleton variant="rounded" width={168} height={168} /><Skeleton variant="rounded" height={168} sx={{ flex: 1 }} /></Stack> : null}
      {error ? <LoadError message={musicError(error, 'Bilgiler alınamadı')} onRetry={() => void refetch()} /> : null}
      {data ? <Detail key={id} detail={data} backTo={back.to} /> : null}
    </>
  );
}

function Detail({ detail, backTo }: { detail: CollectionDetail; backTo: string }) {
  const { collection: c } = detail;
  const album = isAlbum(c);
  const ethnosPage = isEthnosPage(c);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { canCatalog: canEdit, canDeleteCatalog } = useMusicCaps();
  const { data: all = [] } = useCollections();
  const [items, setItems] = useState<CollectionItem[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [withSongs, setWithSongs] = useState(false);
  const guard = useUnsavedChangesGuard(items !== null || formDirty);
  const { ethnosPages } = groupCollections(all);
  const parent = all.find((x) => x.id === c.parentId);
  const kids = all.filter((x) => x.parentId === c.id);

  const apply = (d: CollectionDetail) => {
    qc.setQueryData(['music', 'collection', c.id], d);
    qc.invalidateQueries({ queryKey: ['music', 'collections'] });
  };
  const show = useMutation({
    mutationFn: (on: boolean) => musicService.updateCollection(c.id, { ...toInput(c), status: on ? 'published' : 'hidden' }),
    onSuccess: (d, on) => { apply(d); enqueueSnackbar(on ? 'Yayına alındı' : 'Uygulamada gizlendi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteCollection(c.id, album && withSongs),
    onSuccess: () => {
      ['collections', 'works', 'overview'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      enqueueSnackbar('Silindi', { variant: 'success' });
      navigate(backTo, { replace: true });
    },
    onError: (e) => { setConfirmDelete(false); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });
  const onPanel = useCallback((open: boolean) => setPanel(open), []);

  const noun = album ? 'Albümü' : ethnosPage ? 'Halk Sayfasını' : 'Listeyi';
  const meta = album ? [c.artistName, c.releaseYear, `${c.itemCount} şarkı`]
    : [ethnosPage ? 'Halk sayfası' : parent ? `${parent.nameTr} sayfasında` : 'Keşfet listesi', ethnosPage ? `${kids.length} liste` : '', c.selection === 'tag_rule' ? 'Kategoriye göre dolar' : ethnosPage && !c.itemCount ? '' : `${c.itemCount} şarkı`,
      !ethnosPage && c.showOnHome && 'Keşfet’te ayrı bölüm'];

  return (
    <PageContainer sx={panel ? { pr: { lg: `${QUICK_PANEL_WIDTH}px` } } : undefined}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ mb: 2.5 }}>
        <Box sx={{ width: album ? 168 : 256, flexShrink: 0, borderRadius: 2, overflow: 'hidden', alignSelf: 'flex-start' }}>
          <CollectionCover key={c.coverAssetId ?? 'none'} assetId={c.coverAssetId} album={album} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h4" component="h1" fontWeight={700} sx={{ overflowWrap: 'anywhere', lineHeight: 1.2 }}>{c.nameTr}</Typography>
              {c.nameNative ? <Typography color="text.secondary">{c.nameNative}</Typography> : null}
            </Box>
            <Button variant="outlined" startIcon={<EditIcon />} sx={{ flexShrink: 0 }} onClick={() => setEditing(true)}>{canEdit ? 'Düzenle' : 'Bilgiler'}</Button>
            {canDeleteCatalog ? <IconButton aria-label="Diğer işlemler" aria-haspopup="menu" onClick={(e) => setMenu(e.currentTarget)}><MoreVertIcon /></IconButton> : null}
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>{meta.filter(Boolean).join(' · ')}</Typography>
          {c.description ? (
            <Typography variant="body2" title={c.description} sx={{ mt: 1.5, maxWidth: 760, whiteSpace: 'pre-line', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {c.description}
            </Typography>
          ) : null}
        </Box>
      </Stack>

      {c.sameAsAlbum ? <Alert severity="warning" sx={{ mb: 2 }}>&quot;{c.sameAsAlbum}&quot; albümüyle aynı şarkılar. Uygulamada yalnız albüm görünür; bu listeyi silebilirsiniz.</Alert> : null}
      {c.selection === 'manual' ? <AlbumImportStatus albumId={c.id} /> : null}
      <Visibility detail={detail} unsaved={items !== null} busy={show.isPending} canEdit={canEdit} onToggle={(on) => show.mutate(on)} />

      {ethnosPage ? <Children kids={kids} /> : null}
      {c.selection === 'manual'
        ? <CollectionSongs detail={detail} canEdit={canEdit} items={items} setItems={setItems} onPanel={onPanel} />
        : <RuleSummary collection={c} />}

      {editing ? (
        <CollectionForm collection={c} ethnosPages={ethnosPages} canEdit={canEdit} onDirty={setFormDirty} onClose={() => setEditing(false)}
          onSaved={(d) => { apply(d); if (d.collection.selection === 'tag_rule') setItems(null); setEditing(false); }} />
      ) : null}
      <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem disabled={items !== null || kids.length > 0} onClick={() => { setMenu(null); setWithSongs(false); setConfirmDelete(true); }}>
          <ListItemText primary={`${noun} Sil`} primaryTypographyProps={{ color: 'error' }}
            secondary={kids.length ? 'Önce altındaki listeleri silin' : items !== null ? 'Önce şarkı değişikliklerini kaydedin ya da geri alın' : undefined} />
        </MenuItem>
      </Menu>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title={`${noun} Sil`}
        message={`"${c.nameTr}" silinsin mi? Bu işlem geri alınamaz.${album ? '' : ' Şarkılar silinmez.'}`}
        confirmText={album && withSongs ? 'Albümü ve Şarkıları Sil' : 'Sil'}
        severity="error"
        loading={remove.isPending}
      >
        {album && c.itemCount ? (
          <Box sx={{ mt: 1.5 }}>
            <FormControlLabel label={`Albümdeki ${c.itemCount} şarkıyı da sil`}
              control={<Checkbox checked={withSongs} disabled={remove.isPending} onChange={(_, v) => setWithSongs(v)} />} />
            <Typography variant="body2" color="text.secondary">
              {withSongs ? 'Ses dosyaları, sözler ve dinlenme sayıları da silinir; yayındakiler dinleyiciden kalkar. Başka bir albümde de olan şarkılar kalır.'
                : 'Şarkılar silinmez, Şarkılar sayfasında durur.'}
            </Typography>
          </Box>
        ) : null}
      </ConfirmDialog>
      {guard}
    </PageContainer>
  );
}

/** Tek yayın satırı: solda görünürlük, albümde ses yayınının ilerlemesi ve toplu yayın düğmeleri. */
function Visibility({ detail, unsaved, busy, canEdit, onToggle }: {
  detail: CollectionDetail; unsaved: boolean; busy: boolean; canEdit: boolean; onToggle: (on: boolean) => void;
}) {
  const { collection: c, items } = detail;
  const album = isAlbum(c);
  const on = c.status === 'published';
  const live = items.filter((i) => (i.publishedRecordings ?? 0) > 0);
  const drafts = items.filter((i) => i.status !== 'archived' && i.draftRecordings === 1 && !i.publishedRecordings);
  const processing = items.filter((i) => i.processing).length;
  const works = items.filter((i) => i.status === 'published').length;
  const lyrics = items.filter((i) => i.lyricsPublished).length;
  const nothingLive = c.selection === 'manual' && !works;
  const hint = !on ? (c.status === 'draft' ? 'Taslak; uygulamada görünmüyor.' : 'Uygulamada gizli.')
    : nothingLive && !isEthnosPage(c) ? 'Yayında şarkısı olmadığı için uygulamada henüz görünmüyor.' : 'Uygulamada görünüyor.';
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, px: 2, py: 1.5, mb: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} columnGap={3} rowGap={1.5} flexWrap={{ md: 'wrap' }} alignItems={{ md: 'center' }}>
        <Box sx={{ flexShrink: 0 }}>
          <FormControlLabel sx={{ mr: 0 }} label={<Typography fontWeight={600}>Uygulamada Göster</Typography>}
            control={<Switch checked={on} disabled={!canEdit || busy} onChange={(_, v) => onToggle(v)} />} />
          <Typography variant="body2" color={on && nothingLive && !isEthnosPage(c) ? 'warning.dark' : 'text.secondary'}>{hint}</Typography>
        </Box>
        {album && items.length ? (
          <>
            <Box sx={{ flex: { md: '1 1 280px' }, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{items.length} şarkının {live.length} tanesinin sesi yayında</Typography>
              <LinearProgress variant="determinate" value={(100 * live.length) / items.length} aria-label="Yayındaki ses oranı" sx={{ my: 0.75, height: 6, borderRadius: 1 }} />
              <Typography variant="body2" color="text.secondary">
                {unsaved ? 'Yayın düğmeleri, şarkı değişikliklerini kaydedince açılır.'
                  : [works !== live.length ? `${works} eser yayında` : '', `${lyrics} söz yayında`, processing ? `${processing} ses işleniyor` : ''].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
              <PublicationActions songs publish={drafts} unpublish={live} albumId={c.id} disabled={unsaved} enableAlbum={!on} />
            </Stack>
          </>
        ) : null}
      </Stack>
      {album ? <Box sx={{ mt: 1, '&:empty': { display: 'none' } }}><PublicationHistory albumId={c.id} /></Box> : null}
    </Paper>
  );
}

const Children = ({ kids }: { kids: MusicCollection[] }) => (
  <Box component="section" sx={{ mb: 3 }}>
    <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>Bu Sayfadaki Listeler</Typography>
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {!kids.length ? <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Henüz liste yok. Listeler sayfasında bu halkın yanındaki Liste Ekle ile açılır.</Typography> : null}
      {kids.map((k, i) => (
        <Stack key={k.id} direction="row" alignItems="center" spacing={1.5} sx={{ px: 2, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
          <Link component={RouterLink} to={collectionHref(k)} color="inherit" underline="hover" fontWeight={600} sx={{ flex: 1 }}>{k.nameTr}</Link>
          <Typography variant="body2" color="text.secondary">{k.selection === 'tag_rule' ? 'Kategoriye göre dolar' : `${k.itemCount} şarkı`}</Typography>
          <CollectionBadge collection={k} />
        </Stack>
      ))}
    </Paper>
  </Box>
);

function RuleSummary({ collection: c }: { collection: MusicCollection }) {
  const { data: dict } = useDictionaries();
  const halk = c.rule?.ethnos ? `&halk=${c.rule.ethnos}` : '';
  return (
    <Box component="section">
      <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>Şarkılar</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Bu kategorilerdeki yayındaki şarkılar alfabetik sırayla kendiliğinden görünür. Kategoriye tıklayınca şarkıları açılır.
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {(c.rule?.genres ?? []).map((g) => (
          <Chip key={g} clickable component={RouterLink} to={`/music/works?kategori=${g}&durum=published${halk}`} variant="outlined" label={dict?.genres.find((x) => x.code === g)?.name_tr ?? g} />
        ))}
      </Stack>
    </Box>
  );
}
