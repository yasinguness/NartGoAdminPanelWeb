import { forwardRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, Collapse, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import { ConfirmDialog } from '../../../components/Actions';

export interface UntimedLine { index: number; lineId: string; text: string }

/** Zamanı olmayan satırlar: gidip işaretlenir ya da seçilenler sözden birlikte silinir. */
const UntimedPanel = forwardRef<HTMLDivElement, {
  lines: readonly UntimedLine[]; open: boolean; onToggle: () => void; onGo: (index: number) => void;
  onDelete: (indices: number[]) => Promise<unknown>; busy: boolean; canDelete: boolean;
  /** Aynı sözü kullanan başka kayıt sayısı. */
  otherRecordings: number;
}>(({ lines, open, onToggle, onGo, onDelete, busy, canDelete, otherRecordings }, ref) => {
  // Satır kimliğiyle tutulur; silinen ya da zamanlanan satırdan sonra sıra kaysa da seçim doğru satırda kalır.
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const picked = lines.filter((l) => !off.has(l.lineId));
  const all = picked.length === lines.length;
  return (
    <Alert ref={ref} severity="warning" sx={{ scrollMarginTop: 140, '& .MuiAlert-message': { flex: 1, minWidth: 0 } }}>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
        <Typography variant="body2" sx={{ flex: 1, minWidth: 220 }}>
          <strong>{lines.length} satır zamanlanmamış.</strong> Bu satırlar şarkıyla birlikte akmaz.
        </Typography>
        <Button size="small" color="inherit" aria-expanded={open} onClick={onToggle}
          endIcon={<ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none' }} />}>
          {open ? 'Satırları Gizle' : 'Satırları Göster'}
        </Button>
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ maxHeight: 280, overflow: 'auto', mt: 1 }}>
          {lines.map((l) => (
            <Stack key={l.lineId} direction="row" alignItems="center" spacing={1} sx={{ py: 0.25 }}>
              {canDelete ? (
                <Checkbox size="small" checked={!off.has(l.lineId)} disabled={busy} inputProps={{ 'aria-label': `${l.index + 1}. satırı seç` }}
                  onChange={() => setOff((s) => { const n = new Set(s); if (!n.delete(l.lineId)) n.add(l.lineId); return n; })} />
              ) : null}
              <Typography variant="caption" color="text.secondary" sx={{ width: 24, flexShrink: 0, textAlign: 'right' }}>{l.index + 1}</Typography>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{l.text}</Typography>
              <Button size="small" color="inherit" onClick={() => onGo(l.index)}>Zamanla</Button>
            </Stack>
          ))}
        </Box>
        {canDelete ? (
          <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" color="error" startIcon={<DeleteIcon />} disabled={busy || !picked.length} onClick={() => setConfirm(true)}>
              {picked.length ? `Seçilen ${picked.length} Satırı Sözden Sil` : 'Seçilenleri Sözden Sil'}
            </Button>
            <Button size="small" color="inherit" disabled={busy} onClick={() => setOff(all ? new Set(lines.map((l) => l.lineId)) : new Set())}>
              {all ? 'Seçimi Kaldır' : 'Tümünü Seç'}
            </Button>
          </Stack>
        ) : null}
      </Collapse>
      <ConfirmDialog
        open={confirm} onClose={() => setConfirm(false)} loading={busy}
        onConfirm={() => { void onDelete(picked.map((l) => l.index)).then(() => setConfirm(false), () => setConfirm(false)); }}
        title="Satırları Sözden Sil"
        message={`${picked.length} satır (${picked.slice(0, 5).map((l) => `“${l.text}”`).join(', ')}${picked.length > 5 ? ' ve diğerleri' : ''}) söz sürümünden silinecek, geri alınamaz.${otherRecordings ? ` Bu sözü ${otherRecordings} kayıt daha kullanıyor, satırlar orada da silinir.` : ''} Dinleyicideki söz, yayınlayana kadar değişmez.`}
        confirmText="Satırları Sil" severity="error"
      />
    </Alert>
  );
});
UntimedPanel.displayName = 'UntimedPanel';
export default UntimedPanel;
