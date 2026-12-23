import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Divider, LinearProgress, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { musicError } from '../../services/musicService';
import {
  AUDIO_SOURCE_LABEL, CONTRIBUTION_KIND_LABEL, CONTRIBUTION_STATUS_LABEL, LYRIC_SCRIPT_LABEL, musicContributionService,
  type Contribution, type ContributionDetail, type ContributionKind, type ContributionStatus,
} from '../../services/musicContributionService';
import { fmtDate, fmtDateTime, useMusicCaps } from './musicUi';

/** NartMusic › Topluluk Katkıları (docs/plan/nartmusic-topluluk-katki.md): dinleyici gönderilerini inceleme kuyruğu. */
const STATUSES: ContributionStatus[] = ['pending', 'accepted', 'rejected'];
const KINDS: (ContributionKind | '')[] = ['', 'lyrics', 'timing', 'info', 'audio'];

const toggleSx = {
  '& .MuiToggleButton-root': { textTransform: 'none', px: 1.75, fontWeight: 500 },
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'text.primary', color: 'background.paper' },
};

const clock = (ms?: number) => {
  if (ms == null) return '';
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
};

function kindLine(c: Contribution): string {
  const base = CONTRIBUTION_KIND_LABEL[c.kind];
  if (c.kind === 'lyrics' && typeof c.payload.script === 'string') return `${base} · ${LYRIC_SCRIPT_LABEL[c.payload.script] ?? c.payload.script}`;
  if (c.kind === 'audio' && typeof c.payload.source === 'string') return `${base} · ${AUDIO_SOURCE_LABEL[c.payload.source] ?? c.payload.source}`;
  return base;
}

export default function NartMusicContributions() {
  const [view, setView] = useState<'queue' | 'people'>('queue');
  return (
    <PageContainer>
      <PageHeader
        title="Topluluk Katkıları"
        subtitle="Dinleyicilerin gönderdiği yeni şarkı, söz, zamanlama ve bilgiler. Kabul edilen gönderi şarkıya yazılır; geri çevrilen müzik dosyasıyla birlikte silinir."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Topluluk Katkıları' }]}
      />
      <ToggleButtonGroup size="small" exclusive value={view} sx={{ ...toggleSx, mb: 2 }}
        onChange={(_, v) => { if (v) setView(v); }}>
        <ToggleButton value="queue">Gönderiler</ToggleButton>
        <ToggleButton value="people">Katkıcılar</ToggleButton>
      </ToggleButtonGroup>
      {view === 'queue' ? <Queue /> : <Contributors />}
    </PageContainer>
  );
}

function Contributors() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['music', 'contributors'], queryFn: () => musicContributionService.contributors(200),
  });
  if (isLoading) return <LinearProgress />;
  if (error) return <Alert severity="error">{musicError(error, 'Liste alınamadı')}</Alert>;
  if (!data.length) return <Alert severity="info">Henüz katkı gönderen yok.</Alert>;
  const cell = { width: 84, textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' };
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">
        Sayılar gönderi silinse de kalır. İleride topluluk elçisi yetkisi bu listeye bakılarak verilecek.
      </Typography>
      <Paper variant="outlined" sx={{ overflow: 'auto' }}>
        <Stack direction="row" spacing={1} sx={{ px: 2, py: 1, bgcolor: 'action.hover', minWidth: 760 }}>
          <Typography variant="caption" fontWeight={700} sx={{ flex: 1 }}>Katkıcı</Typography>
          {['Gönderdi', 'Kabul', 'Ret', 'Söz', 'Zaman', 'Bilgi', 'Müzik'].map((h) => (
            <Typography key={h} variant="caption" fontWeight={700} sx={cell}>{h}</Typography>
          ))}
          <Typography variant="caption" fontWeight={700} sx={{ width: 120, textAlign: 'right' }}>Son Katkı</Typography>
        </Stack>
        {data.map((c) => (
          <Stack key={c.contributorId} direction="row" spacing={1} alignItems="center"
            sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider', minWidth: 760 }}>
            <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }} noWrap>{c.displayName ?? 'NartGo üyesi'}</Typography>
            {[c.submitted, c.accepted, c.rejected, c.lyrics, c.timing, c.info, c.audio].map((n, i) => (
              <Typography key={i} variant="body2" sx={cell} color={i === 1 && n > 0 ? 'success.main' : undefined}>{n}</Typography>
            ))}
            <Typography variant="caption" color="text.secondary" sx={{ width: 120, textAlign: 'right' }}>{fmtDate(c.lastAt)}</Typography>
          </Stack>
        ))}
      </Paper>
    </Stack>
  );
}

function Queue() {
  const [status, setStatus] = useState<ContributionStatus>('pending');
  const [kind, setKind] = useState<ContributionKind | ''>('');
  const [selected, setSelected] = useState<string | null>(null);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['music', 'contributions', status, kind],
    queryFn: () => musicContributionService.list({ status, kind }),
  });
  // Tür düğmelerindeki bekleyen sayıları; sayfa açıkken gelen yeni gönderi de listeye düşsün diye dakikada bir yenilenir.
  const { data: waiting = [] } = useQuery({
    queryKey: ['music', 'contributions', 'pending', ''],
    queryFn: () => musicContributionService.list({ status: 'pending', kind: '' }),
    refetchInterval: 60_000,
  });
  const waitingCount = (k: ContributionKind | '') => (k ? waiting.filter((c) => c.kind === k).length : waiting.length);

  return (
    <>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        <ToggleButtonGroup size="small" exclusive value={status} sx={toggleSx}
          onChange={(_, v) => { if (v) { setStatus(v); setSelected(null); } }}>
          {STATUSES.map((s) => <ToggleButton key={s} value={s}>{CONTRIBUTION_STATUS_LABEL[s]}</ToggleButton>)}
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={kind} sx={toggleSx}
          onChange={(_, v) => { if (v !== null) { setKind(v); setSelected(null); } }}>
          {KINDS.map((k) => <ToggleButton key={k || 'all'} value={k}>
            {k ? CONTRIBUTION_KIND_LABEL[k] : 'Tümü'}
            {status === 'pending' && waitingCount(k) > 0 ? (
              <Chip size="small" color="error" label={waitingCount(k)} sx={{ ml: 1, height: 18, fontSize: 11, fontWeight: 700, pointerEvents: 'none' }} />
            ) : null}
          </ToggleButton>)}
        </ToggleButtonGroup>
      </Stack>
      {isLoading ? <LinearProgress /> : null}
      {error ? <Alert severity="error">{musicError(error, 'Liste alınamadı')}</Alert> : null}
      {!isLoading && !error && data.length === 0
        ? <Alert severity="success">{status === 'pending' ? 'İnceleme bekleyen katkı yok.' : 'Bu süzgeçte kayıt yok.'}</Alert>
        : null}
      {data.length ? (
        <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems="flex-start">
          <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', width: '100%' }}>
            {data.map((c, i) => (
              <Box key={c.id}>
                {i > 0 ? <Divider /> : null}
                <Stack direction="row" spacing={2} alignItems="center" onClick={() => setSelected(c.id)}
                  sx={{ px: 2, py: 1.5, cursor: 'pointer', bgcolor: selected === c.id ? 'action.selected' : undefined,
                    '&:hover': { bgcolor: selected === c.id ? 'action.selected' : 'action.hover' } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} noWrap>
                      {c.workTitle ?? 'Adsız'}{c.kind === 'audio' && !c.workId ? ' · Yeni Şarkı' : ''}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">{kindLine(c)}</Typography>
                  </Box>
                  <Typography variant="body2" sx={{ width: 120 }} noWrap>{c.contributorName ?? 'NartGo üyesi'}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ width: 130, textAlign: 'right' }}>{fmtDateTime(c.createdAt)}</Typography>
                </Stack>
              </Box>
            ))}
          </Paper>
          <Box sx={{ width: { xs: '100%', lg: 440 }, flexShrink: 0 }}>
            {selected ? <DetailPanel id={selected} onDone={() => setSelected(null)} />
              : <Paper variant="outlined" sx={{ p: 3 }}><Typography color="text.secondary">Ayrıntı için soldan bir katkı seçin.</Typography></Paper>}
          </Box>
        </Stack>
      ) : null}
    </>
  );
}

function DetailPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { canEdit, canRights } = useMusicCaps();
  const [note, setNote] = useState('');
  const { data, isLoading, error } = useQuery({ queryKey: ['music', 'contribution', id], queryFn: () => musicContributionService.detail(id) });

  const done = () => {
    qc.invalidateQueries({ queryKey: ['music', 'contributors'] });
    qc.invalidateQueries({ queryKey: ['music', 'contributions'] });
    qc.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    setNote('');
    onDone();
  };
  const accept = useMutation({
    mutationFn: (publish: boolean) => musicContributionService.accept(id, note, publish),
    onSuccess: (r, publish) => {
      if (!publish) enqueueSnackbar('Katkı kabul edildi.', { variant: 'success' });
      else if (r.published && r.warnings.length === 0) enqueueSnackbar('Kabul edildi ve yayına alındı.', { variant: 'success' });
      else if (r.published) enqueueSnackbar(`Yayına alındı. Dikkat: ${r.warnings.join(' ')}`, { variant: 'warning', autoHideDuration: 12000 });
      else enqueueSnackbar(`Kabul edildi ama yayına alınamadı: ${r.warnings.join(' ') || 'yayın şartı eksik.'}`, { variant: 'warning', autoHideDuration: 12000 });
      done();
    },
    onError: (e) => enqueueSnackbar(musicError(e, 'İşlem yapılamadı'), { variant: 'error' }),
  });
  const reject = useMutation({
    mutationFn: () => musicContributionService.reject(id, note),
    onSuccess: (c) => {
      enqueueSnackbar(c.kind === 'audio' ? 'Geri çevrildi; gönderi ve ses dosyası silindi.' : 'Katkı geri çevrildi.', { variant: 'success' });
      done();
    },
    onError: (e) => enqueueSnackbar(musicError(e, 'İşlem yapılamadı'), { variant: 'error' }),
  });
  const busy = accept.isPending || reject.isPending;

  if (isLoading) return <LinearProgress />;
  if (error || !data) return <Alert severity="error">{musicError(error, 'Ayrıntı alınamadı')}</Alert>;
  const c = data.item;
  const pending = c.status === 'pending';

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography fontWeight={700} fontSize={16}>{c.workTitle ?? 'Adsız'} · {CONTRIBUTION_KIND_LABEL[c.kind]}</Typography>
      <Typography variant="caption" color="text.secondary">
        {c.contributorName ?? 'NartGo üyesi'} · {fmtDateTime(c.createdAt)} · {c.showName ? 'adı görünsün' : 'adı görünmesin'}
      </Typography>
      {!pending ? (
        <Box sx={{ mt: 1 }}>
          <Chip size="small" label={CONTRIBUTION_STATUS_LABEL[c.status]} color={c.status === 'accepted' ? 'success' : 'default'} variant="outlined" />
          {c.reviewNote ? <Typography variant="body2" sx={{ mt: 1 }}>Not: {c.reviewNote}</Typography> : null}
        </Box>
      ) : null}
      <Box sx={{ mt: 2 }}><Body d={data} /></Box>
      {c.note ? (
        <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>Gönderenin notu: {c.note}</Alert>
      ) : null}
      {pending && canEdit ? (
        <>
          <TextField fullWidth multiline minRows={2} size="small" sx={{ mt: 2 }} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Gönderene not (Katkılarım ekranında görünür)" />
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            {canRights && c.kind !== 'info' ? (
              <Button variant="contained" disableElevation disabled={busy} onClick={() => accept.mutate(true)}>Kabul Et ve Yayınla</Button>
            ) : null}
            <Button variant={canRights && c.kind !== 'info' ? 'outlined' : 'contained'} disableElevation disabled={busy}
              onClick={() => accept.mutate(false)}>Kabul Et</Button>
            <Button variant="outlined" color="inherit" disabled={busy} onClick={() => reject.mutate()}>Geri Çevir</Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>
            {acceptHint(c.kind)}{canRights && c.kind !== 'info' ? ` ${PUBLISH_HINT}` : ''}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
            Gönderene sonuç bildirimi gider; geri çevirirseniz yazdığınız not bildirimde de görünür.
          </Typography>
        </>
      ) : null}
      {c.status === 'accepted' && c.workId ? (
        <Button size="small" sx={{ mt: 2 }} onClick={() => navigate(
          c.kind === 'timing' && c.recordingId ? `/music/recordings/${c.recordingId}/timing` : `/music/works/${c.workId}`)}>
          {c.kind === 'timing' ? 'Zamanlamayı Aç' : 'Şarkıyı Aç'}
        </Button>
      ) : null}
    </Paper>
  );
}

const PUBLISH_HINT = 'Kabul Et ve Yayınla sonucu hemen dinleyiciye açar; yayın şartı eksikse kabul yine yapılır ve eksikler gösterilir.';

function acceptHint(kind: ContributionKind): string {
  switch (kind) {
    case 'lyrics': return 'Kabul edince şarkıya onaylı söz sürümü açılır. Şarkının sözü yoksa varsayılan olur; yayın Yayın sekmesinden yapılır.';
    case 'timing': return 'Kabul edince zamanlama kayda taslak olarak yazılır; Zamanlama ekranında önizleyip onaylayın.';
    case 'audio': return 'Kabul edince taslak kayıt açılır (gerekirse yeni şarkı ve sözü de); yayını Şarkıyı Aç ile yapın. Geri Çevir gönderiyi ve ses dosyasını tamamen siler, yalnız katkıcının sayacında kalır.';
    default: return 'Bilgi otomatik yazılmaz: uygun kısmı şarkının Bilgiler sekmesine siz ekleyin, kabul yalnız işaretler.';
  }
}

const box = { border: 1, borderColor: 'divider', borderRadius: 1.5, p: 1.5, bgcolor: 'background.default', fontSize: 13.5, lineHeight: 1.6 };

function Body({ d }: { d: ContributionDetail }) {
  const p = d.item.payload;
  const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : undefined);
  switch (d.item.kind) {
    case 'lyrics':
      return (
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">{LYRIC_SCRIPT_LABEL[str('script') ?? 'latn']} · {String(p.lineCount ?? '')} satır</Typography>
          <Stack direction="row" spacing={1}>
            <Box sx={{ ...box, flex: 1, whiteSpace: 'pre-wrap' }}>
              <Typography variant="caption" color="text.secondary" component="div">Şu anki söz</Typography>
              {d.currentLyrics.length ? d.currentLyrics.join('\n') : <Typography variant="body2" color="text.secondary">Sözü yok</Typography>}
            </Box>
            <Box sx={{ ...box, flex: 1, whiteSpace: 'pre-wrap' }}>
              <Typography variant="caption" color="text.secondary" component="div">Gönderilen</Typography>
              {str('text')}
            </Box>
          </Stack>
          {str('translationTr') ? (
            <Box sx={{ ...box, whiteSpace: 'pre-wrap' }}>
              <Typography variant="caption" color="text.secondary" component="div">Türkçe çeviri</Typography>
              {str('translationTr')}
            </Box>
          ) : null}
        </Stack>
      );
    case 'info':
      return (
        <Stack spacing={1}>
          {([['story', 'Hikâyesi'], ['region', 'Yöresi ya da köyü'], ['people', 'Kim söyledi ya da yazdı'], ['other', 'Diğer']] as const)
            .filter(([k]) => str(k))
            .map(([k, label]) => (
              <Box key={k} sx={{ ...box, whiteSpace: 'pre-wrap' }}>
                <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
                {str(k)}
              </Box>
            ))}
        </Stack>
      );
    case 'timing':
      return (
        <Box sx={{ ...box, maxHeight: 360, overflow: 'auto' }}>
          {d.timing.map((t) => (
            <Stack key={t.seq} direction="row" spacing={1.5}>
              <Typography variant="body2" color="primary" sx={{ width: 56, fontVariantNumeric: 'tabular-nums' }}>{clock(t.startMs)}</Typography>
              <Typography variant="body2">{t.text}</Typography>
            </Stack>
          ))}
        </Box>
      );
    default:
      return (
        <Stack spacing={1}>
          {d.audioUrl ? <audio controls src={d.audioUrl} style={{ width: '100%' }} /> : <Alert severity="warning">Ses dosyası açılamadı.</Alert>}
          <Typography variant="body2">Ad: {str('title') ?? (d.item.workTitle ?? '')}</Typography>
          {str('artist') ? <Typography variant="body2">Seslendiren: {str('artist')}</Typography> : null}
          <Typography variant="body2">Kaynak: {str('source') ? AUDIO_SOURCE_LABEL[str('source')!] : 'Belirtilmedi'}</Typography>
          {d.assetStatus ? <Typography variant="caption" color="text.secondary">Dosya durumu: {d.assetStatus}</Typography> : null}
          {str('lyricsText') ? (
            <Box sx={{ ...box, whiteSpace: 'pre-wrap', maxHeight: 320, overflow: 'auto' }}>
              <Typography variant="caption" color="text.secondary" component="div">
                Söz · {LYRIC_SCRIPT_LABEL[str('lyricsScript') ?? 'latn']} · {String(p.lyricsLineCount ?? '')} satır
              </Typography>
              {str('lyricsText')}
            </Box>
          ) : null}
          {str('lyricsTranslationTr') ? (
            <Box sx={{ ...box, whiteSpace: 'pre-wrap' }}>
              <Typography variant="caption" color="text.secondary" component="div">Türkçe çeviri</Typography>
              {str('lyricsTranslationTr')}
            </Box>
          ) : null}
        </Stack>
      );
  }
}
