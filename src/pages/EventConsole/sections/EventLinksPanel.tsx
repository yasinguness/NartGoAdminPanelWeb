import { useState } from 'react';
import { Paper, Typography, Stack, TextField, Button, InputAdornment } from '@mui/material';
import { Instagram as InstagramIcon, Language as WebIcon } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { EventResponseDTO, EventLink } from '../../../types/events/eventModel';
import { eventService } from '../../../services/event/eventService';

/**
 * Etkinlik bağlantıları (docs/plan/nartgo-etkinlik-baglantilari.md): Instagram hesabı ve web sitesi.
 * Etkinlik sayfasında düzenleyenin altında görünür, tıklanınca açılır. Adresi sunucu kurar;
 * burada "@kisnisevent", "kisnisevent" ya da profil adresi yazılabilir.
 */
export default function EventLinksPanel({ event }: { event: EventResponseDTO }) {
  const { enqueueSnackbar } = useSnackbar();
  const initial = (type: EventLink['type']) => event.links?.find((l) => l.type === type)?.value ?? '';
  const [instagram, setInstagram] = useState(initial('INSTAGRAM'));
  const [website, setWebsite] = useState(initial('WEBSITE'));
  const [saved, setSaved] = useState<EventLink[]>(event.links ?? []);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const res = await eventService.updateEventLinks(event.id, [
        { type: 'INSTAGRAM', value: instagram },
        { type: 'WEBSITE', value: website },
      ]);
      const links = res.data ?? [];
      setSaved(links);
      setInstagram(links.find((l) => l.type === 'INSTAGRAM')?.value ?? '');
      setWebsite(links.find((l) => l.type === 'WEBSITE')?.value ?? '');
      enqueueSnackbar('Bağlantılar kaydedildi', { variant: 'success' });
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      enqueueSnackbar(msg || 'Bağlantılar kaydedilemedi', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
      <Typography variant="caption" sx={{ letterSpacing: 1.5, fontSize: 10, fontWeight: 700, color: 'text.secondary' }}>
        BAĞLANTILAR
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5, mb: 1.5 }}>
        Etkinlik sayfasında düzenleyenin altında görünür. Boş bırakılan bağlantı gösterilmez.
      </Typography>
      <Stack spacing={2}>
        <TextField
          size="small" label="Instagram hesabı" placeholder="kisnisevent" value={instagram}
          onChange={(e) => setInstagram(e.target.value)}
          helperText={saved.find((l) => l.type === 'INSTAGRAM')?.url ?? 'Hesap adı ya da profil adresi'}
          InputProps={{ startAdornment: <InputAdornment position="start"><InstagramIcon fontSize="small" /></InputAdornment> }}
        />
        <TextField
          size="small" label="Web sitesi" placeholder="https://ornek.com" value={website}
          onChange={(e) => setWebsite(e.target.value)}
          helperText={saved.find((l) => l.type === 'WEBSITE')?.url ?? 'Bilet ya da tanıtım sayfası'}
          InputProps={{ startAdornment: <InputAdornment position="start"><WebIcon fontSize="small" /></InputAdornment> }}
        />
        <Stack direction="row" justifyContent="flex-end">
          <Button variant="contained" size="small" onClick={save} disabled={saving}>
            {saving ? 'Kaydediliyor' : 'Kaydet'}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
