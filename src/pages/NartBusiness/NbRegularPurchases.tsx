import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Link,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useNbMobile } from '../../components/nartbusiness';
import { NbPageHeader } from '../../components/nartbusiness/ui';
import { nbAdminService } from '../../services/nartbusiness/nbAdminService';
import type { NbRegularPurchasesRow } from '../../services/nartbusiness/nbTypes';

/**
 * Alım listesi (v2 belgesi, Bölüm 1.1).
 *
 * Ekip her üyeye telefonda "Düzenli olarak dışarıdan satın aldığınız 5 şey
 * nedir?" diye sorar ve buraya yazar. Kalemler sekmesi tanıştırmayı iki
 * yönlü yapmak için: bir kalemi kim alıyor, ağda kim satıyor olabilir.
 */

const MAX_ITEMS = 5;
const ITEM_MAX_LEN = 80;
const TR = 'tr-TR';

const norm = (s: string) => s.trim().toLocaleLowerCase(TR);

function nameOf(r: NbRegularPurchasesRow) {
  return r.companyName || r.displayName || 'İsimsiz üye';
}

/**
 * Bir kalemi satıyor olabilecek üyeler: sunduğu başlıklardan biri kalemi
 * içeriyor ya da kalem başlığı içeriyor. Kaba bir eşleme; ekip için ipucu,
 * kesin bilgi değil, ekranda da öyle yazıyor.
 */
function possibleSellers(item: string, rows: NbRegularPurchasesRow[], buyers: Set<string>) {
  const k = norm(item);
  if (k.length < 3) return [];
  return rows.filter(
    (r) =>
      !buyers.has(r.memberId) &&
      r.offerings.some((o) => {
        const t = norm(o);
        return t.length >= 3 && (t.includes(k) || k.includes(t));
      }),
  );
}

export default function NbRegularPurchases() {
  const fullScreen = useNbMobile();
  const [rows, setRows] = useState<NbRegularPurchasesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'members' | 'items'>('members');
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ row: NbRegularPurchasesRow; items: string[] } | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setRows(await nbAdminService.listRegularPurchases());
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Alım listesi yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filled = rows.filter((r) => r.items.length > 0).length;

  const visibleRows = useMemo(() => {
    const q = norm(query);
    return rows.filter(
      (r) =>
        (!onlyEmpty || r.items.length === 0) &&
        (!q || norm(nameOf(r)).includes(q) || (r.city && norm(r.city).includes(q)) || r.items.some((i) => norm(i).includes(q))),
    );
  }, [rows, onlyEmpty, query]);

  const items = useMemo(() => {
    const map = new Map<string, { label: string; buyers: NbRegularPurchasesRow[] }>();
    for (const r of rows) {
      for (const i of r.items) {
        const k = norm(i);
        const entry = map.get(k) ?? { label: i, buyers: [] };
        entry.buyers.push(r);
        map.set(k, entry);
      }
    }
    return Array.from(map.values())
      .map((e) => ({ ...e, sellers: possibleSellers(e.label, rows, new Set(e.buyers.map((b) => b.memberId))) }))
      .sort((a, b) => b.buyers.length - a.buyers.length || a.label.localeCompare(b.label, TR));
  }, [rows]);

  function openEdit(row: NbRegularPurchasesRow) {
    const padded = [...row.items];
    while (padded.length < MAX_ITEMS) padded.push('');
    setEditing({ row, items: padded });
  }

  async function save() {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await nbAdminService.setRegularPurchases(
        editing.row.memberId,
        editing.items.map((i) => i.trim()).filter(Boolean),
      );
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  }

  const memberLink = (r: NbRegularPurchasesRow) => (
    <Link component={RouterLink} to={`/nartbusiness/members/${r.memberId}`} underline="hover">
      {nameOf(r)}
    </Link>
  );

  return (
    <Box>
      <NbPageHeader
        eyebrow="NartBusiness"
        title="Alım Listesi"
        subtitle="Üyeye tek soru: “Düzenli olarak dışarıdan satın aldığınız 5 şey nedir?” Cevabı buraya yazın. Her tanıştırmada “o da size satabilir” diyebilmek için."
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {rows.length} üyenin {filled} tanesinin listesi dolu.
          </Typography>

          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
            <Tab value="members" label="Üyeler" />
            <Tab value="items" label={`Kalemler (${items.length})`} />
          </Tabs>

          {tab === 'members' ? (
            <Paper variant="outlined">
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ p: 2 }}>
                <TextField
                  size="small"
                  label="Ara"
                  placeholder="Firma, şehir ya da kalem"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  sx={{ minWidth: 260 }}
                />
                <FormControlLabel
                  control={<Switch checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} />}
                  label="Yalnız listesi boş olanlar"
                />
              </Stack>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Üye</TableCell>
                      <TableCell>Telefon</TableCell>
                      <TableCell>Düzenli Aldıkları</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visibleRows.map((r) => (
                      <TableRow key={r.memberId} hover>
                        <TableCell sx={{ minWidth: 180 }}>
                          {memberLink(r)}
                          {r.city && <Typography variant="caption" color="text.secondary" display="block">{r.city}</Typography>}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.phoneNumber || '—'}</TableCell>
                        <TableCell>
                          {r.items.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">Henüz sorulmadı</Typography>
                          ) : (
                            <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                              {r.items.map((i) => <Chip key={i} size="small" label={i} />)}
                            </Stack>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Button size="small" onClick={() => openEdit(r)}>
                            {r.items.length === 0 ? 'Yaz' : 'Düzenle'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {visibleRows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4}>
                          <Typography variant="body2" color="text.secondary">Bu seçime uyan üye yok.</Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          ) : (
            <Paper variant="outlined">
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                “Satıyor olabilir” sütunu üyelerin “Sunduğu” başlıklarından kaba bir eşleme; tanıştırmadan önce üyeye sorun.
              </Typography>
              {items.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>Henüz kalem yazılmadı.</Typography>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Kalem</TableCell>
                        <TableCell>Alan Üyeler</TableCell>
                        <TableCell>Satıyor Olabilir</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {items.map((e) => (
                        <TableRow key={norm(e.label)} hover>
                          <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{e.label}</TableCell>
                          <TableCell>
                            <Stack spacing={0.25}>{e.buyers.map((b) => <span key={b.memberId}>{memberLink(b)}</span>)}</Stack>
                          </TableCell>
                          <TableCell>
                            {e.sellers.length === 0 ? (
                              <Typography variant="body2" color="text.secondary">—</Typography>
                            ) : (
                              <Stack spacing={0.25}>{e.sellers.map((s) => <span key={s.memberId}>{memberLink(s)}</span>)}</Stack>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Paper>
          )}
        </>
      )}

      <Dialog open={!!editing} onClose={() => !saving && setEditing(null)} fullWidth maxWidth="sm" fullScreen={fullScreen}>
        <DialogTitle>{editing ? nameOf(editing.row) : ''}</DialogTitle>
        <DialogContent>
          {editing && (
            <Stack spacing={1.5} sx={{ mt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Düzenli olarak dışarıdan satın aldıkları. Örnek: nakliye, paslanmaz sac, kaynak teli, ambalaj, işyeri sigortası.
              </Typography>
              {editing.items.map((v, idx) => (
                <TextField
                  key={idx}
                  size="small"
                  label={`${idx + 1}. kalem`}
                  value={v}
                  onChange={(e) => {
                    const next = [...editing.items];
                    next[idx] = e.target.value.slice(0, ITEM_MAX_LEN);
                    setEditing({ ...editing, items: next });
                  }}
                  autoFocus={idx === 0}
                />
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={saving}>Vazgeç</Button>
          <Button variant="contained" onClick={save} disabled={saving}>
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
