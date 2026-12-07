import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Button, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField,
} from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { LAYER_LABEL, layerKey, musicError, musicService } from '../../services/musicService';

/** NartMusic › Onay Bekleyen Katmanlar: onaylanmamış söz katmanı olan sürümler. Yayın için Kiril ve okunuş onaylı olmalı. */
const FILTERS = [
  { key: '', label: 'Tümü', kind: undefined, lang: undefined },
  { key: 'orig', label: LAYER_LABEL.orig, kind: 'orig', lang: undefined },
  { key: 'pron', label: LAYER_LABEL.pron, kind: 'pron', lang: undefined },
  { key: 'tr', label: LAYER_LABEL.tr, kind: 'trans', lang: 'tr' },
  { key: 'en', label: LAYER_LABEL.en, kind: 'trans', lang: 'en' },
] as const;

export default function NartMusicApprovals() {
  const [filter, setFilter] = useState('');
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['music', 'pending-layers', f.kind, f.lang],
    queryFn: () => musicService.pendingLayers({ kind: f.kind, lang: f.lang }),
  });

  return (
    <PageContainer>
      <PageHeader title="Onay Bekleyen Katmanlar" breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Onay Bekleyenler' }]} />
      <Stack spacing={2}>
        <TextField select size="small" label="Katman" value={filter} onChange={(e) => setFilter(e.target.value)} sx={{ maxWidth: 260 }}>
          {FILTERS.map((x) => <MenuItem key={x.key} value={x.key}>{x.label}</MenuItem>)}
        </TextField>
        {isLoading ? <LinearProgress /> : null}
        {error ? <Alert severity="error">{musicError(error, 'Liste alınamadı')}</Alert> : null}
        {!isLoading && !error && data.length === 0 ? <Alert severity="success">Onay bekleyen katman yok.</Alert> : null}
        {data.length ? (
          <Paper variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Şarkı</TableCell><TableCell>Sürüm</TableCell><TableCell>Katman</TableCell>
                  <TableCell align="right">Bekleyen satır</TableCell><TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={`${p.versionId}:${p.kind}:${p.lang ?? ''}`} hover>
                    <TableCell>{p.workTitle}</TableCell>
                    <TableCell>{p.versionLabel}</TableCell>
                    <TableCell>{LAYER_LABEL[layerKey(p.kind, p.lang)] ?? p.kind}</TableCell>
                    <TableCell align="right">{p.pending}/{p.total}</TableCell>
                    <TableCell align="right">
                      <Button size="small" component={RouterLink} to={`/music/works/${p.workId}?sekme=sozler`}>Aç</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        ) : null}
      </Stack>
    </PageContainer>
  );
}
