import { Alert, Button, type SxProps, type Theme } from '@mui/material';

interface LoadErrorProps {
  /** Kullanıcının anlayacağı cümle; sunucu adresi ya da teknik hata yazılmaz. */
  message?: string;
  onRetry?: () => void;
  sx?: SxProps<Theme>;
}

/** Sayfa verisi gelmediğinde tek satırlık uyarı ve yeniden deneme. */
export default function LoadError({ message, onRetry, sx }: LoadErrorProps) {
  return (
    <Alert
      severity="warning"
      sx={sx}
      action={onRetry && <Button color="inherit" size="small" onClick={onRetry}>Tekrar Dene</Button>}
    >
      {message || 'Bilgiler şu an alınamadı. Aşağıdaki sayılar eksik ya da boş görünebilir.'}
    </Alert>
  );
}
