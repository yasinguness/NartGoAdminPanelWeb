import { useState } from 'react';
import { Badge, Box, Button, IconButton, Popover, Skeleton, Stack, Tooltip, Typography } from '@mui/material';
import BellIcon from '@mui/icons-material/NotificationsNone';
import type { Attention } from '../../hooks/useAttention';
import AttentionList from './AttentionList';

/** Zil: bekleyen işlerin listesi. Bildirim gönderme sayfası menüde durur. */
export default function AttentionBell({ attention }: { attention: Attention }) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const waiting = attention.items.filter((i) => !i.info);
    const close = () => setAnchor(null);

    return (
        <>
            <Tooltip title="Bekleyen işler">
                <IconButton size="small" aria-label={`Bekleyen işler: ${waiting.length} konu`} onClick={(e) => setAnchor(e.currentTarget)} sx={{ width: 36, height: 36, color: 'text.secondary' }}>
                    <Badge badgeContent={waiting.length} color="error"><BellIcon sx={{ fontSize: 22 }} /></Badge>
                </IconButton>
            </Tooltip>
            <Popover
                open={!!anchor} anchorEl={anchor} onClose={close}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ paper: { sx: { width: 400, maxWidth: 'calc(100vw - 24px)', maxHeight: 'min(560px, 80vh)', display: 'flex', flexDirection: 'column', mt: 1 } } }}
            >
                <Typography fontWeight={600} sx={{ px: 2, py: 1.5 }}>Bekleyen İşler</Typography>
                <Box sx={{ overflowY: 'auto' }}>
                    {attention.loading ? (
                        <Stack spacing={1} sx={{ px: 2, pb: 2 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={40} />)}</Stack>
                    ) : waiting.length ? (
                        <AttentionList items={waiting} dense onOpen={close} />
                    ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>Bekleyen iş yok.</Typography>
                    )}
                </Box>
                {attention.failed.length > 0 && (
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
                        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                            Alınamayan: {attention.failed.join(', ')}
                        </Typography>
                        <Button size="small" onClick={attention.refetch}>Tekrar Dene</Button>
                    </Stack>
                )}
            </Popover>
        </>
    );
}
