import { Paper, Typography } from '@mui/material';
import CheckInStaffPanel from '../../Events/components/CheckInStaffPanel';
import { SectionProps } from '../sections';

export default function StaffSection({ event }: SectionProps) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Kapıda bilet okutacak kişiler. Yalnız burada atanan görevliler giriş kaydı oluşturabilir.
      </Typography>
      <CheckInStaffPanel eventId={event.id} />
    </Paper>
  );
}
