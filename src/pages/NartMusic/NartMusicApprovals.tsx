import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, LinearProgress, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { LAYER_LABEL, layerKey, musicError, musicService, type PendingLayers } from '../../services/musicService';

/** NartMusic › Onay Bekleyen Katmanlar: onaylanmamış söz katmanı olan sürümler. Yayın için Kiril ve okunuş onaylı olmalı. */
const FILTERS = [
  { key: '', label: 'Tümü', kind: undefined, lang: undefined },
  { key: 'orig', label: LAYER_LABEL.orig, kind: 'orig', lang: undefined },
  { key: 'pron', label: LAYER_LABEL.pron, kind: 'pron', lang: undefined },
  { key: 'tr', label: LAYER_LABEL.tr, kind: 'trans', lang: 'tr' },
  { key: 'en', label: LAYER_LABEL.en, kind: 'trans', lang: 'en' },
] as const;

export default function NartMusicApprovals() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['music', 'pending-layers', f.kind, f.lang],
    queryFn: () => musicService.pendingLayers({ kind: f.kind, lang: f.lang }),
  });
  // Aynı şarkının katmanları tek satırda; en çok bekleyen üstte.
  const groups = Object.values(data.reduce<Record<string, { workId: string; workTitle: string; rows: PendingLayers[] }>>((acc, p) => {
    (acc[p.workId] ??= { workId: p.workId, workTitle: p.workTitle, rows: [] }).rows.push(p);
    return acc;
  }, {})).sort((x, y) => y.rows.reduce((a, r) => a + r.pending, 0) - x.rows.reduce((a, r) => a + r.pending, 0));

  return (
    <PageContainer>
      <PageHeader title="Onay Bekleyenler"
        subtitle="Onaylanmamış söz satırları. Yayın için Kiril metin ve Türkçe okunuş onaylı olmalı; çeviriler yayını durdurmaz." />
      <Stack spacing={2}>
        <ToggleButtonGroup size="small" exclusive value={filter} onChange={(_, v) => { if (v !== null) setFilter(v); }}
          sx={{
            '& .MuiToggleButton-root': { textTransform: 'none', px: 1.75, fontWeight: 500 },
            '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'text.primary', color: 'background.paper' },
          }}>
          {FILTERS.map((x) => <ToggleButton key={x.key} value={x.key}>{x.label}</ToggleButton>)}
        </ToggleButtonGroup>
        {isLoading ? <LinearProgress /> : null}
        {error ? <Alert severity="error">{musicError(error, 'Liste alınamadı')}</Alert> : null}
        {!isLoading && !error && data.length === 0 ? <Alert severity="success">Onay bekleyen satır yok.</Alert> : null}
        {groups.length ? (
          <Paper variant="outlined">
            {groups.map((g, k) => (
              <Stack key={g.workId} direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}
                onClick={() => navigate(`/music/works/${g.workId}?sekme=sozler`)}
                sx={{ px: 2.5, py: 1.75, cursor: 'pointer', borderTop: k ? 1 : 0, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600}>{g.workTitle}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {[...new Set(g.rows.map((r) => r.versionLabel))].join(', ')}
                  </Typography>
                </Box>
                <Stack spacing={0.25} sx={{ minWidth: { md: 280 } }}>
                  {g.rows.map((r) => (
                    <Typography key={`${r.versionId}:${r.kind}:${r.lang ?? ''}`} variant="body2">
                      <Box component="span" sx={{ color: r.kind === 'trans' ? 'text.secondary' : 'warning.dark', fontWeight: 600 }}>
                        {LAYER_LABEL[layerKey(r.kind, r.lang)] ?? r.kind}
                      </Box>
                      {`: ${r.total} satırın ${r.pending} tanesi bekliyor`}
                    </Typography>
                  ))}
                </Stack>
                <Button size="small" onClick={(e) => { e.stopPropagation(); navigate(`/music/works/${g.workId}?sekme=sozler`); }}>Sözleri Aç</Button>
              </Stack>
            ))}
          </Paper>
        ) : null}
      </Stack>
    </PageContainer>
  );
}
