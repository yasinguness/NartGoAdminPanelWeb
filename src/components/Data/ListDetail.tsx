import type { ReactNode } from 'react';
import { Box, Button, Paper, useMediaQuery, useTheme } from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBack';

interface ListDetailProps {
  list: ReactNode;
  /** Seçili kaydın içeriği; seçim yoksa `null`. */
  detail: ReactNode | null;
  /** Seçim yokken sağda duran metin. */
  placeholder?: ReactNode;
  /** Telefonda ayrıntıdan listeye dönmek için. */
  onBack: () => void;
  listWidth?: number;
}

/**
 * Sırayla karar verilen sayfaların düzeni: liste solda kalır, seçilen sağda açılır.
 * İkisi de kendi içinde kayar; telefonda tek seferde biri görünür.
 */
export default function ListDetail({ list, detail, placeholder, onBack, listWidth = 360 }: ListDetailProps) {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('md'));

  if (narrow) {
    return detail ? (
      <Box>
        <Button size="small" startIcon={<BackIcon />} onClick={onBack} sx={{ mb: 1 }}>Listeye Dön</Button>
        <Paper variant="outlined">{detail}</Paper>
      </Box>
    ) : <Paper variant="outlined" sx={{ overflow: 'hidden' }}>{list}</Paper>;
  }

  return (
    <Paper variant="outlined" sx={{
      display: 'grid', gridTemplateColumns: `${listWidth}px minmax(0, 1fr)`, overflow: 'hidden',
      height: 'calc(100vh - 250px)', minHeight: 480,
    }}>
      <Box sx={{ overflowY: 'auto', borderRight: 1, borderColor: 'divider' }}>{list}</Box>
      <Box sx={{ overflowY: 'auto', minWidth: 0 }}>
        {detail ?? (
          <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', color: 'text.secondary', p: 4, textAlign: 'center' }}>
            {placeholder ?? 'Ayrıntısını görmek için soldan birini seçin.'}
          </Box>
        )}
      </Box>
    </Paper>
  );
}
