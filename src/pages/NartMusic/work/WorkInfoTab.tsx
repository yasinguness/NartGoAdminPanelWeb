import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Autocomplete, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, Link, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import UpIcon from '@mui/icons-material/KeyboardArrowUp';
import DownIcon from '@mui/icons-material/KeyboardArrowDown';
import {
  CERTAINTY_LABEL, CREDIT_ROLE_LABEL, musicError, musicService,
  type CreditRole, type Person, type Title, type Work, type WorkInput,
} from '../../../services/musicService';
import { useDictionaries, useMusicCaps } from '../musicUi';
import WorkVisualsCard from './WorkVisualsCard';

const titleOf = (titles: Title[], script: Title['script']) => titles.find((t) => t.script === script && t.canonical)?.text ?? '';
const alternates = (titles: Title[], script: Title['script']) =>
  titles.filter((t) => t.script === script && !t.canonical).map((t) => t.text).join('\n');

/** Bilgi: başlıklar, görseller, halk, lehçe, tür, bağlam, hikâye ve emek verenler. Yalnız başlık ve halk zorunlu. */
export default function WorkInfoTab({ work }: { work: Work }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit } = useMusicCaps();
  const { data: dict } = useDictionaries();

  const [f, setF] = useState(() => ({
    titleCyrl: work.titleCyrl ?? '', titleLatn: titleOf(work.titles, 'latn'), titlePron: titleOf(work.titles, 'pron_tr'),
    altCyrl: alternates(work.titles, 'cyrl'), altLatn: alternates(work.titles, 'latn'),
    ethnosCode: work.ethnosCode, dialectCode: work.dialectCode ?? '', subdialect: work.subdialect ?? '',
    genres: work.genres, region: work.region ?? '', era: work.era ?? '', context: work.context ?? '',
    isTraditional: work.isTraditional, infoCertainty: work.infoCertainty, storyTr: work.storyTr ?? '', storyEn: work.storyEn ?? '',
  }));
  const [saved, setSaved] = useState(f);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const dialects = dict?.dialects.filter((d) => d.ethnos_code === f.ethnosCode) ?? [];

  const save = useMutation({
    mutationFn: () => {
      const titles: Title[] = [];
      if (f.titleLatn.trim()) titles.push({ script: 'latn', text: f.titleLatn.trim(), canonical: true });
      if (f.titlePron.trim()) titles.push({ script: 'pron_tr', text: f.titlePron.trim(), canonical: true });
      f.altCyrl.split('\n').map((s) => s.trim()).filter(Boolean).forEach((text) => titles.push({ script: 'cyrl', text, canonical: false }));
      f.altLatn.split('\n').map((s) => s.trim()).filter(Boolean).forEach((text) => titles.push({ script: 'latn', text, canonical: false }));
      const input: WorkInput = {
        titleCyrl: f.titleCyrl.trim() || null, ethnosCode: f.ethnosCode, dialectCode: f.dialectCode || null, subdialect: f.subdialect || null,
        genres: f.genres, region: f.region || null, era: f.era || null, context: f.context || null, isTraditional: f.isTraditional,
        infoCertainty: f.infoCertainty, storyTr: f.storyTr || null, storyEn: f.storyEn || null, titles,
      };
      return musicService.updateWork(work.id, input);
    },
    onSuccess: (w) => {
      setSaved(f);
      qc.setQueryData(['music', 'work', work.id], w);
      qc.invalidateQueries({ queryKey: ['music', 'works'] });
      enqueueSnackbar('Şarkı bilgileri kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const ro = !canEdit;
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  const grid3 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } } as const;
  const grid2 = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } } as const;

  return (
    <Stack spacing={3}>
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="subtitle1" fontWeight={700}>Başlıklar</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Latin ya da Kiril başlıktan biri yeter. Uygulamada hangisinin önce görüneceği Erişim ve Ayarlar sayfasından seçilir.
        </Typography>
        <Box sx={grid3}>
          <TextField label="Latin harfle" helperText="Aramada ve bağlantı adresinde de kullanılır" value={f.titleLatn} onChange={(e) => set('titleLatn', e.target.value)} disabled={ro} />
          <TextField label="Kiril" value={f.titleCyrl} onChange={(e) => set('titleCyrl', e.target.value)} disabled={ro} />
          <TextField label="Türkçe okunuşu (isteğe bağlı)" value={f.titlePron} onChange={(e) => set('titlePron', e.target.value)} disabled={ro} />
        </Box>
        <Box sx={{ ...grid2, mt: 2 }}>
          <TextField label="Başka Kiril yazımları" helperText="Her satıra bir yazım; aramada bulunur" multiline minRows={2}
            value={f.altCyrl} onChange={(e) => set('altCyrl', e.target.value)} disabled={ro} />
          <TextField label="Başka Latin yazımları" helperText="Her satıra bir yazım; aramada bulunur" multiline minRows={2}
            value={f.altLatn} onChange={(e) => set('altLatn', e.target.value)} disabled={ro} />
        </Box>
      </Paper>

      <WorkVisualsCard work={work} />

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>Köken, Tür ve Bağlam</Typography>
        <Box sx={grid3}>
          <TextField select label="Halk" value={f.ethnosCode} disabled={ro}
            onChange={(e) => setF((p) => ({ ...p, ethnosCode: e.target.value, dialectCode: '' }))}>
            {dict?.ethnos.map((e) => <MenuItem key={e.code} value={e.code}>{e.name_tr}</MenuItem>)}
          </TextField>
          <TextField select label="Lehçe" value={f.dialectCode} onChange={(e) => set('dialectCode', e.target.value)} disabled={ro || !dialects.length}>
            <MenuItem value="">Belirtilmedi</MenuItem>
            {dialects.map((d) => <MenuItem key={d.code} value={d.code}>{d.name_tr}</MenuItem>)}
          </TextField>
          <TextField label="Ağız" helperText="Örnek: Bjeduğ, Şapsığ" value={f.subdialect} onChange={(e) => set('subdialect', e.target.value)} disabled={ro} />
          <Autocomplete multiple options={dict?.genres.map((g) => g.code) ?? []} value={f.genres} disabled={ro}
            getOptionLabel={(c) => dict?.genres.find((g) => g.code === c)?.name_tr ?? c}
            onChange={(_, v) => set('genres', v)} renderInput={(p) => <TextField {...p} label="Tür" />} />
          <TextField label="Bölge" value={f.region} onChange={(e) => set('region', e.target.value)} disabled={ro} />
          <TextField label="Dönem" value={f.era} onChange={(e) => set('era', e.target.value)} disabled={ro} />
          <TextField label="Söylendiği ortam" helperText="Örnek: düğün, cenaze, yas" value={f.context} onChange={(e) => set('context', e.target.value)} disabled={ro} />
          <TextField select label="Bilginin kesinliği" value={f.infoCertainty} disabled={ro}
            onChange={(e) => set('infoCertainty', e.target.value as Work['infoCertainty'])}>
            {Object.entries(CERTAINTY_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <FormControlLabel control={<Checkbox checked={f.isTraditional} onChange={(e) => set('isTraditional', e.target.checked)} disabled={ro} />}
            label="Geleneksel (anonim halk şarkısı)" />
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>Şarkının Hikâyesi</Typography>
        <Box sx={grid2}>
          <TextField label="Türkçe" multiline minRows={4} value={f.storyTr} onChange={(e) => set('storyTr', e.target.value)} disabled={ro} />
          <TextField label="İngilizce" multiline minRows={4} value={f.storyEn} onChange={(e) => set('storyEn', e.target.value)} disabled={ro} />
        </Box>
      </Paper>

      {canEdit ? (
        <Stack direction="row" spacing={2} alignItems="center"
          sx={dirty ? { position: 'sticky', bottom: 0, zIndex: 2, bgcolor: 'background.default', py: 1.5, px: 1, borderTop: 1, borderColor: 'divider' } : undefined}>
          <Button variant="contained" disabled={!dirty || (!f.titleCyrl.trim() && !f.titleLatn.trim()) || save.isPending} onClick={() => save.mutate()}>Bilgileri Kaydet</Button>
          {dirty ? (
            <>
              <Chip size="small" color="warning" variant="outlined" label="Kaydedilmemiş bilgi değişikliği" />
              <Button onClick={() => setF(saved)}>Geri Al</Button>
            </>
          ) : null}
        </Stack>
      ) : null}

      <CreditsEditor subject="work" subjectId={work.id} credits={work.credits} />
    </Stack>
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
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<CreditRole>('icraci');
  const { data: people } = useQuery({ queryKey: ['music', 'persons', search], queryFn: () => musicService.persons(search || undefined) });
  const options = useMemo(() => people?.items ?? [], [people]);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initialRows);

  const save = useMutation({
    mutationFn: () => {
      const body = rows.map(({ personId, role: r }) => ({ personId, role: r }));
      return subject === 'work'
        ? musicService.setWorkCredits(subjectId, body)
        : musicService.updateRecordingCredits(subjectId, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['music'] });
      enqueueSnackbar('Emek verenler kaydedildi', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const add = async (p: Person | string | null) => {
    if (!p) return;
    if (typeof p === 'string' && !p.trim()) return;
    try {
      const person = typeof p === 'string' ? await musicService.createPerson({ displayName: p.trim() }) : p;
      setRows((r) => [...r, { personId: person.id, displayName: person.displayName, role }]);
      setSearch('');
    } catch (e) {
      enqueueSnackbar(musicError(e), { variant: 'error' });
    }
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    setRows((all) => {
      const next = [...all];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  return (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }} flexWrap="wrap" gap={1}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>Emek Verenler (İsteğe Bağlı)</Typography>
          <Typography variant="caption" color="text.secondary">
            Biyografi veya Kiril/Latin ad eklemek için{' '}
            <Link component={RouterLink} to="/music/persons">Sanatçılar</Link> sayfasını kullanabilirsiniz.
          </Typography>
        </Box>
        {dirty ? <Chip size="small" color="warning" variant="outlined" label="Kaydedilmemiş değişiklik" /> : null}
      </Stack>

      <Stack spacing={1} sx={{ mb: 2 }}>
        {rows.length === 0 ? <Typography variant="body2" color="text.secondary">Henüz kimse eklenmedi.</Typography> : null}
        {rows.map((r, i) => (
          <Stack key={`${r.personId}-${r.role}-${i}`} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}
            sx={{ p: 1, borderRadius: 1, bgcolor: 'action.hover' }}>
            <Typography sx={{ minWidth: 200, fontWeight: 500, flex: 1 }}>{r.displayName}</Typography>
            <TextField select size="small" value={r.role} disabled={!canEdit} sx={{ minWidth: 200, bgcolor: 'background.paper' }}
              onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, role: e.target.value as CreditRole } : x)))}>
              {Object.entries(CREDIT_ROLE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
            </TextField>
            {canEdit ? (
              <Stack direction="row" spacing={0.25}>
                <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Yukarı"><UpIcon fontSize="small" /></IconButton>
                <IconButton size="small" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Aşağı"><DownIcon fontSize="small" /></IconButton>
                <IconButton size="small" color="error" onClick={() => setRows((all) => all.filter((_, j) => j !== i))} aria-label="Kaldır">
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
            {Object.entries(CREDIT_ROLE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <Stack direction="row" spacing={1}>
            <Button variant={dirty ? 'contained' : 'outlined'} disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
              Emek Verenleri Kaydet
            </Button>
            {dirty ? <Button onClick={() => setRows(initialRows)}>Geri Al</Button> : null}
          </Stack>
        </Stack>
      ) : null}
    </Paper>
  );
}
