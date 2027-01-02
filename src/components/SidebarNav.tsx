import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Box, Tooltip, Typography } from '@mui/material';
import type { NavItem, NavSection } from '../config/nav/types';
import { tabPaths } from '../config/nav/lookup';
import { nb } from '../theme/nbBrand';

/**
 * Kenar çubuğu menüsü. Satırlar gerçek bağlantıdır: orta tuş ya da Cmd ile yeni
 * sekmede açılır. Arama üst çubukta (⌘K).
 *
 * Bölümler birbirinden bağımsız açılıp kapanır: bir bölüm açılınca öbürü kapanmaz,
 * yoksa tıklanan satır imlecin altından kayar. Sayfa değişince o sayfanın bölümü açılır.
 */

const LABEL = 'rgba(255,255,255,0.86)';
const SUB_LABEL = 'rgba(255,255,255,0.68)';
const FAINT = 'rgba(255,255,255,0.5)';
const FOCUS = { outline: `2px solid ${nb.goldSoft}`, outlineOffset: -2 };

interface Props {
    sections: NavSection[];
    activePath: string;
    badges: Record<string, number>;
    /** Sayının neyden oluştuğu; rozetin üzerine gelince yazar. */
    notes: Record<string, string[]>;
    /** Satıra tıklanınca (mobil çekmeceyi kapatmak için). */
    onNavigate: () => void;
}

/** Öğeyi listede görünecek kadar kaydırır; zaten görünüyorsa hiçbir şey yapmaz, sayfanın kendisini oynatmaz. */
function reveal(list: HTMLElement | null, target?: Element | null, smooth = false) {
    if (!list || !target) return;
    const a = list.getBoundingClientRect(), b = target.getBoundingClientRect();
    const below = Math.min(b.bottom - a.bottom, b.top - a.top);
    const by = b.top < a.top ? b.top - a.top : Math.max(below, 0);
    if (by) list.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'auto' });
}

export default function SidebarNav({ sections, activePath, badges, notes, onNavigate }: Props) {
    const activeTitle = sections.find((s) => s.items.some((i) => i.path === activePath))?.title ?? null;
    const [openTitles, setOpenTitles] = useState<string[]>(activeTitle ? [activeTitle] : []);
    useEffect(() => {
        if (activeTitle) setOpenTitles((all) => (all.includes(activeTitle) ? all : [...all, activeTitle]));
    }, [activeTitle, activePath]);

    // Başka yerden (arama, sayfa içi bağlantı) gelinen sayfanın satırı görünür olsun; görünüyorsa liste oynamaz.
    const nav = useRef<HTMLElement>(null);
    useEffect(() => {
        const frame = requestAnimationFrame(() => reveal(nav.current, nav.current?.querySelector('[aria-current="page"]')));
        return () => cancelAnimationFrame(frame);
    }, [activePath]);

    const toggle = (title: string, row: HTMLElement) => {
        const opening = !openTitles.includes(title);
        setOpenTitles(opening ? [...openTitles, title] : openTitles.filter((t) => t !== title));
        // En alttaki bölüm açılınca alt sayfaları ekranın dışında kalmasın.
        if (opening) requestAnimationFrame(() => reveal(nav.current, row.parentElement, true));
    };

    // Yalnız bir iki alanı olan kullanıcıda (köy editörü, müzik editörü) katlamanın anlamı yok.
    const alwaysOpen = sections.length <= 2;

    // Sekmeli sayfada bütün sekmelerin bekleyen işi tek satırda toplanır.
    const count = (item: NavItem) => tabPaths(item).filter((p, i, all) => all.indexOf(p) === i).reduce((sum, p) => sum + (badges[p] ?? 0), 0);

    const note = (items: NavItem[]) => [...new Set(items.flatMap(tabPaths))].flatMap((p) => notes[p] ?? []);

    return (
            <Box component="nav" ref={nav} aria-label="Ana menü" sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', scrollbarGutter: 'stable', px: 1.5, pt: 1.5, pb: 2 }}>
                {sections.map((section, index) => {
                    const newGroup = section.group && section.group !== sections[index - 1]?.group;
                    const single = section.icon && section.items.length === 1 ? section.items[0] : null;
                    const open = alwaysOpen || openTitles.includes(section.title);
                    return (
                        <Box key={section.title}>
                            {newGroup && (
                                <Typography component="h2" sx={{ px: 1.25, pt: 2, pb: 0.75, fontSize: 12, fontWeight: 600, color: FAINT }}>
                                    {section.group}
                                </Typography>
                            )}
                            {single ? (
                                <NavRow item={{ ...single, icon: section.icon }} main active={single.path === activePath}
                                    badge={count(single)} note={note([single])} onClick={onNavigate} />
                            ) : (
                                <>
                                    <SectionRow section={section} open={open} hasActive={section.title === activeTitle}
                                        badge={section.items.reduce((sum, i) => sum + count(i), 0)} note={note(section.items)}
                                        onClick={(e) => toggle(section.title, e.currentTarget)} />
                                    {open && (
                                        <Box role="group" aria-label={section.title}
                                            sx={{ ml: 2.25, pl: 1, mb: 1, borderLeft: '1px solid rgba(255,255,255,0.12)' }}>
                                            {section.items.map((item) => (
                                                <NavRow key={item.path} item={item} sub active={item.path === activePath}
                                                    badge={count(item)} note={note([item])} onClick={onNavigate} />
                                            ))}
                                        </Box>
                                    )}
                                </>
                            )}
                        </Box>
                    );
                })}
            </Box>
    );
}

const rowSx = {
    width: '100%', display: 'flex', alignItems: 'center', gap: 1.25, border: 'none', borderRadius: 1.5,
    font: 'inherit', textAlign: 'left', textDecoration: 'none', cursor: 'pointer', transition: 'background-color 0.12s, color 0.12s',
    '&:focus-visible': FOCUS,
} as const;

function SectionRow({ section, open, hasActive, badge, note, onClick }: {
    section: NavSection; open: boolean; hasActive: boolean; badge: number; note: string[]; onClick: (e: MouseEvent<HTMLElement>) => void;
}) {
    return (
        <Box component="button" type="button" onClick={onClick} aria-expanded={open}
            sx={{
                ...rowSx, px: 1.25, minHeight: 38, mb: 0.25, bgcolor: 'transparent',
                color: hasActive ? nb.goldSoft : LABEL,
                '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
            }}>
            {section.icon && <Box aria-hidden sx={{ display: 'flex', '& svg': { fontSize: 19 } }}>{section.icon}</Box>}
            <Box component="span" sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.25 }}>{section.title}</Box>
            {/* Kapalıyken içerideki bekleyen iş gizlenmesin; açıkken sayı kendi satırında. */}
            {!open && <Badge count={badge} note={note} />}
            <Box component="svg" viewBox="0 0 8 12" aria-hidden
                sx={{ width: 7, height: 10, flexShrink: 0, opacity: 0.6, transition: 'transform 0.15s', transform: open ? 'rotate(90deg)' : 'none' }}>
                <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
            </Box>
        </Box>
    );
}

function NavRow({ item, active, badge = 0, note = [], main, sub, onClick }: {
    item: NavItem; active: boolean; badge?: number; note?: string[]; main?: boolean; sub?: boolean; onClick: () => void;
}) {
    return (
        <Box component={Link} to={item.path} onClick={onClick} aria-current={active ? 'page' : undefined}
            sx={{
                ...rowSx, px: 1.25, mb: 0.25, minHeight: main ? 38 : 32, py: 0.5, boxSizing: 'border-box',
                bgcolor: active ? nb.goldTintStrong : 'transparent',
                color: active ? nb.goldSoft : main ? LABEL : SUB_LABEL,
                '&:hover': { bgcolor: active ? nb.goldTintStrong : 'rgba(255,255,255,0.06)', color: active ? nb.goldSoft : 'white' },
            }}>
            {!sub && <Box aria-hidden sx={{ display: 'flex', '& svg': { fontSize: main ? 19 : 17 } }}>{item.icon}</Box>}
            <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                <Box component="span" sx={{ display: 'block', fontSize: main ? 14 : 13, fontWeight: main || active ? 600 : 400, lineHeight: 1.3 }}>{item.text}</Box>
            </Box>
            <Badge count={badge} note={note} />
        </Box>
    );
}

function Badge({ count, note }: { count: number; note: string[] }) {
    if (!count) return null;
    return (
        <Tooltip placement="right" title={note.map((n) => <Box key={n}>{n}</Box>)}>
        <Box component="span" aria-label={`${count} bekleyen: ${note.join(', ')}`}
            sx={{
                flexShrink: 0, minWidth: 18, height: 18, px: 0.6, boxSizing: 'border-box', borderRadius: 9, bgcolor: '#C0392B',
                color: 'white', fontSize: 12, fontWeight: 700, lineHeight: '18px', textAlign: 'center',
            }}>
            {count > 99 ? '99+' : count}
        </Box>
        </Tooltip>
    );
}
