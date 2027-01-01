import { Link as RouterLink } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { Box, Button, ButtonBase, Paper, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AlbumIcon from '@mui/icons-material/Album';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { PageContainer, PageHeader } from '../../components/Page';
import { MinutesByDay, fmtMinutes } from '../../components/Data/UsageChart';
import { listeningService } from '../../services/musicListeningService';
import { musicContributionService } from '../../services/musicContributionService';
import { musicError, musicService, type Script } from '../../services/musicService';
import { Cover, Empty, Figures, LoadError, Panel, n, percent, songPath, versus } from './listening/parts';
import { useRole } from '../../hooks/useRole';
import { MISSING, WorkStatusChip, useMissingCounts, useMusicCaps } from './musicUi';

/** NartMusic › Genel Bakış: sayılar, bekleyen işler, son 30 günün dinlemesi, en çok dinlenen ve son eklenen şarkılar. */

const DAYS = 30;

/** Tamamı tıklanan satır; listelerde ortak. */
function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <ButtonBase
      component={RouterLink}
      to={to}
      sx={{
        display: 'flex', width: 1, gap: 1.5, px: 2.5, py: 1.25, minHeight: 60, textAlign: 'left', justifyContent: 'flex-start',
        borderTop: 1, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' },
        '&.Mui-focusVisible': { bgcolor: 'action.focus' },
      }}
    >
      {children}
    </ButtonBase>
  );
}

function SongRow({ to, coverUrl, title, artist, children }: { to: string; coverUrl?: string; title: string; artist?: string; children: ReactNode }) {
  return (
    <RowLink to={to}>
      <Cover url={coverUrl} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" fontWeight={600} noWrap>{title}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap display="block">{artist || 'Sanatçı girilmemiş'}</Typography>
      </Box>
      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>{children}</Box>
    </RowLink>
  );
}

const RowsLoading = () => (
  <Stack spacing={1.5} sx={{ px: 2.5, pb: 2.5 }} aria-busy="true">
    {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} variant="rounded" height={44} />)}
  </Stack>
);

function Todos({ drafts }: { drafts: number }) {
  const missing = useMissingCounts();
  const { canAccess: canOpen } = useRole();
  const waiting = useQuery({ queryKey: ['music', 'contributions', 'count'], queryFn: () => musicContributionService.count(), enabled: canOpen('/music/contributions') });
  const rows = [
    { count: waiting.data?.pending ?? 0, to: '/music/contributions', text: 'topluluk katkısı incelenmeyi bekliyor' },
    { count: drafts, to: '/music/works?durum=draft', text: 'şarkı taslakta, dinleyici henüz görmüyor' },
    // Sözsüz müzik de olur; söz olmaması iş sayılmaz.
    ...MISSING.filter((m) => m.kind !== 'lyrics').map((m) => ({
      count: missing.data?.[m.kind] ?? 0, to: `/music/works?eksik=${m.kind}`, text: m.todo.replace(/\.$/, ''),
    })),
  ].filter((t) => t.count > 0 && canOpen(t.to.split('?')[0]));
  const failed = missing.error ?? waiting.error;
  return (
    <Panel title="Yapılacaklar" note="Satıra tıklayınca o şarkıların listesi açılır." flush>
      {failed ? (
        <Box sx={{ px: 2.5, pb: 2 }}>
          <LoadError error={failed} retry={() => { if (missing.error) missing.refetch(); if (waiting.error) waiting.refetch(); }} />
        </Box>
      ) : null}
      {missing.isLoading || waiting.isLoading ? <RowsLoading /> : rows.map((t) => (
        <RowLink key={t.to} to={t.to}>
          <Typography variant="h6" component="span" fontWeight={700} sx={{ minWidth: 40, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{n(t.count)}</Typography>
          <Typography variant="body2" sx={{ flex: 1 }}>{t.text}</Typography>
          <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} />
        </RowLink>
      ))}
      {!missing.isLoading && !waiting.isLoading && !failed && !rows.length ? <Empty>Bekleyen iş yok.</Empty> : null}
    </Panel>
  );
}

function TopSongs() {
  const { canSeeListening } = useMusicCaps();
  const { data = [], isLoading, error, refetch } = useQuery({ queryKey: ['music', 'plays', DAYS], queryFn: () => musicService.plays(DAYS) });
  const top = [...data].sort((a, b) => b.plays - a.plays).slice(0, 6);
  return (
    <Panel title="En çok dinlenenler" note={`Son ${DAYS} gün`} flush
      action={canSeeListening ? <Button size="small" component={RouterLink} to={`/music/listening?gun=${DAYS}`}>Tümü</Button> : undefined}>
      {error ? <Box sx={{ px: 2.5, pb: 2.5 }}><LoadError error={error} retry={refetch} /></Box>
        : isLoading ? <RowsLoading />
          : !top.length ? <Empty>Son {DAYS} günde dinleme yok.</Empty>
            : top.map((s) => (
              <SongRow key={s.workId} to={canSeeListening ? songPath(s.workId, DAYS) : `/music/works/${s.workId}`} coverUrl={s.coverUrl} title={s.title} artist={s.artistName}>
                <Typography variant="body2" fontWeight={600}>{n(s.plays)} dinleme</Typography>
                <Typography variant="caption" color="text.secondary">%{percent(s.completes, s.plays)} sonuna kadar</Typography>
              </SongRow>
            ))}
    </Panel>
  );
}

function RecentSongs() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['music', 'works', 'recent'], queryFn: () => musicService.works({ sort: 'created', size: 6 }),
  });
  const items = data?.items.slice(0, 6) ?? [];
  return (
    <Panel title="Son eklenenler" note="Kaldığınız şarkıdan devam edin." flush
      action={<Button size="small" component={RouterLink} to="/music/works">Tümü</Button>}>
      {error ? <Box sx={{ px: 2.5, pb: 2.5 }}><LoadError error={error} retry={refetch} /></Box>
        : isLoading ? <RowsLoading />
          : !items.length ? <Empty>Henüz şarkı eklenmemiş.</Empty>
            : items.map((w) => (
              <SongRow key={w.id} to={`/music/works/${w.id}`} coverUrl={w.coverUrl} title={w.title} artist={w.artists?.map((a) => a.name).join(', ')}>
                <WorkStatusChip status={w.status} />
              </SongRow>
            ))}
    </Panel>
  );
}

/** Uygulamada şarkı adlarının ve sözlerin önce hangi yazıyla görüneceği. */
function PrimaryScript({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data } = useQuery({ queryKey: ['music', 'settings'], queryFn: musicService.settings, staleTime: 60_000 });
  const save = useMutation({
    mutationFn: (primaryScript: Script) => musicService.setSettings({ primaryScript }),
    onSuccess: (r) => {
      qc.setQueryData(['music', 'settings'], r);
      enqueueSnackbar(r.primaryScript === 'latn' ? 'Uygulamada önce Latin yazı görünecek' : 'Uygulamada önce Kiril yazı görünecek', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });
  return (
    <Paper variant="outlined" sx={{ px: 2.5, py: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h2" fontWeight={700}>Uygulamada önce görünen yazı</Typography>
          <Typography variant="body2" color="text.secondary">
            Şarkı adları ve sözler önce bu yazıyla açılır. Yalnız bir yazısı girilmiş şarkı o yazıyla görünür.
          </Typography>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={data?.primaryScript ?? null} disabled={!canEdit || !data || save.isPending}
          aria-label="Önce görünen yazı" sx={{ flexShrink: 0 }}
          onChange={(_, v: Script | null) => v && v !== data?.primaryScript && save.mutate(v)}>
          <ToggleButton value="latn" sx={{ px: 2 }}>Latin</ToggleButton>
          <ToggleButton value="cyrl" sx={{ px: 2 }}>Kiril</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
    </Paper>
  );
}

export default function NartMusicOverview() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['music', 'overview'], queryFn: musicService.overview });
  const { canSongs, canAlbumUpload, canSeeListening, canPrimaryScript } = useMusicCaps();
  const listening = useQuery({ queryKey: ['music', 'listening', DAYS], queryFn: () => listeningService.overview(DAYS), enabled: !!data && canSeeListening });
  const o = listening.data;
  const published = data?.works.published ?? 0;
  const drafts = data?.works.draft ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="NartMusic Genel Bakış"
        subtitle="Bekleyen işler, dinlenme ve son eklenen şarkılar."
        actions={canSongs ? (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {canAlbumUpload ? <Button variant="outlined" startIcon={<AlbumIcon />} component={RouterLink} to="/music/albums/yeni">Albüm Yükle</Button> : null}
            <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/music/works?yeni=1">Şarkı Ekle</Button>
          </Stack>
        ) : null}
      />

      {error ? <LoadError error={error} retry={refetch} /> : isLoading || !data ? (
        <Stack spacing={2} aria-busy="true"><Skeleton variant="rounded" height={96} /><Skeleton variant="rounded" height={360} /></Stack>
      ) : (
        <Stack spacing={2}>
          <Figures items={[
            { label: 'Yayındaki şarkı', value: published, note: drafts ? `${n(drafts)} şarkı taslakta` : 'Taslakta şarkı yok' },
            ...(canSeeListening ? [{ label: `Dinleyen kişi, ${DAYS} gün`, value: o ? o.listeners : '…', note: o ? versus(o.listeners, o.previousListeners, DAYS) : undefined },
            { label: `Dinleme, ${DAYS} gün`, value: o ? o.plays : '…', note: o ? versus(o.plays, o.previousPlays, DAYS) : undefined },
            { label: `Dinleme süresi, ${DAYS} gün`, value: o ? fmtMinutes(o.minutes) : '…', note: o ? versus(o.minutes, o.previousMinutes, DAYS) : undefined }] : []),
          ]} />
          <Box sx={{
            display: 'grid', gap: 2,
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' },
            // Çok geniş ekranda dört bölüm yan yana; içerik ekranın yarısında kalmaz.
            '@media (min-width: 2200px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr)' },
          }}>
            <Todos drafts={drafts} />
            {canSeeListening ? <Panel title="Gün gün dinleme süresi" note={`Son ${DAYS} gün`}
              action={<Button size="small" component={RouterLink} to={`/music/listening?gun=${DAYS}`}>Ayrıntılar</Button>}>
              {listening.error ? <LoadError error={listening.error} retry={listening.refetch} />
                : o ? <MinutesByDay height={320} rows={o.daily} days={o.days} detail={(r) => `${n(r.listeners)} kişi, ${n(r.plays)} dinleme`} />
                  : <Skeleton variant="rounded" height={320} />}
            </Panel> : null}
            <TopSongs />
            <RecentSongs />
          </Box>
          <PrimaryScript canEdit={canPrimaryScript} />
        </Stack>
      )}
    </PageContainer>
  );
}
