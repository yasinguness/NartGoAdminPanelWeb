import { useState } from 'react';
import { Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import { musicError, musicService, type SoundCloudCollection } from '../../services/musicService';

export default function SoundCloudImport({ disabled, onReading, onResult }: {
  disabled: boolean;
  onReading: (reading: boolean) => void;
  onResult: (collection: SoundCloudCollection) => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [link, setLink] = useState('');
  const [loading, setLoading] = useState(false);

  const analyze = async () => {
    setLoading(true);
    onReading(true);
    try {
      const result = await musicService.soundCloudCollection(link.trim());
      onResult(result);
      if (result.tracks.length) setLink('');
    } catch (e) {
      enqueueSnackbar(musicError(e, 'Liste okunamadı'), { variant: 'error' });
    } finally {
      setLoading(false);
      onReading(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack spacing={1.5}>
        <Typography fontWeight={600}>SoundCloud bağlantısından</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField fullWidth size="small" label="Albüm, çalma listesi veya profil bağlantısı" disabled={disabled}
            value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://soundcloud.com/hesap/sets/album" />
          <Button variant="contained" sx={{ flexShrink: 0 }} disabled={disabled || !link.trim()} onClick={() => void analyze()}>
            {loading ? 'Analiz ediliyor…' : 'Parçaları Getir'}
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">Tek parça için Şarkı Ekle → Linkten seçeneğini kullanın. Tam ses akışı bulunmayan parçalar için kendi dosyanızı ekleyebilirsiniz.</Typography>
      </Stack>
    </Paper>
  );
}
