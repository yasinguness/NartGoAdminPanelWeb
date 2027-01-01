import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Button, Chip, CircularProgress, InputAdornment, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import { useRole } from '../../hooks/useRole';
import { useRecordEditors } from '../../components/heritage/useRecordEditors';
import { errorText } from '../../services/heritageReviewService';
import { FAMILY_RACES, familyRaceLabel, heritageFamilyService, type FamilyPage } from '../../services/heritageFamilyService';

const PAGE = 50;

/** Sülale listesi: ara, tıkla, düzenle. ?sulale=<id> kaydı doğrudan açar (panel araması). */
export default function FamilyList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [race, setRace] = useState('');
  const [status, setStatus] = useState<'active' | 'deleted'>('active');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<FamilyPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);

  useEffect(() => { const t = window.setTimeout(() => { setQuery(q.trim()); setPage(0); }, 300); return () => window.clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setLoading(true);
    try {
      const r = await heritageFamilyService.list({ q: query, race, status, page, size: PAGE });
      if (mine === request.current) { setData(r); setError(''); }
    } catch (e) { if (mine === request.current) setError(errorText(e)); } finally { if (mine === request.current) setLoading(false); }
  }, [query, race, status, page]);
  useEffect(() => { void load(); }, [load]);

  const canCreate = useRole().can('heritage.family.create');
  const { openFamily, editors } = useRecordEditors(() => void load());
  useEffect(() => {
    const id = Number(searchParams.get('sulale'));
    if (!id) return;
    openFamily(id);
    setSearchParams((p) => { p.delete('sulale'); return p; }, { replace: true });
  }, [searchParams, setSearchParams, openFamily]);

  return (
    <>
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <TextField size="small" fullWidth placeholder="Sülale adı ya da yazılışı ara" value={q} onChange={(e) => setQ(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <TextField size="small" select label="Halk" value={race} onChange={(e) => { setRace(e.target.value); setPage(0); }} sx={{ minWidth: 170 }}>
            <MenuItem value="">Tümü</MenuItem>
            {FAMILY_RACES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
          </TextField>
          <TextField size="small" select label="Durum" value={status} onChange={(e) => { setStatus(e.target.value as 'active' | 'deleted'); setPage(0); }} sx={{ minWidth: 140 }}>
            <MenuItem value="active">Yayında</MenuItem>
            <MenuItem value="deleted">Silinenler</MenuItem>
          </TextField>
          {canCreate && <Button variant="contained" startIcon={<AddIcon />} onClick={() => openFamily('new', data?.total === 0 ? q.trim() : '')} sx={{ flexShrink: 0 }}>Yeni Sülale Ekle</Button>}
        </Stack>
      </Paper>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Paper variant="outlined">
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Sülale</TableCell><TableCell>Diğer Yazılışlar</TableCell><TableCell>Halk</TableCell><TableCell align="right">Köy</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {loading && !data && <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4 }}><CircularProgress size={24} /></TableCell></TableRow>}
              {!loading && data?.items.length === 0 && <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4, color: 'text.secondary' }}>{status === 'deleted' ? 'Silinmiş sülale yok.' : canCreate ? 'Sülale bulunamadı. Aradığınız sülale yoksa "Yeni Sülale Ekle" ile açın.' : 'Sülale bulunamadı.'}</TableCell></TableRow>}
              {data?.items.map((f) => (
                <TableRow key={f.id} hover tabIndex={0} sx={{ cursor: 'pointer', opacity: loading ? 0.6 : 1 }} onClick={() => openFamily(f.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') openFamily(f.id); }}>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography fontWeight={600}>{f.name}</Typography>
                      {f.cyrillic && <Typography variant="body2" color="text.secondary">{f.cyrillic}</Typography>}
                      {status === 'deleted' && <Chip size="small" color="warning" label="Silinmiş" />}
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{f.spellings}</TableCell>
                  <TableCell>{familyRaceLabel(f.race)}</TableCell>
                  <TableCell align="right">{f.villages}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {data && <TablePagination component="div" count={data.total} page={data.page} onPageChange={(_, p) => setPage(p)} rowsPerPage={PAGE} rowsPerPageOptions={[PAGE]} labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`} />}
      </Paper>
      {editors}
    </>
  );
}
