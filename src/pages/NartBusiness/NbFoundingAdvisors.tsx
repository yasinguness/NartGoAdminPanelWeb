import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useNbMobile } from '../../components/nartbusiness';
import { NbPageHeader } from '../../components/nartbusiness/ui';
import { nbAdminService } from '../../services/nartbusiness/nbAdminService';
import type { NbFoundingAdvisor, NbMember } from '../../services/nartbusiness/nbTypes';

/**
 * Kurucu danışmanlar (ağabey katmanı, v2 belgesi Bölüm 3.2).
 *
 * Her şehirde 3-5 kıdemli üye: ayda en az bir tanıştırma, şehrindeki kapalı
 * masa, yeni başvurulara referans. Karşılığı statü: portalda rozet, açık
 * sitede Hakkımızda sayfasında adıyla tanıtım. Bu yüzden rolü vermeden önce
 * kişinin açık sitede tanıtılmayı kabul ettiğinden emin olun.
 */
export default function NbFoundingAdvisors() {
  const fullScreen = useNbMobile();
  const [items, setItems] = useState<NbFoundingAdvisor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NbMember[]>([]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setItems(await nbAdminService.listFoundingAdvisors());
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Liste yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!adding) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const page = await nbAdminService.listMembers({ q, page: 0, size: 8 });
        if (alive) setResults(page?.content ?? []);
      } catch {
        if (alive) setResults([]);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, adding]);

  async function act(memberId: string, fn: () => Promise<unknown>) {
    setBusyId(memberId);
    setError(null);
    try {
      await fn();
      setAdding(false);
      setQuery('');
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'İşlem yapılamadı');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Box>
      <NbPageHeader
        eyebrow="NartBusiness"
        title="Kurucu Danışmanlar"
        subtitle="Tanıştırmaları ve kapalı masaları üstlenen kıdemli üyeler. Portalda rozetle görünür, açık sitede Hakkımızda sayfasında adıyla tanıtılır."
        actions={
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>
            Danışman Ekle
          </Button>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : items.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography color="text.secondary">Henüz kurucu danışman yok.</Typography>
        </Paper>
      ) : (
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Kişi</TableCell>
                  <TableCell>Firma</TableCell>
                  <TableCell>Şehir</TableCell>
                  <TableCell>Başlangıç</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((a) => (
                  <TableRow key={a.memberId} hover>
                    <TableCell>
                      <Link component={RouterLink} to={`/nartbusiness/members/${a.memberId}`} underline="hover">
                        {a.displayName || 'İsimsiz üye'}
                      </Link>
                      {a.personTitle && <Typography variant="caption" color="text.secondary" display="block">{a.personTitle}</Typography>}
                    </TableCell>
                    <TableCell>{a.companyName || '—'}</TableCell>
                    <TableCell>{a.city || '—'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {new Date(a.since).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" color="warning" disabled={busyId === a.memberId}
                        onClick={() => act(a.memberId, () => nbAdminService.revokeFoundingAdvisor(a.memberId))}>
                        Rolü Geri Al
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Dialog open={adding} onClose={() => !busyId && setAdding(false)} fullWidth maxWidth="sm" fullScreen={fullScreen}>
        <DialogTitle>Kurucu Danışman Ekle</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ my: 1 }}>
            Kişi açık sitede adı, ünvanı, firması ve şehriyle tanıtılacak. Bunu kabul ettiğinden emin olun.
          </Alert>
          <TextField
            label="Üye ara"
            placeholder="Firma adı, kişi adı ya da e-posta"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            fullWidth
            autoFocus
            sx={{ mt: 1 }}
          />
          {results.length > 0 && (
            <List dense sx={{ border: 1, borderColor: 'divider', borderRadius: 1, mt: 1 }}>
              {results.map((m) => (
                <ListItemButton key={m.memberId} disabled={!!busyId}
                  onClick={() => act(m.memberId, () => nbAdminService.grantFoundingAdvisor(m.memberId))}>
                  <ListItemText primary={m.companyName || m.displayName || m.email || 'İsimsiz üye'} secondary={m.city} />
                </ListItemButton>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdding(false)} disabled={!!busyId}>Kapat</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
