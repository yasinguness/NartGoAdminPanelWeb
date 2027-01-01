import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Avatar, Box, Button, IconButton, Link, ListItemText, Menu, MenuItem, Paper, Stack, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DragIcon from '@mui/icons-material/DragIndicator';
import EditIcon from '@mui/icons-material/EditOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import UploadIcon from '@mui/icons-material/CloudUploadOutlined';
import { ConfirmDialog } from '../../../components/Actions';
import EmptyState from '../../../components/Data/EmptyState';
import {
  musicError, musicService, type CollectionDetail, type CollectionItem, type PageOf, type WorkSummary,
} from '../../../services/musicService';
import { missingDetails } from '../AlbumPublication';
import { deleteWorkMessage, useMusicCaps, WorkStatusChip } from '../musicUi';
import QuickEditPanel, { useQuickSave } from '../QuickEditPanel';
import { QuickPublish } from '../work/PublishTab';
import AddSongsDialog from './AddSongsDialog';
import AlbumEthnosField from './AlbumEthnosField';
import { isAlbum, moveItem } from './collectionModel';
import { useDragSort } from './useDragSort';

/** Albümün ya da listenin şarkıları kapak ve sanatçısıyla; sunucu sayfa başına en çok 50 verir. */
async function collectionWorks(albumId: string): Promise<PageOf<WorkSummary>> {
  const first = await musicService.works({ albumId, sort: 'created', size: 50 });
  const items = [...first.items];
  for (let page = 1; items.length < first.total; page += 1) {
    const next = await musicService.works({ albumId, sort: 'created', size: 50, page });
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return { ...first, items };
}

/** Şarkılar ve sırası. Ekleme, çıkarma ve sıra birlikte kaydedilir; `items` doluysa kaydedilmemiş değişiklik vardır. */
export default function CollectionSongs({ detail, canEdit, items, setItems, onPanel }: {
  detail: CollectionDetail; canEdit: boolean; items: CollectionItem[] | null; setItems: (items: CollectionItem[] | null) => void;
  /** Hızlı düzenleme paneli açıkken sayfa ona yer açar. */
  onPanel: (open: boolean) => void;
}) {
  const { collection } = detail;
  const album = isAlbum(collection);
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canSongs, canDeleteSongs, canAlbumUpload, canPublish: canRights } = useMusicCaps();
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<{ item: CollectionItem; index: number; anchor: HTMLElement } | null>(null);
  const [deleting, setDeleting] = useState<CollectionItem | null>(null);
  const dirty = items !== null;

  const works = useQuery({ queryKey: ['music', 'works', 'album', collection.id], queryFn: () => collectionWorks(collection.id) });
  const summaries = useMemo(() => new Map(works.data?.items.map((w) => [w.id, w])), [works.data]);
  const shown = useMemo(() => {
    const fresh = new Map(detail.items.map((i) => [i.workId, i]));
    return items ? items.map((i) => fresh.get(i.workId) ?? i) : detail.items;
  }, [items, detail.items]);
  /** Hızlı düzenlemeden sonra satır hemen değişsin diye bilinen bilgiler özetten okunur. */
  const live = (it: CollectionItem) => {
    const w = summaries.get(it.workId);
    return { ...it, ...(w ? { title: w.title, coverUrl: w.coverUrl, artists: w.artists, hasArtist: !!w.artists?.length, hasCover: !!(w.coverId || w.coverUrl) } : {}) };
  };

  const save = useMutation({
    mutationFn: () => musicService.setCollectionItems(collection.id, shown.map((i) => i.workId)),
    onSuccess: (d) => {
      qc.setQueryData(['music', 'collection', collection.id], d);
      ['collections', 'works'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      setItems(null);
      enqueueSnackbar('Şarkılar kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const removeSong = useMutation({
    mutationFn: (item: CollectionItem) => musicService.deleteWork(item.workId),
    onSuccess: (_, item) => {
      if (items) setItems(items.filter((x) => x.workId !== item.workId));
      setDeleting(null);
      ['collection', 'collections', 'works', 'overview', 'album-import'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      enqueueSnackbar('Şarkı silindi', { variant: 'success' });
    },
    onError: (e) => { setDeleting(null); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  const locked = !canEdit || save.isPending;
  const move = (from: number, to: number) => {
    const next = moveItem(shown, from, to);
    if (next !== shown) setItems(next);
  };
  const drag = useDragSort(move, locked);
  const moveKey = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
    if (to === null || locked) return;
    e.preventDefault();
    move(i, to);
  };
  const fromMenu = (run: (item: CollectionItem, index: number) => void) => () => { if (menu) run(menu.item, menu.index); setMenu(null); };

  // ── hızlı düzenleme ──
  const quickSave = useQuickSave();
  const leaveRef = useRef<() => boolean>(() => true);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? summaries.get(openId) : undefined;
  const editable = shown.filter((i) => summaries.has(i.workId));
  const at = editable.findIndex((i) => i.workId === openId);
  const panelOpen = !!opened;
  useEffect(() => { onPanel(panelOpen); return () => onPanel(false); }, [panelOpen, onPanel]);
  const closePanel = () => { setOpenId(null); qc.invalidateQueries({ queryKey: ['music', 'collection', collection.id] }); };

  return (
    <Box component="section">
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
        <Typography variant="h6" component="h2">Şarkılar</Typography>
        <Typography color="text.secondary" sx={{ flex: 1 }}>{shown.length}</Typography>
        {album && detail.items.length ? <AlbumEthnosField detail={detail} disabled={!canAlbumUpload || dirty} /> : null}
        {canEdit && !album ? (
          <Tooltip title={dirty ? 'Önce şarkı sırasını kaydedin veya değişiklikleri geri alın.' : ''}>
            <span><Button variant="outlined" startIcon={<UploadIcon />} disabled={dirty || locked}
              component={RouterLink} to={`/music/albums/yeni?list=${collection.id}`}>Bilgisayardan Toplu Yükle</Button></span>
          </Tooltip>
        ) : null}
        {canAlbumUpload && album ? <Button variant="outlined" startIcon={<UploadIcon />} component={RouterLink} to={`/music/albums/yeni?album=${collection.id}`}>Parça Yükle</Button> : null}
        {canEdit ? <Button variant="outlined" startIcon={<AddIcon />} disabled={save.isPending} onClick={() => setAdding(true)}>Şarkı Ekle</Button> : null}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {!shown.length ? <EmptyState compact icon={<MusicNoteIcon />} title="Henüz şarkı yok" description={canEdit ? 'Şarkı Ekle ile var olan şarkılardan seçin.' : undefined} /> : null}
        {shown.map((raw, i) => {
          const it = live(raw);
          const summary = summaries.get(it.workId);
          const missing = missingDetails(it);
          return (
            <Stack key={it.workId} data-sort-row direction="row" alignItems="center" spacing={1.25} useFlexGap flexWrap={{ xs: 'wrap', sm: 'nowrap' }} {...drag.row(i)}
              sx={{ px: 1.5, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider', bgcolor: openId === it.workId ? 'action.selected' : 'background.paper', '&:hover': { bgcolor: 'action.hover' }, ...drag.rowSx(i) }}>
              {canEdit ? (
                <Box {...drag.handle(i)} role="button" tabIndex={0} aria-label={`${it.title}: sırası ${i + 1}, ok tuşlarıyla taşıyın`} onKeyDown={(e) => moveKey(e, i)}
                  sx={{ display: { xs: 'none', sm: 'flex' }, cursor: 'grab', color: 'text.disabled', borderRadius: 1, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}>
                  <DragIcon fontSize="small" />
                </Box>
              ) : null}
              <Typography variant="body2" color="text.secondary" sx={{ width: 24, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</Typography>
              <Avatar variant="rounded" src={it.coverUrl} alt="" sx={{ width: 40, height: 40, bgcolor: 'action.hover', color: 'text.disabled' }}><MusicNoteIcon fontSize="small" /></Avatar>
              <Box sx={{ flex: 1, minWidth: 0, display: { md: 'flex' }, alignItems: 'center', gap: 2 }}>
                <Box sx={{ flex: '1 1 50%', minWidth: 0 }}>
                  <Link component={RouterLink} to={`/music/works/${it.workId}`} color="inherit" underline="hover" fontWeight={600} noWrap title={it.title} sx={{ display: 'block' }}>{it.title}</Link>
                  {it.artists?.length ? <Typography variant="body2" color="text.secondary" noWrap>{it.artists.map((a) => a.name).join(', ')}</Typography> : null}
                </Box>
                <Box sx={{ flex: '1 1 40%', minWidth: 0 }}>
                  <Typography variant="body2" color="text.secondary">
                    {it.publishedRecordings ? 'Ses yayında' : it.processing ? 'Ses işleniyor' : 'Ses yayında değil'}
                    {' · '}{it.lyricsPublished ? 'Söz yayında' : it.hasLyrics ? 'Söz yayında değil' : 'Sözsüz'}
                  </Typography>
                  {missing ? <Typography variant="body2" color="warning.dark">Eksik: {missing}</Typography> : null}
                </Box>
              </Box>
              <Box sx={{ flexShrink: 0, minWidth: 116, display: 'flex', justifyContent: { sm: 'flex-end' }, order: { xs: 1, sm: 0 }, width: { xs: '100%', sm: 'auto' }, pl: { xs: 10.5, sm: 0 } }}>
                {canRights && it.status !== 'archived' ? <QuickPublish disabled={dirty} summary={{ id: it.workId, title: it.title, status: it.status }} /> : <WorkStatusChip status={it.status} />}
              </Box>
              <Stack direction="row" sx={{ flexShrink: 0 }}>
                {canSongs ? (
                  <Tooltip title="Hızlı Düzenle"><span>
                    <IconButton size="small" aria-label={`${it.title}: hızlı düzenle`} disabled={!summary}
                      onClick={() => { if (openId !== it.workId && (!opened || leaveRef.current())) setOpenId(it.workId); }}><EditIcon fontSize="small" /></IconButton>
                  </span></Tooltip>
                ) : null}
                <Tooltip title="Telefon Önizlemesi">
                  <IconButton size="small" component={RouterLink} to={`/music/works/${it.workId}?sekme=onizleme`} aria-label={`${it.title}: telefon önizlemesi`}><PhoneIphoneIcon fontSize="small" /></IconButton>
                </Tooltip>
                {canEdit ? (
                  <IconButton size="small" aria-label={`${it.title}: diğer işlemler`} aria-haspopup="menu" disabled={save.isPending}
                    onClick={(e) => setMenu({ item: it, index: i, anchor: e.currentTarget })}><MoreVertIcon fontSize="small" /></IconButton>
                ) : null}
              </Stack>
            </Stack>
          );
        })}
      </Paper>
      {shown.some((i) => i.status !== 'published') ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Yayında olmayan şarkı uygulamada görünmez; yayına girince buradaki yerini alır.</Typography>
      ) : null}

      {canEdit && dirty ? (
        <Paper elevation={0} role="status" sx={{ position: 'sticky', bottom: 16, zIndex: 2, mt: 2, px: 2, py: 1.25, borderRadius: 2, border: 1, borderColor: 'primary.main' }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>Kaydedilmemiş değişiklik var</Typography>
            <Button disabled={save.isPending} onClick={() => setItems(null)}>Geri Al</Button>
            <Button variant="contained" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Kaydediliyor…' : 'Şarkıları Kaydet'}</Button>
          </Stack>
        </Paper>
      ) : null}

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem disabled={menu?.index === 0} onClick={fromMenu((_, i) => move(i, 0))}>En Üste Taşı</MenuItem>
        <MenuItem disabled={menu?.index === 0} onClick={fromMenu((_, i) => move(i, i - 1))}>Yukarı Taşı</MenuItem>
        <MenuItem disabled={menu?.index === shown.length - 1} onClick={fromMenu((_, i) => move(i, i + 1))}>Aşağı Taşı</MenuItem>
        <MenuItem disabled={menu?.index === shown.length - 1} onClick={fromMenu((_, i) => move(i, shown.length - 1))}>En Alta Taşı</MenuItem>
        <MenuItem divider sx={{ borderTop: 1, borderColor: 'divider' }} onClick={fromMenu((item) => setItems(shown.filter((x) => x.workId !== item.workId)))}>
          <ListItemText primary={album ? 'Albümden Çıkar' : 'Listeden Çıkar'} secondary="Şarkı silinmez" />
        </MenuItem>
        <MenuItem disabled={!canDeleteSongs} onClick={fromMenu((item) => setDeleting(item))}>
          <ListItemText primary="Şarkıyı Sil" secondary="Sesi ve sözüyle her yerden silinir" primaryTypographyProps={{ color: 'error' }} />
        </MenuItem>
      </Menu>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => { if (deleting) removeSong.mutate(deleting); }}
        title="Şarkıyı Sil"
        message={deleteWorkMessage(deleting?.title ?? '', deleting?.status === 'published')}
        confirmText="Kalıcı Olarak Sil"
        severity="error"
        loading={removeSong.isPending}
      />
      {adding ? (
        <AddSongsDialog existing={new Set(shown.map((i) => i.workId))} onClose={() => setAdding(false)}
          onAdd={(songs) => {
            setItems([...shown, ...songs.map((w, n) => ({ ...w, workId: w.id, hasCover: !!w.coverId, sort: shown.length + n }))]);
            setAdding(false);
          }} />
      ) : null}
      {opened ? (
        <QuickEditPanel work={opened} listed leaveRef={leaveRef} onSave={quickSave} position={at >= 0 ? `${at + 1} / ${editable.length}` : undefined}
          hasPrev={at > 0} hasNext={at >= 0 && at < editable.length - 1} loading={false}
          onMove={(step) => setOpenId(editable[at + step]?.workId ?? null)} onClose={closePanel} />
      ) : null}
    </Box>
  );
}
