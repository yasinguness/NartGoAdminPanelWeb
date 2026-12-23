import { useEffect, useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import type { NavItem, NavSection } from '../config/nav/types';
import { nb } from '../theme/nbBrand';

/**
 * Kenar çubuğu menüsü: arama + akordeon.
 *
 * Aynı anda tek bölüm açıktır; sayfa değişince o sayfanın bölümü açılır.
 * Böylece bütün alanlar kaydırmadan görünür, alt sayfalar bir tık uzakta kalır.
 */

const LABEL = 'rgba(255,255,255,0.86)';
const SUB_LABEL = 'rgba(255,255,255,0.68)';
const FAINT = 'rgba(255,255,255,0.5)';
const FOCUS = { outline: `2px solid ${nb.goldSoft}`, outlineOffset: -2 };

/** "koy" yazınca "Köy", "istanbul" yazınca "İstanbul" bulunsun. */
const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

/** ⌘K ve üst çubuktaki arama düğmesi. Mobil ve masaüstü menü birlikte durur; görünen seçilir. */
export function focusNavSearch(): boolean {
    const visible = Array.from(document.querySelectorAll<HTMLInputElement>('[data-nav-search]'))
        .find((el) => el.getClientRects().length > 0);
    visible?.focus();
    visible?.select();
    return !!visible;
}

interface Props {
    sections: NavSection[];
    activePath: string;
    badges: Record<string, number>;
    onNavigate: (path: string) => void;
}

export default function SidebarNav({ sections, activePath, badges, onNavigate }: Props) {
    const [query, setQuery] = useState('');
    const activeTitle = sections.find((s) => s.items.some((i) => i.path === activePath))?.title ?? null;
    const [openTitle, setOpenTitle] = useState<string | null>(activeTitle);
    useEffect(() => { setOpenTitle(activeTitle); }, [activeTitle, activePath]);

    // Yalnız bir iki alanı olan kullanıcıda (köy editörü, müzik editörü) katlamanın anlamı yok.
    const alwaysOpen = sections.length <= 2;

    const q = fold(query.trim());
    const results = useMemo(() => {
        if (!q) return [];
        const all = sections.flatMap((s) => s.items.map((item) => ({ item, section: s.title })));
        // Önce sayfa adı, sonra bölüm adı eşleşenler ("müzik" yerine "nartmusic" yazan da bulsun).
        const byName = all.filter((r) => fold(r.item.text).includes(q));
        return [...byName, ...all.filter((r) => !byName.includes(r) && fold(r.section).includes(q))];
    }, [q, sections]);

    const go = (path: string) => { setQuery(''); onNavigate(path); };

    return (
        <>
            <Box sx={{ px: 1.5, pt: 1.5, pb: 1 }}>
                <Box
                    component="input"
                    data-nav-search
                    type="text"
                    value={query}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
                    onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                        if (e.key === 'Enter' && results[0]) { go(results[0].item.path); e.currentTarget.blur(); }
                        if (e.key === 'Escape') { setQuery(''); e.currentTarget.blur(); }
                    }}
                    placeholder="Sayfa ara"
                    aria-label="Sayfa ara"
                    sx={{
                        width: '100%', boxSizing: 'border-box', px: 1.5, py: 1, borderRadius: 1.5,
                        border: '1px solid rgba(255,255,255,0.14)', bgcolor: 'rgba(255,255,255,0.05)',
                        color: 'white', font: 'inherit', fontSize: 13, outline: 'none',
                        '&::placeholder': { color: FAINT, opacity: 1 },
                        '&:focus': { borderColor: nb.goldSoft },
                    }}
                />
            </Box>

            <Box component="nav" aria-label="Ana menü" sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1.5, pb: 2 }}>
                {q ? (
                    results.length ? results.map(({ item, section }) => (
                        <NavRow key={item.path} item={item} caption={section === item.text ? undefined : section}
                            active={item.path === activePath} badge={badges[item.path]} onClick={() => go(item.path)} />
                    )) : (
                        <Typography sx={{ px: 1.5, py: 2, fontSize: 13, color: FAINT }}>Bu adla bir sayfa yok.</Typography>
                    )
                ) : sections.map((section, index) => {
                    const newGroup = section.group && section.group !== sections[index - 1]?.group;
                    const single = section.icon && section.items.length === 1 ? section.items[0] : null;
                    const open = alwaysOpen || openTitle === section.title;
                    return (
                        <Box key={section.title}>
                            {newGroup && (
                                <Typography component="h2" sx={{ px: 1.25, pt: 2, pb: 0.75, fontSize: 11.5, fontWeight: 600, color: FAINT }}>
                                    {section.group}
                                </Typography>
                            )}
                            {single ? (
                                <NavRow item={{ ...single, icon: section.icon }} main active={single.path === activePath}
                                    badge={badges[single.path]} onClick={() => go(single.path)} />
                            ) : (
                                <>
                                    <SectionRow section={section} open={open} hasActive={section.title === activeTitle}
                                        badge={section.items.reduce((sum, i) => sum + (badges[i.path] ?? 0), 0)}
                                        onClick={() => setOpenTitle(open ? null : section.title)} />
                                    {open && (
                                        <Box role="group" aria-label={section.title}
                                            sx={{ ml: 2.25, pl: 1, mb: 1, borderLeft: '1px solid rgba(255,255,255,0.12)' }}>
                                            {section.items.map((item) => (
                                                <NavRow key={item.path} item={item} sub active={item.path === activePath}
                                                    badge={badges[item.path]} onClick={() => go(item.path)} />
                                            ))}
                                        </Box>
                                    )}
                                </>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </>
    );
}

const rowSx = {
    width: '100%', display: 'flex', alignItems: 'center', gap: 1.25, border: 'none', borderRadius: 1.5,
    font: 'inherit', textAlign: 'left', cursor: 'pointer', transition: 'background-color 0.12s, color 0.12s',
    '&:focus-visible': FOCUS,
} as const;

function SectionRow({ section, open, hasActive, badge, onClick }: {
    section: NavSection; open: boolean; hasActive: boolean; badge: number; onClick: () => void;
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
            {!open && <Badge count={badge} />}
            <Box component="svg" viewBox="0 0 8 12" aria-hidden
                sx={{ width: 7, height: 10, flexShrink: 0, opacity: 0.6, transition: 'transform 0.15s', transform: open ? 'rotate(90deg)' : 'none' }}>
                <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
            </Box>
        </Box>
    );
}

function NavRow({ item, active, badge = 0, main, sub, caption, onClick }: {
    item: NavItem; active: boolean; badge?: number; main?: boolean; sub?: boolean; caption?: string; onClick: () => void;
}) {
    return (
        <Box component="button" type="button" onClick={onClick} aria-current={active ? 'page' : undefined}
            sx={{
                ...rowSx, px: 1.25, mb: 0.25, minHeight: main ? 38 : 32, py: caption ? 0.75 : 0.5,
                bgcolor: active ? nb.goldTintStrong : 'transparent',
                color: active ? nb.goldSoft : main ? LABEL : SUB_LABEL,
                '&:hover': { bgcolor: active ? nb.goldTintStrong : 'rgba(255,255,255,0.06)', color: active ? nb.goldSoft : 'white' },
            }}>
            {!sub && <Box aria-hidden sx={{ display: 'flex', '& svg': { fontSize: main ? 19 : 17 } }}>{item.icon}</Box>}
            <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                <Box component="span" sx={{ display: 'block', fontSize: main ? 14 : 13, fontWeight: main || active ? 600 : 400, lineHeight: 1.3 }}>{item.text}</Box>
                {caption && <Box component="span" sx={{ display: 'block', fontSize: 11.5, color: FAINT }}>{caption}</Box>}
            </Box>
            <Badge count={badge} />
        </Box>
    );
}

function Badge({ count }: { count: number }) {
    if (!count) return null;
    return (
        <Box component="span" aria-label={`${count} bekleyen`}
            sx={{
                flexShrink: 0, minWidth: 18, height: 18, px: 0.6, boxSizing: 'border-box', borderRadius: 9, bgcolor: '#C0392B',
                color: 'white', fontSize: 11, fontWeight: 700, lineHeight: '18px', textAlign: 'center',
            }}>
            {count > 99 ? '99+' : count}
        </Box>
    );
}
