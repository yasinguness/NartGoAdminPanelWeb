import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Avatar, Box, Button, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { au } from '../../theme/adminUsers';
import { profileViewService, type ProfileViewer, type ProfileViews, type ProfileViewSource } from '../../services/user/profileViewService';
import { apiMessage, initials, timeAgo } from './userFormat';

/** Kullanıcı detayı › Profilini Görüntüleyenler. Yalnız yönetici görür; kullanıcıya bildirim gitmez. */

const PERIODS = [7, 30, 90] as const;

const SOURCE: Record<ProfileViewSource, string> = {
  ROOM: 'Sohbet odasından', VILLAGE: 'Köy sayfasından', NARTLIVE: "NartLive'dan", SEARCH: 'Aramadan',
  FEED: 'Akıştan', EVENT: 'Etkinlikten', CHAT: 'Mesajlardan', OTHER: '',
};

const card = { bgcolor: au.surface, border: `1px solid ${au.border}`, borderRadius: '18px' } as const;

function sourceText(v: ProfileViewer): string {
  if (!v.source) return '';
  return v.sourceLabel ? `${v.sourceLabel} · ${SOURCE[v.source]}` : SOURCE[v.source];
}

const fullDate = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const dayLabel = (from: string, offset: number) => {
  const d = new Date(`${from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
};

function DailyBars({ data }: { data: ProfileViews }) {
  const max = Math.max(1, ...data.daily);
  return (
    <Box>
      <Stack direction="row" alignItems="flex-end" gap={data.daily.length > 40 ? '2px' : '4px'} sx={{ height: 72 }}
        role="img" aria-label={`Son ${data.days} günde günlük bakan kişi sayısı, en çok ${Math.max(0, ...data.daily)}`}>
        {data.daily.map((n, i) => (
          <Tooltip key={i} title={`${dayLabel(data.from, i)}: ${n} kişi`} arrow disableInteractive>
            <Box sx={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', '&:hover > div': { bgcolor: n ? au.primaryDark : au.inputBorder } }}>
              <Box sx={{ width: '100%', maxWidth: 28, mx: 'auto', height: n ? `${Math.max(8, (n / max) * 100)}%` : 3, bgcolor: n ? au.primary : au.border, borderRadius: n ? '3px 3px 0 0' : 1 }} />
            </Box>
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.75, fontSize: 12, color: au.muted }}>
        <span>{dayLabel(data.from, 0)}</span>
        <span>Bugün</span>
      </Stack>
    </Box>
  );
}

function ViewerRow({ v }: { v: ProfileViewer }) {
  const name = v.name || v.email;
  const detail = [v.name ? v.email : null, sourceText(v)].filter(Boolean).join(' · ');
  const body = (
    <>
      <Avatar src={v.avatarUrl ?? undefined} alt="" sx={{ width: 44, height: 44, bgcolor: au.avatarSoft, color: au.primary, fontSize: 15, fontWeight: 700 }}>
        {initials(name) || undefined}
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 700, color: au.text }}>{name}</Typography>
        <Typography noWrap sx={{ fontSize: 13, color: au.muted }}>{detail}</Typography>
      </Box>
      <Box sx={{ textAlign: 'right', flex: 'none' }}>
        <Tooltip title={fullDate(v.lastViewedAt)} arrow>
          <Typography component="span" sx={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: au.textSoft }}>{timeAgo(v.lastViewedAt)}</Typography>
        </Tooltip>
        <Typography sx={{ fontSize: 12.5, color: v.days > 1 ? au.primary : au.muted, fontWeight: v.days > 1 ? 600 : 400 }}>
          {v.days > 1 ? `${v.days} ayrı gün` : '1 gün'}
        </Typography>
      </Box>
    </>
  );
  const sx = { display: 'flex', alignItems: 'center', gap: 1.75, px: 2.5, py: 1.5, borderTop: `1px solid ${au.borderSoft}`, textDecoration: 'none' } as const;
  // Silinmiş hesabın detayı yok; satır görünür ama tıklanmaz.
  return v.userId ? (
    <Box component={RouterLink} to={`/users/${v.userId}`} sx={{ ...sx, '&:hover': { bgcolor: au.surfaceSoft }, '&:focus-visible': { outline: `2px solid ${au.primary}`, outlineOffset: -2 } }}>{body}</Box>
  ) : <Box sx={sx}>{body}</Box>;
}

export default function UserProfileViewers({ userId }: { userId: string }) {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<ProfileViews | null>(null);
  const [items, setItems] = useState<ProfileViewer[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState(false);
  // Süre hızlı değiştirilirse geç gelen eski cevap yenisinin üstüne yazmasın.
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setData(null); setItems([]); setPage(0); setMore(false); setError(null); setMoreError(false);
    try {
      const r = await profileViewService.list(userId, days, 0);
      if (mine !== seq.current) return;
      setData(r); setItems(r.items);
    } catch (e) {
      if (mine !== seq.current) return;
      const status = (e as { response?: { status?: number } })?.response?.status;
      setError(status === 403 ? 'Bu listeyi yalnız yöneticiler görebilir.' : apiMessage(e) ?? 'Liste alınamadı.');
    }
  }, [userId, days]);

  useEffect(() => { const s = seq; void load(); return () => { s.current++; }; }, [load]);

  const loadMore = async () => {
    const mine = seq.current;
    setMore(true); setMoreError(false);
    try {
      const r = await profileViewService.list(userId, days, page + 1);
      if (mine !== seq.current) return;
      // Bu arada yeni bakan olduysa sayfa kayar; aynı kişi iki kez yazılmasın.
      setItems((old) => [...old, ...r.items.filter((n) => !old.some((o) => o.email === n.email))]);
      setData((d) => (d ? { ...d, hasMore: r.hasMore } : d));
      setPage((p) => p + 1);
    } catch {
      if (mine === seq.current) setMoreError(true);
    } finally {
      if (mine === seq.current) setMore(false);
    }
  };

  const stat = (value: number | undefined, label: string) => (
    <Box>
      <Typography sx={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, color: au.text }}>
        {value === undefined ? <Skeleton width={48} /> : value.toLocaleString('tr-TR')}
      </Typography>
      <Typography sx={{ fontSize: 13, color: au.muted }}>{label}</Typography>
    </Box>
  );

  return (
    <Stack spacing={2.5} sx={{ px: 3 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2} flexWrap="wrap">
        <Box>
          <Typography component="h2" sx={{ fontSize: 17, fontWeight: 700, color: au.text }}>Profilini görüntüleyenler</Typography>
          <Typography sx={{ fontSize: 13, color: au.muted }}>Yalnız yöneticiler görür. Listeyi açmanız işlem kaydına yazılır.</Typography>
        </Box>
        <ToggleButtonGroup exclusive size="small" value={days} onChange={(_, v: number | null) => { if (v) setDays(v); }} aria-label="Süre"
          sx={{ '& .MuiToggleButton-root': { px: 1.75, minHeight: 38, textTransform: 'none', fontWeight: 600, color: au.textSoft },
            '& .Mui-selected': { bgcolor: `${au.primaryTintStrong} !important`, color: `${au.primary} !important` } }}>
          {PERIODS.map((d) => <ToggleButton key={d} value={d}>{d} gün</ToggleButton>)}
        </ToggleButtonGroup>
      </Stack>

      {error ? (
        <Box sx={{ ...card, p: 4, textAlign: 'center' }}>
          <Typography sx={{ color: au.textSoft, mb: 1.5 }}>{error}</Typography>
          <Button variant="outlined" onClick={() => void load()} sx={{ textTransform: 'none', color: au.primary, borderColor: au.primaryOutline }}>Yeniden dene</Button>
        </Box>
      ) : (
        <>
          <Box sx={{ ...card, p: 2.5, display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            <Stack direction="row" gap={4}>
              {days !== 7 && stat(data?.viewersThisWeek, 'Son 7 günde bakan kişi')}
              {stat(data?.viewers, `Son ${days} günde bakan kişi`)}
            </Stack>
            <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
              {data ? <DailyBars data={data} /> : <Skeleton variant="rounded" height={92} />}
            </Box>
          </Box>

          {data?.hidden && (
            <Typography sx={{ fontSize: 13, color: au.warningText, bgcolor: au.surfaceSoft, border: `1px solid ${au.border}`, borderRadius: '12px', px: 2, py: 1.25 }}>
              Bu kullanıcı baktığı profillerde görünmemeyi seçmiş. Bu yüzden uygulamada kendi listesini göremez.
            </Typography>
          )}

          <Box sx={{ ...card, overflow: 'hidden' }}>
            {/* İlk satırın üst çizgisi kartın kenarıyla üst üste gelir. */}
            <Box sx={{ mt: '-1px' }}>
            {!data ? (
              [0, 1, 2, 3, 4].map((i) => (
                <Stack key={i} direction="row" alignItems="center" gap={1.75} sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${au.borderSoft}` }}>
                  <Skeleton variant="circular" width={44} height={44} />
                  <Box sx={{ flex: 1 }}><Skeleton width={180} /><Skeleton width={240} /></Box>
                  <Skeleton width={72} />
                </Stack>
              ))
            ) : items.length === 0 ? (
              <Box sx={{ p: 4, textAlign: 'center' }}>
                <Typography sx={{ fontWeight: 700, color: au.text }}>Son {days} günde bakan yok</Typography>
                {days < 90 && <Typography sx={{ fontSize: 13, color: au.muted, mt: 0.5 }}>Daha uzun bir süre seçebilirsiniz.</Typography>}
              </Box>
            ) : (
              items.map((v) => <ViewerRow key={v.email} v={v} />)
            )}
            </Box>
          </Box>

          {data?.hasMore && (
            <Box sx={{ textAlign: 'center' }}>
              {moreError && <Typography sx={{ fontSize: 13, color: au.danger, mb: 1 }}>Devamı alınamadı. Yeniden deneyin.</Typography>}
              <Button variant="outlined" disabled={more} onClick={() => void loadMore()}
                sx={{ minHeight: 42, px: 3, textTransform: 'none', fontWeight: 700, color: au.primary, borderColor: au.primaryOutline, borderRadius: '10px' }}>
                {more ? 'Yükleniyor…' : `Daha fazla göster (${Math.max(0, data.viewers - items.length)} kişi)`}
              </Button>
            </Box>
          )}

          <Typography sx={{ fontSize: 12.5, color: au.muted }}>
            Kayıtlar 90 gün saklanır. Aynı kişi aynı gün bir kez sayılır. Baktığı profillerde görünmemeyi seçenler kaydedilmez.
          </Typography>
        </>
      )}
    </Stack>
  );
}
