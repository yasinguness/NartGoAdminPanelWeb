import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, RadioGroup, FormControlLabel, Radio,
  Stack, Typography, Box, Chip, Alert,
} from '@mui/material';
import type { Mismatch, ResolveAction } from '../../../services/reconciliation/reconciliationTypes';
import { TYPE_LABEL, STATUS_LABEL, PROVIDER_LABEL, SEVERITY_LABEL, SEVERITY_COLOR, formatMoney } from './helpers';

interface Props {
  open: boolean;
  mismatch: Mismatch | null;
  onClose: () => void;
  onConfirm: (action: ResolveAction, reason: string) => void;
  loading?: boolean;
}

const ACTIONS: { key: ResolveAction; label: string; description: string; color: string }[] = [
  { key: 'VERIFY', label: 'iyzico’ya Sor', description: 'iyzico ödemeyi aldıysa ödeme tamamlanır ve bilet ya da üyelik açılır. Almadıysa hiçbir şey değişmez.', color: '#15803d' },
  { key: 'FORCE_FAILED', label: 'Başarısız Say', description: 'Önce iyzico’ya sorulur; para alınmışsa kapatılmaz. Alınmamışsa sipariş kapanır.', color: '#b91c1c' },
  { key: 'MARK_REFUNDED', label: 'İade Ettim', description: 'Parayı siz iyzico panelinden iade ettiyseniz kaydeder. Buradan para gönderilmez.', color: '#b45309' },
  { key: 'IGNORE', label: 'Baktım, Sorun Yok', description: 'Ödeme değişmez; satır listeden ve rozetten kalkar.', color: '#475569' },
];

/** Sunucunun zaten reddedeceği seçenekler gösterilmez. */
const allowed = (m: Mismatch) => ACTIONS.filter((a) => {
  if (a.key === 'FORCE_FAILED') return m.type === 'STALE_PENDING';
  if (a.key === 'MARK_REFUNDED') return m.type === 'PAID_NOT_RECORDED';
  if (a.key === 'VERIFY') return m.type !== 'DUPLICATE_TRANSACTION';
  return true;
});

export default function ResolveDialog({ open, mismatch, onClose, onConfirm, loading }: Props) {
  const [action, setAction] = useState<ResolveAction>('VERIFY');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setAction(mismatch && mismatch.type !== 'DUPLICATE_TRANSACTION' ? 'VERIFY' : 'IGNORE');
      setReason('');
    }
  }, [open, mismatch?.paymentId, mismatch?.type]);

  if (!mismatch) return null;

  const canConfirm = reason.trim().length >= 3;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { bgcolor: '#FFFFFF', color: '#1E293B', border: '1px solid rgba(26,92,40,0.2)' } }}
    >
      <DialogTitle sx={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Typography sx={{ fontFamily: 'inherit', fontStyle: 'normal', fontSize: 20, fontWeight: 700 }}>
            Ödemeye Karar Ver
          </Typography>
          <Chip
            label={SEVERITY_LABEL[mismatch.severity] || mismatch.severity}
            size="small"
            sx={{
              bgcolor: `${SEVERITY_COLOR[mismatch.severity] || '#64748b'}22`,
              color: SEVERITY_COLOR[mismatch.severity] || '#64748b',
              fontSize: 12,
              fontWeight: 700,
              height: 20,
            }}
          />
        </Stack>
      </DialogTitle>

      <DialogContent sx={{ py: 3 }}>
        {/* Context */}
        <Box sx={{ mb: 2, p: 2, borderRadius: 1.5, bgcolor: 'rgba(0,0,0,0.02)', border: '1px solid rgba(0,0,0,0.05)' }}>
          <Stack spacing={0.5}>
            <Row k="Sorun" v={TYPE_LABEL[mismatch.type] || mismatch.type} />
            <Row k="Sipariş no" v={mismatch.orderId || mismatch.paymentId} mono />
            {mismatch.transactionId && <Row k="iyzico ödeme no" v={mismatch.transactionId} mono />}
            <Row k="Bizde" v={STATUS_LABEL[mismatch.dbStatus ?? ''] || mismatch.dbStatus || '—'} />
            {mismatch.providerResponseCode && <Row k="iyzico’da" v={PROVIDER_LABEL[mismatch.providerResponseCode] || mismatch.providerResponseCode} />}
            <Row k="Tutar" v={formatMoney(mismatch.dbAmount, mismatch.currency)} />
          </Stack>
        </Box>

        {mismatch.suggestedAction && (
          <Alert
            severity="info"
            icon={false}
            sx={{
              mb: 2,
              bgcolor: 'rgba(26,92,40,0.08)',
              border: '1px solid rgba(26,92,40,0.2)',
              color: '#1E293B',
              '& .MuiAlert-message': { fontSize: 12 },
            }}
          >
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#1A5C28', mb: 0.25 }}>
              Öneri
            </Typography>
            {mismatch.suggestedAction}
          </Alert>
        )}

        {/* Action */}
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.60)', mb: 1 }}>
          Ne yapılsın?
        </Typography>
        <RadioGroup value={action} onChange={e => setAction(e.target.value as ResolveAction)}>
          {allowed(mismatch).map(a => (
            <FormControlLabel
              key={a.key}
              value={a.key}
              control={<Radio size="small" sx={{ color: 'rgba(30,41,59,0.55)', '&.Mui-checked': { color: a.color } }} />}
              label={
                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: action === a.key ? a.color : '#1E293B' }}>
                    {a.label}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                    {a.description}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: 'flex-start', mb: 0.5 }}
            />
          ))}
        </RadioGroup>

        <TextField
          size="small"
          label="Neden / Not"
          placeholder="Bu kararı neden verdiğinizi yazın (zorunlu)"
          value={reason}
          onChange={e => setReason(e.target.value)}
          fullWidth
          multiline
          minRows={2}
          required
          sx={{
            mt: 2,
            '& .MuiInputLabel-root': { color: 'rgba(30,41,59,0.60)', fontSize: 12 },
            '& .MuiInputLabel-root.Mui-focused': { color: '#1A5C28' },
            '& .MuiOutlinedInput-root': {
              bgcolor: 'rgba(0,0,0,0.02)',
              fontSize: 12,
              color: '#1E293B',
              '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' },
              '&:hover fieldset': { borderColor: 'rgba(26,92,40,0.3)' },
              '&.Mui-focused fieldset': { borderColor: '#1A5C28' },
            },
          }}
        />
      </DialogContent>

      <DialogActions sx={{ borderTop: '1px solid rgba(0,0,0,0.05)', px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={loading} sx={{ color: 'rgba(30,41,59,0.60)', fontWeight: 700 }}>
          Vazgeç
        </Button>
        <Button
          variant="contained"
          onClick={() => onConfirm(action, reason.trim())}
          disabled={!canConfirm || loading}
          sx={{
            bgcolor: '#1A5C28',
            color: '#FFFFFF',
            fontWeight: 700,
            '&:hover': { bgcolor: '#134620' },
            '&.Mui-disabled': { bgcolor: 'rgba(0,0,0,0.05)', color: 'rgba(30,41,59,0.45)' },
          }}
        >
          {loading ? 'Kaydediliyor…' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <Stack direction="row" spacing={1.5}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55)', minWidth: 110 }}>
        {k}
      </Typography>
      <Typography sx={{
        fontSize: 12,
        fontFamily: mono ? 'monospace' : 'inherit',
        color: '#1E293B',
        wordBreak: 'break-all',
      }}>
        {v}
      </Typography>
    </Stack>
  );
}
