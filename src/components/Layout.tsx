import { useOwnedEvents } from '../hooks/useEventData';
import OwnedEventIcon from '@mui/icons-material/EventOutlined';
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
    Alert,
    Box,
    CssBaseline,
    Drawer,
    Typography,
    useTheme,
    ThemeProvider,
    Avatar,
    alpha,
    Tooltip,
    IconButton,
} from '@mui/material';
import {
    ExitToApp as LogoutIcon,
    Menu as MenuIcon,
    Search as SearchIcon,
    SwapHoriz as SwapIcon,
} from '@mui/icons-material';
import { useAuth } from '../hooks/useAuth';
import { useAttention } from '../hooks/useAttention';
import { useRole } from '../hooks/useRole';
import { useDefaultEvent } from '../hooks/useDefaultEvent';
import SidebarNav from './SidebarNav';
import AttentionBell from './shell/AttentionBell';
import GlobalSearch from './shell/GlobalSearch';
import PageBoundary from './shell/PageBoundary';
import SectionTabs from './shell/SectionTabs';
import { matchNav, tabPaths } from '../config/nav/lookup';
import { nb } from '../theme/nbBrand';
import { theme as baseTheme } from '../theme/index';
import { nbTheme } from '../theme/nbTheme';
import type { NavItem } from '../config/nav/types';
import { routePermissions } from '../config/permissions';
import { roleLabel } from '../utils/adminLabels';
import { workspaceForPath, workspacesForRoles, WORKSPACES, type Workspace } from '../config/workspaces';
import { useWorkspaceStore } from '../store/workspaceStore';

/**
 * Sidebar genişliği.
 *
 * 236px, prototipteki ölçü. 260'tan indi: menü etiketlerinin en uzunu
 * ("Paylaşım Analitikleri") 236'ya sığıyor, aradaki 24px yalnız içerik
 * alanından çalınmış boşluktu.
 */
const DRAWER_W = 236;

/** Kapalı sekmeleri çıkarır; satırın kendi sayfası kapalıysa ilk açık sekmeye götürür. */
function withOpenTabs(item: NavItem, canAccess: (path: string) => boolean): NavItem {
    if (!item.tabs) return item;
    const tabs = item.tabs.filter((t) => canAccess(t.path));
    if (canAccess(item.path) || !tabs.length) return { ...item, tabs };
    return { ...item, path: tabs[0].path, text: tabs.length === 1 ? tabs[0].text : item.text, tabs };
}

/** Kullanıcı satırında rolün adı; yalnız tek tek yetki verilmişse genel bir ad. */
const roleSummary = (roles: string[]) => {
    const known = roles.map(roleLabel).filter((label, i) => label !== roles[i]);
    return known.join(', ') || 'Panel Yetkilisi';
};

interface LayoutShellProps {
    workspace: Workspace;
    /** Kullanıcı birden fazla panele girebiliyorsa üstte değiştirici çıkar. */
    canSwitch: boolean;
}

/**
 * Kabuk, hangi panelde olduğunu adresten öğrenir ve navigasyonunu
 * workspace'ten alır. Eskiden 160 satırlık nav dizisi bu dosyanın içindeydi
 * ve iki dünyanın menüsü tek listede iç içeydi.
 */
export default function Layout() {
    const location = useLocation();
    const { roles } = useRole();

    const workspace = useMemo(
        () => workspaceForPath(location.pathname),
        [location.pathname],
    );
    const canSwitch = useMemo(
        () => workspacesForRoles(roles).length > 1,
        [roles],
    );

    return (
        <ThemeProvider theme={workspace.id === 'nartbusiness' ? nbTheme : baseTheme}>
            <LayoutShell workspace={workspace} canSwitch={canSwitch} />
        </ThemeProvider>
    );
}

function LayoutShell({ workspace, canSwitch }: LayoutShellProps) {

    const [mobileOpen, setMobileOpen] = useState(false);

    const theme = useTheme();
    const navigate = useNavigate();
    const location = useLocation();
    const { roles, userName, isAdmin, isOrganizer, canAccess, can, hasRole, isReadOnly } = useRole();
    const { logout } = useAuth();
    // Bekleyen işler: menüdeki sayılar, zil ve Kontrol Paneli aynı listeyi okur.
    const attention = useAttention(!location.pathname.startsWith('/my-events'));
    const badgeCounts = attention.badges;
    const [searchOpen, setSearchOpen] = useState(false);
    const setLastWorkspace = useWorkspaceStore((st) => st.setLastWorkspace);

    // Organizator için aktif etkinlik sayısı (sidebar context indicator)
    // Etkinlik bağlamı yalnız NartGo'da anlamlı; NB'de istek bile atılmaz.
    // Yöneticide yüzlerce etkinlik var; "Etkinlikler" zaten menünün başında, kısayol yalnız düzenleyene çıkar.
    const showEventContext = workspace.id === 'nartgo' && isOrganizer && !isAdmin;
    const { events, defaultEventId } = useDefaultEvent({ enabled: showEventContext });

    const owned = useOwnedEvents(!isAdmin && !isOrganizer);
    const hasOwnedEvents = !!owned.data?.length && !isAdmin && !isOrganizer;
    const visibleSections = useMemo(() => {
        const sections: Workspace['nav'] = hasOwnedEvents
            ? [...workspace.nav, { title: 'Etkinliklerim', icon: <OwnedEventIcon />, items: [{ text: 'Etkinliklerim', icon: <OwnedEventIcon />, path: '/my-events' }] }]
            : workspace.nav;
        return sections
            .map((s) => ({
                ...s,
                // Menü satırı: rol listesi (varsa) ya da panelden verilen yetki; ikisi de yoksa görünmez.
                items: s.items
                    .filter((item) => {
                        const byRole = [s.allowedRoles, item.allowedRoles].every((list) => !list?.length || hasRole(...list)) && canAccess(item.path);
                        return isAdmin || byRole || tabPaths(item).some((p) => can(...routePermissions(p)));
                    })
                    .map((item) => withOpenTabs(item, canAccess)),
            }))
            .filter((s) => s.items.length > 0);
    }, [canAccess, can, hasRole, isAdmin, workspace.nav, hasOwnedEvents]);

    const here = useMemo(() => matchNav(visibleSections, location.pathname), [visibleSections, location.pathname]);
    const activePath = here.item?.path ?? '';
    const tabs = here.detail ? [] : here.item?.tabs ?? [];

    useEffect(() => {
        document.title = here.title === 'NartGo Paneli' ? here.title : `${here.title} | NartGo Paneli`;
    }, [here.title]);

    // `data-edit`, `data-admin` ve `data-people` (kullanıcı sayfasına giden) düğmeler, yetkisi olmayanda görünmez; menü ve pencereler dahil.
    const readOnly = canAccess(location.pathname) && isReadOnly(location.pathname);
    const noPeople = !canAccess('/users');
    useEffect(() => {
        document.body.toggleAttribute('data-readonly', readOnly);
        document.body.toggleAttribute('data-limited', !isAdmin);
        document.body.toggleAttribute('data-no-people', noPeople);
        return () => ['data-readonly', 'data-limited', 'data-no-people'].forEach((name) => document.body.removeAttribute(name));
    }, [readOnly, isAdmin, noPeople]);

    const isZenMode = location.pathname.includes('seat-map') && new URLSearchParams(location.search).get('zen') === 'true';
    // Kendi tam ekran düzenini taşıyan sayfalar: kenar boşluğu ve genişlik sınırı yok.
    const fullBleed = ['seat-map', 'heritage/locations', 'editors-desk', 'editor-masasi'].some((p) => location.pathname.includes(p));
    // Çok geniş ekranı kendi düzeniyle dolduran sayfalar; kenar boşluğu kalır.
    const wide = /^\/music(\/works\/[^/]+)?$/.test(location.pathname) && location.pathname !== '/music/works/aktar';

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.defaultPrevented) { e.preventDefault(); setSearchOpen(true); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const initials = userName
        ? userName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
        : 'N';

    const handleNav = (path: string) => {
        navigate(path);
        setMobileOpen(false);
    };

    // Değiştirici iki panel varsayar; ikiden fazlası olursa burası
    // bir menüye dönüşmeli.
    const otherWorkspace = WORKSPACES.find((w) => w.id !== workspace.id) ?? workspace;

    const handleWorkspaceSwitch = () => {
        setLastWorkspace(otherWorkspace.id);
        navigate(otherWorkspace.defaultPath);
        setMobileOpen(false);
    };

    const handleLogout = async () => {
        try { await logout(); } catch { /* */ }
    };

    // ─── Sidebar content  ─────
    const sidebar = (
        <Box sx={{
            height: '100%', display: 'flex', flexDirection: 'column',
            bgcolor: workspace.sidebarBg,
            color: 'white',
            overflow: 'hidden',
        }}>
            {/* Brand */}
            <Box sx={{
                px: 2.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5,
                borderBottom: '1px solid rgba(255,255,255,0.08)',
            }}>
                <Box sx={{
                    width: 32, height: 32, borderRadius: '50%',
                    bgcolor: nb.goldSoft,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: workspace.sidebarBg, fontWeight: 800,
                    fontSize: workspace.monogram.length > 1 ? 12 : 14,
                }}>
                    {workspace.monogram}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.2, color: 'white' }} noWrap>
                        {workspace.name}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: 'rgba(255,255,255,0.6)' }} noWrap>
                        {workspace.tagline}
                    </Typography>
                </Box>
            </Box>

            {/* Context Indicator — aktif etkinlik sayısı */}
            {showEventContext && events.length > 0 && (
                <Box
                    onClick={() => {
                        if (defaultEventId) {
                            handleNav(`/events/${defaultEventId}`);
                        } else {
                            handleNav('/events');
                        }
                    }}
                    sx={{
                        mx: 1.5, mt: 1.5, px: 1.5, py: 1,
                        borderRadius: 1.5,
                        cursor: 'pointer',
                        bgcolor: 'rgba(201,162,39,0.08)',
                        border: '1px solid rgba(201,162,39,0.2)',
                        '&:hover': { bgcolor: 'rgba(201,162,39,0.14)' },
                    }}
                >
                    <Typography sx={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', fontWeight: 500 }}>
                        {events.length === 1 ? 'Aktif Etkinlik' : `${events.length} Etkinlik`}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: nb.goldSoft, fontWeight: 600, mt: 0.3 }} noWrap>
                        {events.length === 1 ? events[0].name : 'Etkinlikleri Yönet'}
                    </Typography>
                </Box>
            )}

            <SidebarNav sections={visibleSections} activePath={activePath} badges={badgeCounts} notes={attention.badgeNotes} onNavigate={() => setMobileOpen(false)} />

            {/* User footer */}
            <Box sx={{ borderTop: '1px solid rgba(255,255,255,0.08)', p: 1.5 }}>
                <Box sx={{
                    display: 'flex', alignItems: 'center', gap: 1.5,
                    p: 1, borderRadius: 1.5,
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                }}>
                    <Avatar sx={{
                        width: 34, height: 34, fontSize: 13, fontWeight: 700,
                        bgcolor: 'rgba(201,162,39,0.15)',
                        color: nb.goldSoft,
                    }}>
                        {initials}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, color: 'white' }} noWrap>
                            {userName || 'Admin'}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: 'rgba(255,255,255,0.6)' }} noWrap>
                            {isAdmin ? 'Yönetici' : roleSummary(roles)}
                        </Typography>
                    </Box>
                    <Tooltip title="Çıkış Yap">
                        <IconButton
                            size="small"
                            onClick={handleLogout}
                            aria-label="Çıkış yap"
                            sx={{
                                color: 'rgba(255,255,255,0.6)',
                                '&:hover': { color: theme.palette.error.light, bgcolor: 'rgba(239,68,68,0.1)' },
                            }}
                        >
                            <LogoutIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Box>
        </Box>
    );

    // ─── Layout ──────────────────────────────────────
    return (
        <Box sx={{ display: 'flex' }}>
            <CssBaseline />

            <Box
                component="header"
                sx={{
                    position: 'fixed',
                    top: 0,
                    left: isZenMode ? 0 : { xs: 0, sm: DRAWER_W },
                    right: 0,
                    height: 64,
                    zIndex: theme.zIndex.appBar,
                    display: isZenMode ? 'none' : 'flex',
                    alignItems: 'center',
                    px: 2.5,
                    gap: 2,
                    background: theme.palette.background.paper,
                    borderBottom: `1px solid ${theme.palette.divider}`,
                }}
            >
                {/* Mobile hamburger */}
                <IconButton
                    onClick={() => setMobileOpen(!mobileOpen)}
                    aria-label="Menüyü aç"
                    sx={{ display: { sm: 'none' }, color: theme.palette.text.primary }}
                >
                    <MenuIcon />
                </IconButton>

                {/* Sayfanın adı içeride başlıkta; burada yalnız nerede olduğu ve geri dönüş yolu. */}
                <Box component="nav" aria-label="Konum" sx={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 1, fontSize: 14, color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                    {here.section && here.section.title !== here.item?.text && <span>{here.section.title}</span>}
                    {here.detail && here.item && (
                        <>
                            {here.section && here.section.title !== here.item.text && <span aria-hidden>/</span>}
                            <Box component={RouterLink} to={here.item.path} sx={{ color: 'primary.main', fontWeight: 600, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                                {here.item.text}
                            </Box>
                        </>
                    )}
                </Box>

                <Box sx={{ flex: 1 }} />

                {/* Workspace değiştirici — yalnız iki panele de yetkisi olanda.
                    Tek yetkisi olan için anlamsız bir kontrol olurdu. */}
                {canSwitch && (
                    <Tooltip title={`${otherWorkspace.name} paneline geç`}>
                        <Box
                            component="button"
                            type="button"
                            onClick={handleWorkspaceSwitch}
                            aria-label={`${otherWorkspace.name} paneline geç`}
                            sx={{
                                display: { xs: 'none', sm: 'flex' },
                                alignItems: 'center', gap: 0.75,
                                px: 1.25, py: 0.625,
                                borderRadius: 2,
                                cursor: 'pointer',
                                font: 'inherit', fontFamily: 'inherit',
                                bgcolor: 'transparent',
                                border: `1px solid ${theme.palette.divider}`,
                                color: theme.palette.text.secondary,
                                transition: 'all 0.15s',
                                '&:hover': {
                                    borderColor: theme.palette.primary.main,
                                    color: theme.palette.primary.main,
                                    bgcolor: alpha(theme.palette.primary.main, 0.04),
                                },
                                '&:focus-visible': {
                                    outline: `2px solid ${theme.palette.primary.main}`,
                                    outlineOffset: 2,
                                },
                            }}
                        >
                            <SwapIcon sx={{ fontSize: 15 }} />
                            <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                                {otherWorkspace.name}
                            </Typography>
                        </Box>
                    </Tooltip>
                )}

                <Box component="button" type="button" onClick={() => setSearchOpen(true)} aria-label="Panelde ara" sx={{
                    font: 'inherit', bgcolor: 'background.default', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 1, height: 36,
                    width: { xs: 36, md: 280 }, px: { xs: 0, md: 1.5 }, justifyContent: { xs: 'center', md: 'flex-start' },
                    borderRadius: 1.5, border: 1, borderColor: 'divider', color: 'text.secondary',
                    '&:hover': { borderColor: 'primary.main' },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}>
                    <SearchIcon sx={{ fontSize: 18 }} />
                    <Box component="span" sx={{ display: { xs: 'none', md: 'block' }, flex: 1, textAlign: 'left', fontSize: 13 }}>Panelde ara</Box>
                    <Box component="span" sx={{ display: { xs: 'none', md: 'block' }, fontSize: 12 }}>⌘K</Box>
                </Box>

                <AttentionBell attention={attention} />
            </Box>

            {/* Sidebar */}
            <Box
                sx={{
                    width: isZenMode ? 0 : { sm: DRAWER_W },
                    flexShrink: { sm: 0 },
                    ...(isZenMode && { display: 'none' }),
                }}
            >
                {/* Mobile */}
                <Drawer
                    variant="temporary"
                    open={mobileOpen}
                    onClose={() => setMobileOpen(false)}
                    ModalProps={{ keepMounted: true }}
                    sx={{
                        display: { xs: 'block', sm: 'none' },
                        '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_W, borderRight: 'none' },
                    }}
                >
                    {sidebar}
                </Drawer>

                {/* Desktop */}
                <Drawer
                    variant="permanent"
                    sx={{
                        display: { xs: 'none', sm: 'block' },
                        '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_W, borderRight: `1px solid ${theme.palette.divider}` },
                    }}
                    open
                >
                    {sidebar}
                </Drawer>
            </Box>

            {/* Main content */}
            <Box
                component="main"
                sx={{
                    flexGrow: 1,
                    p: fullBleed ? 0 : 3,
                    width: isZenMode ? '100vw' : { sm: `calc(100% - ${DRAWER_W}px)` },
                    minHeight: isZenMode ? '100vh' : 'calc(100vh - 56px)',
                    mt: isZenMode ? 0 : '64px',
                    maxWidth: fullBleed || wide ? 'none' : '1600px',
                    minWidth: 0,
                    // `hidden` kabı kaydırma alanına çevirir ve sabit kalması gereken çubuklar sabitlenmez.
                    overflowX: location.pathname.startsWith('/music') ? 'clip' : 'hidden',
                }}
            >
                {!isZenMode && tabs.length > 1 && <SectionTabs tabs={tabs} active={location.pathname} badges={badgeCounts} flush={fullBleed} />}
                {/* Adres değişince hata ve yükleme durumu sıfırlanır; menü yerinde kalır. */}
                {readOnly && !fullBleed && <Alert severity="info" sx={{ mb: 2 }}>Bu bölümü yalnız görüntüleyebilirsiniz.</Alert>}
                <PageBoundary key={location.pathname}><Outlet /></PageBoundary>
            </Box>
            <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} sections={visibleSections} />
        </Box>
    );
}
