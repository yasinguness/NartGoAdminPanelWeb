import AlbumPublication, { missingDetails } from './AlbumPublication';
import AlbumImportStatus from './AlbumImportStatus';
import { QuickPublish } from './work/PublishTab';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import PublishSwitch from './PublishSwitch';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Checkbox, FormControlLabel, Switch, Box, Button, Chip, IconButton, LinearProgress, Link, ListItemText, Menu, MenuItem, Paper, Stack,
  TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, alpha,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DragIcon from '@mui/icons-material/DragIndicator';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import HomeIcon from '@mui/icons-material/HomeOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import AlbumOutlinedIcon from '@mui/icons-material/AlbumOutlined';
import QueueMusicOutlinedIcon from '@mui/icons-material/QueueMusicOutlined';
import { ConfirmDialog } from '../../components/Actions';
import { PageContainer, PageHeader } from '../../components/Page';
import {
  COLLECTION_STATUS_LABEL, musicError, musicService,
  type CollectionDetail, type CollectionInput, type CollectionItem, type CollectionStatus, type MusicCollection, type Person, type WorkSummary,
} from '../../services/musicService';
import { deleteWorkMessage, useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';
import { resolvePerson } from './audioTags';
import { ImagePickerDialog, useImageUpload } from './ImageSlot';
import PersonField from './PersonField';

/**
 * NartMusic › Listeler (kodda koleksiyon): uygulamadaki Keşfet düzeni.
 * Albümler ayrı grupta durur; yenisi Albüm Yükle ekranından açılır.
 * Solda listeler (halka bağlı olmayan) ve halk ağacı (halk kartı ve altındaki koleksiyonlar); sürükle-bırak veya oklarla sıralanır,
 * sağda seçilenin yerinde düzenlenmesi ve şarkıları.
 */
const statusColor: Record<CollectionStatus, 'success' | 'default' | 'warning'> = { published: 'success', draft: 'warning', hidden: 'default' };

function CollectionBadge({ collection: c }: { collection: MusicCollection }) {
  if (c.sameAsAlbum && c.status === 'published') {
    return (
      <Tooltip title={`"${c.sameAsAlbum}" albümüyle aynı şarkılar. Uygulamada yalnız albüm görünür; bu listeyi silebilirsiniz.`}>
        <Chip size="small" variant="outlined" color="warning" label="Albümle Aynı" sx={{ height: 22 }} />
      </Tooltip>
    );
  }
  const albumEnabled = c.kind === 'album' && c.status === 'published';
  const count = c.publishedItemCount;
  const pending = albumEnabled && (count === undefined || count === 0 || count < c.itemCount);
  const label = !pending ? COLLECTION_STATUS_LABEL[c.status]
    : count === undefined ? 'Görünürlük açık' : count === 0 ? 'Yayında değil' : 'Kısmen yayında';
  return <Chip size="small" variant="outlined" color={pending ? 'warning' : statusColor[c.status]} label={label} sx={{ height: 22 }} />;
}

const move = <T,>(list: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

type Target = { kind: 'existing'; id: string } | { kind: 'new'; parentId: string | null; list?: boolean };

export default function NartMusicCollections() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data = [], isLoading, error } = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const [target, setTarget] = useState<Target | null>(() => {
    const id = params.get('liste');
    return id ? { kind: 'existing', id } : null;
  });
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [drag, setDrag] = useState<MusicCollection | null>(null);

  const tops = data.filter((c) => !c.parentId && c.ethnosCode);
  const lists = data.filter((c) => !c.parentId && !c.ethnosCode && c.kind !== 'album');
  const albums = data.filter((c) => c.kind === 'album');
  const children = (id: string) => data.filter((c) => c.parentId === id);
  const current = target?.kind === 'existing' ? data.find((c) => c.id === target.id) ?? null : null;
  const activeTop = current
    ? (current.parentId ?? (current.ethnosCode ? current.id : null))
    : target?.kind === 'new' ? target.parentId : null;
  const addParent = activeTop ?? tops[0]?.id ?? null;

  const reorder = useMutation({
    mutationFn: ({ parentId, ids }: { parentId: string | null; ids: string[] }) => musicService.reorderCollections(parentId, ids),
    onSuccess: (list) => qc.setQueryData(['music', 'collections'], list),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const reindex = useMutation({
    mutationFn: musicService.reindexSearch,
    onSuccess: (r) => enqueueSnackbar(`Arama yeniden kuruldu: ${r.works} şarkı`, { variant: 'success' }),
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  /** Üst düzeyde listeler ve halklar ayrı gösterilir ama sunucu hepsinin sırasını birlikte ister. */
  const saveOrder = (c: MusicCollection, next: MusicCollection[]) => {
    const all = c.parentId ? next : c.ethnosCode ? [...lists, ...albums, ...next]
      : c.kind === 'album' ? [...lists, ...next, ...tops] : [...next, ...albums, ...tops];
    reorder.mutate({ parentId: c.parentId ?? null, ids: all.map((x) => x.id) });
  };
  const sameGroup = (a: MusicCollection, b: MusicCollection) =>
    (a.parentId ?? null) === (b.parentId ?? null) && (!!a.parentId || (!!a.ethnosCode === !!b.ethnosCode && (a.kind === 'album') === (b.kind === 'album')));

  const drop = (over: MusicCollection, siblings: MusicCollection[]) => {
    if (!drag || drag.id === over.id || !sameGroup(drag, over)) return;
    const rest = siblings.filter((x) => x.id !== drag.id);
    const at = rest.findIndex((x) => x.id === over.id);
    const from = siblings.findIndex((x) => x.id === drag.id);
    rest.splice(from < siblings.findIndex((x) => x.id === over.id) ? at + 1 : at, 0, drag);
    saveOrder(over, rest);
  };

  const nudgeOrder = (c: MusicCollection, siblings: MusicCollection[], idx: number, dir: -1 | 1) => {
    const next = move(siblings, idx, dir);
    if (next === siblings) return;
    saveOrder(c, next);
  };

  const row = (c: MusicCollection, siblings: MusicCollection[], idx: number, depth: number) => {
    const selected = current?.id === c.id;
    const isEthnos = !c.parentId && !!c.ethnosCode;
    const kids = isEthnos ? children(c.id).length : 0;
    const allow = (e: DragEvent) => {
      if (drag && drag.id !== c.id && sameGroup(drag, c)) e.preventDefault();
    };
    return (
      <Box key={c.id} role="button" tabIndex={0}
        draggable={canEdit} onDragStart={() => setDrag(c)} onDragEnd={() => setDrag(null)}
        onDragOver={allow} onDrop={(e) => { e.preventDefault(); drop(c, siblings); setDrag(null); }}
        onClick={() => setTarget({ kind: 'existing', id: c.id })}
        onKeyDown={(e) => { if (e.key === 'Enter') setTarget({ kind: 'existing', id: c.id }); }}
        sx={{
          display: 'flex', alignItems: 'center', gap: 0.75, pl: depth ? 3.5 : 1.5, pr: 1, py: 1, cursor: 'pointer',
          borderLeft: 3, borderColor: selected ? 'primary.main' : 'transparent',
          bgcolor: selected ? (t) => alpha(t.palette.primary.main, 0.08) : 'transparent', opacity: drag?.id === c.id ? 0.4 : 1,
          '&:hover': { bgcolor: (t) => alpha(t.palette.primary.main, selected ? 0.12 : 0.04) },
        }}>
        {canEdit ? <DragIcon fontSize="small" sx={{ color: 'text.disabled', cursor: 'grab', flexShrink: 0 }} /> : null}
        {!depth ? (
          isEthnos
            ? <PublicOutlinedIcon sx={{ fontSize: 16, color: selected ? 'primary.main' : 'text.secondary', flexShrink: 0 }} />
            : c.kind === 'album'
              ? <AlbumOutlinedIcon sx={{ fontSize: 16, color: selected ? 'primary.main' : 'text.secondary', flexShrink: 0 }} />
              : <QueueMusicOutlinedIcon sx={{ fontSize: 16, color: selected ? 'primary.main' : 'text.secondary', flexShrink: 0 }} />
        ) : null}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Typography fontWeight={isEthnos ? 700 : 500} variant="body2" noWrap>{c.nameTr}</Typography>
            {c.showOnHome && !isEthnos ? (
              <Tooltip title="Keşfet'te şarkılarıyla ayrı bölüm"><HomeIcon sx={{ fontSize: 14, color: 'primary.main' }} /></Tooltip>
            ) : null}
          </Stack>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {isEthnos
              ? (kids ? `${kids} liste` : 'Liste yok')
              : c.kind === 'album' ? [c.artistName, c.releaseYear, c.publishedAudioCount == null ? `${c.itemCount} şarkı` : `${c.publishedAudioCount}/${c.itemCount} ses yayında`].filter(Boolean).join(' · ')
                : `${c.itemCount} şarkı · ${c.selection === 'tag_rule' ? 'Etiket kuralı' : 'Elle'}`}
          </Typography>
        </Box>
        {!isEthnos ? (
          <CollectionBadge collection={c} />
        ) : null}
        {canEdit && siblings.length > 1 ? (
          <Stack direction="row" spacing={0} onClick={(e) => e.stopPropagation()}>
            <IconButton size="small" aria-label="Yukarı" disabled={idx === 0 || reorder.isPending}
              onClick={() => nudgeOrder(c, siblings, idx, -1)} sx={{ p: 0.25 }}>
              <ArrowUpwardIcon sx={{ fontSize: 15 }} />
            </IconButton>
            <IconButton size="small" aria-label="Aşağı" disabled={idx === siblings.length - 1 || reorder.isPending}
              onClick={() => nudgeOrder(c, siblings, idx, 1)} sx={{ p: 0.25 }}>
              <ArrowDownwardIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Stack>
        ) : null}
      </Box>
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Listeler ve Albümler"
        subtitle="Yayına aldığınız ve yayında şarkısı olan her liste ve albüm uygulamada Keşfet'te görünür. Sırayı değiştirmek için satırı sürükleyin veya ok düğmelerini kullanın."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Listeler ve Albümler' }]}
        actions={canEdit ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <Button variant="outlined" startIcon={<AlbumOutlinedIcon />} sx={{ whiteSpace: 'nowrap' }} onClick={() => navigate('/music/albums/yeni')}>
              Albüm Yükle
            </Button>
            <Button variant="contained" startIcon={<AddIcon />} sx={{ whiteSpace: 'nowrap' }} onClick={() => setTarget({ kind: 'new', parentId: null, list: true })}>
              Liste Ekle
            </Button>
            <IconButton aria-label="Diğer işlemler" onClick={(e) => setMenu(e.currentTarget)}><MoreVertIcon /></IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              <MenuItem onClick={() => { setMenu(null); setTarget({ kind: 'new', parentId: null }); }}>
                <ListItemText primary="Halk Ekle" secondary="Uygulamada Keşfet süzgecinden açılan sayfa" />
              </MenuItem>
              <MenuItem disabled={!addParent} onClick={() => { setMenu(null); setTarget({ kind: 'new', parentId: addParent }); }}>
                <ListItemText primary="Halkın Altına Liste Ekle" secondary="Halk sayfasında da görünür" />
              </MenuItem>
              <MenuItem disabled={reindex.isPending} onClick={() => { setMenu(null); reindex.mutate(); }}>
                <ListItemText primary="Aramayı Yeniden Kur" secondary="Uygulamadaki arama sonuçları eksikse kullanın" />
              </MenuItem>
            </Menu>
          </Stack>
        ) : undefined}
      />

      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Listeler alınamadı')}</Alert> : null}
      {!isLoading && !error && data.length === 0 && !target ? (
        <Alert severity="info">Henüz liste yok. Liste Ekle ile ilk listeyi oluşturun; yayına alınca uygulamada görünür.</Alert>
      ) : null}

      <Paper variant="outlined" sx={{
        display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(300px, 360px) 1fr' }, overflow: 'hidden', borderRadius: 2,
        visibility: data.length || target ? 'visible' : 'hidden',
      }}>
        <Box sx={(t) => ({ borderRight: { md: `1px solid ${t.palette.divider}` }, borderBottom: { xs: `1px solid ${t.palette.divider}`, md: 'none' }, py: 1 })}>
          {lists.length ? (
            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', px: 2, py: 0.75, letterSpacing: 0.4 }}>
              LİSTELER ({lists.length})
            </Typography>
          ) : null}
          {lists.map((c, i) => row(c, lists, i, 0))}
          {albums.length ? (
            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', px: 2, pt: lists.length ? 2 : 0.75, pb: 0.75, letterSpacing: 0.4 }}>
              ALBÜMLER ({albums.length})
            </Typography>
          ) : null}
          {albums.map((c, i) => row(c, albums, i, 0))}
          {tops.length ? (
            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', px: 2, pt: lists.length || albums.length ? 2 : 0.75, pb: 0.75, letterSpacing: 0.4 }}>
              HALKLAR ({tops.length})
            </Typography>
          ) : null}
          {tops.map((t, ti) => (
            <Box key={t.id}>
              {row(t, tops, ti, 0)}
              {children(t.id).map((c, ci) => row(c, children(t.id), ci, 1))}
            </Box>
          ))}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          {target && (target.kind === 'new' || current) ? (
            <CollectionEditor key={target.kind === 'existing' ? target.id : `new-${target.list ? 'list' : target.parentId}`}
              initial={current} parentId={target.kind === 'new' ? target.parentId : current?.parentId ?? null}
              isList={current ? !current.parentId && !current.ethnosCode : target.kind === 'new' && !!target.list}
              tops={tops} childCount={current ? children(current.id).length : 0} canEdit={canEdit}
              onSaved={(id) => setTarget({ kind: 'existing', id })} onDeleted={() => setTarget(null)} />
          ) : (
            <Box sx={{ p: 4 }}>
              <Typography color="text.secondary">Düzenlemek için soldan bir liste ya da halk seçin.</Typography>
            </Box>
          )}
        </Box>
      </Paper>
    </PageContainer>
  );
}

const segmented = {
  '& .MuiToggleButton-root': { textTransform: 'none', px: 1.75, fontWeight: 500 },
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'text.primary', color: 'background.paper' },
} as const;

const languageOf = (ethnos: string) => {
  const low = ethnos.toLocaleLowerCase('tr');
  const vowel = [...low].reverse().find((ch) => 'aeıioöuü'.includes(ch)) ?? 'e';
  const hard = 'fstkçşhp'.includes(low.slice(-1));
  return `${ethnos}${hard ? 'ç' : 'c'}${'aıou'.includes(vowel) ? 'a' : 'e'}`;
};

const sectionLabel = (text: string) => <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>{text}</Typography>;

function CollectionEditor({ initial, parentId, isList, tops, childCount, canEdit, onSaved, onDeleted }: {
  initial: MusicCollection | null; parentId: string | null; isList: boolean; tops: MusicCollection[]; childCount: number; canEdit: boolean;
  onSaved: (id: string) => void; onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [withSongs, setWithSongs] = useState(false);

  const blank = (): CollectionInput => {
    const parent = tops.find((t) => t.id === parentId);
    return {
      parentId,
      ethnosCode: initial?.ethnosCode ?? parent?.ethnosCode ?? null,
      nameTr: initial?.nameTr ?? '',
      nameNative: initial?.nameNative ?? '',
      nameEn: initial?.nameEn ?? '',
      selection: initial?.selection ?? 'manual',
      rule: initial?.rule ?? { genres: [] },
      status: initial?.status ?? 'draft',
      showOnHome: initial?.showOnHome ?? (isList || !!parentId),
      coverAssetId: initial?.coverAssetId ?? null,
      kind: initial?.kind ?? 'list',
      artistId: initial?.artistId ?? null,
      releaseYear: initial?.releaseYear ?? null,
      description: initial?.description ?? '',
    };
  };
  const [f, setF] = useState<CollectionInput>(blank);
  const [saved, setSaved] = useState<CollectionInput>(blank);
  const [items, setItems] = useState<CollectionItem[] | null>(null);
  const isAlbum = initial?.kind === 'album';
  // Arka plandaki yayın işi görünürlüğü değiştirdiğinde diğer form değişikliklerini koru.
  useEffect(() => {
    const status = initial?.status;
    if (status && isAlbum) {
      setF(x => ({ ...x, status }));
      setSaved(x => ({ ...x, status }));
    }
  }, [initial?.status, isAlbum]);
  const firstArtist = initial?.artistId ? ({ id: initial.artistId, displayName: initial.artistName ?? '', creditCount: 0 } as Person) : null;
  const [artist, setArtist] = useState<Person | string | null>(firstArtist);
  const [savedArtist, setSavedArtist] = useState<Person | string | null>(firstArtist);
  const [coverBusy, setCoverBusy] = useState(false);
  const set = (patch: Partial<CollectionInput>) => setF((x) => ({ ...x, ...patch }));
  const isTop = !f.parentId && !isList;
  const parent = tops.find((t) => t.id === f.parentId);
  const dirty = !initial || JSON.stringify(f) !== JSON.stringify(saved) || (isAlbum && artist !== savedArtist);
  const ethnosName = (code?: string | null) => dict?.ethnos.find((e) => e.code === code)?.name_tr ?? '';
  const invalid = !f.nameTr.trim() || (isTop && !f.ethnosCode) || (f.selection === 'tag_rule' && !(f.rule?.genres?.length))
    || (!!f.releaseYear && (f.releaseYear < 1800 || f.releaseYear > 2100));

  const save = useMutation({
    mutationFn: async (status: CollectionStatus) => {
      const body: CollectionInput = { ...f, artistId: isAlbum ? await resolvePerson(artist, new Map()) : null, status, rule: f.selection === 'tag_rule' ? f.rule : null };
      return initial ? musicService.updateCollection(initial.id, body) : musicService.createCollection(body);
    },
    onSuccess: (d, status) => {
      setF((x) => ({ ...x, status }));
      setSaved({ ...f, status });
      setSavedArtist(artist);
      if (isAlbum) qc.invalidateQueries({ queryKey: ['music', 'persons'] });
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      qc.invalidateQueries({ queryKey: ['music', 'collection', d.collection.id] });
      const msg = status === 'published' && saved.status !== 'published' ? (isAlbum ? 'Albüm görünürlüğü açıldı' : 'Yayına alındı')
        : status === 'hidden' && saved.status !== 'hidden' ? 'Uygulamada gizlendi'
          : initial ? 'Kaydedildi' : isTop ? 'Halk eklendi' : 'Liste eklendi';
      enqueueSnackbar(msg, { variant: 'success' });
      onSaved(d.collection.id);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  const remove = useMutation({
    mutationFn: () => musicService.deleteCollection(initial!.id, isAlbum && withSongs),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      ['works', 'overview'].forEach((k) => qc.invalidateQueries({ queryKey: ['music', k] }));
      enqueueSnackbar('Silindi', { variant: 'success' });
      setConfirmDelete(false);
      onDeleted();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const heading = initial ? f.nameTr || initial.nameTr : isTop ? 'Yeni halk' : 'Yeni liste';
  const where = isTop ? 'Keşfet süzgecinden açılan halk sayfası' : isAlbum ? 'Albüm' : isList ? "Keşfet'teki Listeler bölümünde" : `${parent?.nameTr ?? ''} altında`;
  const ro = !canEdit;
  const busy = save.isPending || coverBusy;

  return (
    <Box>
      <Box sx={{ p: 3 }}>
        <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 2.5 }}>
          <Typography variant="h6">{heading}</Typography>
          <Typography variant="body2" color="text.secondary">· {where}</Typography>
          <Box sx={{ flex: 1 }} />
          {initial ? <CollectionBadge collection={initial} /> : null}
        </Stack>

        {isAlbum && initial && <AlbumImportStatus albumId={initial.id} />}
        {isAlbum && initial && <AlbumPublication unsaved={items !== null || dirty || busy} id={initial.id} visible={initial.status === 'published'} />}
        <Stack spacing={2.5}>
          <TextField label="Ad (Türkçe)" value={f.nameTr} required disabled={ro} onChange={(e) => set({ nameTr: e.target.value })}
            inputProps={{ maxLength: 120 }} />
          <TextField label={`Ad (${ethnosName(f.ethnosCode) ? languageOf(ethnosName(f.ethnosCode)) : 'kendi dilinde'}, Kiril)`}
            value={f.nameNative ?? ''} disabled={ro} onChange={(e) => set({ nameNative: e.target.value })}
            placeholder="Boş bırakılabilir; dil danışmanı doldurur" InputLabelProps={{ shrink: true }}
            inputProps={{ maxLength: 120, style: { fontFamily: '"Inter Tight", "Noto Sans", sans-serif' } }} />
          <TextField label="Ad (İngilizce)" value={f.nameEn ?? ''} disabled={ro} onChange={(e) => set({ nameEn: e.target.value })}
            inputProps={{ maxLength: 120 }} />
          {isTop ? (
            <TextField select label="Halk" value={f.ethnosCode ?? ''} required disabled={ro}
              onChange={(e) => set({ ethnosCode: e.target.value || null })}>
              {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
            </TextField>
          ) : isAlbum ? (
            <>
              <Stack direction={{ xs: 'column', xl: 'row' }} spacing={2}>
                <PersonField label="Albüm sanatçısı" value={artist} onChange={setArtist} disabled={ro}
                  helperText="Listede yoksa adını yazın; yeni sanatçı olarak eklenir" />
                <TextField size="small" label="Yıl" type="number" value={f.releaseYear ?? ''} disabled={ro} sx={{ width: { xl: 140 }, flexShrink: 0 }}
                  inputProps={{ min: 1800, max: 2100 }} onChange={(e) => set({ releaseYear: e.target.value ? Number(e.target.value) : null })} />
              </Stack>
              <TextField label="Açıklama" multiline minRows={2} value={f.description ?? ''} disabled={ro} inputProps={{ maxLength: 4000 }}
                onChange={(e) => set({ description: e.target.value })} />
            </>
          ) : isList ? null : (
            <TextField select label="Bağlı olduğu halk" value={f.parentId ?? ''} disabled={ro || childCount > 0}
              onChange={(e) => {
                const p = tops.find((t) => t.id === e.target.value);
                set({ parentId: e.target.value, ethnosCode: p?.ethnosCode ?? null });
              }}>
              {tops.map((t) => <MenuItem key={t.id} value={t.id}>{t.nameTr}</MenuItem>)}
            </TextField>
          )}

          {isAlbum ? null : <Box>
            {sectionLabel('Şarkı seçimi')}
            <ToggleButtonGroup size="small" exclusive value={f.selection} disabled={ro} sx={segmented}
              onChange={(_, v) => { if (v) set({ selection: v }); }}>
              <ToggleButton value="manual">Elle Seç</ToggleButton>
              <ToggleButton value="tag_rule">Etiket Kuralı</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              {f.selection === 'manual'
                ? 'Şarkıları ve sırasını aşağıdan siz seçersiniz.'
                : 'Seçilen türdeki yayındaki şarkılar alfabetik sırayla kendiliğinden görünür.'}
            </Typography>
            {f.selection === 'tag_rule' ? (
              <Autocomplete multiple sx={{ mt: 1.5 }} disabled={ro} options={dict?.genres.map((g) => g.code) ?? []} value={f.rule?.genres ?? []}
                getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
                onChange={(_, v) => set({ rule: { ...f.rule, genres: v, ethnos: f.ethnosCode } })}
                renderInput={(p) => <TextField {...p} label="Türler" helperText={f.ethnosCode ? 'Yalnız bağlı olduğu halkın şarkıları' : undefined} />} />
            ) : null}
            {initial && initial.selection === 'manual' && f.selection === 'tag_rule' && initial.itemCount > 0 ? (
              <Alert severity="warning" sx={{ mt: 1.5 }}>Elle seçilmiş {initial.itemCount} şarkı listeden çıkar.</Alert>
            ) : null}
          </Box>}

          <CoverField value={f.coverAssetId ?? null} titlePreview={f.nameTr || 'Liste'} isTop={isTop} isAlbum={isAlbum} disabled={ro} onBusy={setCoverBusy}
            onChange={(id) => set({ coverAssetId: id })} />

          {!isTop ? (
            <Box>
              {sectionLabel('Gösterim')}
              <ToggleButtonGroup size="small" exclusive value={f.showOnHome ? 'home' : 'card'} disabled={ro} sx={segmented}
                onChange={(_, v) => { if (v) set({ showOnHome: v === 'home' }); }}>
                <ToggleButton value="card">Yalnız Kart</ToggleButton>
                <ToggleButton value="home">Kart ve Ayrı Bölüm</ToggleButton>
              </ToggleButtonGroup>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                {f.showOnHome
                  ? `Keşfet'te hem ${isAlbum ? 'Albümler' : 'Listeler'} bölümünde kart olur hem de şarkılarıyla kendi bölümünü alır.`
                  : `Keşfet'te yalnız ${isAlbum ? 'Albümler' : 'Listeler'} bölümünde kart olur.`}
              </Typography>
            </Box>
          ) : null}
        </Stack>

        {canEdit ? (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 3 }} flexWrap="wrap" useFlexGap>
            <Button variant={f.status === 'published' ? 'contained' : 'outlined'} disabled={busy || invalid || !dirty} onClick={() => save.mutate(f.status)}>
              {initial ? 'Kaydet' : 'Taslak Olarak Kaydet'}
            </Button>
            {isAlbum ? (
              <FormControlLabel label="Albümü Keşfet’te göster" control={
                <Switch checked={f.status === 'published'} disabled={busy || invalid || remove.isPending}
                  onChange={(_, checked) => save.mutate(checked ? 'published' : 'hidden')} />
              } />
            ) : <PublishSwitch label={heading + ' yayını'} live={f.status === 'published'}
              disabled={coverBusy || invalid || remove.isPending} busy={save.isPending}
              onToggle={() => save.mutate(f.status === 'published' ? 'hidden' : 'published')} />}
            {initial && dirty ? <Button disabled={busy} onClick={() => { setF(saved); setArtist(savedArtist); }}>Geri Al</Button> : null}
            <Box sx={{ flex: 1 }} />
            {initial ? (
              <Button variant="outlined" color="error" disabled={busy || remove.isPending} onClick={() => { setWithSongs(false); setConfirmDelete(true); }}>
                Sil
              </Button>
            ) : null}
          </Stack>
        ) : null}
      </Box>

      {initial && initial.selection === 'manual' && f.selection === 'manual' ? (
        <Box sx={{ borderTop: 1, borderColor: 'divider', p: 3 }}>
          <CollectionSongs items={items} setItems={setItems} collection={initial} canEdit={canEdit} />
        </Box>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title={isTop ? 'Halkı Sil' : isAlbum ? 'Albümü Sil' : 'Listeyi Sil'}
        message={isTop
          ? `"${initial?.nameTr ?? ''}" halk kartı silinsin mi? Önce altındaki listeler silinmeli. Şarkılar silinmez.`
          : `"${initial?.nameTr ?? ''}" ${isAlbum ? 'albümü' : 'listesi'} silinsin mi?${isAlbum ? ' Bu işlem geri alınamaz.' : ' Şarkılar silinmez.'}`}
        confirmText={isAlbum && withSongs ? 'Albümü ve Şarkıları Sil' : 'Sil'}
        severity="error"
        loading={remove.isPending}
      >
        {isAlbum && initial?.itemCount ? (
          <Box sx={{ mt: 1.5 }}>
            <FormControlLabel label={`Albümdeki ${initial.itemCount} şarkıyı da sil`}
              control={<Checkbox checked={withSongs} disabled={remove.isPending} onChange={(_, v) => setWithSongs(v)} />} />
            <Typography variant="body2" color="text.secondary">
              {withSongs ? 'Ses dosyaları, sözler ve dinlenme sayıları da silinir; yayındakiler dinleyiciden kalkar. Başka bir albümde de olan şarkılar kalır.'
                : 'Şarkılar silinmez, Şarkılar sayfasında durur.'}
            </Typography>
          </Box>
        ) : null}
      </ConfirmDialog>
    </Box>
  );
}

function CollectionSongs({ collection, canEdit, items, setItems }: {
  collection: MusicCollection; canEdit: boolean;
  items: CollectionItem[] | null; setItems: (items: CollectionItem[] | null) => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data, isLoading } = useQuery({
    queryKey: ['music', 'collection', collection.id],
    queryFn: () => musicService.collection(collection.id),
  });
  const { canRights } = useMusicCaps();
  const [menu, setMenu] = useState<{ item: CollectionItem; anchor: HTMLElement } | null>(null);
  const [deleting, setDeleting] = useState<CollectionItem | null>(null);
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
  const shown = useMemo(() => {
    if (!items) return data?.items ?? [];
    const current = new Map(data?.items.map(i => [i.workId, i]));
    return items.map(i => current.get(i.workId) ?? i);
  }, [items, data?.items]);
  const dirty = items !== null;
  const [q, setQ] = useState('');
  const { data: found } = useQuery({
    queryKey: ['music', 'works', 'pick', q],
    queryFn: () => musicService.works({ q, size: 20 }),
    enabled: canEdit,
  });
  const options = useMemo(
    () => (found?.items ?? []).filter((w) => w.status !== 'archived' && !shown.some((i) => i.workId === w.id)),
    [found, shown],
  );

  const save = useMutation({
    mutationFn: () => musicService.setCollectionItems(collection.id, shown.map((i) => i.workId)),
    onSuccess: (d) => {
      qc.setQueryData(['music', 'collection', collection.id], d);
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      setItems(null);
      enqueueSnackbar('Şarkılar kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <>
      <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 1.5 }}>
        <Typography fontWeight={600}>Şarkılar</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{shown.length}</Typography>
        {canEdit && collection.kind === 'album' ? (
          <Button size="small" variant="outlined" component={RouterLink} to={`/music/albums/yeni?album=${collection.id}`}>Parça Yükle</Button>
        ) : null}
      </Stack>
      {isLoading ? <LinearProgress /> : null}
      {collection.kind === 'album' && data?.items.length ? <AlbumEthnosField detail={data} disabled={!canEdit || dirty} /> : null}
      {canEdit ? (
        <Autocomplete<WorkSummary>
          size="small" sx={{ mb: 1.5 }} options={options} filterOptions={(x) => x}
          getOptionLabel={(w) => w.title} inputValue={q} onInputChange={(_, v) => setQ(v)} value={null}
          onChange={(_, w) => {
            if (w) setItems([...shown, { ...w, workId: w.id, hasCover: !!w.coverId, sort: shown.length }]);
            setQ('');
          }}
          renderInput={(p) => <TextField {...p} label="Şarkı ekle" placeholder="Şarkı adı yazın" />}
        />
      ) : null}
      {shown.length === 0 && !isLoading ? (
        <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: 'action.hover', borderStyle: 'dashed' }}>
          <Typography variant="body2" color="text.secondary">Burada henüz şarkı yok. Yukarıdan şarkı arayıp ekleyebilirsiniz.</Typography>
        </Paper>
      ) : null}
      {shown.length > 0 ? (
        <Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: 1.5 }}>
          {shown.map((it, i) => (
            <Stack
              key={it.workId}
              flexWrap="wrap" useFlexGap
              direction="row"
              alignItems="center"
              spacing={1}
              sx={{
                px: 1.5, py: 0.85,
                borderTop: i ? 1 : 0,
                borderColor: 'divider',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ width: 26, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>
                {i + 1}
              </Typography>
              <Box sx={{ flex: '1 1 145px', minWidth: 0 }}>
              <Link component={RouterLink} to={`/music/works/${it.workId}`} color="inherit" underline="hover" fontWeight={500} noWrap sx={{ display: 'block' }}>
                {it.title}
              </Link>
              {collection.kind === 'album' && <>
                <Typography variant="caption" display="block">
                  {it.publishedRecordings ? 'Ses yayında' : it.processing ? 'Ses işleniyor' : 'Ses yayında değil'}
                  {' · '}{it.lyricsPublished ? 'Söz yayında' : it.hasLyrics ? 'Söz yayında değil' : 'Sözsüz'}
                </Typography>
                {missingDetails(it) && <Typography variant="caption" color="warning.dark">Eksik · {missingDetails(it)}</Typography>}
              </>}
              </Box>
              {collection.kind === 'album' && <Tooltip title="Telefon önizlemesi">
                <IconButton size="small" component={RouterLink} to={`/music/works/${it.workId}?sekme=onizleme`} aria-label={it.title + ' telefon önizlemesi'}>
                  <PhoneIphoneIcon fontSize="small" />
                </IconButton>
              </Tooltip>}
              {collection.kind === 'album' && canRights && it.status !== 'archived'
                ? <QuickPublish disabled={dirty} summary={{ id: it.workId, title: it.title, status: it.status }} />
                : <WorkStatusChip status={it.status} />}
              {canEdit ? (
                <Stack direction="row" spacing={0.25}>
                  <IconButton size="small" aria-label="Yukarı taşı" disabled={i === 0} onClick={() => setItems(move(shown, i, -1))}>
                    <ArrowUpwardIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" aria-label="Aşağı taşı" disabled={i === shown.length - 1} onClick={() => setItems(move(shown, i, 1))}>
                    <ArrowDownwardIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" color="error" aria-label={`${it.title}: çıkar ya da sil`} onClick={(e) => setMenu({ item: it, anchor: e.currentTarget })}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Stack>
              ) : null}
            </Stack>
          ))}
        </Paper>
      ) : null}
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setItems(shown.filter((x) => x.workId !== menu?.item.workId)); setMenu(null); }}>
          <ListItemText primary={collection.kind === 'album' ? 'Albümden Çıkar' : 'Listeden Çıkar'} secondary="Şarkı silinmez" />
        </MenuItem>
        <MenuItem onClick={() => { setDeleting(menu?.item ?? null); setMenu(null); }}>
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
      {shown.some((i) => i.status !== 'published') ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Yayında olmayan şarkı uygulamada görünmez; yayına girince yerinde durur.
        </Typography>
      ) : null}
      {canEdit && dirty ? (
        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending}>Şarkıları Kaydet</Button>
          <Button onClick={() => setItems(null)}>Vazgeç</Button>
        </Stack>
      ) : null}
    </>
  );
}

/** Albümdeki bütün şarkıların halkı. Halk şarkıda durduğu için şarkılar farklıysa dağılımı gösterir; seçim onaydan sonra hepsine yazılır. */
function AlbumEthnosField({ detail, disabled }: { detail: CollectionDetail; disabled: boolean }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const [next, setNext] = useState<string | null>(null);
  const nameOf = (code: string) => (code ? dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code : 'Belirtilmedi');
  const counts = new Map<string, number>();
  detail.items.forEach((i) => counts.set(i.ethnosCode ?? '', (counts.get(i.ethnosCode ?? '') ?? 0) + 1));
  const mixed = counts.size > 1;
  const total = detail.items.length;

  const save = useMutation({
    mutationFn: (code: string) => musicService.setAlbumEthnos(detail.collection.id, code || null),
    onSuccess: (d) => {
      qc.setQueryData(['music', 'collection', detail.collection.id], d);
      qc.invalidateQueries({ queryKey: ['music', 'works'] });
      qc.invalidateQueries({ queryKey: ['music', 'work'] });
      setNext(null);
      enqueueSnackbar('Şarkıların halkı değişti', { variant: 'success' });
    },
    onError: (e) => { setNext(null); enqueueSnackbar(musicError(e), { variant: 'error' }); },
  });

  return (
    <>
      <TextField select fullWidth size="small" sx={{ mb: 1.5 }} label="Şarkıların halkı" disabled={disabled || save.isPending}
        value={mixed ? 'mixed' : [...counts.keys()][0]} onChange={(e) => setNext(e.target.value)}
        helperText={mixed ? 'Şarkılar farklı halklara ait. Seçerseniz hepsi aynı olur.' : 'Albümdeki bütün şarkılara yazılır.'}>
        {mixed ? <MenuItem value="mixed" disabled>{[...counts].map(([code, n]) => `${nameOf(code)} (${n})`).join(', ')}</MenuItem> : null}
        <MenuItem value="">Belirtilmedi</MenuItem>
        {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
      </TextField>
      <ConfirmDialog
        open={next !== null}
        onClose={() => setNext(null)}
        onConfirm={() => { if (next !== null) save.mutate(next); }}
        title="Şarkıların Halkını Değiştir"
        message={`Albümdeki ${total} şarkının halkı "${nameOf(next ?? '')}" olacak. Halkı değişen şarkıların lehçe bilgisi silinir. Şarkı başka listelerde de varsa orada da değişir.`}
        confirmText="Değiştir"
        loading={save.isPending}
      />
    </>
  );
}

/** Kapak görseli: imzalı adresle özel bucket'a yüklenir, mobil kart önizlemesiyle gösterilir. */
function CoverField({ value, titlePreview, isTop, isAlbum, disabled, onChange, onBusy }: {
  value: string | null; titlePreview: string; isTop: boolean; isAlbum: boolean; disabled?: boolean;
  onChange: (id: string | null) => void; onBusy: (busy: boolean) => void;
}) {
  const { pct, open, input, edit } = useImageUpload((id) => onChange(id), onBusy, isAlbum ? 'cover' : 'wide');
  const [picking, setPicking] = useState(false);
  const { data: url } = useQuery({
    queryKey: ['music', 'media-url', value],
    queryFn: () => musicService.mediaUrl(value as string),
    enabled: !!value,
    staleTime: 10 * 60 * 1000,
  });

  return (
    <Box>
      {sectionLabel(isAlbum ? 'Albüm Kapağı' : 'Kapak & Mobil Kart Önizlemesi')}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {isAlbum
          ? 'Albüm kartında ve albüm sayfasında görünür. Kare görsel kullanın (en az 1000×1000). Kaydedince eski kapağı taşıyan ve kapağı olmayan şarkılara da yazılır.'
          : `${isTop ? 'Uygulamanın önceki sürümlerindeki halk kartında görünür.' : 'Liste kartında ve liste sayfasının üstünde görünür.'} Yatay görsel kullanın (en az 1200×675); adı üstüne yazılır.`}{' '}
        Yüklerken kadrajı siz ayarlarsınız; telefondaki kart pencerede görünür.
      </Typography>
      {value ? (
        <Box sx={{
          position: 'relative', width: '100%', maxWidth: isAlbum ? 200 : 360, aspectRatio: isAlbum ? '1 / 1' : '16 / 9', borderRadius: 2, overflow: 'hidden',
          bgcolor: '#0F1A14', mb: 1,
        }}>
          {url ? (
            <Box component="img" src={url} alt="Kapak önizlemesi"
              sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : null}
          <Box sx={{
            position: 'absolute', inset: 0,
            background: isAlbum ? 'none' : 'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.72) 100%)',
            display: 'flex', alignItems: 'flex-end', p: 1.5,
          }}>
            <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>{isAlbum ? '' : titlePreview}</Typography>
          </Box>
        </Box>
      ) : null}
      {pct !== null ? <LinearProgress variant="determinate" value={pct} sx={{ mb: 1 }} /> : null}
      {input}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button size="small" variant="outlined" disabled={disabled || pct !== null} onClick={open}>
          {value ? 'Görseli Değiştir' : 'Görsel Yükle'}
        </Button>
        {value ? <Button size="small" variant="outlined" disabled={disabled || pct !== null} onClick={() => edit(value)}>Kadrajı Düzenle</Button> : null}
        <Button size="small" disabled={disabled || pct !== null} onClick={() => setPicking(true)}>Yüklenenlerden Seç</Button>
        {value ? (
          <Button size="small" color="error" disabled={disabled || pct !== null} onClick={() => onChange(null)}>Kaldır</Button>
        ) : null}
      </Stack>
      {picking ? <ImagePickerDialog onClose={() => setPicking(false)} onPick={(img) => { onChange(img.id); setPicking(false); }} /> : null}
    </Box>
  );
}
