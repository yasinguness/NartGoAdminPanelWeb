import { useState } from 'react';
import { Box } from '@mui/material';
import { ImageOutlined as NoImageIcon } from '@mui/icons-material';

interface Props {
  src?: string | null;
  width: number | string;
  height: number;
}

/** Etkinlik kapağı; görsel yoksa ya da açılmıyorsa sade bir yer tutucu. */
export default function EventCover({ src, width, height }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = !!src && failed !== src;
  return (
    <Box
      sx={{
        width, height, flexShrink: 0, borderRadius: 1, overflow: 'hidden', bgcolor: 'action.hover',
        color: 'text.disabled', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      {show
        ? <Box component="img" src={src} alt="" loading="lazy" onError={() => setFailed(src)}
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <NoImageIcon fontSize="small" />}
    </Box>
  );
}
