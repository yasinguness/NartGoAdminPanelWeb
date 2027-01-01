import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Chip,
  Divider,
  InputAdornment,
  ListItemText,
  Avatar,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Close as CloseIcon, MoreVert as MoreIcon, Search as SearchIcon, Tune as TuneIcon, BookmarkBorder as BookmarkIcon } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { PageContainer, PageHeader } from '../components/Page';
import UserPeek from './Users/UserPeek';
import { au } from '../theme/adminUsers';
import { userService } from '../services/user/userService';
import { SavedView, UserRow, UserSearchResult, UserStats, userSearchService } from '../services/user/userSearchService';
import UserFilterDrawer from './Users/UserFilterDrawer';
import { ProfileBar, StatusBadge } from './Users/userUi';
import { apiMessage, initials, timeAgo } from './Users/userFormat';
import PasswordDialog from './Users/PasswordDialog';
import { useRole } from '../hooks/useRole';
import CreateUserDialog from './Users/CreateUserDialog';
import UserSelectionDialog from './Notifications/components/UserSelectionDialog';
import {
  activeChips,
  AGE_LABEL,
  drawerCount,
  emptyFilters,
  filtersFromParams,
  filtersToParams,
  monthStart,
  serverQuery,
  SORT_LABEL,
  STATUS_LABEL,
  TYPE_LABEL,
  UserFilters,
} from './Users/userFilters';

/**
 * Admin › Kullanıcılar (docs/plan/admin-kullanicilar.md, tasarım ekran 1).
 * Süzgeç durumu URL'de; sıralama ve sayfalama sunucuda. Memleket ve sülale süzgeçleri sunucuda kayda yazılır.
 */

const PAGE_SIZE = 25;

const fmtNum = (n?: number | null) => (n ?? 0).toLocaleString('tr-TR');

const COLS = '44px minmax(220px, 2.2fr) 90px 100px minmax(170px, 1.6fr) 110px 70px 130px 110px 44px';

export default function Users() {
  const navigate = useNavigate();
  const { isAdmin } = useRole();
  const [passwordTarget, setPasswordTarget] = useState<UserRow | null>(null);
  const { enqueueSnackbar } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const page = Math.max(Number(params.get('page')) || 1, 1);

  const [search, setSearch] = useState(filters.q ?? '');
  const [result, setResult] = useState<UserSearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [views, setViews] = useState<SavedView[]>([]);
  const [selected, setSelected] = useState<Map<string, UserRow>>(new Map());
  const [drawer, setDrawer] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [sortEl, setSortEl] = useState<HTMLElement | null>(null);
  const [rowMenu, setRowMenu] = useState<{ el: HTMLElement; row: UserRow } | null>(null);
  const [dialog, setDialog] = useState<null | 'export' | 'block' | 'tag' | 'notify' | 'create' | 'view'>(null);
  const [blockTargets, setBlockTargets] = useState<UserRow[]>([]);
  const [text, setText] = useState('');
  const [includePhone, setIncludePhone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moreEl, setMoreEl] = useState<HTMLElement | null>(null);
  const [viewEl, setViewEl] = useState<HTMLElement | null>(null);
  const [peek, setPeek] = useState<UserRow | null>(null);

  const apply = useCallback(
    (f: UserFilters, keepPage = false) => {
      const next = filtersToParams(f);
      if (keepPage && page > 1) next.page = String(page);
      setParams(next);
    },
    [setParams, page],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setResult(await userSearchService.search(serverQuery(filters), page - 1, PAGE_SIZE));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    userSearchService.stats().then(setStats).catch(() => {});
    userSearchService.views().then(setViews).catch(() => {});
  }, []);

  // Arama kutusu URL'ye gecikmeli yazılır.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.q ?? '') !== search.trim()) apply({ ...filters, q: search.trim() || undefined });
    }, 400);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = result?.items ?? [];
  const chips = activeChips(filters);
  const allOnPage = items.length > 0 && items.every((r) => selected.has(r.id));
  const set = (patch: Partial<UserFilters>) => apply({ ...filters, ...patch });

  const toggleRow = (r: UserRow) =>
    setSelected((m) => {
      const n = new Map(m);
      if (n.has(r.id)) n.delete(r.id);
      else n.set(r.id, r);
      return n;
    });

  const toggleAll = () =>
    setSelected((m) => {
      const n = new Map(m);
      if (allOnPage) items.forEach((r) => n.delete(r.id));
      else items.forEach((r) => n.set(r.id, r));
      return n;
    });

  const detailHref = (id: string) => `/users/${id}?${new URLSearchParams(filtersToParams(filters)).toString()}`;

  const syncKeycloak = async () => {
    setSyncing(true);
    try {
      const r = await userService.syncKeycloakStatuses();
      enqueueSnackbar(`${r.updatedCount} kullanıcının durumu güncellendi`, { variant: 'success' });
      load();
    } catch {
      enqueueSnackbar('Hesap durumları eşitlenemedi', { variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const doExport = async () => {
    if (text.trim().length < 5) return;
    setBusy(true);
    try {
      const blob = await userSearchService.exportCsv(serverQuery(filters), text.trim(), includePhone);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kullanicilar-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setDialog(null);
    } catch {
      enqueueSnackbar('Dışa aktarılamadı', { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const exportSelected = () => {
    // Seçililer: aynı uç, kimlik listesiyle değil süzgeçle çalışır; seçili sayısı küçükse CSV istemcide üretilir.
    const rows = [...selected.values()];
    const header = 'Ad Soyad,E-posta,Durum,Hesap,Köy,İl,Konum (il),Yaş aralığı,Profil %,Son giriş\n';
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const body = rows
      .map((r) => [r.name, r.email, STATUS_LABEL[r.status] ?? r.status, TYPE_LABEL[r.accountType] ?? r.accountType, r.village?.name ?? '',
        r.village?.province ?? r.hometownCity ?? '', r.currentCity ?? '', AGE_LABEL[r.ageBand] ?? '', r.profileScore, r.lastLoginAt ?? ''].map(esc).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob(['﻿' + header + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `secili-kullanicilar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runBulk = async (action: 'block' | 'unblock' | 'tag', targets: UserRow[]) => {
    setBusy(true);
    try {
      if (!isAdmin && action !== 'tag') {
        await userSearchService.setBlocked(targets[0].id, action === 'block', text.trim());
        enqueueSnackbar(action === 'block' ? 'Kullanıcı engellendi' : 'Engel kaldırıldı', { variant: 'success' });
        setDialog(null);
        load();
        return;
      }
      const r = await userSearchService.bulk(targets.map((t) => t.id), action, action === 'tag' ? { tag: text.trim() } : { reason: text.trim() });
      enqueueSnackbar(`${r.ok} başarılı · ${r.skipped} atlandı · ${r.failed.length} hatalı`, { variant: r.failed.length ? 'warning' : 'success' });
      setDialog(null);
      setSelected(new Map());
      load();
    } catch (e) {
      enqueueSnackbar(apiMessage(e) ?? 'İşlem yapılamadı', { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const saveView = async () => {
    if (!text.trim()) return;
    try {
      await userSearchService.saveView(text.trim(), filtersToParams(filters));
      setViews(await userSearchService.views());
      setDialog(null);
      enqueueSnackbar('Filtre kaydedildi', { variant: 'success' });
    } catch {
      enqueueSnackbar('Filtre kaydedilemedi', { variant: 'error' });
    }
  };

  const viewActive = (v: SavedView) => new URLSearchParams(v.filters).toString() === new URLSearchParams(filtersToParams(filters)).toString();
  const noFilters = chips.length === 0;

  const pages = Math.max(Math.ceil((result?.matched ?? 0) / PAGE_SIZE), 1);
  const openDialog = (d: typeof dialog) => {
    setText('');
    setIncludePhone(false);
    setDialog(d);
  };

  return (
    <PageContainer>
      <Stack spacing={2.5}>
        <PageHeader title="Tüm Kullanıcılar" mb={0}
          subtitle={stats ? [`${fmtNum(stats.total)} kullanıcı`, `${fmtNum(stats.active)} aktif`, stats.pending ? `${fmtNum(stats.pending)} bekleyen` : '', stats.blocked ? `${fmtNum(stats.blocked)} engelli` : '', `bu ay ${fmtNum(stats.new_this_month)} yeni`].filter(Boolean).join(' · ') : 'Kullanıcıları arayın, filtreleyin, toplu işlem yapın.'}
          actions={(
            <>
              <Button data-admin variant="contained" onClick={() => setDialog('create')}>Yeni Kullanıcı</Button>
              <IconButton aria-label="Diğer işlemler" onClick={(e) => setMoreEl(e.currentTarget)}><MoreIcon /></IconButton>
            </>
          )} />
        <Menu anchorEl={moreEl} open={!!moreEl} onClose={() => setMoreEl(null)}>
          <MenuItem data-admin onClick={() => { setMoreEl(null); openDialog('export'); }}>Bu Listeyi Dışa Aktar</MenuItem>
          <MenuItem data-admin disabled={syncing} onClick={() => { setMoreEl(null); void syncKeycloak(); }}>
            <ListItemText primary={syncing ? 'Eşitleniyor…' : 'Hesap Durumlarını Eşitle'} secondary="Giriş sistemindeki açık/kapalı bilgisini listeye işler" />
          </MenuItem>
        </Menu>

        {/* Arama ve filtre: tek satır; ayrıntılar çekmecede */}
        <Stack component="section" aria-label="Filtreler" spacing={1.25}>
          <Stack direction="row" gap={1.25} flexWrap="wrap" alignItems="center">
            <TextField size="small" placeholder="Ad, e-posta veya telefon ara" value={search} onChange={(e) => setSearch(e.target.value)}
              sx={{ flex: '1 1 280px', bgcolor: 'background.paper' }}
              inputProps={{ 'aria-label': 'Kullanıcı ara' }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                endAdornment: search ? (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="Aramayı temizle" onClick={() => setSearch('')}><CloseIcon fontSize="small" /></IconButton>
                  </InputAdornment>
                ) : undefined,
              }} />
            <TextField select size="small" label="Durum" value={filters.status.length === 1 ? filters.status[0] : ''}
              onChange={(e) => set({ status: e.target.value ? [e.target.value] : [] })}
              SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 150, bgcolor: 'background.paper' }}>
              <MenuItem value="">Tümü</MenuItem>
              {['ACTIVE', 'PENDING', 'BLOCKED'].map((k) => <MenuItem key={k} value={k}>{STATUS_LABEL[k]}</MenuItem>)}
            </TextField>
            <Button variant="outlined" onClick={() => setDrawer(true)} startIcon={<TuneIcon />} sx={{ height: 40, bgcolor: 'background.paper' }}>
              Filtreler{drawerCount(filters) > 0 ? ` (${drawerCount(filters)})` : ''}
            </Button>
            <Button variant="outlined" onClick={(e) => setViewEl(e.currentTarget)} startIcon={<BookmarkIcon />} sx={{ height: 40, bgcolor: 'background.paper' }}>
              {views.find(viewActive)?.name ?? 'Kayıtlı Filtreler'}
            </Button>
            <Menu anchorEl={viewEl} open={!!viewEl} onClose={() => setViewEl(null)}>
              <MenuItem selected={noFilters} onClick={() => { setViewEl(null); setSearch(''); apply({ ...emptyFilters(), sort: filters.sort }); }}>Tüm Kullanıcılar</MenuItem>
              <MenuItem onClick={() => { setViewEl(null); apply({ ...emptyFilters(), createdFrom: monthStart() }); }}>Bu Ay Kayıt Olanlar</MenuItem>
              <MenuItem onClick={() => { setViewEl(null); apply({ ...emptyFilters(), activity: 'never' }); }}>Hiç Giriş Yapmayanlar</MenuItem>
              {views.map((v) => (
                <MenuItem key={v.id} selected={viewActive(v)} onClick={() => { setViewEl(null); setSearch(v.filters.q ?? ''); setParams(v.filters); }}>
                  <Box sx={{ flex: 1, mr: 2 }}>{v.name}</Box>
                  <IconButton size="small" aria-label={`${v.name} filtresini sil`}
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        await userSearchService.deleteView(v.id);
                        setViews((x) => x.filter((y) => y.id !== v.id));
                      } catch {
                        enqueueSnackbar('Kayıtlı filtre silinemedi', { variant: 'error' });
                      }
                    }}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </MenuItem>
              ))}
              <Divider />
              <MenuItem disabled={noFilters} onClick={() => { setViewEl(null); openDialog('view'); }}>Bu Filtreyi Kaydet</MenuItem>
            </Menu>
          </Stack>
          {chips.length > 0 && (
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              {chips.map((c) => (
                <Chip key={c.key} label={c.label} onDelete={() => { if (c.key === 'q') setSearch(''); apply(c.remove(filters)); }} />
              ))}
              <Button size="small" onClick={() => { setSearch(''); apply({ ...emptyFilters(), sort: filters.sort }); }}>Tümünü Temizle</Button>
              {(filters.hometownProvince || filters.hometownDistrict || filters.villageId || filters.familyId) && (
                <Typography variant="caption" color="text.secondary">Memleket ve sülale filtreleri işlem geçmişine yazılır.</Typography>
              )}
            </Stack>
          )}
        </Stack>

        {/* Tablo */}
        <Box component="section" aria-label="Kullanıcılar" sx={{ bgcolor: au.surface, border: `1px solid ${au.border}`, borderRadius: 1, overflow: 'hidden' }}>
          {selected.size > 0 && (
            <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1.5} flexWrap="wrap" sx={{ px: 2.25, py: 1.75, bgcolor: au.bulkBar, color: '#fff' }}>
              <Typography sx={{ fontWeight: 700 }}>{selected.size} kullanıcı seçili</Typography>
              <Stack direction="row" gap={1} flexWrap="wrap">
                <Button data-admin onClick={() => setDialog('notify')} sx={{ height: 38, px: 1.75, bgcolor: '#fff', color: au.primary, borderRadius: '10px', fontWeight: 700, textTransform: 'none', '&:hover': { bgcolor: au.primaryTint } }}>
                  Bildirim Gönder
                </Button>
                {[
                  ['Etiketle', () => openDialog('tag')],
                  ['Seçilileri Dışa Aktar', exportSelected],
                ].map(([l, fn]) => (
                  <Button data-admin key={l as string} onClick={fn as () => void} sx={{ height: 38, px: 1.75, color: '#fff', border: `1px solid ${au.bulkBarBorder}`, borderRadius: '10px', fontWeight: 600, textTransform: 'none' }}>
                    {l as string}
                  </Button>
                ))}
                <Button data-admin onClick={() => { setBlockTargets([...selected.values()]); openDialog('block'); }}
                  sx={{ height: 38, px: 1.75, color: au.bulkDanger, border: `1px solid ${au.bulkDangerBorder}`, borderRadius: '10px', fontWeight: 600, textTransform: 'none' }}>
                  Engelle
                </Button>
                <IconButton aria-label="Seçimi temizle" onClick={() => setSelected(new Map())} sx={{ color: '#fff' }}>
                  <CloseIcon />
                </IconButton>
              </Stack>
            </Stack>
          )}

          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.25, py: 1.5, borderBottom: `1px solid ${au.borderSoft}` }}>
            <Typography sx={{ color: au.muted }} aria-live="polite">
              <Box component="strong" sx={{ color: au.text }}>{fmtNum(result?.matched)} kullanıcı</Box> eşleşiyor, toplam {fmtNum(result?.total)}
            </Typography>
            <Button onClick={(e) => setSortEl(e.currentTarget)} sx={{ color: au.primary, fontWeight: 700, textTransform: 'none' }}>
              Sırala: {SORT_LABEL[filters.sort ?? 'created']} ▾
            </Button>
            <Menu anchorEl={sortEl} open={!!sortEl} onClose={() => setSortEl(null)}>
              {Object.entries(SORT_LABEL).map(([k, l]) => (
                <MenuItem key={k} selected={(filters.sort ?? 'created') === k} onClick={() => { setSortEl(null); set({ sort: k as UserFilters['sort'] }); }}>{l}</MenuItem>
              ))}
            </Menu>
          </Stack>

          <Box sx={{ overflowX: 'auto' }}>
            <Box role="table" aria-label="Kullanıcı listesi" sx={{ minWidth: { xs: 0, md: 1060 }, '@media (max-width:899px)': {
              '& [role="row"]': { gridTemplateColumns: '40px minmax(0,1fr) 44px', px: 1 },
              '& [role="row"] > :nth-child(n+3):nth-child(-n+9)': { display: 'none' },
              '& [role="cell"] button': { minHeight: 44, minWidth: 44 },
            } }}>
              <Box role="row" sx={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', px: 2.25, py: 1.25, bgcolor: au.surfaceSoft, borderBottom: `1px solid ${au.borderSoft}`, fontSize: 12, fontWeight: 700, color: au.muted }}>
                <span role="columnheader"><Checkbox size="small" checked={allOnPage} indeterminate={!allOnPage && items.some((r) => selected.has(r.id))} onChange={toggleAll} inputProps={{ 'aria-label': 'Sayfadakilerin tümünü seç' }} /></span>
                {['Kullanıcı', 'Durum', 'Hesap', 'Memleket', 'Konum', 'Yaş', 'Profil', 'Son Giriş', ''].map((h, i) => (
                  <span role="columnheader" key={i}>{h}</span>
                ))}
              </Box>

              {loading && !result
                ? Array.from({ length: 6 }).map((_, i) => (
                    <Box key={i} sx={{ px: 2.25, py: 1.5, borderBottom: `1px solid ${au.borderSoft}` }}><Skeleton height={40} /></Box>
                  ))
                : failed
                  ? (
                    <Stack alignItems="center" spacing={1.5} sx={{ py: 6 }}>
                      <Typography>Kullanıcılar yüklenemedi.</Typography>
                      <Button variant="outlined" onClick={load} sx={{ borderRadius: '10px', textTransform: 'none' }}>Tekrar dene</Button>
                    </Stack>
                  )
                  : items.length === 0
                    ? (
                      <Stack alignItems="center" spacing={1.5} sx={{ py: 6 }}>
                        <Typography sx={{ fontWeight: 700 }}>Bu filtreyle kullanıcı yok</Typography>
                        {!noFilters && (
                          <Button variant="outlined" onClick={() => apply({ ...emptyFilters(), sort: filters.sort })} sx={{ borderRadius: '10px', textTransform: 'none' }}>
                            Filtreleri temizle
                          </Button>
                        )}
                      </Stack>
                    )
                    : items.map((r) => {
                        const isSel = selected.has(r.id);
                        return (
                          <Box key={r.id} role="row" component={RouterLink} to={detailHref(r.id)}
                            onClick={(e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setPeek(r); }}
                            sx={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', px: 2.25, py: 1.5, borderBottom: `1px solid ${au.borderSoft}`,
                              bgcolor: isSel ? au.selectedRow : 'transparent', color: au.text, textDecoration: 'none', opacity: loading ? 0.6 : 1,
                              '&:hover': { bgcolor: au.surfaceSoft }, '&:focus-visible': { outline: `2px solid ${au.primary}`, outlineOffset: -2 } }}>
                            <span role="cell" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleRow(r); }}>
                              <Checkbox size="small" checked={isSel} inputProps={{ 'aria-label': `${r.name} seç` }} />
                            </span>
                            <Stack role="cell" direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                              <Avatar src={r.imageUrl ?? undefined} alt="" sx={{ width: 40, height: 40, bgcolor: r.imageUrl ? au.avatar : au.avatarSoft, color: au.muted, fontWeight: 700, fontSize: 14 }}>
                                {initials(r.name || r.email) || undefined}
                              </Avatar>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name || '-'}</Typography>
                                <Typography sx={{ fontSize: 12.5, color: au.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.email}</Typography>
                              </Box>
                            </Stack>
                            <span role="cell"><StatusBadge status={r.status} /></span>
                            <span role="cell">{TYPE_LABEL[r.accountType] ?? r.accountType ?? '-'}</span>
                            <Box role="cell" sx={{ minWidth: 0 }}>
                              {r.village ? (
                                <>
                                  <Typography sx={{ fontWeight: 600 }}>{r.village.name}</Typography>
                                  <Typography sx={{ fontSize: 12.5, color: au.muted }}>{[r.village.district, r.village.province].filter(Boolean).join(' · ')}</Typography>
                                </>
                              ) : (
                                <Typography sx={{ color: au.placeholder }}>{r.hometownCity || 'Seçilmemiş'}</Typography>
                              )}
                            </Box>
                            <Typography role="cell" sx={{ color: r.currentCity ? au.text : au.placeholder }}>{r.currentCity || 'Bilinmiyor'}</Typography>
                            <Typography role="cell" sx={{ color: r.ageBand === 'unknown' ? au.placeholder : au.text }}>{r.ageBand === 'unknown' ? '-' : AGE_LABEL[r.ageBand] ?? r.ageBand}</Typography>
                            <span role="cell"><ProfileBar value={r.profileScore} /></span>
                            <Typography role="cell" sx={{ color: r.lastLoginAt ? au.muted : au.placeholder }}>{timeAgo(r.lastLoginAt)}</Typography>
                            <span role="cell" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                              <IconButton aria-label={`${r.name} işlemleri`} onClick={(e) => setRowMenu({ el: e.currentTarget, row: r })}>
                                <MoreIcon />
                              </IconButton>
                            </span>
                          </Box>
                        );
                      })}
            </Box>
          </Box>

          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1.5} flexWrap="wrap" sx={{ px: 2.25, py: 1.5 }}>
            <Typography sx={{ color: au.muted }}>
              {result && result.matched > 0 ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, result.matched)} / ${fmtNum(result.matched)}` : '0'}
            </Typography>
            <Stack direction="row" alignItems="center" gap={0.75}>
              <IconButton aria-label="Önceki sayfa" disabled={page <= 1} onClick={() => setParams({ ...filtersToParams(filters), page: String(page - 1) })}
                sx={{ width: 40, height: 40, border: `1px solid ${au.chipBorder}`, borderRadius: '10px' }}>‹</IconButton>
              {Array.from({ length: Math.min(pages, 5) }, (_, i) => Math.min(Math.max(page - 2, 1), Math.max(pages - 4, 1)) + i).map((n) => (
                <Button key={n} aria-current={n === page ? 'page' : undefined} onClick={() => setParams({ ...filtersToParams(filters), page: String(n) })}
                  sx={{ minWidth: 40, height: 40, borderRadius: '10px', fontWeight: 700, bgcolor: n === page ? au.primary : au.surface, color: n === page ? '#fff' : au.text,
                    border: n === page ? 0 : `1px solid ${au.chipBorder}`, '&:hover': { bgcolor: n === page ? au.primaryDark : au.surfaceSoft } }}>
                  {n}
                </Button>
              ))}
              <IconButton aria-label="Sonraki sayfa" disabled={page >= pages} onClick={() => setParams({ ...filtersToParams(filters), page: String(page + 1) })}
                sx={{ width: 40, height: 40, border: `1px solid ${au.chipBorder}`, borderRadius: '10px' }}>›</IconButton>
            </Stack>
          </Stack>
        </Box>
      </Stack>

      {/* Satır menüsü */}
      <Menu anchorEl={rowMenu?.el} open={!!rowMenu} onClose={() => setRowMenu(null)}>
        {isAdmin && <MenuItem onClick={() => { setPasswordTarget(rowMenu!.row); setRowMenu(null); }}>Şifre Değiştir</MenuItem>}
        <MenuItem onClick={() => { const r = rowMenu!.row; setRowMenu(null); navigate(detailHref(r.id)); }}>Kullanıcı Sayfasını Aç</MenuItem>
        <MenuItem data-admin onClick={() => { const r = rowMenu!.row; setRowMenu(null); setSelected(new Map([[r.id, r]])); setDialog('notify'); }}>Bildirim Gönder</MenuItem>
        <MenuItem data-admin onClick={() => { const r = rowMenu!.row; setRowMenu(null); setSelected(new Map([[r.id, r]])); openDialog('tag'); }}>Etiketle</MenuItem>
        {rowMenu?.row.status === 'BLOCKED' ? (
          <MenuItem data-edit onClick={() => { const r = rowMenu!.row; setRowMenu(null); setText(''); runBulk('unblock', [r]); }}>Engeli Kaldır</MenuItem>
        ) : (
          <MenuItem data-edit sx={{ color: au.danger }} onClick={() => { const r = rowMenu!.row; setRowMenu(null); setBlockTargets([r]); openDialog('block'); }}>Engelle</MenuItem>
        )}
      </Menu>

      <UserPeek row={peek} detailHref={detailHref} onClose={() => setPeek(null)}
        onNotify={(r) => { setPeek(null); setSelected(new Map([[r.id, r]])); setDialog('notify'); }}
        onTag={(r) => { setPeek(null); setSelected(new Map([[r.id, r]])); openDialog('tag'); }}
        onBlock={(r) => { setPeek(null); setBlockTargets([r]); openDialog('block'); }}
        onUnblock={(r) => { setPeek(null); setText(''); void runBulk('unblock', [r]); }} />
      <UserFilterDrawer open={drawer} value={filters} onClose={() => setDrawer(false)} onApply={(f) => { setDrawer(false); apply(f); }} />

      {/* Dışa aktarma: sebep zorunlu, telefon varsayılan dışarıda */}
      <Dialog open={dialog === 'export'} onClose={() => setDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Filtreye göre dışa aktar</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, color: au.muted }}>
            {fmtNum(result?.matched)} kullanıcı CSV olarak indirilir. Sebep ve filtre işlem geçmişine yazılır. Tam adres hiçbir zaman dışarı çıkmaz.
          </Typography>
          <TextField autoFocus fullWidth multiline minRows={2} label="Sebep (zorunlu)" value={text} onChange={(e) => setText(e.target.value)} />
          <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={includePhone} onChange={(e) => setIncludePhone(e.target.checked)} />} label="Telefon sütununu ekle" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Vazgeç</Button>
          <Button variant="contained" disabled={busy || text.trim().length < 5} onClick={doExport} sx={{ bgcolor: au.primary }}>İndir</Button>
        </DialogActions>
      </Dialog>

      {/* Engelleme: onay ve sebep */}
      <Dialog open={dialog === 'block'} onClose={() => setDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{blockTargets.length === 1 ? `${blockTargets[0].name} engellensin mi?` : `${blockTargets.length} kullanıcı engellensin mi?`}</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, color: au.muted }}>Engellenen kullanıcı giriş yapamaz. Sebep işlem geçmişine yazılır.</Typography>
          <TextField autoFocus fullWidth multiline minRows={2} label="Sebep (zorunlu)" value={text} onChange={(e) => setText(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Vazgeç</Button>
          <Button variant="contained" color="error" disabled={busy || text.trim().length < 5} onClick={() => runBulk('block', blockTargets)}>Engelle</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'tag'} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Etiketle</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, color: au.muted }}>{selected.size} kullanıcıya etiket eklenir. Etiketi yalnız yöneticiler görür.</Typography>
          <TextField autoFocus fullWidth label="Etiket" inputProps={{ maxLength: 40 }} value={text} onChange={(e) => setText(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Vazgeç</Button>
          <Button variant="contained" disabled={busy || !text.trim()} onClick={() => runBulk('tag', [...selected.values()])} sx={{ bgcolor: au.primary }}>Ekle</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'view'} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Filtreyi Kaydet</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2, color: au.muted }}>Seçtiğiniz filtreler adlandırılıp yalnız sizin için saklanır.</Typography>
          <TextField autoFocus fullWidth label="Filtre adı" inputProps={{ maxLength: 60 }} value={text} onChange={(e) => setText(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Vazgeç</Button>
          <Button variant="contained" disabled={!text.trim() || noFilters} onClick={saveView} sx={{ bgcolor: au.primary }}>Kaydet</Button>
        </DialogActions>
      </Dialog>

      {dialog === 'notify' && (
        <UserSelectionDialog
          open
          onClose={() => setDialog(null)}
          onSuccess={() => { setDialog(null); setSelected(new Map()); }}
          initialSelected={[...selected.values()].map((r) => ({ id: r.id, email: r.email, displayName: r.name }))}
        />
      )}

      {passwordTarget && <PasswordDialog target={passwordTarget} onClose={() => setPasswordTarget(null)} />}
      <CreateUserDialog open={dialog === 'create'} onClose={() => setDialog(null)} onCreated={(id) => { setDialog(null); navigate(`/users/${id}`); }} />
    </PageContainer>
  );
}
