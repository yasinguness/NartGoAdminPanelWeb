import { useState } from 'react';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { AUDIT_LABEL, type AuditFinding } from './lyricAudit';

const SHORT = 5;

/** Söz denetiminin bulduğu satırlar. Kaydı ve yayını durdurmaz; sorun yoksa hiç görünmez. */
export default function LyricAuditPanel({ findings, onFixAlphabet, onGo, onEdit, disabled }: {
  findings: AuditFinding[]; onFixAlphabet?: () => void; onGo?: (f: AuditFinding) => void; onEdit?: (f: AuditFinding) => void; disabled?: boolean;
}) {
  const [all, setAll] = useState(false);
  if (!findings.length) return null;
  const shown = all ? findings : findings.slice(0, SHORT);
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderLeft: 3, borderLeftColor: 'warning.main' }}>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Typography variant="body2" fontWeight={700}>Söz Denetimi: {findings.length} Uyarı</Typography>
          <Typography variant="caption" color="text.secondary">Kaydetmenizi engellemez; yazılış bilerek böyleyse geçebilirsiniz.</Typography>
        </Box>
        {onFixAlphabet && findings.some((f) => f.fix) ? (
          <Button size="small" variant="outlined" disabled={disabled} onClick={onFixAlphabet}>Karışık Harfleri Düzelt</Button>
        ) : null}
      </Stack>
      <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1 }}>
        {shown.map((f) => (
          <Stack component="li" key={`${f.row}:${f.kind}:${f.field}`} direction="row" spacing={1} alignItems="baseline" flexWrap="wrap" useFlexGap>
            <Typography variant="body2" sx={{ flex: 1, minWidth: 160 }}>
              <Box component="span" fontWeight={600}>{f.row + 1}. satır, {AUDIT_LABEL[f.kind]}:</Box> {f.message}
            </Typography>
            {onEdit && <Button size="small" disabled={disabled} sx={{ py: 0 }} onClick={() => onEdit(f)}>Düzenle</Button>}
            {onGo ? <Button size="small" sx={{ flexShrink: 0, py: 0 }} onClick={() => onGo(f)}>Satıra Git</Button> : null}
          </Stack>
        ))}
      </Stack>
      {findings.length > SHORT ? (
        <Button size="small" sx={{ mt: 0.5 }} onClick={() => setAll((v) => !v)}>
          {all ? 'Daha Az Göster' : `Hepsini Göster (${findings.length})`}
        </Button>
      ) : null}
    </Paper>
  );
}
