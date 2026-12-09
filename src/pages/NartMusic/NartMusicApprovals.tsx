import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Chip, Collapse, IconButton, LinearProgress, Paper, Stack, ToggleButton, ToggleButtonGroup, Tooltip,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircle';
import PendingIcon from '@mui/icons-material/RadioButtonUnchecked';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import { PageContainer, PageHeader } from '../../components/Page';
import {
  LAYER_LABEL, layerKey, musicError, musicService, type LayerKind, type LyricLine, type PendingLayers,
} from '../../services/musicService';
import { useMusicCaps } from './musicUi';

/** NartMusic › Onay Bekleyenler: onaylanmamış söz katmanlarını yerinde inceleme ve onaylama kuyruğu. */
const FILTERS = [
  { key: '', label: 'Tümü', kind: undefined, lang: undefined },
  { key: 'latn', label: LAYER_LABEL.latn, kind: 'latn', lang: undefined },
  { key: 'orig', label: LAYER_LABEL.orig, kind: 'orig', lang: undefined },
  { key: 'pron', label: LAYER_LABEL.pron, kind: 'pron', lang: undefined },
  { key: 'tr', label: LAYER_LABEL.tr, kind: 'trans', lang: 'tr' },
  { key: 'en', label: LAYER_LABEL.en, kind: 'trans', lang: 'en' },
] as const;

export default function NartMusicApprovals() {
  const navigate = useNavigate();
  const { canEdit } = useMusicCaps();
  const [filter, setFilter] = useState('');
  const [expandedWork, setExpandedWork] = useState<string | null>(null);
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['music', 'pending-layers', f.kind, f.lang],
    queryFn: () => musicService.pendingLayers({ kind: f.kind, lang: f.lang }),
  });

  const groups = Object.values(data.reduce<Record<string, { workId: string; workTitle: string; rows: PendingLayers[] }>>((acc, p) => {
    (acc[p.workId] ??= { workId: p.workId, workTitle: p.workTitle, rows: [] }).rows.push(p);
    return acc;
  }, {})).sort((x, y) => y.rows.reduce((a, r) => a + r.pending, 0) - x.rows.reduce((a, r) => a + r.pending, 0));

  return (
    <PageContainer>
      <PageHeader
        title="Onay Bekleyenler"
        subtitle="Onaylanmamış söz satırlarını buradan inceleyip onaylayabilir veya doğrudan şarkı söz editörünü açabilirsiniz."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Onay Bekleyenler' }]}
      />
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
          <Stack spacing={1.5}>
            {groups.map((g) => {
              const open = expandedWork === g.workId;
              const versionIds = [...new Set(g.rows.map((r) => r.versionId))];
              return (
                <Paper key={g.workId} variant="outlined" sx={{ overflow: 'hidden' }}>
                  <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    spacing={2}
                    alignItems={{ md: 'center' }}
                    onClick={() => setExpandedWork(open ? null : g.workId)}
                    sx={{ px: 2.5, py: 1.75, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography fontWeight={700}>{g.workTitle}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {[...new Set(g.rows.map((r) => r.versionLabel))].join(', ')}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      {g.rows.map((r) => (
                        <Chip
                          key={`${r.versionId}:${r.kind}:${r.lang ?? ''}`}
                          size="small"
                          variant="outlined"
                          color={r.kind === 'trans' ? 'default' : 'warning'}
                          label={`${LAYER_LABEL[layerKey(r.kind, r.lang)] ?? r.kind}: ${r.pending}/${r.total}`}
                        />
                      ))}
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center" onClick={(e) => e.stopPropagation()}>
                      <Button size="small" variant="outlined" onClick={() => setExpandedWork(open ? null : g.workId)}
                        endIcon={<ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />}>
                        {open ? 'Kapat' : 'Yerinde İncele'}
                      </Button>
                      <Button size="small" onClick={() => navigate(`/music/works/${g.workId}?sekme=sozler`)}>
                        Editörde Aç
                      </Button>
                    </Stack>
                  </Stack>

                  <Collapse in={open} unmountOnExit>
                    <Box sx={{ borderTop: 1, borderColor: 'divider', p: 2.5, bgcolor: 'action.hover' }}>
                      <Stack spacing={2}>
                        {versionIds.map((vid) => (
                          <InlineVersionApproval
                            key={vid}
                            versionId={vid}
                            pendingRows={g.rows.filter((r) => r.versionId === vid)}
                            canEdit={canEdit}
                          />
                        ))}
                      </Stack>
                    </Box>
                  </Collapse>
                </Paper>
              );
            })}
          </Stack>
        ) : null}
      </Stack>
    </PageContainer>
  );
}

function InlineVersionApproval({ versionId, pendingRows, canEdit }: {
  versionId: string;
  pendingRows: PendingLayers[];
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const { data: version, isLoading } = useQuery({
    queryKey: ['music', 'lyric-version', versionId],
    queryFn: () => musicService.lyricVersion(versionId),
  });

  const approveAll = useMutation({
    mutationFn: ({ kind, lang }: { kind: LayerKind; lang?: string }) => musicService.approveLayerKind(versionId, kind, lang, true),
    onSuccess: (v) => {
      qc.setQueryData(['music', 'lyric-version', versionId], v);
      qc.invalidateQueries({ queryKey: ['music', 'pending-layers'] });
      qc.invalidateQueries({ queryKey: ['music', 'overview'] });
      enqueueSnackbar('Katman satırları onaylandı', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  const approveOne = useMutation({
    mutationFn: ({ layerId, approved }: { layerId: string; approved: boolean }) => musicService.approveLayer(layerId, approved),
    onSuccess: (v) => {
      qc.setQueryData(['music', 'lyric-version', versionId], v);
      qc.invalidateQueries({ queryKey: ['music', 'pending-layers'] });
    },
    onError: (e) => enqueueSnackbar(musicError(e), { variant: 'error' }),
  });

  if (isLoading) return <LinearProgress />;
  if (!version) return null;

  const getLayer = (line: LyricLine, r: PendingLayers) => {
    if (r.kind === 'latn') return line.latn;
    if (r.kind === 'orig') return line.orig;
    if (r.kind === 'pron') return line.pron;
    return r.lang === 'en' ? line.en : line.tr;
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.paper' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1.5 }}>
        <Typography variant="subtitle2" fontWeight={700}>{version.label}</Typography>
        {canEdit ? (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {pendingRows.map((r) => (
              <Button
                key={`${r.kind}:${r.lang ?? ''}`}
                size="small"
                variant="contained"
                disabled={approveAll.isPending}
                onClick={() => approveAll.mutate({ kind: r.kind, lang: r.lang })}
              >
                {LAYER_LABEL[layerKey(r.kind, r.lang)] ?? r.kind}: Tümünü Onayla ({r.pending})
              </Button>
            ))}
          </Stack>
        ) : null}
      </Stack>

      <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
        {version.lines.map((line, idx) => (
          <Stack key={line.id} direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ minWidth: 26 }}>#{idx + 1}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{line.latn?.text || line.orig?.text || '—'}</Typography>
              {line.pron?.text ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{line.pron.text}</Typography> : null}
              {line.tr?.text ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>TR: {line.tr.text}</Typography> : null}
            </Box>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {pendingRows.map((r) => {
                const layer = getLayer(line, r);
                if (!layer) return null;
                const ok = layer.status === 'approved';
                return (
                  <Tooltip key={layer.id} title={ok ? 'Onaylı (geri almak için tıklayın)' : 'Onayla'}>
                    <span>
                      <IconButton
                        size="small"
                        disabled={!canEdit || approveOne.isPending}
                        onClick={() => approveOne.mutate({ layerId: layer.id, approved: !ok })}
                      >
                        {ok ? <CheckIcon fontSize="small" color="success" /> : <PendingIcon fontSize="small" color="warning" />}
                      </IconButton>
                    </span>
                  </Tooltip>
                );
              })}
            </Stack>
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}
