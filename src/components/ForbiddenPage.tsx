import { Button, Paper, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useRole } from '../hooks/useRole';

/** Yetkisi olmayan bir adres açıldığında: ne olduğu, kime söyleneceği ve çalışabileceği ilk sayfa. */
export default function ForbiddenPage() {
  const navigate = useNavigate();
  const { fallbackPath, permissions } = useRole();
  const hasWork = fallbackPath !== '/my-events' || permissions.size > 0;

  return (
    <Stack alignItems="center" justifyContent="center" sx={{ minHeight: 'calc(100vh - 120px)', p: 3 }}>
      <Paper variant="outlined" sx={{ maxWidth: 480, width: '100%', p: 4, textAlign: 'center' }}>
        <Typography variant="h5" component="h1" gutterBottom>Bu sayfayı açma yetkiniz yok</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {hasWork
            ? 'Hesabınıza verilen yetkiler bu sayfayı kapsamıyor. Açmanız gerekiyorsa yöneticinizden isteyin.'
            : 'Hesabınıza henüz panel yetkisi verilmemiş. Yöneticiniz yetki verdikten sonra yeniden giriş yapın.'}
        </Typography>
        <Button variant="contained" onClick={() => navigate(fallbackPath, { replace: true })}>
          {hasWork ? 'Çalışma Sayfama Git' : 'Etkinliklerime Git'}
        </Button>
      </Paper>
    </Stack>
  );
}
