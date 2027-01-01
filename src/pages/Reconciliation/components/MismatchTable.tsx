import { useState, useMemo } from 'react';
import {
  Paper, Box, Typography, Stack, Chip, Button, IconButton, Tooltip,
  Table, TableHead, TableRow, TableCell, TableBody, TablePagination,
  ToggleButtonGroup, ToggleButton, TextField, InputAdornment,
} from '@mui/material';
import {
  Search as SearchIcon,
  ContentCopy as CopyIcon,
} from '@mui/icons-material';
import type { Mismatch } from '../../../services/reconciliation/reconciliationTypes';
import { formatAge, formatMoney, safeDate, TYPE_COLOR, TYPE_LABEL, STATUS_LABEL, PROVIDER_LABEL, SEVERITY_COLOR, SEVERITY_LABEL } from './helpers';

interface Props {
  rows?: Mismatch[];
  onResolve: (mismatch: Mismatch) => void;
}

const TYPE_FILTERS = [
  { key: 'ALL', label: 'Tümü' },
  { key: 'PAID_NOT_RECORDED', label: 'Ödenmiş, Bileti Yok' },
  { key: 'PROVIDER_DB_DRIFT', label: 'iyzico’da Olmayan' },
  { key: 'DUPLICATE_TRANSACTION', label: 'İki Kez Ödenmiş' },
  { key: 'STALE_PENDING', label: 'Sonucu Gelmemiş' },
];

export default function MismatchTable({ rows, onResolve }: Props) {
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const filtered = useMemo(() => {
    const data = rows || [];
    const q = search.trim().toLowerCase();
    return data.filter(m => {
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false;
      if (q) {
        const hay = [m.paymentId, m.orderId, m.transactionId].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, typeFilter, search]);

  const paginated = filtered.slice(page * rowsPerPage, (page + 1) * rowsPerPage);

  const handleCopy = (text?: string) => {
    if (text) navigator.clipboard?.writeText(text).catch(() => { /* ignore */ });
  };

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#FFFFFF', borderColor: 'rgba(26,92,40,0.12)', overflow: 'hidden' }}>
      {/* Filter bar */}
      <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid rgba(0,0,0,0.05)', display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <ToggleGroup value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(0); }} options={TYPE_FILTERS} />
        <Box sx={{ flex: 1 }} />
        <TextField
          size="small"
          placeholder="Ödeme ya da sipariş numarası"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(0); }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 16, color: 'rgba(30,41,59,0.45)' }} /></InputAdornment>,
          }}
          sx={{
            minWidth: 260,
            '& .MuiOutlinedInput-root': {
              bgcolor: 'rgba(0,0,0,0.02)',
              fontSize: 12,
              color: '#1E293B',
              '& fieldset': { borderColor: 'rgba(0,0,0,0.06)' },
            },
          }}
        />
      </Box>

      {/* Table */}
      {!rows || rows.length === 0 ? (
        <Box sx={{ py: 6, textAlign: 'center' }}>
          <Typography sx={{ fontSize: 14, color: '#22c55e', fontWeight: 700 }}>
            Uyuşmazlık Yok
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)', mt: 0.5 }}>
            iyzico ile kayıtlarımız aynı; yapmanız gereken bir şey yok.
          </Typography>
        </Box>
      ) : filtered.length === 0 ? (
        <Box sx={{ py: 4, textAlign: 'center' }}>
          <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.45)', fontStyle: 'normal' }}>
            Bu filtrede kayıt yok.
          </Typography>
        </Box>
      ) : (
        <>
          <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{
            '& .MuiTableCell-root': { borderBottomColor: 'rgba(0,0,0,0.05)', color: '#1E293B' },
          }}>
            <TableHead>
              <TableRow>
                <HeaderCell>Önem</HeaderCell>
                <HeaderCell>Sorun</HeaderCell>
                <HeaderCell>Sipariş</HeaderCell>
                <HeaderCell>Bizde / iyzico’da</HeaderCell>
                <HeaderCell align="right">Tutar</HeaderCell>
                <HeaderCell align="center">Süre</HeaderCell>
                <HeaderCell>Sipariş Tarihi</HeaderCell>
                <HeaderCell align="right">{''}</HeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginated.map(m => (
                <TableRow key={m.paymentId} hover sx={{ '&:hover': { bgcolor: 'rgba(26,92,40,0.05) !important' } }}>
                  <TableCell>
                    <Chip
                      label={SEVERITY_LABEL[m.severity] || m.severity}
                      size="small"
                      sx={{
                        bgcolor: `${SEVERITY_COLOR[m.severity] || '#64748b'}22`,
                        color: SEVERITY_COLOR[m.severity] || '#64748b',
                        fontSize: 12,
                        fontWeight: 700,
                        height: 20,
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: TYPE_COLOR[m.type] || '#1E293B' }}>
                      {TYPE_LABEL[m.type] || m.type}
                    </Typography>
                    {m.suggestedAction && (
                      <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.70)', maxWidth: 340 }}>{m.suggestedAction}</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Stack spacing={0.25}>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.70)' }}>
                          {(m.orderId || m.paymentId).slice(0, 8)}…
                        </Typography>
                        <Tooltip title="Sipariş numarasını kopyala (iyzico panelinde bununla arayın)" arrow>
                          <IconButton size="small" aria-label="Sipariş numarasını kopyala" onClick={() => handleCopy(m.orderId || m.paymentId)} sx={{ p: 0.25 }}>
                            <CopyIcon sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack spacing={0.25}>
                      <Chip label={STATUS_LABEL[m.dbStatus ?? ''] || m.dbStatus || '—'} size="small" sx={{ fontSize: 12, fontWeight: 700, height: 22, bgcolor: 'rgba(0,0,0,0.05)', color: '#1E293B' }} />
                      {m.providerResponseCode && (
                        <Typography sx={{ fontSize: 12, color: 'rgba(30,41,59,0.55)' }}>
                          iyzico: {PROVIDER_LABEL[m.providerResponseCode] || m.providerResponseCode}
                        </Typography>
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell align="right" sx={{ fontSize: 12, fontWeight: 700 }}>
                    {formatMoney(m.dbAmount, m.currency)}
                  </TableCell>
                  <TableCell align="center" sx={{ fontSize: 12 }}>{formatAge(m.ageMinutes)}</TableCell>
                  <TableCell sx={{ fontSize: 12, color: 'rgba(30,41,59,0.60)' }}>
                    {safeDate(m.createdAt)}
                  </TableCell>
                  <TableCell align="right">
                    <Button data-edit size="small" variant="outlined" onClick={() => onResolve(m)} sx={{ whiteSpace: 'nowrap' }}>Karar Ver</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </Box>
          <TablePagination
            component="div"
            count={filtered.length}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[25, 50, 100]}
            labelRowsPerPage="Sayfa başı"
            labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`}
            sx={{
              color: 'rgba(30,41,59,0.70)',
              borderTop: '1px solid rgba(0,0,0,0.05)',
              '& .MuiSelect-icon': { color: 'rgba(30,41,59,0.55)' },
            }}
          />
        </>
      )}
    </Paper>
  );
}

function HeaderCell({ children, align }: { children: React.ReactNode; align?: 'right' | 'center' }) {
  return (
    <TableCell align={align} sx={{ fontSize: 12, fontWeight: 700, color: 'rgba(30,41,59,0.55) !important' }}>
      {children}
    </TableCell>
  );
}

function ToggleGroup({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { key: string; label: string }[] }) {
  return (
    <ToggleButtonGroup
      size="small"
      value={value}
      exclusive
      onChange={(_, v) => v && onChange(v)}
      sx={{
        bgcolor: 'rgba(0,0,0,0.02)',
        border: '1px solid rgba(0,0,0,0.06)',
        '& .MuiToggleButton-root': {
          color: 'rgba(30,41,59,0.60)',
          fontSize: 12,
          fontWeight: 700,
          px: 1.25,
          py: 0.5,
          border: 'none',
          textTransform: 'none',
          '&.Mui-selected': {
            bgcolor: 'rgba(26,92,40,0.18)',
            color: '#1A5C28',
          },
        },
      }}
    >
      {options.map(o => (
        <ToggleButton key={o.key} value={o.key}>{o.label}</ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
