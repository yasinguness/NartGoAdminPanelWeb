import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, MenuItem,
  Paper, Stack, Switch, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import LoadError from '../../components/Feedback/LoadError';
import { errorText } from '../../services/heritageReviewService';
import { phraseService, type AdminPhrase, type PhraseDialect, type PhraseTopic, type PhraseTranslation } from '../../services/phraseService';

const TOPICS: { value: PhraseTopic; label: string }[] = [
  { value: 'FAMILY', label: 'Aile' }, { value: 'HOLIDAY', label: 'Bayram' }, { value: 'WEDDING', label: 'Düğün' }, { value: 'CONDOLENCE', label: 'Taziye' },
];
const DIALECTS: { value: PhraseDialect; label: string }[] = [{ value: 'KABARDIAN', label: 'Kabardeyce' }, { value: 'ADYGHE', label: 'Adigece' }];
const dialectLabel = (d: PhraseDialect) => DIALECTS.find((x) => x.value === d)!.label;

type State = 'missing' | 'machine' | 'waiting' | 'approved';
const STATES: Record<State, { label: string; color: 'default' | 'info' | 'warning' | 'success' }> = {
  waiting: { label: 'Onay Bekliyor', color: 'warning' },
  machine: { label: 'Makine Taslağı', color: 'info' },
  missing: { label: 'Çevirisi Yok', color: 'default' },
  approved: { label: 'Onaylı', color: 'success' },
};
const inDialect = (p: AdminPhrase, d: PhraseDialect) => p.translations.find((t) => t.dialect === d);
const stateOf = (t?: PhraseTranslation): State => (!t ? 'missing' : t.status === 'APPROVED' ? 'approved' : t.machine ? 'machine' : 'waiting');
/** Sunucu bir seferde en çok 25 taslak hazırlar. */
const DRAFT_SIZE = 25;

type TabKey = 'cumleler' | 'gunler' | 'tarmash';

/**
 * Çerkesçe Söyle'nin hazır cümleleri. Cümleyi yazan onaylayamaz (sunucu da engeller); onaysız cümle uygulamaya gitmez.
 * Görünürlük: Özellik Açma / Kapama › Topluluk › phrases.enabled ve phrases.translate.enabled.
 */
export default function Phrases() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('sekme');
  const tab: TabKey = raw === 'gunler' || raw === 'tarmash' ? raw : 'cumleler';
  return (
    <PageContainer>
      <PageHeader title="Çerkesçe Cümleler" mb={2}
        subtitle="Uygulamadaki hazır cümleler ve Günün Cümlesi. Her cümleyi dili bilen biri yazar, ikinci bir kişi onaylar. Onaylanmayan cümle uygulamada görünmez." />
      <Tabs value={tab} onChange={(_, v: TabKey) => setParams(v === 'cumleler' ? {} : { sekme: v })} sx={{ mb: 2 }} variant="scrollable" allowScrollButtonsMobile>
        <Tab value="cumleler" label="Cümleler" />
        <Tab value="gunler" label="Günün Cümlesi" />
        <Tab value="tarmash" label="Çeviri Servisi" />
      </Tabs>
      {tab === 'cumleler' ? <Sentences /> : tab === 'gunler' ? <Days /> : <Service />}
    </PageContainer>
  );
}

const usePhrases = () => useQuery({ queryKey: ['phrases', 'all'], queryFn: phraseService.all });

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['phrases'] });
    void qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
  };
}

function Sentences() {
  const { enqueueSnackbar } = useSnackbar();
  const refresh = useRefresh();
  const { data, isLoading, error, refetch } = usePhrases();
  const [dialect, setDialect] = useState<PhraseDialect>('KABARDIAN');
  const [filter, setFilter] = useState<State | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AdminPhrase | null>(null);

  const fail = (e: unknown) => { enqueueSnackbar(errorText(e), { variant: 'error' }); refresh(); };
  const approve = useMutation({
    mutationFn: (p: AdminPhrase) => phraseService.approve(p.id, dialect, inDialect(p, dialect)!.version),
    onSuccess: () => { refresh(); enqueueSnackbar('Cümle onaylandı', { variant: 'success' }); }, onError: fail,
  });
  const withdraw = useMutation({
    mutationFn: (p: AdminPhrase) => phraseService.withdraw(p.id, dialect),
    onSuccess: () => { refresh(); enqueueSnackbar('Onay geri alındı, cümle uygulamadan kalktı', { variant: 'success' }); }, onError: fail,
  });
  const missing = useMemo(() => (data ?? []).filter((p) => p.active && !inDialect(p, dialect)).map((p) => p.id), [data, dialect]);
  const drafts = useMutation({
    mutationFn: async () => {
      let saved = 0;
      for (let i = 0; i < missing.length; i += DRAFT_SIZE) saved += (await phraseService.drafts(missing.slice(i, i + DRAFT_SIZE), dialect)).saved;
      return saved;
    },
    onSuccess: (n) => { refresh(); enqueueSnackbar(`${n} cümle için taslak hazırlandı`, { variant: 'success' }); }, onError: fail,
  });

  const counts = useMemo(() => {
    const out: Record<State, number> = { missing: 0, machine: 0, waiting: 0, approved: 0 };
    (data ?? []).forEach((p) => { out[stateOf(inDialect(p, dialect))] += 1; });
    return out;
  }, [data, dialect]);
  const rows = (data ?? []).filter((p) => filter === 'all' || stateOf(inDialect(p, dialect)) === filter);
  const busy = approve.isPending || withdraw.isPending;

  if (isLoading) return <LinearProgress />;
  if (error || !data) return <LoadError message="Cümleler alınamadı." onRetry={() => void refetch()} />;
  return (
    <>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }} alignItems={{ md: 'center' }}>
        <ToggleButtonGroup size="small" exclusive value={dialect} onChange={(_, v) => { if (v) setDialect(v); }}>
          {DIALECTS.map((d) => <ToggleButton key={d.value} value={d.value}>{d.label}</ToggleButton>)}
        </ToggleButtonGroup>
        <TextField select size="small" label="Durum" value={filter} onChange={(e) => setFilter(e.target.value as State | 'all')} sx={{ minWidth: 200 }}>
          <MenuItem value="all">Hepsi ({data.length})</MenuItem>
          {(Object.keys(STATES) as State[]).map((s) => <MenuItem key={s} value={s}>{STATES[s].label} ({counts[s]})</MenuItem>)}
        </TextField>
        <Box sx={{ flex: 1 }} />
        {missing.length ? (
          <Button data-edit variant="outlined" disabled={drafts.isPending} onClick={() => drafts.mutate()}>
            {drafts.isPending ? 'Hazırlanıyor' : `Eksik ${missing.length} Cümleye Taslak Hazırla`}
          </Button>
        ) : null}
        <Button data-edit variant="contained" onClick={() => setAdding(true)}>Cümle Ekle</Button>
      </Stack>
      {drafts.isPending ? <LinearProgress sx={{ mb: 2 }} /> : null}

      {!rows.length ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 2 }}>
          <Typography color="text.secondary">{data.length ? 'Bu durumda cümle yok.' : 'Henüz cümle yok. Önce Türkçelerini ekleyin.'}</Typography>
        </Paper>
      ) : null}
      {TOPICS.map((topic) => {
        const list = rows.filter((p) => p.topic === topic.value);
        if (!list.length) return null;
        return (
          <Box key={topic.value} sx={{ mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>{topic.label}</Typography>
            <Stack spacing={1}>
              {list.map((p) => (
                <Row key={p.id} phrase={p} t={inDialect(p, dialect)} dialect={dialect} busy={busy}
                  onEdit={() => setEditing(p)} onApprove={() => approve.mutate(p)} onWithdraw={() => withdraw.mutate(p)} />
              ))}
            </Stack>
          </Box>
        );
      })}

      {adding ? <AddDialog onClose={() => setAdding(false)} /> : null}
      {editing ? <EditDialog phrase={editing} dialect={dialect} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function Row({ phrase: p, t, dialect, busy, onEdit, onApprove, onWithdraw }: {
  phrase: AdminPhrase; t?: PhraseTranslation; dialect: PhraseDialect; busy: boolean; onEdit: () => void; onApprove: () => void; onWithdraw: () => void;
}) {
  const state = stateOf(t);
  const blocked = t?.mine ? 'Bu cümleyi siz yazdınız; ikinci bir kişi onaylamalı.' : !t?.reading ? 'Önce okunuşunu yazın.' : '';
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, opacity: p.active ? 1 : 0.6 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={600}>{p.turkish}</Typography>
            <Chip size="small" label={STATES[state].label} color={STATES[state].color} variant="outlined" />
            {!p.active ? <Chip size="small" label="Kapalı" /> : null}
          </Stack>
          {t ? (
            <>
              <Typography sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>{t.text}</Typography>
              <Typography variant="body2" color="text.secondary">
                {t.reading ? `Okunuşu: ${t.reading}` : 'Okunuşu yazılmadı'}
                {t.writtenBy ? ` · Yazan: ${t.writtenBy}` : ''}{t.approvedBy ? ` · Onaylayan: ${t.approvedBy}` : ''}
              </Typography>
              <Listen text={t.text} dialect={dialect} />
            </>
          ) : null}
        </Box>
        <Stack direction="row" spacing={1}>
          {state === 'waiting' ? (
            <Tooltip title={blocked}>
              <span><Button data-edit variant="contained" disabled={busy || !!blocked} onClick={onApprove}>Onayla</Button></span>
            </Tooltip>
          ) : null}
          {state === 'approved' ? <Button data-edit color="inherit" disabled={busy} onClick={onWithdraw}>Onayı Geri Al</Button> : null}
          <Button data-edit variant="outlined" onClick={onEdit}>{state === 'missing' ? 'Yaz' : 'Düzenle'}</Button>
        </Stack>
      </Stack>
    </Paper>
  );
}

/** Tarmash'ın makine sesi; yalnız denemek için, kaydedilmez. */
function Listen({ text, dialect }: { text: string; dialect: PhraseDialect }) {
  const { enqueueSnackbar } = useSnackbar();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { setUrl(null); }, [text, dialect]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const load = useMutation({
    mutationFn: () => phraseService.speech(text, dialect, 'female'),
    onSuccess: (blob) => setUrl(URL.createObjectURL(blob)),
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  if (url) return <Box component="audio" controls autoPlay src={url} sx={{ mt: 1, width: '100%', maxWidth: 360, display: 'block' }} />;
  return <Button size="small" sx={{ mt: 0.5, px: 0 }} disabled={load.isPending} onClick={() => load.mutate()}>{load.isPending ? 'Ses hazırlanıyor' : 'Makine Sesini Dinle'}</Button>;
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const refresh = useRefresh();
  const [topic, setTopic] = useState<PhraseTopic>('FAMILY');
  const [text, setText] = useState('');
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
  const save = useMutation({
    mutationFn: () => phraseService.add(topic, lines),
    onSuccess: ({ added }) => {
      refresh();
      enqueueSnackbar(added === lines.length ? `${added} cümle eklendi` : `${added} cümle eklendi, ${lines.length - added} tanesi zaten vardı`, { variant: 'success' });
      onClose();
    },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Cümle Ekle</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Başlık" value={topic} onChange={(e) => setTopic(e.target.value as PhraseTopic)}>
            {TOPICS.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </TextField>
          <TextField label="Türkçe cümleler" multiline minRows={6} maxRows={16} value={text} onChange={(e) => setText(e.target.value)}
            helperText="Her satıra bir cümle. En fazla 50 cümle, cümle başına 200 karakter." />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!lines.length || save.isPending} onClick={() => save.mutate()}>{lines.length ? `${lines.length} Cümleyi Ekle` : 'Ekle'}</Button>
      </DialogActions>
    </Dialog>
  );
}

function EditDialog({ phrase: p, dialect, onClose }: { phrase: AdminPhrase; dialect: PhraseDialect; onClose: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const refresh = useRefresh();
  const t = inDialect(p, dialect);
  const [turkish, setTurkish] = useState(p.turkish);
  const [topic, setTopic] = useState(p.topic);
  const [active, setActive] = useState(p.active);
  const [text, setText] = useState(t?.text ?? '');
  const [reading, setReading] = useState(t?.reading ?? '');

  const phraseChanged = turkish.trim() !== p.turkish || topic !== p.topic || active !== p.active;
  // Makine taslağını olduğu gibi kaydetmek de "okudum, doğru" demektir ve yazanı belirler.
  const textChanged = !!text.trim() && (!t || t.machine || text.trim() !== t.text || reading.trim() !== (t.reading ?? ''));
  const save = useMutation({
    mutationFn: async () => {
      // Önce Çerkesçesi: Türkçe değişikliği kaydın sürümünü değiştirebilir.
      if (textChanged) await phraseService.write(p.id, dialect, text.trim(), reading.trim(), t?.version ?? null);
      if (phraseChanged) await phraseService.update(p.id, { turkish: turkish.trim(), topic, active });
    },
    onSuccess: () => { refresh(); enqueueSnackbar(textChanged ? 'Kaydedildi, ikinci kişinin onayını bekliyor' : 'Kaydedildi', { variant: 'success' }); onClose(); },
    onError: (e) => { refresh(); enqueueSnackbar(errorText(e), { variant: 'error' }); },
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{dialectLabel(dialect)} Cümleyi Düzenle</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {t?.machine ? <Alert severity="info">Bu metin makine çevirisi ve yanlış olabilir. Yalnız dili biliyorsanız kaydedin; kaydedince yazan siz olursunuz.</Alert> : null}
          {t?.status === 'APPROVED' ? <Alert severity="warning">Metni değiştirirseniz onay düşer ve cümle yeniden onaylanana kadar uygulamadan kalkar.</Alert> : null}
          <TextField label="Türkçesi" value={turkish} onChange={(e) => setTurkish(e.target.value)} inputProps={{ maxLength: 200 }}
            helperText={turkish.trim() !== p.turkish ? 'Türkçesi değişince iki lehçedeki onay da düşer.' : undefined} />
          <TextField label={dialectLabel(dialect)} multiline value={text} onChange={(e) => setText(e.target.value)} inputProps={{ maxLength: 500 }} helperText="Kiril harfleriyle" />
          <TextField label="Okunuşu" multiline value={reading} onChange={(e) => setReading(e.target.value)} inputProps={{ maxLength: 500 }}
            helperText="Türkçe harflerle, dili bilen biri yazmalı. Okunuşu olmayan cümle onaylanamaz." />
          <TextField select label="Başlık" value={topic} onChange={(e) => setTopic(e.target.value as PhraseTopic)}>
            {TOPICS.map((x) => <MenuItem key={x.value} value={x.value}>{x.label}</MenuItem>)}
          </TextField>
          <FormControlLabel control={<Switch checked={active} onChange={(e) => setActive(e.target.checked)} />} label="Uygulamada kullanılsın" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={save.isPending || !turkish.trim() || (!phraseChanged && !textChanged)} onClick={() => save.mutate()}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  );
}

function Days() {
  const { enqueueSnackbar } = useSnackbar();
  const refresh = useRefresh();
  const phrases = usePhrases();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['phrases', 'days'], queryFn: () => phraseService.days(14) });
  const set = useMutation({
    mutationFn: ({ day, id }: { day: string; id: number | null }) => phraseService.setDay(day, id),
    onSuccess: () => { refresh(); enqueueSnackbar('Gün güncellendi', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  if (isLoading || phrases.isLoading) return <LinearProgress />;
  if (error || phrases.error || !data) return <LoadError message="Günler alınamadı." onRetry={() => { void refetch(); void phrases.refetch(); }} />;
  const usable = (phrases.data ?? []).filter((p) => p.active && p.topic !== 'CONDOLENCE' && p.translations.some((t) => t.status === 'APPROVED'));
  return (
    <>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Boş bıraktığınız günü sistem, onaylı cümlelerden en uzun süredir çıkmayanla doldurur. Taziye cümleleri hiç seçilmez.
      </Typography>
      {!usable.length ? <Alert severity="info" sx={{ mb: 2 }}>Onaylı cümle olmadığı için Günün Cümlesi şu an çıkmaz.</Alert> : null}
      <Stack spacing={1}>
        {data.map((d) => {
          const known = usable.some((p) => p.id === d.phraseId);
          return (
            <Paper key={d.day} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
                <Typography sx={{ width: 190 }}>
                  {new Date(`${d.day}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}
                </Typography>
                <TextField select size="small" fullWidth disabled={set.isPending} value={d.phraseId ?? ''} SelectProps={{ displayEmpty: true }}
                  onChange={(e) => set.mutate({ day: d.day, id: e.target.value === '' ? null : Number(e.target.value) })}>
                  <MenuItem value="">Sistem Seçsin</MenuItem>
                  {d.phraseId && !known ? <MenuItem value={d.phraseId} disabled>{d.turkish} (artık onaylı değil, bu gün çıkmaz)</MenuItem> : null}
                  {usable.map((p) => <MenuItem key={p.id} value={p.id}>{p.turkish}</MenuItem>)}
                </TextField>
              </Stack>
            </Paper>
          );
        })}
      </Stack>
    </>
  );
}

const PROBLEMS: Record<string, string> = {
  KEY: 'Tarmash anahtarı kabul etmedi.', BUSY: 'Tarmash şu an yanıt vermiyor.', QUOTA: 'Tarmash sınırı doldu.',
};

function Service() {
  const { enqueueSnackbar } = useSnackbar();
  const { data: s, isLoading, error, refetch } = useQuery({ queryKey: ['phrases', 'status'], queryFn: phraseService.status });
  const [text, setText] = useState('');
  const [results, setResults] = useState<{ dialect: PhraseDialect; text: string }[]>([]);
  const run = useMutation({
    mutationFn: async () => {
      const out: { dialect: PhraseDialect; text: string }[] = [];
      for (const d of DIALECTS) out.push({ dialect: d.value, text: (await phraseService.tryOut(text, d.value)).text });
      return out;
    },
    onSuccess: (r) => { setResults(r); void refetch(); },
    onError: (e) => enqueueSnackbar(errorText(e), { variant: 'error' }),
  });
  if (isLoading) return <LinearProgress />;
  if (error || !s) return <LoadError message="Çeviri servisinin durumu alınamadı." onRetry={() => void refetch()} />;
  const lines: { label: string; value: string }[] = [
    { label: 'Tarmash bağlantısı', value: !s.configured ? 'Anahtar girilmedi' : s.problem ? PROBLEMS[s.problem] ?? 'Hesap bilgisi alınamadı' : s.paused ? 'Üst üste hata aldı, 5 dakika bekletiliyor' : 'Çalışıyor' },
    { label: 'Yazılan cümlelerin Tarmash’ta saklanması', value: s.contentLogging === null ? 'Bilinmiyor' : s.contentLogging ? 'Açık (30 gün saklanıyor)' : 'Kapalı' },
    { label: 'Bugünkü istek', value: `${s.requestsToday.toLocaleString('tr-TR')} / ${s.requestLimit.toLocaleString('tr-TR')}` },
    { label: 'Bugünkü karakter', value: `${s.charsToday.toLocaleString('tr-TR')} / ${s.charLimit.toLocaleString('tr-TR')}` },
    { label: 'Hazır cümleler uygulamada', value: s.phrasesOpen ? 'Açık' : 'Kapalı' },
    { label: 'Serbest çeviri uygulamada', value: s.translateOpen ? 'Açık' : 'Kapalı' },
  ];
  return (
    <Stack spacing={2} sx={{ maxWidth: 760 }}>
      {s.contentLogging ? (
        <Alert severity="warning">Tarmash gönderilen cümleleri 30 gün saklıyor. Alim bunu anahtarımız için kapatana kadar serbest çeviri üyelere açılmaz.</Alert>
      ) : null}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Stack spacing={1}>
          {lines.map((l) => (
            <Stack key={l.label} direction="row" justifyContent="space-between" spacing={2}>
              <Typography color="text.secondary">{l.label}</Typography><Typography align="right">{l.value}</Typography>
            </Stack>
          ))}
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ mb: 1 }}>Çeviriyi Dene</Typography>
        <TextField fullWidth label="Türkçe cümle" value={text} onChange={(e) => setText(e.target.value)} inputProps={{ maxLength: 200 }}
          helperText="Deneme kaydedilmez, ama cümle Tarmash’a gider. Kişisel bilgi yazmayın." />
        <Button data-edit variant="contained" sx={{ mt: 1.5 }} disabled={!text.trim() || !s.configured || run.isPending} onClick={() => run.mutate()}>
          {run.isPending ? 'Çevriliyor' : 'İki Lehçeye Çevir'}
        </Button>
        {results.map((r) => (
          <Box key={r.dialect} sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary">{dialectLabel(r.dialect)}</Typography>
            <Typography>{r.text}</Typography>
            <Listen text={r.text} dialect={r.dialect} />
          </Box>
        ))}
      </Paper>
    </Stack>
  );
}
