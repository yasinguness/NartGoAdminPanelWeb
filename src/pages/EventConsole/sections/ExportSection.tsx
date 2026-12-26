import { useState } from 'react';
import { Paper, Typography, Button, Grid, Box } from '@mui/material';
import { FileDownload as ExportIcon } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { api } from '../../../services/api';
import { apiErrorMessage } from '../../../utils/apiError';
import { eventFileName } from '../../../utils/eventFileName';
import { SectionProps } from '../sections';

const EXPORTS: { key: string; label: string; desc: string; endpoint: string; filename: string }[] = [
  { key: 'participants', label: 'Katılımcılar', desc: 'Bileti alan kişi, telefonu, bilet adedi ve girişi; kapıda kullanılır',
    endpoint: 'participants', filename: 'Katılımcılar' },
  { key: 'tickets', label: 'Biletler', desc: 'Her bilet kodu ayrı satırda',
    endpoint: 'tickets', filename: 'Biletler' },
  { key: 'orders', label: 'Siparişler', desc: 'Her siparişin ödeme durumu ve tutarı',
    endpoint: 'orders', filename: 'Siparişler' },
  { key: 'checkins', label: 'Giriş Kayıtları', desc: 'Kim, ne zaman, hangi görevliyle giriş yaptı',
    endpoint: 'checkins', filename: 'Giriş Kayıtları' },
  { key: 'sales', label: 'Satış Raporu', desc: 'Gün gün satış ve tutar',
    endpoint: 'sales', filename: 'Satış Raporu' },
  { key: 'seats', label: 'Koltuk Durumu', desc: 'Satılan, boş ve kapatılmış koltuklar',
    endpoint: 'seats', filename: 'Koltuk Durumu' },
];

export default function ExportSection({ event }: SectionProps) {
  const { enqueueSnackbar } = useSnackbar();
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleExport = async (type: string, label: string, endpoint: string, filename: string) => {
    setDownloading(type);
    try {
      const response = await api.get(`/tickets/admin/events/${event.id}/export/${endpoint}`, {
        responseType: 'blob',
      });

      const finalName = eventFileName(event.name, filename);

      // Blob'u indir
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = finalName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      enqueueSnackbar(`${label} indirildi`, { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, `${label} indirilemedi`), { variant: 'error' });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Dosyalar CSV biçimindedir, Excel ile açılır.
      </Typography>

      <Grid container spacing={2}>
        {EXPORTS.map(ex => (
          <Grid item xs={12} sm={6} md={4} key={ex.key}>
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700}>{ex.label}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, mb: 2, minHeight: 32 }}>
                {ex.desc}
              </Typography>
              <Button
                variant="outlined"
                size="small"
                startIcon={<ExportIcon fontSize="small" />}
                onClick={() => handleExport(ex.key, ex.label, ex.endpoint, ex.filename)}
                disabled={downloading === ex.key}
                fullWidth
              >
                {downloading === ex.key ? 'İndiriliyor' : 'İndir'}
              </Button>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
