import { ToggleButtonGroup, ToggleButton } from '@mui/material';
import type { TimeRange } from '../../../services/executive/executiveTypes';

interface Props {
  value: TimeRange;
  onChange: (v: TimeRange) => void;
}

const OPTIONS: { key: TimeRange; label: string }[] = [
  { key: '24h', label: '24 saat' },
  { key: '7d', label: '7 gün' },
  { key: '30d', label: '30 gün' },
  { key: '90d', label: '90 gün' },
  { key: 'ytd', label: 'Bu yıl' },
];

export default function PeriodSelector({ value, onChange }: Props) {
  return (
    <ToggleButtonGroup
      size="small"
      value={value}
      exclusive
      onChange={(_, v) => v && onChange(v)}
      sx={{
        bgcolor: 'rgba(0,0,0,0.03)',
        border: '1px solid rgba(26,92,40,0.2)',
        '& .MuiToggleButton-root': {
          color: 'rgba(30,41,59,0.60)',
          fontSize: 12,
          fontWeight: 700,
          px: 1.5,
          py: 0.5,
          border: 'none',
          textTransform: 'none',
          '&.Mui-selected': {
            bgcolor: 'rgba(26,92,40,0.18)',
            color: '#1A5C28',
            '&:hover': {
              bgcolor: 'rgba(26,92,40,0.22)',
            },
          },
          '&:hover': {
            bgcolor: 'rgba(0,0,0,0.05)',
          },
        },
      }}
    >
      {OPTIONS.map(o => (
        <ToggleButton key={o.key} value={o.key}>{o.label}</ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
