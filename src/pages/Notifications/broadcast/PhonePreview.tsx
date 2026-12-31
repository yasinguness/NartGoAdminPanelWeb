import { Box, Stack, Typography } from '@mui/material';

interface Props {
  title: string;
  body: string;
}

const clamp = (lines: number) => ({ display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const);

const Icon = ({ size, radius }: { size: number; radius: string }) => (
  <Box component="img" src={`${import.meta.env.BASE_URL}NartGo_icon.svg`} alt="" sx={{ width: size, height: size, borderRadius: radius, flexShrink: 0, bgcolor: '#fff' }} />
);

/** Kilit ekranında görünecek hali. Renkler telefonun kendi renkleridir, panelin temasına uymaz. */
export default function PhonePreview({ title, body }: Props) {
  const t = title.trim() || 'Bildirim başlığı';
  const b = body.trim() || 'Bildirim metni burada görünür.';
  const screen = { borderRadius: 3, p: 1.5, bgcolor: '#33413a' } as const;
  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.5 }}>iPhone</Typography>
        <Box sx={screen}>
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ bgcolor: '#eceeed', color: '#111', borderRadius: '18px', px: 1.5, py: 1.25 }}>
            <Icon size={36} radius="8px" />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, ...clamp(1) }}>{t}</Typography>
                <Typography sx={{ fontSize: 12, color: '#666', flexShrink: 0 }}>şimdi</Typography>
              </Stack>
              <Typography sx={{ fontSize: 14, lineHeight: 1.3, whiteSpace: 'pre-line', ...clamp(4) }}>{b}</Typography>
            </Box>
          </Stack>
        </Box>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.5 }}>Android</Typography>
        <Box sx={screen}>
          <Box sx={{ bgcolor: '#fdfdfd', color: '#1f1f1f', borderRadius: '20px', px: 1.75, py: 1.25 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
              <Icon size={18} radius="50%" />
              <Typography sx={{ fontSize: 12, color: '#555' }}>NartGo · şimdi</Typography>
            </Stack>
            <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, ...clamp(1) }}>{t}</Typography>
            <Typography sx={{ fontSize: 14, lineHeight: 1.35, color: '#444', ...clamp(1) }}>{b}</Typography>
          </Box>
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary">
        Android metni önce tek satır gösterir, tamamı bildirim açılınca görünür. En önemli bilgiyi başa yazın.
      </Typography>
    </Stack>
  );
}
