import { useEffect, useMemo, useState } from 'react';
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
  MenuItem,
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
import { useNbMobile } from '../../components/nartbusiness';
import { NbPageHeader } from '../../components/nartbusiness/ui';
import { nbAdminService } from '../../services/nartbusiness/nbAdminService';
import type { NbTalentApplication, NbTalentStatus } from '../../services/nartbusiness/nbTypes';

/**
 * CV havuzu Faz 0 · aday takibi (docs/plan/nb-cv-havuzu-faz0.md).
 *
 * Adaylar nartgo.net/is-ariyorum sayfasından gelir. Bu tablo Faz 0'ın takip
 * tablosudur: ekip adayı 2 iş günü içinde arar, uygun firmaya önerir,
 * sonucu not eder. Aday bilgisi bir firmaya ancak aday telefonda onay
 * verdikten sonra gider.
 */

const STATUS_LABEL: Record<NbTalentStatus, string> = {
  NEW: 'Yeni',
  CONFIRMED: 'Teyit Edildi',
  PROPOSED: 'Firmaya Önerildi',
  INTERVIEWED: 'Görüşme Yapıldı',
  HIRED: 'İşe Alındı',
  WITHDRAWN: 'Çekildi',
};
const STATUS_ORDER: NbTalentStatus[] = ['NEW', 'CONFIRMED', 'PROPOSED', 'INTERVIEWED', 'HIRED', 'WITHDRAWN'];

const EXPERIENCE_LABEL: Record<NbTalentApplication['experience'], string> = {
  NONE: 'Deneyimsiz', Y1_3: '1-3 yıl', Y3_5: '3-5 yıl', Y5_10: '5-10 yıl', Y10_PLUS: '10+ yıl',
};
const WORK_LABEL: Record<NbTalentApplication['workTypes'][number], string> = {
  FULL_TIME: 'Tam zamanlı', PART_TIME: 'Yarı zamanlı', PROJECT: 'Proje', INTERNSHIP: 'Staj',
};
const START_LABEL: Record<NbTalentApplication['startWhen'], string> = {
  NOW: 'Hemen', ONE_MONTH: '1 ay içinde', THREE_MONTHS: '3 ay içinde',
};
const RELOCATE_LABEL: Record<'YES' | 'NO' | 'MAYBE', string> = { YES: 'Evet', NO: 'Hayır', MAYBE: 'Belki' };

const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

export default function NbTalentPool() {
  const fullScreen = useNbMobile();
  const [rows, setRows] = useState<NbTalentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NbTalentStatus | ''>('');
  const [editing, setEditing] = useState<{ row: NbTalentApplication; status: NbTalentStatus; note: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  async function downloadCv(r: NbTalentApplication) {
    if (!r.cv) return;
    setDownloading(r.id);
    setError(null);
    try {
      await nbAdminService.downloadTalentCv(r.id, r.cv.fileName);
    } catch (e: any) {
      setError(e?.message || 'CV indirilemedi');
    } finally {
      setDownloading(null);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setRows(await nbAdminService.listTalentApplications());
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Adaylar yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const c: Partial<Record<NbTalentStatus, number>> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const visible = filter ? rows.filter((r) => r.status === filter) : rows;

  async function save() {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await nbAdminService.updateTalentApplication(editing.row.id, { status: editing.status, teamNote: editing.note });
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box>
      <NbPageHeader
        eyebrow="NartBusiness"
        title="Aday Havuzu"
        subtitle="nartgo.net/is-ariyorum sayfasından gelen iş arayanlar (CV havuzu Faz 0). Adayı 2 iş günü içinde arayın; bilgisini ve CV'sini bir firmaya ancak adayın onayıyla gönderin. CV indirmeleri denetim kaydına düşer."
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : (
        <Paper variant="outlined">
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ p: 2 }}>
            <Chip label={`Tümü (${rows.length})`} color={filter === '' ? 'primary' : 'default'} onClick={() => setFilter('')} />
            {STATUS_ORDER.map((s) => (
              <Chip key={s} label={`${STATUS_LABEL[s]} (${counts[s] ?? 0})`} color={filter === s ? 'primary' : 'default'} onClick={() => setFilter(s)} />
            ))}
          </Stack>
          {visible.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
              {rows.length === 0 ? 'Henüz aday yok. Duyuru yayınlandığında başvurular burada görünür.' : 'Bu durumda aday yok.'}
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Tarih</TableCell>
                    <TableCell>Aday</TableCell>
                    <TableCell>Meslek</TableCell>
                    <TableCell>Tercih</TableCell>
                    <TableCell>Durum</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visible.map((r) => (
                    <TableRow key={r.id} hover sx={{ verticalAlign: 'top' }}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(r.createdAt)}</TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        <Typography variant="body2" fontWeight={600}>{r.fullName}</Typography>
                        <Typography variant="caption" display="block">{r.phone}</Typography>
                        {r.email && <Typography variant="caption" color="text.secondary" display="block">{r.email}</Typography>}
                        <Typography variant="caption" color="text.secondary" display="block">{r.city}</Typography>
                        {r.cv ? (
                          <Button
                            size="small"
                            variant="outlined"
                            sx={{ mt: 0.75 }}
                            disabled={downloading === r.id}
                            onClick={() => downloadCv(r)}
                          >
                            {downloading === r.id ? 'İndiriliyor…' : `CV indir (${fmtSize(r.cv.sizeBytes)})`}
                          </Button>
                        ) : (
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>CV yok</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ minWidth: 200 }}>
                        <Typography variant="body2">{r.occupation}</Typography>
                        <Typography variant="caption" color="text.secondary" display="block">{EXPERIENCE_LABEL[r.experience]}</Typography>
                        {r.skills.length > 0 && (
                          <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }}>
                            {r.skills.map((s) => <Chip key={s} size="small" label={s} />)}
                          </Stack>
                        )}
                        {r.languages && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>Dil: {r.languages}</Typography>}
                      </TableCell>
                      <TableCell sx={{ minWidth: 150 }}>
                        <Typography variant="caption" display="block">{r.workTypes.map((w) => WORK_LABEL[w]).join(', ')}</Typography>
                        <Typography variant="caption" display="block">Başlama: {START_LABEL[r.startWhen]}</Typography>
                        {r.relocate && <Typography variant="caption" display="block">Şehir dışı: {RELOCATE_LABEL[r.relocate]}</Typography>}
                      </TableCell>
                      <TableCell sx={{ minWidth: 150 }}>
                        <Chip size="small" label={STATUS_LABEL[r.status]} color={r.status === 'NEW' ? 'warning' : r.status === 'HIRED' ? 'success' : 'default'} />
                        {r.teamNote && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{r.teamNote}</Typography>}
                      </TableCell>
                      <TableCell align="right">
                        <Button size="small" onClick={() => setEditing({ row: r, status: r.status, note: r.teamNote ?? '' })}>Güncelle</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}

      <Dialog open={!!editing} onClose={() => !saving && setEditing(null)} fullWidth maxWidth="sm" fullScreen={fullScreen}>
        <DialogTitle>{editing?.row.fullName}</DialogTitle>
        <DialogContent>
          {editing && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField select label="Durum" value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as NbTalentStatus })}>
                {STATUS_ORDER.map((s) => <MenuItem key={s} value={s}>{STATUS_LABEL[s]}</MenuItem>)}
              </TextField>
              <TextField
                label="Ekip notu"
                placeholder="Örnek: 2 Aralık arandı, CV istendi. Bursa'daki kalıp firmasına önerilecek, aday onay verdi."
                value={editing.note}
                onChange={(e) => setEditing({ ...editing, note: e.target.value.slice(0, 2000) })}
                multiline
                minRows={4}
                helperText="Yalnız ekip görür; aday görmez."
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={saving}>Vazgeç</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
