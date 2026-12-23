import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, IconButton, LinearProgress, Link, MenuItem, Paper, Slider, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrowRounded';
import PauseIcon from '@mui/icons-material/PauseRounded';
import Replay10Icon from '@mui/icons-material/Replay10Rounded';
import RefreshIcon from '@mui/icons-material/Refresh';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeftRounded';
import MusicNoteIcon from '@mui/icons-material/MusicNoteRounded';
import SubjectIcon from '@mui/icons-material/SubjectRounded';
import {
  musicError, musicService, type PreviewLine, type Script, type Work, type WorkPreview,
} from '../../../services/musicService';
import { useDictionaries } from '../musicUi';

/**
 * Telefon önizlemesi: şarkının uygulamada nasıl görüneceğini taslak hâliyle gösterir (yayın gerekmez).
 * Şarkı sayfası ve oynatıcı; ses çalar, sözler satır ya da kelime kelime vurgulanır, Latin/Kiril değiştirilebilir.
 * Renkler mobil NartMusic'in koyu orman yeşili temasından; arka plan görseli varsa oynatıcı karartılmış görselin üstünde.
 * Söylenen kelime altın tonuyla dolar, alt çizgi yok.
 */
// Mobil NartMusic koyu orman yeşili temada (NartPalette.dark): zemin, yüzey, metin, vurgu, söylenen kelime rengi.
const C = {
  bg: '#1A2A22', surface: '#13201A', ink: '#EEEADF', stone: '#A6B0A8', line: '#2A3C32', forest: '#1E5A3E', onAccent: '#F6F3EA',
  accentInk: '#82CCA2', brassSoft: '#E8DCB8',
};
const FONT = '"Inter Tight", Inter, system-ui, -apple-system, sans-serif';

type Screen = 'song' | 'player';
type Extra = 'none' | 'pron' | 'tr' | 'en';

export default function PreviewTab({ work }: { work: Work }) {
  const [recordingId, setRecordingId] = useState<string | undefined>();
  const [screen, setScreen] = useState<Screen>('player');
  const { data: settings } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });
  const [script, setScript] = useState<Script | null>(null);
  const [extra, setExtra] = useState<Extra>('none');

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['music', 'preview', work.id, recordingId ?? ''],
    queryFn: () => musicService.workPreview(work.id, recordingId),
    staleTime: 0,
  });

  const shownScript: Script = script ?? settings?.primaryScript ?? 'latn';
  const lyrics = data?.lyrics;
  const hasLatn = !!lyrics?.lines.some((l) => l.latn);
  const hasCyrl = !!lyrics?.lines.some((l) => l.orig);

  if (isLoading) return <LinearProgress />;
  if (error || !data) return <Alert severity="error">{musicError(error, 'Önizleme açılamadı')}</Alert>;

  const notes: string[] = [];
  if (!data.work.visuals?.coverUrl) notes.push('Kapak yok: uygulama düz renkli kart gösterir.');
  if (!data.audioUrl) notes.push(data.recordings.length ? 'Seçili kaydın sesi henüz hazır değil.' : 'Kayıt yok: yalnız söz gösterilir.');
  if (!lyrics || lyrics.lines.length === 0) notes.push('Söz yok.');
  else if (lyrics.sync === 'none') notes.push('Zamanlama yok: sözler ses çalarken kaymaz, okunur.');
  else if (lyrics.sync === 'line') notes.push('Satır zamanlaması var: satırlar sırayla vurgulanır.');

  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: '380px minmax(0, 720px)' }, alignItems: 'start' }}>
      <Phone>
        {screen === 'song'
          ? <SongScreen data={data} script={shownScript} onPlay={() => setScreen('player')} />
          : <PlayerScreen key={data.recordingId ?? 'none'} data={data} script={shownScript} extra={extra} onBack={() => setScreen('song')} />}
      </Phone>

      <Stack spacing={2}>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>Telefon Önizlemesi</Typography>
              <Typography variant="body2" color="text.secondary">
                Son kaydettiğiniz hâli gösterir; şarkının yayında olması gerekmez.
              </Typography>
            </Box>
            <Button startIcon={<RefreshIcon />} disabled={isFetching} onClick={() => void refetch()}>Yenile</Button>
          </Stack>

          <Stack spacing={2}>
            <Row label="Ekran">
              <ToggleButtonGroup size="small" exclusive value={screen} onChange={(_, v: Screen | null) => v && setScreen(v)}>
                <ToggleButton value="song">Şarkı Sayfası</ToggleButton>
                <ToggleButton value="player">Oynatıcı</ToggleButton>
              </ToggleButtonGroup>
            </Row>
            {data.recordings.length > 1 ? (
              <Row label="Kayıt">
                <TextField select size="small" value={data.recordingId ?? ''} onChange={(e) => setRecordingId(e.target.value)} sx={{ minWidth: 240 }}>
                  {data.recordings.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      {r.kind === 'instrumental' ? 'Altyapı' : 'Sözlü'}{r.titleNote ? ` · ${r.titleNote}` : ''}{r.year ? ` · ${r.year}` : ''}
                      {r.hasAudio ? '' : ' (ses yok)'}
                    </MenuItem>
                  ))}
                </TextField>
              </Row>
            ) : null}
            <Row label="Sözün harfleri">
              <ToggleButtonGroup size="small" exclusive value={shownScript} onChange={(_, v: Script | null) => v && setScript(v)}>
                <ToggleButton value="latn" disabled={!hasLatn && hasCyrl}>Latin Harfleri</ToggleButton>
                <ToggleButton value="cyrl" disabled={!hasCyrl && hasLatn}>Kiril Harfleri</ToggleButton>
              </ToggleButtonGroup>
            </Row>
            <Row label="Sözün altında">
              <ToggleButtonGroup size="small" exclusive value={extra} onChange={(_, v: Extra | null) => v && setExtra(v)}>
                <ToggleButton value="none">Hiçbiri</ToggleButton>
                <ToggleButton value="pron" disabled={!lyrics?.lines.some((l) => l.pron)}>Türkçe Okunuş</ToggleButton>
                <ToggleButton value="tr" disabled={!lyrics?.translations.includes('tr')}>Türkçe Çeviri</ToggleButton>
                <ToggleButton value="en" disabled={!lyrics?.translations.includes('en')}>İngilizce Çeviri</ToggleButton>
              </ToggleButtonGroup>
            </Row>
          </Stack>
        </Paper>

        {notes.length ? (
          <Alert severity="info" sx={{ '& ul': { m: 0, pl: 2 } }}>
            <ul>{notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </Alert>
        ) : null}
        <Typography variant="caption" color="text.secondary">
          Uygulamada önce {settings?.primaryScript === 'cyrl' ? 'Kiril' : 'Latin'} yazım görünür; dinleyici sözlerde öbürüne geçebilir.
          Bu tercih <Link component={RouterLink} to="/music">Genel Bakış</Link> sayfasından değişir.
        </Typography>
      </Stack>
    </Box>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 96, flexShrink: 0 }}>{label}</Typography>
      {children}
    </Stack>
  );
}

function Phone({ children }: { children: ReactNode }) {
  return (
    <Box sx={{
      width: 360, height: 740, mx: { xs: 'auto', lg: 0 }, borderRadius: '44px', p: '10px', bgcolor: '#111',
      boxShadow: '0 20px 50px rgba(0,0,0,.18)', position: 'relative', flexShrink: 0,
    }}>
      <Box sx={{ width: '100%', height: '100%', borderRadius: '36px', overflow: 'hidden', position: 'relative', bgcolor: C.bg, fontFamily: FONT }}>
        <Box sx={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', width: 96, height: 26, borderRadius: 13, bgcolor: '#111', zIndex: 5 }} />
        {children}
      </Box>
    </Box>
  );
}

const lineText = (l: PreviewLine, script: Script) => (script === 'cyrl' ? l.orig ?? l.latn : l.latn ?? l.orig) ?? '';
const extraText = (l: PreviewLine, extra: Extra) => (extra === 'none' ? undefined : l[extra]);
const otherTitle = (w: WorkPreview['work'], script: Script) => {
  const main = script === 'cyrl' ? w.titleCyrl ?? w.titleLatn : w.titleLatn ?? w.titleCyrl;
  const other = main === w.titleLatn ? w.titleCyrl : w.titleLatn;
  return { main: main ?? w.title, other };
};

function Cover({ url, size, radius = 14 }: { url?: string; size: number; radius?: number }) {
  return (
    <Box sx={{
      width: size, height: size, borderRadius: `${radius}px`, overflow: 'hidden', flexShrink: 0, bgcolor: C.forest,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      {url
        ? <Box component="img" src={url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <MusicNoteIcon sx={{ color: C.brassSoft, fontSize: size * 0.36 }} />}
    </Box>
  );
}

function SongScreen({ data, script, onPlay }: { data: WorkPreview; script: Script; onPlay: () => void }) {
  const { data: dict } = useDictionaries();
  const w = data.work;
  const t = otherTitle(w, script);
  const ethnos = dict?.ethnos.find((e) => e.code === w.ethnosCode)?.name_tr ?? w.ethnosCode;
  const performers = w.credits.filter((c) => c.role === 'icraci').map((c) => c.displayName);
  const poets = w.credits.filter((c) => c.role === 'ozan').map((c) => c.displayName);
  return (
    <Box sx={{ height: '100%', overflowY: 'auto', pt: '52px', pb: 3, color: C.ink, '&::-webkit-scrollbar': { display: 'none' } }}>
      <Stack direction="row" alignItems="center" sx={{ px: 1, mb: 1.5 }}>
        <ChevronLeftIcon sx={{ color: C.ink }} />
        <Typography sx={{ fontFamily: FONT, fontSize: 15, color: C.ink }}>NartMusic</Typography>
      </Stack>
      <Box sx={{ px: 2.5 }}>
        <Cover url={w.visuals?.coverUrl} size={280} radius={18} />
        <Typography sx={{ fontFamily: FONT, fontSize: 24, fontWeight: 700, mt: 2, lineHeight: 1.2 }}>{t.main}</Typography>
        {t.other ? <Typography sx={{ fontFamily: FONT, fontSize: 15, color: C.stone, mt: 0.25 }}>{t.other}</Typography> : null}
        <Typography sx={{ fontFamily: FONT, fontSize: 13, color: C.stone, mt: 0.75 }}>
          {[ethnos, performers.join(', ')].filter(Boolean).join(' · ')}
        </Typography>
        <Box component="button" type="button" onClick={onPlay} sx={{
          mt: 2, width: '100%', height: 48, border: 0, borderRadius: '12px', bgcolor: C.forest, color: C.onAccent, cursor: 'pointer',
          fontFamily: FONT, fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75,
          opacity: data.audioUrl ? 1 : 0.9,
        }}>
          <PlayIcon fontSize="small" /> {data.audioUrl ? 'Dinle' : 'Sözleri Aç'}
        </Box>
        {w.storyTr ? (
          <Typography sx={{ fontFamily: FONT, fontSize: 14, lineHeight: 1.5, mt: 2.5, whiteSpace: 'pre-line' }}>{w.storyTr}</Typography>
        ) : null}
        {poets.length ? (
          <Typography sx={{ fontFamily: FONT, fontSize: 13, color: C.stone, mt: 2 }}>Söz: {poets.join(', ')}</Typography>
        ) : null}
        {data.lyrics?.lines.length ? (
          <Box sx={{ mt: 2.5, p: 2, bgcolor: C.surface, borderRadius: '14px', border: `1px solid ${C.line}` }}>
            <Typography sx={{ fontFamily: FONT, fontSize: 13, fontWeight: 600, color: C.stone, mb: 1 }}>Sözler</Typography>
            {data.lyrics.lines.slice(0, 6).map((l) => (
              <Typography key={l.id} sx={{ fontFamily: FONT, fontSize: 15, lineHeight: 1.5 }}>{lineText(l, script)}</Typography>
            ))}
            {data.lyrics.lines.length > 6 ? <Typography sx={{ fontFamily: FONT, fontSize: 13, color: C.accentInk, mt: 1 }}>Tümünü gör</Typography> : null}
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}

/** Ses saatini requestAnimationFrame ile milisaniye olarak okur. */
function useAudioClock(audio: RefObject<HTMLAudioElement | null>) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const a = audio.current;
      if (a) setMs(Math.round(a.currentTime * 1000));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audio]);
  useEffect(() => {
    const a = audio.current;
    if (!a) return undefined;
    const on = () => setPlaying(!a.paused);
    a.addEventListener('play', on);
    a.addEventListener('pause', on);
    a.addEventListener('ended', on);
    return () => { a.removeEventListener('play', on); a.removeEventListener('pause', on); a.removeEventListener('ended', on); };
  }, [audio]);
  return { ms, playing };
}

function PlayerScreen({ data, script, extra, onBack }: { data: WorkPreview; script: Script; extra: Extra; onBack: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const { ms, playing } = useAudioClock(audio);
  const [duration, setDuration] = useState<number>(data.lyrics?.durationMs ?? 0);
  const lines = useMemo(() => data.lyrics?.lines ?? [], [data.lyrics]);
  const synced = data.lyrics?.sync === 'line' || data.lyrics?.sync === 'word';
  const bg = data.work.visuals?.backgroundUrl;
  const fg = bg ? '#FFFFFF' : C.ink;
  const muted = bg ? 'rgba(255,255,255,.62)' : C.stone;
  const t = otherTitle(data.work, script);
  const performers = data.work.credits.filter((c) => c.role === 'icraci').map((c) => c.displayName).join(', ');

  const active = useMemo(() => {
    if (!synced) return -1;
    let idx = -1;
    lines.forEach((l, i) => { if (l.startMs != null && l.startMs <= ms) idx = i; });
    return idx;
  }, [lines, ms, synced]);

  const list = useRef<HTMLDivElement>(null);
  const [lyricsOn, setLyricsOn] = useState(true);
  useEffect(() => {
    if (active < 0 || !list.current) return;
    const el = list.current.querySelector<HTMLElement>(`[data-i="${active}"]`);
    if (el) list.current.scrollTo({ top: el.offsetTop - list.current.clientHeight * 0.38, behavior: 'smooth' });
  }, [active]);

  const seek = (toMs: number) => {
    if (!audio.current) return;
    audio.current.currentTime = toMs / 1000;
    void audio.current.play();
  };
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play(); else a.pause();
  };

  return (
    <Box sx={{ height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', color: fg }}>
      {bg ? (
        <>
          <Box component="img" src={bg} alt="" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.72) 55%, rgba(0,0,0,.86) 100%)' }} />
        </>
      ) : null}
      {data.audioUrl ? (
        <audio ref={audio} src={data.audioUrl} preload="metadata" onLoadedMetadata={(e) => setDuration(Math.round(e.currentTarget.duration * 1000))} />
      ) : null}

      <Box sx={{ position: 'relative', zIndex: 1, pt: '52px', px: 1, display: 'flex', alignItems: 'center' }}>
        <IconButton size="small" onClick={onBack} sx={{ color: fg }}><ChevronLeftIcon /></IconButton>
        <Typography sx={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: muted, flex: 1, textAlign: 'center', mr: 4 }}>NartMusic</Typography>
      </Box>

      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ position: 'relative', zIndex: 1, px: 3, pt: 1, pb: 1.5 }}>
        <Cover url={data.work.visuals?.coverUrl} size={56} radius={10} />
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontFamily: FONT, fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>{t.main}</Typography>
          {t.other ? <Typography noWrap sx={{ fontFamily: FONT, fontSize: 14, color: muted }}>{t.other}</Typography> : null}
          {performers ? <Typography noWrap sx={{ fontFamily: FONT, fontSize: 12, color: muted }}>{performers}</Typography> : null}
        </Box>
      </Stack>

      {!lyricsOn ? (
        <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ position: 'relative', zIndex: 1, flex: 1, px: 3 }}>
          <Cover url={data.work.visuals?.coverUrl} size={260} radius={16} />
          {lines.length ? (
            <Box component="button" type="button" onClick={() => setLyricsOn(true)} sx={{
              display: 'flex', alignItems: 'center', gap: 0.75, px: 2, height: 38, borderRadius: 99, cursor: 'pointer',
              border: `1px solid ${C.line}`, bgcolor: 'transparent', color: fg, fontFamily: FONT, fontSize: 14, fontWeight: 600,
            }}>
              <SubjectIcon sx={{ fontSize: 18 }} /> Sözleri Göster
            </Box>
          ) : null}
        </Stack>
      ) : null}
      <Box ref={list} sx={{
        display: lyricsOn ? 'block' : 'none',
        position: 'relative', zIndex: 1, flex: 1, overflowY: 'auto', px: 3, pb: 4, '&::-webkit-scrollbar': { display: 'none' },
        maskImage: 'linear-gradient(180deg, transparent 0, #000 24px, #000 calc(100% - 40px), transparent 100%)',
      }}>
        {lines.length === 0 ? (
          <Typography sx={{ fontFamily: FONT, fontSize: 15, color: muted, textAlign: 'center', mt: 8 }}>Bu şarkının sözü yok</Typography>
        ) : lines.map((l, i) => (
          <LyricLine key={l.id} i={i} line={l} script={script} extra={extra} ms={ms} synced={synced}
            state={!synced ? 'plain' : i === active ? 'active' : i < active ? 'past' : 'future'}
            onSeek={l.startMs != null ? () => seek(l.startMs!) : undefined} />
        ))}
      </Box>

      <Box sx={{ position: 'relative', zIndex: 1, px: 3, pb: 3.5, pt: 1 }}>
        {data.audioUrl ? (
          <>
            <Slider size="small" value={Math.min(ms, duration || ms)} max={duration || 1}
              onChange={(_, v) => { if (audio.current) audio.current.currentTime = (v as number) / 1000; }}
              sx={{ color: C.accentInk, py: 1, '& .MuiSlider-rail': { bgcolor: bg ? 'rgba(255,255,255,.4)' : C.line, opacity: 1 },
                // Değer her karede değişir; MUI'nin konum geçişi noktayı geride bırakıyordu.
                '& .MuiSlider-thumb, & .MuiSlider-track': { transition: 'none' } }} />
            <Stack direction="row" justifyContent="space-between" sx={{ mt: -0.5 }}>
              <Typography sx={{ fontFamily: FONT, fontSize: 12, color: muted }}>{fmtClock(ms)}</Typography>
              <Typography sx={{ fontFamily: FONT, fontSize: 12, color: muted }}>{fmtClock(duration)}</Typography>
            </Stack>
            <Stack direction="row" justifyContent="center" alignItems="center" spacing={3} sx={{ mt: 1 }}>
              <IconButton onClick={() => seek(Math.max(0, ms - 10_000))} sx={{ color: fg }}><Replay10Icon /></IconButton>
              <IconButton onClick={toggle} sx={{
                width: 64, height: 64, borderRadius: '50%', bgcolor: C.forest, color: C.onAccent,
                '&:hover': { bgcolor: '#246B4A' },
              }}>
                {playing ? <PauseIcon fontSize="large" /> : <PlayIcon fontSize="large" />}
              </IconButton>
              <Box component="button" type="button" onClick={() => setLyricsOn((v) => !v)}
                aria-label={lyricsOn ? 'Sözleri Gizle' : 'Sözleri Göster'} aria-pressed={lyricsOn}
                sx={{
                  display: 'flex', alignItems: 'center', gap: 0.5, px: 1.25, height: 30, borderRadius: 99, cursor: 'pointer',
                  fontFamily: FONT, fontSize: 13, fontWeight: 600,
                  border: `1px solid ${lyricsOn ? C.forest : C.line}`, bgcolor: lyricsOn ? C.forest : 'transparent',
                  color: lyricsOn ? C.onAccent : fg,
                }}>
                <SubjectIcon sx={{ fontSize: 16 }} /> Söz
              </Box>
            </Stack>
          </>
        ) : (
          <Typography sx={{ fontFamily: FONT, fontSize: 13, color: muted, textAlign: 'center' }}>Ses yok; yalnız söz gösterilir</Typography>
        )}
      </Box>
    </Box>
  );
}

const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function LyricLine({ i, line, script, extra, ms, synced, state, onSeek }: {
  i: number; line: PreviewLine; script: Script; extra: Extra; ms: number; synced: boolean;
  state: 'plain' | 'active' | 'past' | 'future'; onSeek?: () => void;
}) {
  const fg = '#FFFFFF';
  const dim = 'rgba(255,255,255,.42)';
  const key = script === 'cyrl' ? 'orig' : 'latn';
  // Kelime vurgusu yalnız seçili yazının kelimeleri zamanlıysa; yoksa satır bütün vurgulanır.
  const words = line.words?.every((w) => w[key] != null) ? line.words : undefined;
  const sub = extraText(line, extra);
  const color = state === 'plain' || state === 'active' ? fg : dim;
  return (
    <Box data-i={i} onClick={onSeek} sx={{
      py: 1, cursor: onSeek ? 'pointer' : 'default', transition: 'transform .2s',
      transform: state === 'active' ? 'scale(1.02)' : 'none', transformOrigin: 'left center',
    }}>
      <Typography component="div" sx={{ fontFamily: FONT, fontSize: synced ? 22 : 18, fontWeight: synced ? 700 : 500, lineHeight: 1.3, color }}>
        {state === 'active' && words ? words.map((w, k) => (
          <Box component="span" key={k} sx={{ color: w.s <= ms ? C.brassSoft : dim, transition: 'color .12s' }}>
            {w[key]}{k < words.length - 1 ? ' ' : ''}
          </Box>
        )) : lineText(line, script)}
      </Typography>
      {sub ? (
        <Typography sx={{ fontFamily: FONT, fontSize: 14, color: state === 'active' || state === 'plain' ? 'rgba(255,255,255,.7)' : dim, mt: 0.25 }}>
          {sub}
        </Typography>
      ) : null}
    </Box>
  );
}
