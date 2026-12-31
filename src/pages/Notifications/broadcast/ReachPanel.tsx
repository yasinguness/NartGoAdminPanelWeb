import { Alert, Box, Button, Divider, Skeleton, Stack, Typography } from '@mui/material';
import type { AudienceCounts } from '../../../services/notification/broadcastService';
import { n } from './labels';

const Row = ({ label, value, muted }: { label: string; value: string; muted?: boolean }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2}>
    <Typography variant="body2" color={muted ? 'text.secondary' : 'text.primary'}>{label}</Typography>
    <Typography variant="body2" color={muted ? 'text.secondary' : 'text.primary'} sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{value}</Typography>
  </Stack>
);

interface Props {
  counts?: AudienceCounts;
  loading: boolean;
  /** Seçim değişti, eski sayı soluk gösteriliyor. */
  stale: boolean;
  error?: string;
  /** Kişi seçilmedi. */
  idle: boolean;
  urgent: boolean;
  onRetry: () => void;
}

/** Bu seçimin kaç üyeye ve telefona gideceği, kimin neden dışarıda kaldığı. */
export default function ReachPanel({ counts, loading, stale, error, idle, urgent, onRetry }: Props) {
  if (idle) return <Typography variant="body2" color="text.secondary">Kişi seçince kaç telefona gideceği burada görünür.</Typography>;
  if (error) {
    return <Alert severity="warning" action={<Button color="inherit" size="small" onClick={onRetry}>Tekrar Dene</Button>}>{error}</Alert>;
  }
  if (loading || !counts) {
    return <Stack spacing={1} aria-busy="true"><Skeleton width={140} height={44} /><Skeleton /><Skeleton /><Skeleton width="70%" /></Stack>;
  }
  return (
    <Stack spacing={1} sx={{ opacity: stale ? 0.5 : 1, transition: 'opacity .15s' }} aria-live="polite" aria-busy={stale}>
      <Box>
        <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{n(counts.devices)}</Typography>
        <Typography variant="body2" color="text.secondary">telefona gidecek</Typography>
      </Box>
      {counts.devices === 0 && <Alert severity="info">Bu seçime uyan, bildirim alabilecek telefon yok.</Alert>}
      <Row label="Üye" value={`${n(counts.people)} kişi, ${n(counts.memberDevices)} telefon`} />
      <Row label="Giriş yapılmamış" value={`${n(counts.guestDevices)} telefon`} />
      <Row label="iPhone" value={n(counts.iosDevices)} />
      <Row label="Android" value={n(counts.androidDevices)} />
      <Row label="Son 30 günde uygulamayı açan" value={`${n(counts.recentDevices)} telefon`} />
      {(counts.optedOutPeople > 0 || counts.quietPeople > 0 || counts.noDevicePeople > 0) && (
        <>
          <Divider />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{urgent && counts.optedOutPeople > 0 ? 'Bilmeniz Gerekenler' : 'Gitmeyecek Olanlar'}</Typography>
          {counts.optedOutPeople > 0 && (
            <Row muted label={urgent ? 'Bildirimi kapatmış, yine de gidecek' : 'Bildirimi uygulamadan kapatmış'}
              value={`${n(counts.optedOutPeople)} kişi, ${n(counts.optedOutDevices)} telefon`} />
          )}
          {counts.quietPeople > 0 && <Row muted label="Kendi seçtiği sessiz saatte" value={`${n(counts.quietPeople)} kişi, ${n(counts.quietDevices)} telefon`} />}
          {counts.noDevicePeople > 0 && <Row muted label="Kayıtlı telefonu yok" value={`${n(counts.noDevicePeople)} kişi`} />}
        </>
      )}
      <Typography variant="caption" color="text.secondary">
        Bir üyenin birden çok telefonu varsa hepsine gider. Uygulamayı silmiş olanlar bu sayıda görünebilir; ilk gönderimde ayıklanır.
      </Typography>
    </Stack>
  );
}
