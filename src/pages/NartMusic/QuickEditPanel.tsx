import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Avatar, Box, Button, ButtonBase, CircularProgress, Drawer, IconButton, Menu, MenuItem, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PrevIcon from '@mui/icons-material/KeyboardArrowUp';
import NextIcon from '@mui/icons-material/KeyboardArrowDown';
import AddPhotoIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import {
  musicError, musicService, type PageOf, type QuickEditInput, type SongArtist, type WorkSummary,
} from '../../services/musicService';
import ArtistField from './ArtistField';
import { ImagePickerDialog, useImageUpload } from './ImageSlot';
import { useDictionaries, WorkStatusChip } from './musicUi';
import { useTitleCompletion } from './useTitleCompletion';
import { QuickPublish } from './work/PublishTab';

export const QUICK_PANEL_WIDTH = 420;

type Form = { titleLatn: string; titleCyrl: string; ethnosCode: string; genres: string[]; artists: SongArtist[] };
const formOf = (w: WorkSummary): Form => ({
  titleLatn: w.titleLatn ?? '', titleCyrl: w.titleCyrl ?? '', ethnosCode: w.ethnosCode ?? '', genres: w.genres, artists: w.artists ?? [],
});
const FIELDS = ['titleLatn', 'titleCyrl', 'ethnosCode', 'genres', 'artists'] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const hasTitle = (f: Form) => !!(f.titleLatn.trim() || f.titleCyrl.trim());
/** Sunucunun seçtiği yazı korunur: başlık Latin gösteriliyorsa yine Latin. */
const applyForm = (w: WorkSummary, f: Form): WorkSummary => {
  const latn = f.titleLatn.trim() || undefined;
  const cyrl = f.titleCyrl.trim() || undefined;
  return {
    ...w, titleLatn: latn, titleCyrl: cyrl, title: (w.title === w.titleCyrl ? cyrl ?? latn : latn ?? cyrl) ?? w.title,
    ethnosCode: f.ethnosCode || undefined, genres: f.genres, artists: f.artists, hasArtist: f.artists.length > 0,
  };
};

type Save = (work: WorkSummary, form: Form, changed: Partial<Form>) => Promise<string | null>;

/**
 * Kayıtlar sırayla gider ve satır hemen değişir; siz sonraki şarkıya geçerken kayıt arkada sürer.
 * Liste, bütün kayıtlar bitince bir kez tazelenir. Dönen değer hata metnidir.
 */
export function useQuickSave(): Save {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const stale = useRef<QueryKey[]>([]);
  return (work, form, changed) => {
    const { artists, ...rest } = changed;
    const input: QuickEditInput = { ...rest, ...(artists ? { artistIds: artists.map((a) => a.id) } : {}) };
    qc.setQueriesData<PageOf<WorkSummary>>({ queryKey: ['music', 'works'] }, (old) => (
      old?.items ? { ...old, items: old.items.map((w) => (w.id === work.id ? applyForm(w, form) : w)) } : old));
    waiting.current += 1;
    stale.current.push(['music', 'work', work.id], ['music', 'recordings', work.id], ...(changed.genres ? [['music', 'genres']] : []));
    const run = queue.current.then(async () => {
      try {
        await musicService.quickEdit([work.id], input);
        return null;
      } catch (e) {
        const message = musicError(e, 'Kaydedilemedi');
        enqueueSnackbar(`"${work.title}" kaydedilemedi: ${message}`, { variant: 'error' });
        return message;
      } finally {
        waiting.current -= 1;
        if (waiting.current === 0) {
          [['music', 'works'], ['music', 'works-missing'], ...stale.current].forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
          stale.current = [];
        }
      }
    });
    queue.current = run;
    return run;
  };
}

interface Props {
  work: WorkSummary;
  /** Şarkı ekrandaki listede mi; değilse (süzgeçten düştüyse) durumu ayrıca okunur. */
  listed: boolean;
  /** "12 / 240" */
  position?: string;
  hasPrev: boolean;
  hasNext: boolean;
  loading: boolean;
  onMove: (step: 1 | -1) => void;
  onClose: () => void;
  onSave: Save;
  /** Başka şarkıya geçmeden önce çağrılır; yarım kalan sanatçı adı varsa `false` döner. */
  leaveRef: MutableRefObject<() => boolean>;
}

/** Şarkılar listesinin yanında açılan düzenleme paneli; liste görünür kalır, başka satıra tıklanabilir. */
export default function QuickEditPanel(props: Props) {
  const { work, position, hasPrev, hasNext, loading, onMove, onClose, leaveRef } = props;
  const move = (step: 1 | -1) => { if (leaveRef.current()) onMove(step); };
  return (
    <Drawer anchor="right" variant="persistent" open PaperProps={{
      role: 'region', 'aria-label': 'Hızlı düzenleme',
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose(); },
      sx: { width: { xs: '100%', sm: QUICK_PANEL_WIDTH }, top: { xs: 0, lg: 64 }, height: { xs: '100%', lg: 'calc(100% - 64px)' } },
    }}>
      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1 }}>Hızlı Düzenle</Typography>
        {loading ? <CircularProgress size={16} /> : <Typography variant="caption" color="text.secondary">{position}</Typography>}
        <Tooltip title="Önceki Şarkı"><span>
          <IconButton size="small" disabled={!hasPrev || loading} onClick={() => move(-1)} aria-label="Önceki şarkı"><PrevIcon /></IconButton>
        </span></Tooltip>
        <Tooltip title="Sonraki Şarkı"><span>
          <IconButton size="small" disabled={!hasNext || loading} onClick={() => move(1)} aria-label="Sonraki şarkı"><NextIcon /></IconButton>
        </span></Tooltip>
        <Tooltip title="Kapat"><IconButton size="small" onClick={onClose} aria-label="Kapat"><CloseIcon fontSize="small" /></IconButton></Tooltip>
      </Stack>
      <QuickForm key={work.id} {...props} onMove={move} />
    </Drawer>
  );
}

function QuickForm({ work, listed, hasNext, loading, onMove, onSave, leaveRef }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const { data: dict } = useDictionaries();
  const detail = useQuery({ queryKey: ['music', 'work', work.id], queryFn: () => musicService.work(work.id), enabled: !listed });
  const workStatus = (listed ? undefined : detail.data?.status) ?? work.status;
  const [f, setF] = useState(() => formOf(work));
  const [typed, setTyped] = useState('');
  const [saving, setSaving] = useState(0);
  const [touched, setTouched] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const ref = useRef({ f, saved: f, work, onSave });
  ref.current.work = work;
  ref.current.onSave = onSave;

  const set = (patch: Partial<Form>) => { ref.current.f = { ...ref.current.f, ...patch }; setF(ref.current.f); };
  const commit = async () => {
    const r = ref.current;
    if (!hasTitle(r.f)) return;
    const before = r.saved;
    const next = r.f;
    const changed = Object.fromEntries(FIELDS.filter((k) => !same(next[k], before[k])).map((k) => [k, next[k]])) as Partial<Form>;
    if (!Object.keys(changed).length) return;
    r.saved = next;
    setTouched(true);
    setFailed(null);
    setSaving((n) => n + 1);
    const error = await r.onSave(r.work, next, changed);
    setSaving((n) => n - 1);
    if (error) {
      // Kaydedilmeyen alanlar yeniden "değişmiş" sayılır; sonraki denemede tekrar gönderilir.
      r.saved = { ...r.saved, ...Object.fromEntries(Object.keys(changed).map((k) => [k, before[k as keyof Form]])) };
      setFailed(error);
    }
  };
  /** Seçimler hemen, yazılar alandan çıkınca kaydedilir. */
  const choose = (patch: Partial<Form>) => { set(patch); void commit(); };

  leaveRef.current = () => {
    if (!typed.trim()) return true;
    document.getElementById('quick-artist')?.focus();
    enqueueSnackbar(`"${typed.trim()}" henüz sanatçı olarak eklenmedi; listeden seçin ya da silin`, { variant: 'warning' });
    return false;
  };

  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => () => {
    const r = ref.current;
    if (hasTitle(r.f)) void commitRef.current();
    else enqueueSnackbar(`"${r.work.title}" başlığı boş bırakıldığı için değişmedi`, { variant: 'warning' });
  }, [enqueueSnackbar]);

  const completion = useTitleCompletion([f], f.ethnosCode);
  const suggestion = completion.complete(f);
  const enter = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void commit();
    if (hasNext && !loading && hasTitle(ref.current.f)) onMove(1);
  };
  const href = (tab?: string) => `/music/works/${work.id}${tab ? `?sekme=${tab}` : ''}`;
  const status = !hasTitle(f) ? 'Latin ya da Kiril başlıktan biri gerekli' : saving ? 'Kaydediliyor…' : failed ? `Kaydedilmedi: ${failed}`
    : touched ? 'Kaydedildi' : 'Değişiklikler kendiliğinden kaydedilir';

  return (
    <>
      <Stack spacing={2} sx={{ p: 2, flex: 1, overflowY: 'auto' }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Cover work={work} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography fontWeight={700} noWrap title={work.title}>{work.title}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>{f.artists.map((a) => a.name).join(', ') || 'Sanatçı eklenmedi'}</Typography>
          </Box>
        </Stack>
        {work.hasAudio ? <Listen workId={work.id} /> : null}

        <TextField size="small" label="Şarkı adı (Latin)" value={f.titleLatn} autoFocus inputProps={{ maxLength: 240 }}
          onChange={(e) => set({ titleLatn: e.target.value })} onBlur={() => void commit()} onKeyDown={enter} />
        <TextField size="small" label="Şarkı adı (Kiril)" value={f.titleCyrl} inputProps={{ maxLength: 240 }}
          onChange={(e) => set({ titleCyrl: e.target.value })} onBlur={() => void commit()} onKeyDown={enter} />
        {completion.message ? (
          <Stack direction="row" alignItems="center" flexWrap="wrap">
            <Typography variant="caption" color="text.secondary">{completion.message}</Typography>
            {completion.failed ? <Button size="small" onClick={completion.retry}>Yeniden Dene</Button> : null}
            {suggestion !== f ? (
              <Button size="small" onClick={() => choose({ titleLatn: suggestion.titleLatn, titleCyrl: suggestion.titleCyrl })}>
                {f.titleLatn.trim() ? suggestion.titleCyrl : suggestion.titleLatn} yazımını ekle
              </Button>
            ) : null}
          </Stack>
        ) : null}
        <ArtistField inputId="quick-artist" value={f.artists} onChange={(artists) => choose({ artists })} onTyped={setTyped}
          helperText={work.recordings > 1 ? 'Uygulamada görünen kayda yazılır; öbür kayıtlar için Kayıt sayfasını açın' : 'Uygulamada şarkının adının altında görünür'} />
        <TextField select size="small" label="Halk" value={f.ethnosCode} onChange={(e) => choose({ ethnosCode: e.target.value })}>
          <MenuItem value="">Belirtilmedi</MenuItem>
          {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
        </TextField>
        <Autocomplete multiple size="small" options={dict?.genres.map((g) => g.code) ?? []} value={f.genres}
          getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c} onChange={(_, genres) => choose({ genres })}
          renderInput={(p) => <TextField {...p} label="Kategori" />} />

        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <WorkStatusChip status={workStatus} />
          {workStatus !== 'archived' ? <QuickPublish summary={{ ...work, status: workStatus }} disabled={saving > 0 || !!failed || !hasTitle(f)} /> : null}
        </Stack>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5}>
          <PageLink to={href('sozler')}>Sözler</PageLink>
          <PageLink to={href('kayitlar')}>Kayıt</PageLink>
          <PageLink to={href('onizleme')}>Önizleme</PageLink>
          <PageLink to={href()}>Bütün Bilgiler</PageLink>
        </Stack>
      </Stack>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
        <Typography role="status" variant="caption" color={failed || !hasTitle(f) ? 'error' : 'text.secondary'} sx={{ flex: 1 }}>{status}</Typography>
        {failed ? <Button size="small" onClick={() => void commit()}>Yeniden Dene</Button> : null}
        <Tooltip title="Şarkı adındayken Enter da sonrakine geçer"><span>
          <Button variant="contained" disabled={!hasNext || loading} onClick={() => onMove(1)}>Sonraki Şarkı</Button>
        </span></Tooltip>
      </Stack>
    </>
  );
}

const PageLink = ({ to, children }: { to: string; children: ReactNode }) =>
  <Button size="small" component={RouterLink} to={to}>{children}</Button>;

/** Kapağa tıklayınca yeni görsel yüklenir ya da daha önce yüklenen seçilir; hemen kaydedilir. */
function Cover({ work }: { work: WorkSummary }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [picking, setPicking] = useState(false);
  const save = async (coverAssetId: string, coverUrl?: string) => {
    try {
      await musicService.quickEdit([work.id], { coverAssetId });
      qc.setQueriesData<PageOf<WorkSummary>>({ queryKey: ['music', 'works'] }, (old) => (
        old?.items ? { ...old, items: old.items.map((w) => (w.id === work.id ? { ...w, coverId: coverAssetId, coverUrl } : w)) } : old));
      enqueueSnackbar(`"${work.title}" kapağı kaydedildi`, { variant: 'success' });
      [['music', 'works'], ['music', 'work', work.id], ['music', 'works-missing']].forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
    } catch (e) {
      enqueueSnackbar(`Kapak kaydedilemedi: ${musicError(e)}`, { variant: 'error' });
    }
  };
  const upload = useImageUpload((id, url) => void save(id, url));
  const label = work.coverUrl ? 'Kapağı Değiştir' : 'Kapak Ekle';
  return (
    <>
      <Tooltip title={label}>
        <ButtonBase aria-label={label} aria-haspopup="menu" disabled={upload.pct !== null} onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ borderRadius: 1, '&:hover, &.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' } }}>
          <Avatar variant="rounded" src={work.coverUrl} alt="" sx={{ width: 72, height: 72, bgcolor: 'action.hover', color: 'text.secondary' }}>
            {upload.pct !== null ? <CircularProgress size={24} /> : <AddPhotoIcon />}
          </Avatar>
        </ButtonBase>
      </Tooltip>
      {upload.input}
      <Menu open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => { setAnchor(null); upload.open(); }}>Bilgisayardan Yükle</MenuItem>
        <MenuItem onClick={() => { setAnchor(null); setPicking(true); }}>Yüklenenlerden Seç</MenuItem>
      </Menu>
      {picking ? <ImagePickerDialog onClose={() => setPicking(false)} onPick={(img) => { setPicking(false); void save(img.id, img.url); }} /> : null}
    </>
  );
}

/** Hangi şarkı olduğunu duyup düzeltmek için; ses yalnız istenince yüklenir. */
function Listen({ workId }: { workId: string }) {
  const [on, setOn] = useState(false);
  const recordings = useQuery({ queryKey: ['music', 'recordings', workId], queryFn: () => musicService.recordings(workId), enabled: on });
  const ready = (recordings.data ?? []).filter((r) => r.originalStatus === 'ready');
  const id = (ready.find((r) => r.kind === 'original' && r.status === 'published') ?? ready.find((r) => r.kind === 'original') ?? ready[0])?.id;
  const url = useQuery({
    queryKey: ['music', 'audio-url', id], queryFn: () => musicService.recordingAudioUrl(id!), enabled: on && !!id, staleTime: 600_000, refetchOnWindowFocus: false,
  });
  if (!on) return <Button size="small" variant="outlined" startIcon={<PlayArrowIcon />} onClick={() => setOn(true)} sx={{ alignSelf: 'flex-start' }}>Dinle</Button>;
  if (url.data) return <Box component="audio" src={url.data} controls autoPlay sx={{ width: '100%', height: 40, flexShrink: 0 }} />;
  if (recordings.isError || url.isError || (recordings.data && !id)) return <Alert severity="warning">Ses açılamadı.</Alert>;
  return <Typography variant="caption" color="text.secondary">Ses açılıyor…</Typography>;
}
