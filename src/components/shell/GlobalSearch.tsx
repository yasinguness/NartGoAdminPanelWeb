import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Box, CircularProgress, Dialog, InputBase, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import type { NavSection } from '../../config/nav/types';
import { useRole } from '../../hooks/useRole';
import { api } from '../../services/api';
import { eventService } from '../../services/event/eventService';
import { familyRaceLabel, heritageFamilyService } from '../../services/heritageFamilyService';
import { heritageVillageService } from '../../services/heritageVillageService';
import { musicService } from '../../services/musicService';
import { userSearchService } from '../../services/user/userSearchService';
import { foldText } from '../../utils/foldText';

interface Hit { key: string; group: string; title: string; sub?: string; to: string }

const opts = { skipAuthRedirect: true } as Record<string, unknown>;
const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ');

/** Her kaynak yalnız o bölümü açabilen kişi için sorulur; biri hata verirse öbürleri gelir. */
const SOURCES: { group: string; path: string; find: (q: string) => Promise<Hit[]> }[] = [
    {
        group: 'Kişiler', path: '/users',
        find: async (q) => (await userSearchService.search({ q }, 0, 5)).items.map((u) => ({
            key: `u${u.id}`, group: 'Kişiler', title: u.name || u.email, sub: join(u.name ? u.email : '', u.village?.name), to: `/users/${u.id}`,
        })),
    },
    {
        group: 'Etkinlikler', path: '/events',
        find: async (q) => ((await eventService.getAllEvents({ keyword: q, size: 5 })).data?.content ?? []).slice(0, 5).map((e) => ({
            key: `e${e.id}`, group: 'Etkinlikler', title: e.name,
            sub: join(e.eventTime ? new Date(e.eventTime).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '', e.address?.city), to: `/events/${e.id}`,
        })),
    },
    {
        group: 'Şarkılar', path: '/music/works',
        find: async (q) => (await musicService.works({ q, size: 5 })).items.map((w) => ({
            key: `w${w.id}`, group: 'Şarkılar', title: w.title, sub: (w.artists ?? []).map((a) => a.name).join(', '), to: `/music/works/${w.id}`,
        })),
    },
    {
        group: 'Köyler', path: '/heritage/villages',
        find: async (q) => (await heritageVillageService.list({ q, size: 5 })).items.map((v) => ({
            key: `v${v.id}`, group: 'Köyler', title: v.official_name, sub: join(v.district, v.province), to: `/heritage/villages?village=${v.id}`,
        })),
    },
    {
        group: 'Sülaleler', path: '/heritage/families',
        find: async (q) => (await heritageFamilyService.list({ q, size: 5 })).items.map((f) => ({
            key: `f${f.id}`, group: 'Sülaleler', title: f.name, sub: join(familyRaceLabel(f.race), `${f.villages} köy`), to: `/heritage/families?sulale=${f.id}`,
        })),
    },
    {
        group: 'İşletmeler', path: '/businesses',
        find: async (q) => {
            const r = await api.get('/businesses', { params: { keyword: q, page: 0, size: 5, includeUnverified: true, includeInactive: true }, ...opts });
            return ((r.data?.data?.content ?? []) as { id: string; name: string; address?: { city?: string } }[]).map((b) => ({
                key: `b${b.id}`, group: 'İşletmeler', title: b.name, sub: b.address?.city, to: `/businesses/${b.id}`,
            }));
        },
    },
];

export default function GlobalSearch({ open, onClose, sections }: { open: boolean; onClose: () => void; sections: NavSection[] }) {
    const navigate = useNavigate();
    const { canAccess } = useRole();
    const [text, setText] = useState('');
    const [q, setQ] = useState('');
    const [cursor, setCursor] = useState(0);

    useEffect(() => { if (open) { setText(''); setQ(''); } }, [open]);
    useEffect(() => {
        const t = setTimeout(() => setQ(text.trim()), 250);
        return () => clearTimeout(t);
    }, [text]);

    const pages = useMemo<Hit[]>(() => {
        const f = foldText(text.trim());
        if (!f) return [];
        return sections.flatMap((s) => s.items.flatMap((i) => (i.tabs ?? [{ text: i.text, path: i.path }]).map((t) => ({
            key: `p${t.path}`, group: 'Sayfalar', title: t.text, sub: s.title === t.text ? undefined : s.title, to: t.path,
            text: foldText(`${t.text} ${i.text} ${s.title}`),
        })))).filter((p) => p.text.includes(f)).slice(0, 5);
    }, [text, sections]);

    const records = useQuery({
        queryKey: ['global-search', q],
        enabled: open && q.length >= 2,
        staleTime: 30_000,
        queryFn: async () => {
            const sources = SOURCES.filter((s) => canAccess(s.path));
            const results = await Promise.allSettled(sources.map((s) => s.find(q)));
            return {
                hits: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
                failed: sources.filter((_, i) => results[i].status === 'rejected').map((s) => s.group),
            };
        },
    });

    const searching = q.length >= 2 && (records.isFetching || q !== text.trim());
    const hits = [...pages, ...(text.trim().length >= 2 ? records.data?.hits ?? [] : [])];
    useEffect(() => { setCursor(0); }, [text]);

    const go = (hit?: Hit) => { if (!hit) return; onClose(); navigate(hit.to); };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm"
            sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }} PaperProps={{ sx: { mt: { xs: 2, sm: 10 } } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
                <SearchIcon sx={{ color: 'text.secondary' }} />
                <InputBase
                    autoFocus fullWidth value={text} onChange={(e) => setText(e.target.value)}
                    placeholder="Kişi, etkinlik, şarkı, köy, sülale, işletme ya da sayfa ara"
                    inputProps={{ 'aria-label': 'Panelde ara' }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, hits.length - 1)); }
                        if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
                        if (e.key === 'Enter') { e.preventDefault(); go(hits[cursor]); }
                    }}
                />
                {searching && <CircularProgress size={18} />}
            </Box>
            <Box sx={{ maxHeight: '60vh', overflowY: 'auto', py: 1 }}>
                {hits.map((hit, i) => (
                    <Box key={hit.key}>
                        {hit.group !== hits[i - 1]?.group && (
                            <Typography variant="caption" color="text.secondary" component="h2" sx={{ px: 2, pt: 1, pb: 0.5, m: 0 }}>{hit.group}</Typography>
                        )}
                        <Box
                            component="a" href={`${import.meta.env.BASE_URL.replace(/\/$/, '')}${hit.to}`}
                            onMouseEnter={() => setCursor(i)}
                            onClick={(e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(hit); }}
                            sx={{ display: 'block', px: 2, py: 0.75, textDecoration: 'none', color: 'text.primary', bgcolor: i === cursor ? 'action.selected' : 'transparent' }}
                        >
                            <Typography variant="body2" fontWeight={600} noWrap>{hit.title}</Typography>
                            {hit.sub && <Typography variant="caption" color="text.secondary" noWrap component="p" sx={{ m: 0 }}>{hit.sub}</Typography>}
                        </Box>
                    </Box>
                ))}
                {!hits.length && !searching && (
                    <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 2 }}>
                        {text.trim() ? 'Aramanıza uyan bir şey bulunamadı.' : 'En az iki harf yazın.'}
                    </Typography>
                )}
                {!!records.data?.failed.length && !searching && (
                    <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 2, pt: 1 }}>
                        Şu bölümlerde arama yapılamadı: {records.data.failed.join(', ')}
                    </Typography>
                )}
            </Box>
        </Dialog>
    );
}
