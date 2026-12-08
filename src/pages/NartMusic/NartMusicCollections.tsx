import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  IconButton, LinearProgress, List, ListItemButton, ListItemText, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { PageContainer, PageHeader } from '../../components/Page';
import {
  COLLECTION_STATUS_LABEL, musicError, musicService,
  type CollectionInput, type CollectionItem, type CollectionStatus, type MusicCollection, type WorkSummary,
} from '../../services/musicService';
import { useDictionaries, useMusicCaps, WorkStatusChip } from './musicUi';

/**
 * NartMusic › Koleksiyonlar: uygulamadaki Keşfet düzeni. İki düzey: halk kartı (üst düzey) ve altındaki koleksiyonlar.
 * Elle seçilen koleksiyonda şarkılar ve sıra buradan; etiket kurallı koleksiyon türe göre kendiliğinden dolar.
 * Uygulamada yalnız "Yayında" koleksiyon ve yayındaki şarkı görünür.
 */
const statusColor: Record<CollectionStatus, 'success' | 'default' | 'warning'> = { published: 'success', draft: 'default', hidden: 'warning' };

const move = <T,>(list: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

export default function NartMusicCollections() {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();
  const { data = [], isLoading, error } = useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<MusicCollection | 'new' | null>(null);
  const [newParent, setNewParent] = useState<string | null>(null);

  const tops = data.filter((c) => !c.parentId);
  const children = (id: string) => data.filter((c) => c.parentId === id);
  const ethnosName = (code?: string) => dict?.ethnos.find((e) => e.code === code)?.name_tr ?? code ?? '';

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

  const row = (c: MusicCollection, siblings: MusicCollection[], depth: number) => {
    const i = siblings.indexOf(c);
    return (
      <ListItemButton key={c.id} selected={selected === c.id} onClick={() => setSelected(c.id)} sx={{ pl: 2 + depth * 3 }}>
        <ListItemText
          primary={c.nameTr}
          secondary={[
            depth === 0 ? ethnosName(c.ethnosCode) : null,
            c.selection === 'tag_rule' ? 'Etiket kuralı' : `${c.itemCount} şarkı`,
            c.showOnHome ? 'Ana sayfada' : null,
          ].filter(Boolean).join(' · ')}
        />
        <Chip size="small" variant="outlined" color={statusColor[c.status]} label={COLLECTION_STATUS_LABEL[c.status]} sx={{ mr: 1 }} />
        {canEdit ? (
          <>
            <IconButton size="small" aria-label="Yukarı taşı" disabled={i === 0} onClick={(e) => {
              e.stopPropagation(); reorder.mutate({ parentId: c.parentId ?? null, ids: move(siblings, i, -1).map((x) => x.id) });
            }}><ArrowUpwardIcon fontSize="small" /></IconButton>
            <IconButton size="small" aria-label="Aşağı taşı" disabled={i === siblings.length - 1} onClick={(e) => {
              e.stopPropagation(); reorder.mutate({ parentId: c.parentId ?? null, ids: move(siblings, i, 1).map((x) => x.id) });
            }}><ArrowDownwardIcon fontSize="small" /></IconButton>
          </>
        ) : null}
      </ListItemButton>
    );
  };

  const current = data.find((c) => c.id === selected) ?? null;

  return (
    <PageContainer>
      <PageHeader
        title="Koleksiyonlar"
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Koleksiyonlar' }]}
        actions={canEdit ? (
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" onClick={() => reindex.mutate()} disabled={reindex.isPending}>Aramayı Yeniden Kur</Button>
            <Button variant="contained" onClick={() => { setNewParent(null); setEditing('new'); }}>Halk Kartı Ekle</Button>
          </Stack>
        ) : undefined}
      />
      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Koleksiyonlar alınamadı')}</Alert> : null}
      {!isLoading && !error && data.length === 0 ? (
        <Alert severity="info">Henüz koleksiyon yok. Uygulamada Keşfet ekranı halk kartlarıyla başlar; önce bir halk kartı ekleyin.</Alert>
      ) : null}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(320px, 420px) 1fr' }, gap: 2, alignItems: 'start' }}>
        {data.length ? (
          <Paper variant="outlined">
            <List dense disablePadding>
              {tops.map((t) => (
                <Box key={t.id}>
                  {row(t, tops, 0)}
                  {children(t.id).map((c) => row(c, children(t.id), 1))}
                  {canEdit ? (
                    <Button size="small" sx={{ ml: 5, mb: 1 }} onClick={() => { setNewParent(t.id); setEditing('new'); }}>
                      Alt Koleksiyon Ekle
                    </Button>
                  ) : null}
                </Box>
              ))}
            </List>
          </Paper>
        ) : null}
        {current ? (
          <CollectionPanel key={current.id} collection={current} canEdit={canEdit}
            onEdit={() => setEditing(current)} onDeleted={() => setSelected(null)} />
        ) : null}
      </Box>
      {editing ? (
        <CollectionDialog
          initial={editing === 'new' ? null : editing}
          parentId={editing === 'new' ? newParent : editing.parentId ?? null}
          tops={tops}
          onClose={() => setEditing(null)}
          onSaved={(id) => { setEditing(null); setSelected(id); }}
        />
      ) : null}
    </PageContainer>
  );
}

function CollectionPanel({ collection, canEdit, onEdit, onDeleted }: {
  collection: MusicCollection; canEdit: boolean; onEdit: () => void; onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data, isLoading } = useQuery({
    queryKey: ['music', 'collection', collection.id],
    queryFn: () => musicService.collection(collection.id),
  });
  const [items, setItems] = useState<CollectionItem[] | null>(null);
  const shown = items ?? data?.items ?? [];
  const dirty = items !== null;
  const [q, setQ] = useState('');
  const { data: found } = useQuery({
    queryKey: ['music', 'works', 'pick', q],
    queryFn: () => musicService.works({ q, size: 20 }),
    enabled: canEdit && collection.selection === 'manual',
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
  const remove = useMutation({
    mutationFn: () => musicService.deleteCollection(collection.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      enqueueSnackbar('Koleksiyon silindi', { variant: 'success' });
      onDeleted();
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const rule = collection.rule;
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="h6" sx={{ flex: 1 }}>{collection.nameTr}</Typography>
        {canEdit ? <Button size="small" onClick={onEdit}>Düzenle</Button> : null}
        {canEdit ? (
          <Button size="small" color="error" disabled={remove.isPending}
            onClick={() => { if (window.confirm(`"${collection.nameTr}" silinsin mi? Şarkılar silinmez, yalnız bu koleksiyon.`)) remove.mutate(); }}>
            Sil
          </Button>
        ) : null}
      </Stack>
      {collection.nameNative || collection.nameEn ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {[collection.nameNative, collection.nameEn].filter(Boolean).join(' · ')}
        </Typography>
      ) : null}
      {collection.status !== 'published' ? (
        <Alert severity="info" sx={{ mb: 2 }}>Bu koleksiyon uygulamada görünmüyor ({COLLECTION_STATUS_LABEL[collection.status]}).</Alert>
      ) : null}
      {collection.selection === 'tag_rule' ? (
        <Alert severity="info">
          Etiket kuralı: {rule?.genres?.length ? `tür ${rule.genres.join(', ')}` : ''}{rule?.ethnos ? ` · halk ${rule.ethnos}` : ''}.
          Kurala uyan yayındaki şarkılar alfabetik sırayla kendiliğinden görünür.
        </Alert>
      ) : (
        <>
          {isLoading ? <LinearProgress /> : null}
          {canEdit ? (
            <Autocomplete<WorkSummary>
              size="small" sx={{ mb: 2 }} options={options} filterOptions={(x) => x}
              getOptionLabel={(w) => w.titleCyrl} inputValue={q} onInputChange={(_, v) => setQ(v)} value={null}
              onChange={(_, w) => {
                if (w) setItems([...shown, { workId: w.id, title: w.titleCyrl, status: w.status, sort: shown.length }]);
                setQ('');
              }}
              renderInput={(p) => <TextField {...p} label="Şarkı ekle" placeholder="Şarkı adı yazın" />}
            />
          ) : null}
          {shown.length === 0 && !isLoading ? <Alert severity="info">Bu koleksiyonda şarkı yok.</Alert> : null}
          <List dense>
            {shown.map((it, i) => (
              <Stack key={it.workId} direction="row" alignItems="center" spacing={1} sx={{ py: 0.5, borderBottom: 1, borderColor: 'divider' }}>
                <Typography sx={{ width: 28 }} color="text.secondary">{i + 1}</Typography>
                <Typography sx={{ flex: 1 }}>{it.title}</Typography>
                <WorkStatusChip status={it.status} />
                {canEdit ? (
                  <>
                    <IconButton size="small" aria-label="Yukarı taşı" disabled={i === 0} onClick={() => setItems(move(shown, i, -1))}>
                      <ArrowUpwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" aria-label="Aşağı taşı" disabled={i === shown.length - 1} onClick={() => setItems(move(shown, i, 1))}>
                      <ArrowDownwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" aria-label="Koleksiyondan çıkar" onClick={() => setItems(shown.filter((x) => x.workId !== it.workId))}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </>
                ) : null}
              </Stack>
            ))}
          </List>
          {shown.some((i) => i.status !== 'published') ? (
            <Typography variant="caption" color="text.secondary">Yayında olmayan şarkı uygulamada görünmez; yayına girince yerinde durur.</Typography>
          ) : null}
          {canEdit && dirty ? (
            <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
              <Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending}>Kaydet</Button>
              <Button onClick={() => setItems(null)}>Vazgeç</Button>
            </Stack>
          ) : null}
        </>
      )}
    </Paper>
  );
}

function CollectionDialog({ initial, parentId, tops, onClose, onSaved }: {
  initial: MusicCollection | null; parentId: string | null; tops: MusicCollection[];
  onClose: () => void; onSaved: (id: string) => void;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const parent = tops.find((t) => t.id === parentId);
  const [f, setF] = useState<CollectionInput>(() => ({
    parentId,
    ethnosCode: initial?.ethnosCode ?? parent?.ethnosCode ?? null,
    nameTr: initial?.nameTr ?? '',
    nameNative: initial?.nameNative ?? '',
    nameEn: initial?.nameEn ?? '',
    selection: initial?.selection ?? 'manual',
    rule: initial?.rule ?? { genres: [] },
    status: initial?.status ?? 'draft',
    showOnHome: initial?.showOnHome ?? false,
    coverAssetId: initial?.coverAssetId ?? null,
  }));
  const [coverBusy, setCoverBusy] = useState(false);
  const set = (patch: Partial<CollectionInput>) => setF((x) => ({ ...x, ...patch }));
  const isTop = !f.parentId;

  const save = useMutation({
    mutationFn: () => {
      const body: CollectionInput = { ...f, rule: f.selection === 'tag_rule' ? f.rule : null };
      return initial ? musicService.updateCollection(initial.id, body) : musicService.createCollection(body);
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['music', 'collections'] });
      qc.invalidateQueries({ queryKey: ['music', 'collection', d.collection.id] });
      enqueueSnackbar(initial ? 'Koleksiyon güncellendi' : 'Koleksiyon eklendi', { variant: 'success' });
      onSaved(d.collection.id);
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{initial ? 'Koleksiyonu Düzenle' : isTop ? 'Halk Kartı Ekle' : `${parent?.nameTr ?? ''} altına koleksiyon`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {isTop ? (
            <Alert severity="info" variant="outlined">Halk kartı, uygulamada Keşfet ekranının ilk sırasındaki karttır. Altına koleksiyon eklenir.</Alert>
          ) : null}
          <TextField select label="Halk" value={f.ethnosCode ?? ''} required={isTop}
            onChange={(e) => set({ ethnosCode: e.target.value || null })}>
            {!isTop ? <MenuItem value="">Seçilmedi</MenuItem> : null}
            {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
          </TextField>
          <TextField label="Ad (Türkçe)" value={f.nameTr} required onChange={(e) => set({ nameTr: e.target.value })} inputProps={{ maxLength: 120 }} />
          <TextField label="Ad (kendi dilinde, Kiril)" value={f.nameNative ?? ''} onChange={(e) => set({ nameNative: e.target.value })}
            inputProps={{ maxLength: 120, style: { fontFamily: '"Inter Tight", "Noto Sans", sans-serif' } }} />
          <TextField label="Ad (İngilizce)" value={f.nameEn ?? ''} onChange={(e) => set({ nameEn: e.target.value })} inputProps={{ maxLength: 120 }} />
          <TextField select label="Şarkılar nasıl seçilir" value={f.selection}
            onChange={(e) => set({ selection: e.target.value as CollectionInput['selection'] })}>
            <MenuItem value="manual">Elle seçilir (sırası buradan)</MenuItem>
            <MenuItem value="tag_rule">Türe göre kendiliğinden</MenuItem>
          </TextField>
          {f.selection === 'tag_rule' ? (
            <Autocomplete multiple options={dict?.genres.map((g) => g.code) ?? []} value={f.rule?.genres ?? []}
              getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
              onChange={(_, v) => set({ rule: { ...f.rule, genres: v, ethnos: f.ethnosCode } })}
              renderInput={(p) => <TextField {...p} label="Türler" helperText="Halk seçiliyse yalnız o halkın şarkıları" />} />
          ) : null}
          {initial && initial.selection === 'manual' && f.selection === 'tag_rule' && initial.itemCount > 0 ? (
            <Alert severity="warning">Elle seçilmiş {initial.itemCount} şarkı listeden çıkar.</Alert>
          ) : null}
          <CoverField value={f.coverAssetId ?? null} isTop={isTop} onBusy={setCoverBusy}
            onChange={(id) => set({ coverAssetId: id })} />
          <TextField select label="Durum" value={f.status} onChange={(e) => set({ status: e.target.value as CollectionStatus })}>
            {(Object.keys(COLLECTION_STATUS_LABEL) as CollectionStatus[]).map((s) => (
              <MenuItem key={s} value={s}>{COLLECTION_STATUS_LABEL[s]}</MenuItem>
            ))}
          </TextField>
          {!isTop ? (
            <FormControlLabel control={<Checkbox checked={f.showOnHome} onChange={(e) => set({ showOnHome: e.target.checked })} />}
              label="Keşfet ana sayfasında şerit olarak göster" />
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" onClick={() => save.mutate()}
          disabled={save.isPending || coverBusy || !f.nameTr.trim() || (isTop && !f.ethnosCode) || (f.selection === 'tag_rule' && !(f.rule?.genres?.length))}>
          Kaydet
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Kapak görseli: imzalı adresle özel bucket'a yüklenir, önizleme kısa süreli bağlantıyla. */
function CoverField({ value, isTop, onChange, onBusy }: {
  value: string | null; isTop: boolean; onChange: (id: string | null) => void; onBusy: (busy: boolean) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const { data: url } = useQuery({
    queryKey: ['music', 'media-url', value],
    queryFn: () => musicService.mediaUrl(value as string),
    enabled: !!value,
    staleTime: 10 * 60 * 1000,
  });

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      enqueueSnackbar('Kapak JPEG, PNG ya da WebP olmalı', { variant: 'error' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      enqueueSnackbar('Kapak en çok 10 MB olabilir', { variant: 'error' });
      return;
    }
    onBusy(true);
    setPct(0);
    try {
      const asset = await musicService.upload(file, 'cover', setPct);
      onChange(asset.id);
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    } finally {
      setPct(null);
      onBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Box>
      <Typography variant="subtitle2">Kapak Görseli</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {isTop ? 'Keşfet ekranındaki halk kartında, ' : 'Koleksiyon kartında ve '}koleksiyon sayfasının üstünde görünür.
        Yatay görsel kullanın (en az 1200×675); kartta ortası görünür, adı üstüne yazılır. JPEG, PNG ya da WebP, en çok 10 MB.
      </Typography>
      {value ? (
        <Box sx={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', borderRadius: 1, overflow: 'hidden',
          bgcolor: 'action.hover', mb: 1 }}>
          {url ? <Box component="img" src={url} alt="Kapak önizlemesi"
            sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
        </Box>
      ) : null}
      {pct !== null ? <LinearProgress variant="determinate" value={pct} sx={{ mb: 1 }} /> : null}
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void pick(e.target.files?.[0])} />
      <Stack direction="row" spacing={1}>
        <Button size="small" variant="outlined" disabled={pct !== null} onClick={() => input.current?.click()}>
          {value ? 'Görseli Değiştir' : 'Görsel Seç'}
        </Button>
        {value ? (
          <Button size="small" color="error" disabled={pct !== null} onClick={() => onChange(null)}>Kaldır</Button>
        ) : null}
      </Stack>
    </Box>
  );
}
