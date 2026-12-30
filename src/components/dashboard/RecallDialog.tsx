import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import { growthService, type RecallPreview } from '../../services/growthService';

const nn = (n: number) => n.toLocaleString('tr-TR');
const errorText = (e: unknown) => {
  const x = e as { response?: { data?: { message?: string } }; message?: string };
  return x.response?.data?.message || x.message || 'İşlem tamamlanamadı.';
};

/** Geri çağırma bildirimi: önce kime ne gideceği görünür, gönderim ayrı bir onayla yapılır. */
export default function RecallDialog({ open, onClose, from: initialFrom, to: initialTo }: { open: boolean; onClose: () => void; from: string; to: string }) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [silentDays, setSilentDays] = useState(30);
  const [confirming, setConfirming] = useState(false);
  const client = useQueryClient();
  const valid = Boolean(from && to && from <= to);

  const preview = useQuery({
    queryKey: ['growth', 'recall', from, to, silentDays],
    queryFn: () => growthService.recallPreview(from, to, silentDays),
    enabled: open && valid, staleTime: 0, retry: 0,
  });
  const send = useMutation({
    mutationFn: (p: RecallPreview) => growthService.recallSend(p),
    onSettled: () => { setConfirming(false); void client.invalidateQueries({ queryKey: ['growth'] }); },
  });
  const p = preview.data;
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setConfirming(false); send.reset(); };

  return (
    <Dialog open={open} onClose={send.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Geri çağırma bildirimi</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Uygulamayı uzun süredir açmayanlara, yokluklarında köylerinde ya da sülalelerinde ne değiştiğini yazar. Bir kişiye yalnız bir kez gider.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2.5 }}>
          <TextField size="small" fullWidth type="date" label="Kayıt başlangıcı" value={from} onChange={(e) => change(setFrom)(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField size="small" fullWidth type="date" label="Kayıt bitişi" value={to} onChange={(e) => change(setTo)(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField size="small" fullWidth select label="Ne kadardır açmıyor" value={silentDays} onChange={(e) => change(setSilentDays)(Number(e.target.value))}>
            {[21, 30, 45, 60].map((d) => <MenuItem key={d} value={d}>{d} günden uzun</MenuItem>)}
          </TextField>
        </Stack>

        {!valid ? <Alert severity="info">Bitiş tarihi başlangıçtan önce olamaz.</Alert>
          : preview.isError ? <Alert severity="error">{errorText(preview.error)}</Alert>
          : !p ? <><Skeleton height={36} /><Skeleton height={72} /><Skeleton height={72} /></>
          : (
            <>
              <Typography fontWeight={700}>{p.people > 0 ? `${nn(p.people)} kişiye gidecek` : 'Gönderilecek kişi yok'}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {[p.withoutNews > 0 && `${nn(p.withoutNews)} kişi için anlatılacak bir yenilik yok, onlara gitmez.`,
                  p.alreadySent > 0 && `${nn(p.alreadySent)} kişi daha önce aldı.`].filter(Boolean).join(' ')}
              </Typography>
              <Stack spacing={1}>
                {p.samples.map((s) => (
                  <Box key={s.variant} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, px: 2, py: 1.25 }}>
                    <Typography variant="caption" color="text.secondary">{nn(s.people)} kişi, örnek:</Typography>
                    <Typography variant="body2" fontWeight={700}>{s.title}</Typography>
                    <Typography variant="body2">{s.body}</Typography>
                  </Box>
                ))}
              </Stack>
            </>
          )}
        {send.isSuccess && <Alert severity="success" sx={{ mt: 2 }}>{nn(send.data)} kişiye gönderildi. Kaçının döndüğü üç gün sonra kontrol panelinde görünür.</Alert>}
        {send.isError && <Alert severity="error" sx={{ mt: 2 }}>{errorText(send.error)}</Alert>}
        {confirming && p && <Alert severity="warning" sx={{ mt: 2 }}>Bildirim {nn(p.people)} kişinin telefonuna hemen gider ve geri alınamaz.</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={send.isPending}>Kapat</Button>
        {!send.isSuccess && (confirming && p ? (
          <Button variant="contained" color="warning" disabled={send.isPending} onClick={() => send.mutate(p)}>{send.isPending ? 'Gönderiliyor' : 'Evet, Gönder'}</Button>
        ) : (
          <Button variant="contained" disabled={!valid || !p || p.people === 0 || preview.isFetching} onClick={() => setConfirming(true)}>
            {p && p.people > 0 ? `${nn(p.people)} Kişiye Gönder` : 'Gönder'}
          </Button>
        ))}
      </DialogActions>
    </Dialog>
  );
}
