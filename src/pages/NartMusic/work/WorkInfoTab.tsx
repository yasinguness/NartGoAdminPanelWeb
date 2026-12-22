import { useTitleCompletion } from '../useTitleCompletion';
import { QuickPublish } from './PublishTab';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Autocomplete, Avatar, Box, Button, Checkbox, CircularProgress, FormControlLabel, IconButton, Link, MenuItem, Paper, Stack, TextField, Typography, alpha,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import UpIcon from '@mui/icons-material/KeyboardArrowUp';
import DownIcon from '@mui/icons-material/KeyboardArrowDown';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import TitleOutlinedIcon from '@mui/icons-material/TitleOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import {
  CERTAINTY_LABEL, CREDIT_ROLE_LABEL, musicError, musicService,
  type CreditRole, type Person, type SongArtist, type Title, type Work, type WorkInput,
} from '../../../services/musicService';
import { useDictionaries, useMusicCaps } from '../musicUi';
import ArtistField from '../ArtistField';
import WorkVisualsCard from './WorkVisualsCard';

const titleOf = (titles: Title[], script: Title['script']) => titles.find((t) => t.script === script && t.canonical)?.text ?? '';
const alternates = (titles: Title[], script: Title['script']) =>
  titles.filter((t) => t.script === script && !t.canonical).map((t) => t.text).join('\n');

const formOf = (work: Work) => ({
  titleCyrl: work.titleCyrl ?? '', titleLatn: titleOf(work.titles, 'latn'), titlePron: titleOf(work.titles, 'pron_tr'),
  altCyrl: alternates(work.titles, 'cyrl'), altLatn: alternates(work.titles, 'latn'),
  ethnosCode: work.ethnosCode ?? '', dialectCode: work.dialectCode ?? '', subdialect: work.subdialect ?? '',
  genres: work.genres, region: work.region ?? '', era: work.era ?? '', context: work.context ?? '',
  isTraditional: work.isTraditional, infoCertainty: work.infoCertainty, storyTr: work.storyTr ?? '', storyEn: work.storyEn ?? '',
});
type Form = ReturnType<typeof formOf>;

const inputOf = (f: Form, work: Work): WorkInput => {
  const titles: Title[] = [];
  const lines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);
  if (f.titleLatn.trim()) titles.push({ script: 'latn', text: f.titleLatn.trim(), canonical: true });
  if (f.titlePron.trim()) titles.push({ script: 'pron_tr', text: f.titlePron.trim(), canonical: true });
  lines(f.altCyrl).forEach((text) => titles.push({ script: 'cyrl', text, canonical: false }));
  lines(f.altLatn).forEach((text) => titles.push({ script: 'latn', text, canonical: false }));
  return {
    titleCyrl: f.titleCyrl.trim() || null, ethnosCode: f.ethnosCode || null, dialectCode: f.dialectCode || null, subdialect: f.subdialect || null,
    heritageVillageId: work.heritageVillageId ?? null, genres: f.genres, region: f.region || null, era: f.era || null,
    context: f.context || null, isTraditional: f.isTraditional, infoCertainty: f.infoCertainty,
    storyTr: f.storyTr || null, storyEn: f.storyEn || null, titles,
  };
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const hasTitle = (f: Form) => !!(f.titleCyrl.trim() || f.titleLatn.trim());

/**
 * Bilgi: başlıklar, görseller, halk, lehçe, tür, bağlam, hikâye ve emek verenler. Yalnız başlık zorunlu.
 *
 * Kendiliğinden kaydeder: yazı alanı bırakılınca, seçim yapılınca ve sekmeden çıkılınca. Yazarken kaydetmez, çünkü
 * yayındaki şarkının yarım yazılmış başlığı uygulamada görünürdü.
 */
export default function WorkInfoTab({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();

  const [f, setF] = useState<Form>(() => formOf(work));
  const [opened] = useState(f);
  const [saved, setSaved] = useState(f);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // Kaydetme sekmeden çıkarken de çalışır; o an ekrandaki değerleri ref'lerden okur.
  const ref = useRef({ f, saved, saving: false, again: false, now: false, canEdit, work });
  ref.current.f = f;
  ref.current.canEdit = canEdit;
  ref.current.work = work;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  /** Seçim alanları: değişir değişmez kaydedilir. */
  const choose = (patch: Partial<Form>) => { ref.current.now = true; setF((p) => ({ ...p, ...patch })); };
  const dialects = dict?.dialects.filter((d) => d.ethnos_code === f.ethnosCode) ?? [];

  const commit = async () => {
    const r = ref.current;
    const next = r.f;
    if (!r.canEdit || same(next, r.saved) || !hasTitle(next)) return;
    if (r.saving) { r.again = true; return; }
    r.saving = true;
    setSaving(true);
    setFailed(null);
    try {
      const w = await musicService.updateWork(r.work.id, inputOf(next, r.work));
      r.saved = next;
      setSaved(next);
      r.saving = false;
      qc.setQueryData(['music', 'work', w.id], w);
      void qc.invalidateQueries({ queryKey: ['music', 'works'] });
      void qc.invalidateQueries({ queryKey: ['music', 'genres'] });
    } catch (e) {
      r.again = false;
      setFailed(musicError(e));
      enqueueSnackbar(`Şarkı bilgileri kaydedilemedi: ${musicError(e)}`, { variant: 'error' });
    } finally {
      r.saving = false;
      setSaving(false);
      if (r.again) { r.again = false; void commit(); }
    }
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  useEffect(() => {
    if (!ref.current.now) return;
    ref.current.now = false;
    void commitRef.current();
  }, [f]);

  // Sunucudaki hâl değişince (kayıt sonrası ya da başka sekmeden) yalnız sizin değiştirmediğiniz alanlar tazelenir.
  useEffect(() => {
    const r = ref.current;
    if (r.saving) return;
    const fresh = formOf(work);
    const was = r.saved;
    r.saved = fresh;
    setSaved(fresh);
    setF((p) => {
      const next = { ...p };
      (Object.keys(fresh) as (keyof Form)[]).forEach((k) => {
        if (same(p[k], was[k])) Object.assign(next, { [k]: fresh[k] });
      });
      return same(next, p) ? p : next;
    });
  }, [work]);

  // Sekmeden ya da sayfadan çıkınca bekleyen değişiklik kaydedilir.
  useEffect(() => () => {
    const r = ref.current;
    if (!r.canEdit || same(r.f, r.saved)) return;
    if (!hasTitle(r.f)) {
      enqueueSnackbar('Başlık boş kaldığı için son değişiklikler kaydedilmedi', { variant: 'warning' });
      return;
    }
    void commitRef.current();
  }, [enqueueSnackbar]);

  const dirty = !same(f, saved);
  useEffect(() => {
    if (!dirty && !saving) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const ro = !canEdit;
  // Eski eserler otomatik kaydedildiği için yalnız editörün uyguladığı öneri yazılır.
  const completion = useTitleCompletion(canEdit ? [f] : [], f.ethnosCode, f.dialectCode);
  const suggestion = completion.complete(f);
  const grid3 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } } as const;
  const grid2 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } } as const;

  return (
    <Stack spacing={3} onBlur={() => void commit()}>
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <CardHeading
          icon={<TitleOutlinedIcon fontSize="small" />}
          title="Başlıklar ve Sanatçı"
          subtitle="Latin ya da Kiril başlıktan biri yeter. Uygulamada hangisinin önce görüneceği Erişim ve Ayarlar sayfasından seçilir."
        />
        <Box sx={grid3}>
          <TextField label="Latin harfle" helperText="Aramada ve bağlantı adresinde de kullanılır" value={f.titleLatn} onChange={(e) => set('titleLatn', e.target.value)} disabled={ro} />
          <TextField label="Kiril" value={f.titleCyrl} onChange={(e) => set('titleCyrl', e.target.value)} disabled={ro} />
          <TextField label="Türkçe okunuşu (isteğe bağlı)" value={f.titlePron} onChange={(e) => set('titlePron', e.target.value)} disabled={ro} />
        </Box>
        {canEdit && completion.message && (
          <Stack direction="row" alignItems="center" flexWrap="wrap" sx={{ mt: 1 }}>
            <Typography variant="caption" color="text.secondary">{completion.message}</Typography>
            {completion.failed && <Button size="small" onClick={completion.retry}>Yeniden dene</Button>}
            {suggestion !== f && <Button size="small" onClick={() => choose({ titleLatn: suggestion.titleLatn, titleCyrl: suggestion.titleCyrl })}>
              {f.titleLatn.trim() ? suggestion.titleCyrl : suggestion.titleLatn} yazımını ekle
            </Button>}
          </Stack>
        )}
        <Box sx={{ mt: 2 }}><WorkArtists work={work} disabled={ro} /></Box>
        <Box sx={{ ...grid2, mt: 2 }}>
          <TextField label="Başka Kiril yazımları" helperText="Her satıra bir yazım; aramada bulunur" multiline minRows={2}
            value={f.altCyrl} onChange={(e) => set('altCyrl', e.target.value)} disabled={ro} />
          <TextField label="Başka Latin yazımları" helperText="Her satıra bir yazım; aramada bulunur" multiline minRows={2}
            value={f.altLatn} onChange={(e) => set('altLatn', e.target.value)} disabled={ro} />
        </Box>
      </Paper>

      <WorkVisualsCard work={work} />

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <CardHeading
          icon={<PublicOutlinedIcon fontSize="small" />}
          title="Köken, Tür ve Bağlam"
          subtitle="Şarkının ait olduğu halk, lehçe, kategori ve kültürel bağlam."
        />
        <Box sx={grid3}>
          <TextField select label="Halk" value={f.ethnosCode} disabled={ro}
            onChange={(e) => choose({ ethnosCode: e.target.value, dialectCode: '' })}>
            <MenuItem value="">Belirtilmedi</MenuItem>
            {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
          </TextField>
          <TextField select label="Lehçe" value={f.dialectCode} onChange={(e) => choose({ dialectCode: e.target.value })} disabled={ro || !dialects.length}>
            <MenuItem value="">Belirtilmedi</MenuItem>
            {dialects.map((d) => <MenuItem key={d.code} value={d.code}>{d.name_tr}</MenuItem>)}
          </TextField>
          <TextField label="Ağız" helperText="Örnek: Bjeduğ, Şapsığ" value={f.subdialect} onChange={(e) => set('subdialect', e.target.value)} disabled={ro} />
          <Autocomplete multiple options={dict?.genres.map((g) => g.code) ?? []} value={f.genres} disabled={ro}
            getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
            onChange={(_, v) => choose({ genres: v })}
            renderInput={(p) => <TextField {...p} label="Kategori (tür)" helperText="Örnek: Mahalli Qafeler, Şeşenler" />} />
          <TextField label="Bölge" value={f.region} onChange={(e) => set('region', e.target.value)} disabled={ro} />
          <TextField label="Dönem" value={f.era} onChange={(e) => set('era', e.target.value)} disabled={ro} />
          <TextField label="Söylendiği ortam" helperText="Örnek: düğün, cenaze, yas" value={f.context} onChange={(e) => set('context', e.target.value)} disabled={ro} />
          <TextField select label="Bilginin kesinliği" value={f.infoCertainty} disabled={ro}
            onChange={(e) => choose({ infoCertainty: e.target.value as Work['infoCertainty'] })}>
            {Object.entries(CERTAINTY_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <FormControlLabel control={<Checkbox checked={f.isTraditional} onChange={(e) => choose({ isTraditional: e.target.checked })} disabled={ro} />}
            label="Geleneksel (anonim halk şarkısı)" />
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <CardHeading
          icon={<MenuBookOutlinedIcon fontSize="small" />}
          title="Şarkının Hikâyesi"
          subtitle="Şarkının doğuşu, anlamı veya derlenme öyküsü (isteğe bağlı)."
        />
        <Box sx={grid2}>
          <TextField label="Türkçe" multiline minRows={4} value={f.storyTr} onChange={(e) => set('storyTr', e.target.value)} disabled={ro} />
          <TextField label="İngilizce" multiline minRows={4} value={f.storyEn} onChange={(e) => set('storyEn', e.target.value)} disabled={ro} />
        </Box>
      </Paper>

      <CreditsEditor subject="work" subjectId={work.id} credits={work.credits} />

      {canEdit ? (
        <SaveBar work={work} dirty={dirty} saving={saving} failed={failed} titleMissing={!hasTitle(f)} changed={!same(f, opened)}
          onSave={() => void commit()} onUndo={() => choose(opened)} />
      ) : <QuickPublish work={work} />}
    </Stack>
  );
}

/** Uygulamada başlığın altında görünen sanatçı; hızlı düzenlemeyle aynı yere yazılır. */
function WorkArtists({ work, disabled }: { work: Work; disabled: boolean }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [value, setValue] = useState<SongArtist[]>(work.artists ?? []);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { setValue(work.artists ?? []); }, [work.artists]);
  const change = (next: SongArtist[]) => {
    setValue(next);
    queue.current = queue.current
      .then(() => musicService.quickEdit([work.id], { artistIds: next.map((a) => a.id) }))
      .catch((e) => { enqueueSnackbar(`Sanatçı kaydedilemedi: ${musicError(e)}`, { variant: 'error' }); setValue(work.artists ?? []); })
      .then(() => qc.invalidateQueries({ queryKey: ['music'] }));
  };
  return <ArtistField value={value} onChange={change} disabled={disabled} helperText="Uygulamada şarkının adının altında görünür" />;
}

/** Bölüm kart başlığı: simge kutusu + başlık + açıklama. */
function CardHeading({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 2 }}>
      <Box sx={(t) => ({
        width: 34, height: 34, borderRadius: 1.5, bgcolor: alpha(t.palette.primary.main, 0.1),
        color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0,
      })}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" fontWeight={700}>{title}</Typography>
        {subtitle ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{subtitle}</Typography> : null}
      </Box>
    </Stack>
  );
}

/** Altta sabit durum satırı: kaydedildi mi, kaydediliyor mu, neden kaydedilmedi. */
function SaveBar({ work, dirty, saving, failed, titleMissing, changed, onSave, onUndo }: {
  work: Work; dirty: boolean; saving: boolean; failed: string | null; titleMissing: boolean; changed: boolean; onSave: () => void; onUndo: () => void;
}) {
  const attention = dirty && !saving;
  const text = saving ? 'Kaydediliyor'
    : dirty && titleMissing ? 'Kaydedilmedi: Latin ya da Kiril başlıktan biri gerekli'
      : dirty && failed ? `Kaydedilmedi: ${failed}`
        : dirty ? 'Kaydedilmemiş değişiklik var'
          : changed ? 'Değişiklikler kaydedildi' : 'Değişiklikler kendiliğinden kaydedilir';
  return (
    <Paper elevation={3} role="status" sx={(t) => ({
      position: 'sticky', bottom: 12, zIndex: 3, px: 2, py: 1.25, borderRadius: 2, border: 1,
      borderColor: attention ? 'warning.main' : 'divider',
      backgroundImage: attention ? `linear-gradient(${alpha(t.palette.warning.main, 0.12)}, ${alpha(t.palette.warning.main, 0.12)})` : 'none',
    })}>
      <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minHeight: 40 }}>
        {saving ? <CircularProgress size={18} />
          : attention ? <WarningAmberIcon fontSize="small" color="warning" /> : <CheckCircleIcon fontSize="small" color="success" />}
        <Typography variant="body2" fontWeight={600} sx={{ flex: 1, minWidth: 0 }}>{text}</Typography>
        {changed && !saving ? <Button onClick={onUndo}>Açtığım Hâline Döndür</Button> : null}
        <QuickPublish work={work} disabled={dirty || saving || !!failed} />
        {attention ? <Button variant="contained" size="large" disabled={titleMissing} onClick={onSave}>Kaydet</Button> : null}
      </Stack>
    </Paper>
  );
}

/** Emek verenler: kişi seçilir ya da yeni kişi eklenir, emek türü seçilir. Sıra listedeki sıradır. */
export function CreditsEditor({ subject, subjectId, credits }: {
  subject: 'work' | 'recording'; subjectId: string; credits: Work['credits'];
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const initialRows = useMemo(() => credits.map((c) => ({ personId: c.personId, displayName: c.displayName, role: c.role })), [credits]);
  const [rows, setRows] = useState(initialRows);
  const [saving, setSaving] = useState(false);
  const sending = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<CreditRole>(subject === 'work' ? 'ozan' : 'icraci');
  const { data: people } = useQuery({ queryKey: ['music', 'persons', search], queryFn: () => musicService.persons(search || undefined) });
  const options = useMemo(() => people?.items ?? [], [people]);
  // Şarkının seslendireni yukarıdaki Sanatçı alanından girilir; uygulama onu ses kaydından okur.
  const roles = (current?: CreditRole) => Object.entries(CREDIT_ROLE_LABEL)
    .filter(([k]) => subject === 'recording' || k !== 'icraci' || current === 'icraci');

  // Sunucudan yeni liste gelince (kayıt sonrası ya da başka sekmeden) ekrandaki liste tazelenir.
  useEffect(() => { if (sending.current === 0) setRows(initialRows); }, [initialRows]);

  /** Her ekleme, çıkarma, sıra ve tür değişikliği hemen kaydedilir; istekler sırayla gider. */
  const apply = (next: typeof rows) => {
    setRows(next);
    setSaving(true);
    sending.current += 1;
    queue.current = queue.current.then(async () => {
      const body = next.map(({ personId, role: r }) => ({ personId, role: r }));
      try {
        await (subject === 'work' ? musicService.setWorkCredits(subjectId, body) : musicService.updateRecordingCredits(subjectId, body));
      } catch (e) {
        enqueueSnackbar(`Emek verenler kaydedilemedi: ${musicError(e)}`, { variant: 'error' });
        if (sending.current === 1) setRows(initialRef.current);
      } finally {
        sending.current -= 1;
        if (sending.current === 0) {
          setSaving(false);
          void qc.invalidateQueries({ queryKey: ['music'] });
        }
      }
    });
  };
  const initialRef = useRef(initialRows);
  initialRef.current = initialRows;

  const add = async (p: Person | string | null) => {
    if (!p) return;
    if (typeof p === 'string' && !p.trim()) return;
    try {
      const person = typeof p === 'string' ? await musicService.createPerson({ displayName: p.trim() }) : p;
      if (rows.some((r) => r.personId === person.id && r.role === role)) {
        enqueueSnackbar(`${person.displayName} bu emek türüyle zaten listede`, { variant: 'info' });
        return;
      }
      apply([...rows, { personId: person.id, displayName: person.displayName, role }]);
      setSearch('');
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    }
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    apply(next);
  };

  return (
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }} flexWrap="wrap" gap={1}>
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Box sx={(t) => ({
            width: 34, height: 34, borderRadius: 1.5, bgcolor: alpha(t.palette.primary.main, 0.1),
            color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0,
          })}>
            <GroupsOutlinedIcon fontSize="small" />
          </Box>
          <Box>
            <Typography variant="subtitle1" fontWeight={700}>Emek Verenler (İsteğe Bağlı)</Typography>
            <Typography variant="caption" color="text.secondary">
              Ekleme ve çıkarma hemen kaydedilir. Fotoğraf ve biyografi{' '}
              <Link component={RouterLink} to="/music/persons" target="_blank">Sanatçılar</Link> sayfasından eklenir.
            </Typography>
          </Box>
        </Stack>
        {saving ? <Typography variant="caption" color="text.secondary">Kaydediliyor…</Typography> : null}
      </Stack>

      <Stack spacing={1} sx={{ mb: 2 }}>
        {rows.length === 0 ? <Typography variant="body2" color="text.secondary">Henüz kimse eklenmedi.</Typography> : null}
        {rows.map((r, i) => (
          <Stack key={`${r.personId}-${r.role}-${i}`} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}
            sx={{ p: 1.25, borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 200, flex: 1 }}>
              <Avatar sx={(t) => ({ width: 32, height: 32, fontSize: 13, fontWeight: 700, bgcolor: alpha(t.palette.primary.main, 0.14), color: 'primary.main' })}>
                {r.displayName.slice(0, 1).toLocaleUpperCase('tr')}
              </Avatar>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.displayName}</Typography>
            </Stack>
            <TextField select size="small" value={r.role} disabled={!canEdit} sx={{ minWidth: 200, bgcolor: 'background.paper' }}
              onChange={(e) => apply(rows.map((x, j) => (j === i ? { ...x, role: e.target.value as CreditRole } : x)))}>
              {roles(r.role).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
            </TextField>
            {canEdit ? (
              <Stack direction="row" spacing={0.25}>
                <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Yukarı"><UpIcon fontSize="small" /></IconButton>
                <IconButton size="small" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Aşağı"><DownIcon fontSize="small" /></IconButton>
                <IconButton size="small" color="error" onClick={() => apply(rows.filter((_, j) => j !== i))} aria-label="Kaldır">
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            ) : null}
          </Stack>
        ))}
      </Stack>

      {canEdit ? (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <Autocomplete<Person, false, false, true> freeSolo sx={{ minWidth: 280, flex: 1 }} options={options}
            getOptionLabel={(p) => (typeof p === 'string' ? p : p.displayName)}
            inputValue={search} onInputChange={(_, v) => setSearch(v)} onChange={(_, v) => add(v)}
            renderInput={(p) => <TextField {...p} size="small" label="Kişi ekle" helperText="Listede yoksa adı yazıp Enter'a basın" />} />
          <TextField select size="small" label="Emek türü" value={role} onChange={(e) => setRole(e.target.value as CreditRole)} sx={{ minWidth: 200 }}>
            {roles().map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
        </Stack>
      ) : null}
    </Paper>
  );
}
