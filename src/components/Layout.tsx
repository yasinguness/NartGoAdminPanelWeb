import { useOwnedEvents } from '../hooks/useEventData';
import OwnedEventIcon from '@mui/icons-material/EventOutlined';
import { useEffect, useMemo } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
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
    Notifications as NotificationsIcon,
    ExitToApp as LogoutIcon,
    Settings as SettingsIcon,
    Menu as MenuIcon,
    Search as SearchIcon,
    SwapHoriz as SwapIcon,
} from '@mui/icons-material';
import { useAuth } from '../hooks/useAuth';
import { useAdminBadgeCounts } from '../hooks/useAdminBadgeCounts';
import { usePageTracking } from '../hooks/analytics/useAnalytics';
import { useRole } from '../hooks/useRole';
import { useDefaultEvent } from '../hooks/useDefaultEvent';
import { useState } from 'react';
import SidebarNav, { focusNavSearch } from './SidebarNav';
import { nb } from '../theme/nbBrand';
import { theme as baseTheme } from '../theme/index';
import { nbTheme } from '../theme/nbTheme';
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
    const { roles, userName, isAdmin, isOrganizer, canAccess } = useRole();
    const { logout } = useAuth();
    // Sidebar "müdahale bekleyen" kuyruk sayıları (60sn polling).
    const badgeCounts = useAdminBadgeCounts(!location.pathname.startsWith('/my-events'));
    const setLastWorkspace = useWorkspaceStore((st) => st.setLastWorkspace);

    // Organizator için aktif etkinlik sayısı (sidebar context indicator)
    // Etkinlik bağlamı yalnız NartGo'da anlamlı; NB'de istek bile atılmaz.
    // Yöneticide yüzlerce etkinlik var; "Etkinlikler" zaten menünün başında, kısayol yalnız düzenleyene çıkar.
    const showEventContext = workspace.id === 'nartgo' && isOrganizer && !isAdmin;
    const { events, defaultEventId } = useDefaultEvent({ enabled: showEventContext });

    // Analytics: track every page navigation
    usePageTracking();

    const owned = useOwnedEvents(!isAdmin && !isOrganizer);
    const hasOwnedEvents = !!owned.data?.length && !isAdmin && !isOrganizer;
    const visibleSections = useMemo(() => {
        const sections: Workspace['nav'] = hasOwnedEvents
            ? [...workspace.nav, { title: 'Etkinliklerim', icon: <OwnedEventIcon />, items: [{ text: 'Etkinliklerim', icon: <OwnedEventIcon />, path: '/my-events' }] }]
            : workspace.nav;
        return sections
            .filter((s) => {
                // Section-level rol kontrolü — tüm allowedRoles listesinden en az biri eşleşmeli
                if (s.allowedRoles && s.allowedRoles.length > 0) {
                    return isAdmin || s.allowedRoles.some(r => roles.map(x => x.toUpperCase()).includes(r.toUpperCase()));
                }
                return true;
            })
            .map((s) => ({
                ...s,
                items: s.items
                    .filter((item) => {
                        // Item-level allowedRoles varsa önce onu kontrol et
                        if (item.allowedRoles && item.allowedRoles.length > 0) {
                            if (!isAdmin && !item.allowedRoles.some(r => roles.map(x => x.toUpperCase()).includes(r.toUpperCase()))) {
                                return false;
                            }
                        }
                        // Sonra ROLE_ROUTE_MAP kontrolü (default-deny)
                        return canAccess(item.path);
                    }),
            }))
            .filter((s) => s.items.length > 0);
    }, [canAccess, isAdmin, roles, workspace.nav, hasOwnedEvents]);

    // Seçili menü satırı: adresle birebir eşleşen ya da adresin önüne en uzun oturan yol.
    // Böylece /music/works açıkken /music (Genel Bakış) seçili görünmez.
    const activePath = useMemo(() => {
        // Menüde kendi satırı olmayan alt sayfalar ait oldukları listeyi seçili gösterir.
        const p = location.pathname.replace(/^\/music\/recordings\//, '/music/works/');
        let best = '';
        for (const s of visibleSections) {
            for (const i of s.items) {
                const hit = p === i.path || (i.path !== '/dashboard' && p.startsWith(i.path + '/'));
                if (hit && i.path.length > best.length) best = i.path;
            }
        }
        return best;
    }, [location.pathname, visibleSections]);

    const isZenMode = location.pathname.includes('seat-map') && new URLSearchParams(location.search).get('zen') === 'true';
    // Kendi tam ekran düzenini taşıyan sayfalar: kenar boşluğu ve genişlik sınırı yok.
    const fullBleed = ['seat-map', 'heritage/locations', 'editors-desk', 'editor-masasi'].some((p) => location.pathname.includes(p));
    // Çok geniş ekranı kendi düzeniyle dolduran sayfalar; kenar boşluğu kalır.
    const wide = /^\/music(\/works\/[^/]+)?$/.test(location.pathname) && location.pathname !== '/music/works/aktar';

    const currentPageTitle = useMemo(() => {
        for (const s of workspace.nav) {
            const found = s.items.find((i) => location.pathname === i.path);
            if (found) return found.text;
        }
        // Detay sayfaları: üst bölümün başlığı ("/users/:id" → "Kullanıcı detayı").
        if (/^\/users\/[^/]+$/.test(location.pathname)) return 'Kullanıcı detayı';
        if (/^\/events\/[^/]+$/.test(location.pathname)) return 'Etkinlik';
        if (/^\/music\/works\/[^/]+$/.test(location.pathname)) return 'Şarkı';
        if (/^\/music\/recordings\/[^/]+\/timing$/.test(location.pathname)) return 'Zamanlama';
        if (location.pathname.startsWith('/music/listening/dinleyici/')) return 'Dinleyici';
        if (location.pathname.startsWith('/music/listening/sarki/')) return 'Şarkının Dinlenmesi';
        return 'Kontrol Paneli';
    }, [location.pathname, workspace.nav]);

    // Sayfanın menüdeki bölümü; üst çubukta "Etkinlikler / Instagram Adayları" diye yazılır.
    const currentSection = useMemo(
        () => visibleSections.find((s) => s.items.some((i) => i.path === activePath))?.title,
        [visibleSections, activePath],
    );

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.defaultPrevented && focusNavSearch()) e.preventDefault();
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
                    <Typography sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.2, color: 'white', letterSpacing: 0.3 }} noWrap>
                        {workspace.name}
                    </Typography>
                    <Typography sx={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', fontWeight: 500 }} noWrap>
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
                    <Typography sx={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', letterSpacing: 1, fontWeight: 600 }}>
                        {events.length === 1 ? 'AKTİF ETKİNLİK' : `${events.length} ETKİNLİK`}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: nb.goldSoft, fontWeight: 600, mt: 0.3 }} noWrap>
                        {events.length === 1 ? events[0].name : 'Etkinlikleri Yönet →'}
                    </Typography>
                </Box>
            )}

            <SidebarNav sections={visibleSections} activePath={activePath} badges={badgeCounts} onNavigate={handleNav} />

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
                        <Typography sx={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', letterSpacing: 0.3 }} noWrap>
                            {isAdmin ? 'Yönetici' : roles[0] ?? ''}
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

            {/* Top bar — minimal, no page title duplication */}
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
                    sx={{ display: { sm: 'none' }, color: theme.palette.text.primary }}
                >
                    <MenuIcon />
                </IconButton>

                <Box sx={{ minWidth: 0 }}>
                    {currentSection && currentSection !== currentPageTitle && (
                        <Typography noWrap sx={{ fontSize: 12, lineHeight: 1.3, color: theme.palette.text.secondary }}>
                            {currentSection}
                        </Typography>
                    )}
                    <Typography noWrap sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3, color: theme.palette.text.primary }}>
                        {currentPageTitle}
                    </Typography>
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

                {/* Sayfa arama: kenar çubuğundaki kutuya götürür */}
                <Box component="button" type="button" onClick={() => focusNavSearch()} aria-label="Sayfa ara" sx={{
                    font: 'inherit', bgcolor: 'transparent',
                    display: { xs: 'none', md: 'flex' },
                    alignItems: 'center', gap: 1,
                    px: 1.5, py: 0.625,
                    borderRadius: 2,
                    border: `1px solid ${theme.palette.divider}`,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    '&:hover': { borderColor: theme.palette.primary.main, bgcolor: alpha(theme.palette.primary.main, 0.02) },
                }}>
                    <SearchIcon sx={{ fontSize: 15, color: theme.palette.text.disabled }} />
                    <Typography sx={{ fontSize: 12, color: theme.palette.text.disabled, userSelect: 'none' }}>Sayfa ara</Typography>
                    <Box sx={{
                        px: 0.75, py: 0.125, borderRadius: 1,
                        border: `1px solid ${theme.palette.divider}`,
                        fontSize: 10, fontWeight: 700, fontFamily: 'monospace',
                        color: theme.palette.text.disabled,
                    }}>
                        ⌘K
                    </Box>
                </Box>

                {/* Notifications shortcut */}
                {canAccess('/notifications') && (
                    <Tooltip title="Bildirimler">
                        <IconButton size="small" onClick={() => navigate('/notifications')}
                            sx={{ color: theme.palette.text.secondary, '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.06) } }}>
                            <NotificationsIcon sx={{ fontSize: 20 }} />
                        </IconButton>
                    </Tooltip>
                )}

                {/* Settings shortcut */}
                {canAccess('/settings') && (
                    <Tooltip title="Ayarlar">
                        <IconButton size="small" onClick={() => navigate('/settings')}
                            sx={{ color: theme.palette.text.secondary, '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.06) } }}>
                            <SettingsIcon sx={{ fontSize: 20 }} />
                        </IconButton>
                    </Tooltip>
                )}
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
                <Outlet />
            </Box>
        </Box>
    );
}
