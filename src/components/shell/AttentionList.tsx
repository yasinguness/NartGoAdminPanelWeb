import { Link as RouterLink } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import type { AttentionItem, Urgency } from '../../hooks/useAttention';

const LABEL: Record<Urgency, string> = { critical: 'Acil', today: 'Bugün', week: 'Bu Hafta' };
const TONE: Record<Urgency, { bg: string; fg: string }> = {
    critical: { bg: 'rgba(220,38,38,0.10)', fg: '#B91C1C' },
    today: { bg: 'rgba(245,158,11,0.14)', fg: '#92580A' },
    week: { bg: '#F1F5F9', fg: '#475569' },
};

const tone = (i: AttentionItem) => TONE[i.info ? 'week' : i.urgency];

/** Bekleyen işler; Kontrol Paneli'nde ve üst çubuktaki zilde aynı satır. */
export default function AttentionList({ items, dense, onOpen }: {
    items: AttentionItem[]; dense?: boolean; onOpen?: () => void;
}) {
    return (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {items.map((item) => (
                <Box component="li" key={item.key} sx={{ borderTop: 1, borderColor: 'divider' }}>
                    <Box
                        component={RouterLink}
                        to={item.to}
                        onClick={onOpen}
                        sx={{
                            display: 'flex', alignItems: 'center', gap: 1.75, px: dense ? 2 : 2.5, py: dense ? 1 : 1.25,
                            color: 'text.primary', textDecoration: 'none',
                            '&:hover': { bgcolor: 'action.hover' },
                            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
                        }}
                    >
                        <Box component="span" sx={{
                            minWidth: 44, px: 1, py: 0.25, borderRadius: 1, textAlign: 'center', flexShrink: 0,
                            fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                            bgcolor: tone(item).bg, color: tone(item).fg,
                        }}>
                            {item.n.toLocaleString('tr-TR')}
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600}>{item.title}</Typography>
                            {item.hint && (
                                <Typography variant="caption" color="text.secondary" component="p" noWrap={dense}>
                                    {item.hint.charAt(0).toLocaleUpperCase('tr-TR') + item.hint.slice(1)}
                                </Typography>
                            )}
                        </Box>
                        {!dense && (
                            <Typography variant="caption" sx={{ color: tone(item).fg, flexShrink: 0 }}>{item.info ? 'Bilgi' : LABEL[item.urgency]}</Typography>
                        )}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}
