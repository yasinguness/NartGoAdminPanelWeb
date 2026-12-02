import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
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
import type { NbMember, NbMemberPerk } from '../../services/nartbusiness/nbTypes';

/**
 * Üye Ayrıcalıkları (v2 belgesi, Bölüm 2).
 *
 * Ekip her üyeye telefonda "NartBusiness üyelerine özel ne verebilirsiniz?"
 * diye sorar, cevabı buraya yazar ve teyit eder. Üye kendi profilinden de
 * yazabilir; o zaman kayıt "Teyit Bekliyor" listesine düşer. Teyitsiz
 * ayrıcalık üyelere görünmez: herkesin bulabileceği bir fiyatı "üyeye özel"
 * diye göstermek güveni bozar.
 */

const PERK_MAX = 300;

type Editor = {
  member: { memberId: string; label: string } | null;
  perk: string;
  verifiedByPhone: boolean;
};

function memberLabel(p: { companyName?: string | null; displayName?: string | null }) {
  return p.companyName || p.displayName || 'İsimsiz üye';
}

function formatDate(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function NbMemberPerks() {
  const fullScreen = useNbMobile();
  const [pending, setPending] = useState<NbMemberPerk[]>([]);
  const [verified, setVerified] = useState<NbMemberPerk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [saving, setSaving] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NbMember[]>([]);
  const [searching, setSearching] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [p, v] = await Promise.all([nbAdminService.listPendingPerks(), nbAdminService.listVerifiedPerks()]);
      setPending(p);
      setVerified(v);
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Ayrıcalıklar yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Üye araması sunucuda (şirket adı, kişi adı, e-posta). Kısa sorgu gönderilmez.
  useEffect(() => {
    if (!editor || editor.member) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const page = await nbAdminService.listMembers({ q, page: 0, size: 8 });
        if (alive) setResults(page?.content ?? []);
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, editor]);

  async function act(memberId: string, fn: () => Promise<unknown>) {
    setBusyId(memberId);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'İşlem yapılamadı');
    } finally {
      setBusyId(null);
    }
  }

  function openCreate() {
    setQuery('');
    setResults([]);
    setEditor({ member: null, perk: '', verifiedByPhone: true });
  }

  function openEdit(p: NbMemberPerk) {
    setEditor({
      member: { memberId: p.memberId, label: memberLabel(p) },
      perk: p.perk,
      verifiedByPhone: !!p.verifiedAt,
    });
  }

  async function save() {
    if (!editor?.member) return;
    const perk = editor.perk.trim();
    setSaving(true);
    setError(null);
    try {
      await nbAdminService.setMemberPerk(editor.member.memberId, perk, 'Üye ayrıcalığı güncellendi');
      // Metin değiştiyse sunucu teyidi düşürür; telefonda teyit edildiyse yeniden ver.
      if (perk && editor.verifiedByPhone) await nbAdminService.verifyPerk(editor.member.memberId);
      setEditor(null);
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  }

  function row(p: NbMemberPerk, kind: 'pending' | 'verified') {
    const busy = busyId === p.memberId;
    return (
      <TableRow key={p.memberId} hover>
        <TableCell sx={{ minWidth: 180 }}>
          <Link component={RouterLink} to={`/nartbusiness/members/${p.memberId}`} underline="hover">
            {memberLabel(p)}
          </Link>
          {p.city && (
            <Typography variant="caption" color="text.secondary" display="block">{p.city}</Typography>
          )}
        </TableCell>
        <TableCell sx={{ whiteSpace: 'pre-wrap' }}>{p.perk}</TableCell>
        <TableCell sx={{ whiteSpace: 'nowrap' }}>
          {kind === 'pending' ? formatDate(p.updatedAt) : formatDate(p.verifiedAt)}
        </TableCell>
        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
          <Stack direction="row" spacing={1} justifyContent="flex-end">
            <Button size="small" onClick={() => openEdit(p)} disabled={busy}>Düzenle</Button>
            {kind === 'pending' ? (
              <Button size="small" variant="contained" disabled={busy}
                onClick={() => act(p.memberId, () => nbAdminService.verifyPerk(p.memberId))}>
                Teyit Et
              </Button>
            ) : (
              <Button size="small" color="warning" disabled={busy}
                onClick={() => act(p.memberId, () => nbAdminService.unverifyPerk(p.memberId))}>
                Listeden Çıkar
              </Button>
            )}
          </Stack>
        </TableCell>
      </TableRow>
    );
  }

  function table(items: NbMemberPerk[], kind: 'pending' | 'verified', empty: string) {
    if (items.length === 0) {
      return <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{empty}</Typography>;
    }
    return (
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Üye</TableCell>
              <TableCell>Ayrıcalık</TableCell>
              <TableCell>{kind === 'pending' ? 'Yazıldığı Tarih' : 'Teyit Tarihi'}</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>{items.map((p) => row(p, kind))}</TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <Box>
      <NbPageHeader
        eyebrow="NartBusiness"
        title="Üye Ayrıcalıkları"
        subtitle="Üyelerin yalnız NartBusiness üyelerine verdiği indirim ya da hizmet. Telefonla teyit edilenler üyelerin Ayrıcalıklar sayfasında görünür."
        actions={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Ayrıcalık Ekle
          </Button>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : (
        <Stack spacing={3}>
          <Paper variant="outlined">
            <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, pt: 2 }}>
              <Typography variant="h6">Teyit Bekleyenler</Typography>
              <Chip size="small" label={pending.length} />
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
              Üyeyi arayıp ayrıcalığın gerçekten üyelere özel olduğunu sorun. Herkese açık bir fiyatsa teyit etmeyin.
            </Typography>
            {table(pending, 'pending', 'Teyit bekleyen ayrıcalık yok.')}
          </Paper>

          <Paper variant="outlined">
            <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, pt: 2, pb: 1 }}>
              <Typography variant="h6">Üyelere Görünenler</Typography>
              <Chip size="small" label={verified.length} />
            </Stack>
            {table(verified, 'verified', 'Henüz teyit edilmiş ayrıcalık yok.')}
          </Paper>
        </Stack>
      )}

      <Dialog open={!!editor} onClose={() => !saving && setEditor(null)} fullWidth maxWidth="sm" fullScreen={fullScreen}>
        <DialogTitle>{editor?.member && editor.perk ? 'Ayrıcalığı Düzenle' : 'Ayrıcalık Ekle'}</DialogTitle>
        <DialogContent>
          {editor && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              {editor.member ? (
                <Box>
                  <Typography variant="caption" color="text.secondary">Üye</Typography>
                  <Typography>{editor.member.label}</Typography>
                </Box>
              ) : (
                <Box>
                  <TextField
                    label="Üye ara"
                    placeholder="Firma adı, kişi adı ya da e-posta"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    fullWidth
                    autoFocus
                  />
                  {searching && <Typography variant="caption" color="text.secondary">Aranıyor…</Typography>}
                  {results.length > 0 && (
                    <List dense sx={{ border: 1, borderColor: 'divider', borderRadius: 1, mt: 1 }}>
                      {results.map((m) => {
                        const label = m.companyName || m.displayName || m.email || 'İsimsiz üye';
                        return (
                          <ListItemButton key={m.memberId}
                            onClick={() => setEditor({ ...editor, member: { memberId: m.memberId, label } })}>
                            <ListItemText primary={label} secondary={m.city} />
                          </ListItemButton>
                        );
                      })}
                    </List>
                  )}
                </Box>
              )}

              <TextField
                label="Üyelere özel ne veriyor?"
                placeholder="Örnek: Üyelere ilk görüşme ücretsiz. Kasko ve işyeri sigortasında yüzde 10 indirim."
                value={editor.perk}
                onChange={(e) => setEditor({ ...editor, perk: e.target.value.slice(0, PERK_MAX) })}
                multiline
                minRows={3}
                fullWidth
                helperText={`${editor.perk.length}/${PERK_MAX}. Boş bırakıp kaydederseniz ayrıcalık silinir.`}
              />

              <FormControlLabel
                control={
                  <Checkbox checked={editor.verifiedByPhone}
                    onChange={(e) => setEditor({ ...editor, verifiedByPhone: e.target.checked })} />
                }
                label="Üyeyle konuştum, ayrıcalık gerçekten üyelere özel"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditor(null)} disabled={saving}>Vazgeç</Button>
          <Button variant="contained" onClick={save} disabled={saving || !editor?.member}>
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
