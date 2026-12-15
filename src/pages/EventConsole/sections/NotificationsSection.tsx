import { useState } from 'react';
import { Box, Button, FormControl, FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, TextField } from '@mui/material';
import { useSnackbar } from 'notistack';
import { ConfirmDialog } from '../../../components/Feedback';
import { api } from '../../../services/api';
import { useRole } from '../../../hooks/useRole';
import { apiErrorMessage } from '../../../utils/apiError';
import { SectionProps } from '../sections';

type Audience = 'attendees' | 'all';

export default function NotificationsSection({ event }: SectionProps) {
  const { enqueueSnackbar } = useSnackbar();
  const { isAdmin } = useRole();
  const [audience, setAudience] = useState<Audience>('attendees');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  const ready = !!title.trim() && !!body.trim();
  const audienceText = audience === 'attendees' ? 'bu etkinliğin katılımcılarına' : "NartGo'daki bütün kullanıcılara";

  const send = async () => {
    setSending(true);
    try {
      await api.post('/notifications/admin/push/topic', {
        topic: audience === 'attendees' ? `event_${event.id}` : 'all_users',
        title: title.trim(),
        body: body.trim(),
        deepLink: `nartgo://events/${event.id}`,
      });
      enqueueSnackbar('Bildirim gönderildi', { variant: 'success' });
      setTitle('');
      setBody('');
      setSubmitted(false);
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Bildirim gönderilemedi, metniniz duruyor'), { variant: 'error' });
    } finally {
      setSending(false);
      setConfirming(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, maxWidth: 720 }}>
      <Stack component="form" noValidate spacing={2} onSubmit={e => { e.preventDefault(); setSubmitted(true); if (ready) setConfirming(true); }}>
        {isAdmin && (
          <FormControl>
            <FormLabel id="push-audience">Kime gidecek</FormLabel>
            <RadioGroup aria-labelledby="push-audience" value={audience} onChange={(_, v) => setAudience(v as Audience)}>
              <FormControlLabel value="attendees" control={<Radio />} label="Bu etkinliğin katılımcıları" />
              <FormControlLabel value="all" control={<Radio />} label="NartGo'daki bütün kullanıcılar" />
            </RadioGroup>
          </FormControl>
        )}
        <TextField required label="Başlık" value={title} onChange={e => setTitle(e.target.value)}
          error={submitted && !title.trim()} helperText={submitted && !title.trim() ? 'Başlık yazın.' : undefined} />
        <TextField required multiline minRows={4} label="Metin" value={body} onChange={e => setBody(e.target.value)}
          placeholder="Kapılar 19.00'da açılıyor." error={submitted && !body.trim()} helperText={submitted && !body.trim() ? 'Bildirim metnini yazın.' : undefined} />
        <Box><Button type="submit" variant="contained">Gönder</Button></Box>
      </Stack>
      <ConfirmDialog open={confirming} onClose={() => setConfirming(false)} onConfirm={() => { void send(); }} loading={sending}
        title="Bildirim Gönderilsin Mi?" message={`"${title.trim()}" bildirimi ${audienceText} gidecek. Gönderilen bildirim geri alınamaz.`}
        confirmText="Gönder" cancelText="Vazgeç" />
    </Paper>
  );
}
