import { Paper, Stack, Typography, Button, Box } from '@mui/material';
import { CheckCircle as ApproveIcon, Replay as RetryIcon, Close as CloseIcon } from '@mui/icons-material';

interface Props {
  selectedCount: number;
  onApprove: () => void;
  onRetry: () => void;
  onClear: () => void;
  loading?: boolean;
}

export default function BulkActionBar({ selectedCount, onApprove, onRetry, onClear, loading }: Props) {
  if (selectedCount === 0) return null;

  return (
    <Paper
      elevation={8}
      sx={{
        position: 'sticky',
        top: 16,
        zIndex: 10,
        p: 1.5,
        mb: 2,
        borderRadius: 2,
        bgcolor: 'rgba(26,92,40,0.15)',
        border: '1px solid rgba(26,92,40,0.4)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box sx={{
          width: 32, height: 32, borderRadius: '50%',
          bgcolor: '#1A5C28', color: '#FFFFFF',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, fontSize: 14,
        }}>
          {selectedCount}
        </Box>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#1E293B', flex: 1 }}>
          ödeme seçildi
        </Typography>
        <Button data-edit
          variant="contained"
          size="small"
          startIcon={<ApproveIcon sx={{ fontSize: 16 }} />}
          onClick={onApprove}
          disabled={loading}
          sx={{
            bgcolor: '#22c55e',
            color: '#FFFFFF',
            fontSize: 12, fontWeight: 700,
            '&:hover': { bgcolor: '#1aa34a' },
          }}
        >
          Toplu Onayla
        </Button>
        <Button data-edit
          variant="outlined"
          size="small"
          startIcon={<RetryIcon sx={{ fontSize: 16 }} />}
          onClick={onRetry}
          disabled={loading}
          sx={{
            borderColor: 'rgba(26,92,40,0.5)',
            color: '#1A5C28',
            fontSize: 12, fontWeight: 700,
            '&:hover': { borderColor: '#1A5C28', bgcolor: 'rgba(26,92,40,0.08)' },
          }}
        >
          Yeniden Dene
        </Button>
        <Button data-edit
          size="small"
          startIcon={<CloseIcon sx={{ fontSize: 16 }} />}
          onClick={onClear}
          sx={{ color: 'rgba(30,41,59,0.55)', fontSize: 12 }}
        >
          Temizle
        </Button>
      </Stack>
    </Paper>
  );
}
