import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Paper, Skeleton, Typography, type SxProps, type Theme } from '@mui/material';

export interface NumberItem {
  label: string;
  /** `undefined`: yükleniyor, `null`: alınamadı. */
  value: ReactNode | null | undefined;
  hint?: string;
  to?: string;
}

/** Sayfa başındaki sayılar: tek kartta yan yana, dar ekranda alt satıra iner. */
export default function NumberStrip({ items, sx }: { items: NumberItem[]; sx?: SxProps<Theme> }) {
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden', ...sx }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1px', bgcolor: 'divider' }}>
        {items.map((item) => (
          <Box
            key={item.label}
            {...(item.to ? { component: RouterLink, to: item.to } : {})}
            sx={{
              px: 2, py: 1.5, minWidth: 0, bgcolor: 'background.paper', color: 'text.primary', textDecoration: 'none',
              ...(item.to && {
                '&:hover .value': { color: 'primary.main' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
              }),
            }}
          >
            <Typography variant="caption" color="text.secondary" component="p">{item.label}</Typography>
            <Typography className="value" component="p" sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>
              {item.value === undefined ? <Skeleton width={56} /> : item.value ?? '-'}
            </Typography>
            {(item.hint || item.value === null) && (
              <Typography variant="caption" color="text.secondary" component="p">{item.value === null ? 'Alınamadı' : item.hint}</Typography>
            )}
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
