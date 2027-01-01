/**
 * İçerik Merkezi (Seviye 3, docs/plan/nartgo-icerik-merkezi.md): proje → kanal paketi → onay ve zamanlama → yayın sonucu.
 * Sunucuda CONTENT_CENTER_ENABLED kapalıysa uçlar 404 döner ve sayfa yalnız bunu söyler.
 * Onay, iptal, yeniden deneme ve uzlaştırma yalnız yöneticide görünür; yetkiyi asıl sunucu denetler.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, LinearProgress, List,
  ListItemButton, ListItemText, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import axios from 'axios';
import { useSnackbar } from 'notistack';
import { api } from '../../services/api';
import { CATEGORY_LABELS } from '../../types/article/articleModel';
import ResearchPanel from './ResearchPanel';
import ComposePanel from './ComposePanel';

const BASE = '/content/admin/center';

interface Status { enabled: boolean; publishMode: 'SIMULATE' | 'LIVE'; workspace: string; canApprove: boolean }
interface ProjectRow { id: string; title: string; version: number; deskPostId?: string; updatedAt: string; pendingPublications: number; needsAttention: number }
interface Project { id: string; title: string; version: number; body: Record<string, unknown>; deskPostId?: string; updatedBy?: string; updatedAt: string }
interface Pkg { id: string; channel: 'INSTAGRAM' | 'ARTICLE'; digest: string; projectVersion: number; manifest: { content: Record<string, unknown>; assets: { id: string; sha256: string }[] } }
interface Publication {
  id: string; channel: string; account: string; scheduledAt: string; mode: string; state: string; externalId?: string;
  externalUrl?: string; error?: string; approvedBy: string; approvedAt: string; digest: string;
}

interface AttentionItem { id: string; projectId: string; projectTitle: string; channel: string; account: string; state: string; error?: string; updatedAt: string }

const STATE_LABEL: Record<string, { label: string; color: 'default' | 'success' | 'warning' | 'error' | 'info' }> = {
  PENDING: { label: 'Sırada', color: 'info' },
  RUNNING: { label: 'Gönderiliyor', color: 'info' },
  PUBLISHED: { label: 'Yayında', color: 'success' },
  SIMULATED: { label: 'Simülasyon (Yayında Değil)', color: 'default' },
  FAILED: { label: 'Başarısız', color: 'error' },
  UNKNOWN: { label: 'Sonuç Belirsiz', color: 'warning' },
  BLOCKED: { label: 'Durduruldu', color: 'error' },
  CANCELED: { label: 'İptal Edildi', color: 'default' },
};
const CHANNEL_LABEL: Record<string, string> = { INSTAGRAM: 'Instagram', ARTICLE: 'NartGo makalesi' };

const errorText = (e: unknown, fallback: string) =>
  (axios.isAxiosError(e) && (e.response?.data as { message?: string })?.message) || fallback;
const fmt = (iso: string) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function IcerikMerkezi() {
  const { enqueueSnackbar } = useSnackbar();
  const [status, setStatus] = useState<Status | null | 'off'>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [importReport, setImportReport] = useState<Record<string, unknown> | null>(null);
  const [attention, setAttention] = useState<AttentionItem[]>([]);

  useEffect(() => {
    api.get(`${BASE}/status`)
      .then(r => setStatus(r.data))
      .catch(e => setStatus(axios.isAxiosError(e) && e.response?.status === 404 ? 'off' : null));
  }, []);

  const loadProjects = useCallback(() => {
    api.get(`${BASE}/projects`, { params: { q: q || undefined } }).then(r => setProjects(r.data)).catch(() => undefined);
  }, [q]);
  useEffect(() => { if (status && status !== 'off') loadProjects(); }, [status, loadProjects]);

  // Ana sayfadaki "Dikkat isteyenler" satırları buraya getirir: belirsiz, başarısız ve durdurulan yayınlar.
  const loadAttention = useCallback(() => {
    api.get(`${BASE}/attention`).then(r => setAttention(r.data.items ?? [])).catch(() => undefined);
  }, []);
  useEffect(() => { if (status && status !== 'off') loadAttention(); }, [status, loadAttention]);
  const refreshAll = useCallback(() => { loadProjects(); loadAttention(); }, [loadProjects, loadAttention]);

  const createProject = async () => {
    if (!newTitle.trim()) return;
    try {
      const r = await api.post(`${BASE}/projects`, { title: newTitle.trim(), body: {} });
      setNewTitle('');
      loadProjects();
      setSelected(r.data.id);
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Proje oluşturulamadı'), { variant: 'error' });
    }
  };

  const runImport = async (dryRun: boolean) => {
    try {
      const r = await api.post(`${BASE}/import/desk`, null, { params: { dryRun } });
      setImportReport(r.data);
      if (!dryRun) loadProjects();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Aktarım çalışmadı'), { variant: 'error' });
    }
  };

  if (status === null) return <LinearProgress />;
  if (status === 'off') {
    return (
      <Box p={3}>
        <Alert severity="info">Projeler bu sunucuda kapalı. Açmak için sunucuda CONTENT_CENTER_ENABLED=true gerekir.</Alert>
      </Box>
    );
  }

  return (
    <Box p={{ xs: 2, md: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} mb={2}>
        <Typography variant="h6" fontWeight={800}>Projeler</Typography>
        <Chip size="small" color={status.publishMode === 'LIVE' ? 'error' : 'default'}
          label={status.publishMode === 'LIVE' ? 'Canlı Yayın Açık' : 'Simülasyon: Gerçek Hesaba Gönderilmez'} />
      </Stack>

      {attention.length > 0 && (
        <Paper elevation={0} sx={{ p: 2, borderRadius: 3, mb: 2 }}>
          <Typography fontWeight={700} mb={1}>Bakmanız Gereken Yayınlar</Typography>
          <Stack spacing={1}>
            {attention.map(a => {
              const st = STATE_LABEL[a.state] ?? { label: a.state, color: 'default' as const };
              return (
                <Stack key={a.id} direction="row" spacing={1.5} alignItems="center">
                  <Chip size="small" color={st.color} label={st.label} />
                  <Box flex={1} minWidth={0}>
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {a.projectTitle} · {CHANNEL_LABEL[a.channel] ?? a.channel} · {a.account}
                    </Typography>
                    {a.error && <Typography variant="caption" color="text.secondary" noWrap display="block">{a.error}</Typography>}
                  </Box>
                  <Typography variant="caption" color="text.secondary">{fmt(a.updatedAt)}</Typography>
                  <Button size="small" onClick={() => setSelected(a.projectId)} sx={{ textTransform: 'none' }}>Projeyi aç</Button>
                </Stack>
              );
            })}
          </Stack>
        </Paper>
      )}

      {/* Proje ekranı geniş (önizleme, iki taslak yan yana); liste yalnız geniş ekranda yanda durur. */}
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems={{ xs: 'stretch', lg: 'flex-start' }}>
        <Paper elevation={0} sx={{ p: 2, borderRadius: 3, width: { xs: '100%', lg: 300 }, flexShrink: 0, boxSizing: 'border-box' }}>
          <TextField fullWidth size="small" placeholder="Projelerde ara" value={q} onChange={e => setQ(e.target.value)} />
          <Stack direction="row" spacing={1} mt={1.5}>
            <TextField fullWidth size="small" placeholder="Yeni proje başlığı" value={newTitle}
              onChange={e => setNewTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') createProject(); }} />
            <Button data-edit variant="contained" onClick={createProject} sx={{ textTransform: 'none' }}>Ekle</Button>
          </Stack>
          {status.canApprove && (
            <Stack direction="row" spacing={1} mt={1.5}>
              <Button data-edit size="small" onClick={() => runImport(true)} sx={{ textTransform: 'none' }}>Desk aktarımını dene</Button>
              <Button data-edit size="small" onClick={() => runImport(false)} sx={{ textTransform: 'none' }}>Aktar</Button>
            </Stack>
          )}
          {importReport && (
            <Alert severity="info" sx={{ mt: 1 }} onClose={() => setImportReport(null)}>
              {importReport.dryRun ? 'Deneme (kayıt yazılmadı)' : 'Aktarıldı'}: {String(importReport.deskPosts)} gönderi,
              {' '}{String(importReport.created)} yeni, {String(importReport.alreadyLinked)} zaten bağlı.
              Kayıp ilişki: {(importReport.orphanInstagramPackages as string[]).length} Instagram paketi,
              {' '}{(importReport.orphanArticleLinks as string[]).length} makale bağı.
            </Alert>
          )}
          <List dense sx={{ mt: 1 }}>
            {projects.map(p => (
              <ListItemButton key={p.id} selected={p.id === selected} onClick={() => setSelected(p.id)}
                sx={{ borderRadius: 2, '&.Mui-selected .MuiListItemText-secondary': { color: 'inherit', opacity: 0.8 } }}>
                <ListItemText primary={p.title}
                  secondary={`${fmt(p.updatedAt)} · sürüm ${p.version}${p.pendingPublications ? ` · ${p.pendingPublications} sırada` : ''}${p.needsAttention ? ` · ${p.needsAttention} dikkat` : ''}`} />
              </ListItemButton>
            ))}
            {projects.length === 0 && <Typography variant="caption" color="text.secondary">Proje yok.</Typography>}
          </List>
        </Paper>

        <Box flex={1} minWidth={0} width="100%">
          {selected
            ? <ProjectPanel key={selected} id={selected} status={status} onChanged={refreshAll} />
            : <Typography color="text.secondary">Soldan bir proje seçin.</Typography>}
        </Box>
      </Stack>
    </Box>
  );
}

function ProjectPanel({ id, status, onChanged }: { id: string; status: Status; onChanged: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [project, setProject] = useState<Project | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [draft, setDraft] = useState('');
  const [publications, setPublications] = useState<Publication[]>([]);
  const [pkg, setPkg] = useState<Pkg | null>(null);
  const [conflict, setConflict] = useState(false);

  const load = useCallback(async () => {
    const [p, pubs] = await Promise.all([api.get(`${BASE}/projects/${id}`), api.get(`${BASE}/projects/${id}/publications`)]);
    setProject(p.data);
    setTitle(p.data.title);
    setNotes(String((p.data.body as { notes?: string })?.notes ?? ''));
    setDraft(String((p.data.body as { draft?: string })?.draft ?? ''));
    setPublications(pubs.data);
  }, [id]);
  useEffect(() => { load().catch(() => enqueueSnackbar('Proje açılamadı', { variant: 'error' })); }, [load, enqueueSnackbar]);

  const save = async () => {
    if (!project) return;
    try {
      const r = await api.patch(`${BASE}/projects/${id}`, { title, body: { ...project.body, notes, draft } },
        { headers: { 'If-Match': `"${project.version}"` } });
      setProject(r.data);
      setPkg(null); // eski paket artık güncel sürüme ait değil
      enqueueSnackbar('Kaydedildi. Bekleyen onaylar varsa geri çekildi.', { variant: 'success' });
      onChanged();
      load();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 409) setConflict(true);
      else enqueueSnackbar(errorText(e, 'Kaydedilemedi'), { variant: 'error' });
    }
  };

  const act = async (pubId: string, action: 'cancel' | 'retry') => {
    try {
      await api.post(`${BASE}/publications/${pubId}/${action}`);
      load();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'İşlem yapılamadı'), { variant: 'error' });
    }
  };

  if (!project) return <LinearProgress />;
  const body = project.body as { notes?: string; draft?: string; draftFrom?: { runId?: string; model?: string } };
  const dirty = title !== project.title || notes !== String(body?.notes ?? '') || draft !== String(body?.draft ?? '');

  return (
    <Stack spacing={2}>
      <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
          <Typography variant="caption" color="text.secondary">
            Sürüm {project.version} · son değişiklik {fmt(project.updatedAt)}{project.updatedBy ? ` · ${project.updatedBy}` : ''}
            {project.deskPostId ? ` · Desk: ${project.deskPostId}` : ''}
          </Typography>
          <Button data-edit variant="contained" size="small" disabled={!dirty} onClick={save} sx={{ textTransform: 'none' }}>Kaydet</Button>
        </Stack>
        <TextField fullWidth label="Başlık" value={title} onChange={e => setTitle(e.target.value)} sx={{ mb: 1.5 }} />
        <TextField fullWidth multiline minRows={3} label="Notlar ve doğrulanmış bilgiler" value={notes} onChange={e => setNotes(e.target.value)} />
        <TextField fullWidth multiline minRows={6} maxRows={24} label="Taslak" value={draft} onChange={e => setDraft(e.target.value)} sx={{ mt: 1.5 }}
          helperText={body?.draftFrom?.model ? `Seçilen taslaktan (${body.draftFrom.model === 'astra' ? 'GPT-6.3 Astra' : 'Claude'}); burada düzenleyip birleştirebilirsiniz.` : 'Araştırmadan bir taslak seçin ya da kendiniz yazın.'} />
        {dirty && <Typography variant="caption" color="warning.main">Kaydedilmedi. Kaydetmek bu projenin bekleyen onaylarını geri çeker.</Typography>}
      </Paper>

      <ResearchPanel projectId={id} projectTitle={project.title} notes={String(body?.notes ?? '')} projectVersion={project.version}
        chosenRunId={body?.draftFrom?.runId} unsaved={dirty} onChosen={() => { setPkg(null); onChanged(); load(); }} />

      <ComposePanel projectId={id} initialText={String(body?.draft ?? '')} onPackage={p => { void api.get(`${BASE}/packages/${p.id}`).then(r => setPkg(r.data)); }} />

      <PackageBuilder projectId={id} onCreated={setPkg} />
      {pkg && <PackageView pkg={pkg} status={status} onScheduled={() => { setPkg(null); load(); onChanged(); }} />}

      <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
        <Typography fontWeight={700} mb={1}>Yayınlar</Typography>
        {publications.length === 0 && <Typography variant="caption" color="text.secondary">Henüz onaylanmış yayın yok.</Typography>}
        <Stack spacing={1}>
          {publications.map(p => {
            const s = STATE_LABEL[p.state] ?? { label: p.state, color: 'default' as const };
            return (
              <Box key={p.id} sx={{ p: 1.5, borderRadius: 2, bgcolor: '#F9FAFB' }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Chip size="small" color={s.color} label={s.label} />
                  <Typography variant="body2" fontWeight={600}>{CHANNEL_LABEL[p.channel] ?? p.channel}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {p.account} · {fmt(p.scheduledAt)} · onaylayan {p.approvedBy}
                  </Typography>
                  <Box flex={1} />
                  {status.canApprove && p.state === 'PENDING' && <Button data-edit size="small" onClick={() => act(p.id, 'cancel')}>İptal et</Button>}
                  {status.canApprove && p.state === 'FAILED' && <Button data-edit size="small" onClick={() => act(p.id, 'retry')}>Yeniden dene</Button>}
                  {status.canApprove && p.state === 'UNKNOWN' && <ReconcileButton publication={p} onDone={load} />}
                </Stack>
                {p.externalUrl && <Typography variant="caption" component="a" href={p.externalUrl} target="_blank" rel="noreferrer">{p.externalUrl}</Typography>}
                {p.externalId && !p.externalUrl && <Typography variant="caption" color="text.secondary">Kanal kimliği: {p.externalId}</Typography>}
                {p.error && <Typography variant="caption" color="error" display="block">{p.error}</Typography>}
              </Box>
            );
          })}
        </Stack>
      </Paper>

      <Dialog open={conflict} onClose={() => setConflict(false)}>
        <DialogTitle>Proje başka bir kayıtla değişti</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Siz açtıktan sonra proje kaydedildi. Değişikliğiniz yazılmadı. Metninizi kopyalayıp güncel sürümü açın.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => navigator.clipboard?.writeText(`${title}\n\n${notes}\n\n${draft}`)}>Metnimi kopyala</Button>
          <Button variant="contained" onClick={() => { setConflict(false); load(); }}>Güncel sürümü aç</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function PackageBuilder({ projectId, onCreated }: { projectId: string; onCreated: (p: Pkg) => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [channel, setChannel] = useState<'INSTAGRAM' | 'ARTICLE'>('INSTAGRAM');
  const [caption, setCaption] = useState('');
  const [assets, setAssets] = useState('');
  const [article, setArticle] = useState({ title: '', summary: '', body: '', category: 'HISTORY' });

  const create = async () => {
    const content = channel === 'INSTAGRAM'
      ? { caption, assets: assets.split(/[\s,]+/).filter(Boolean) }
      : article;
    try {
      const r = await api.post(`${BASE}/projects/${projectId}/packages`, { channel, content });
      onCreated(r.data);
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Önizleme paketi hazırlanamadı'), { variant: 'error' });
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
      <Typography fontWeight={700} mb={1}>Kanal Paketi Hazırla</Typography>
      <TextField select size="small" value={channel} onChange={e => setChannel(e.target.value as 'INSTAGRAM' | 'ARTICLE')} fullWidth sx={{ mb: 1.5 }}>
        <MenuItem value="INSTAGRAM">Instagram (tek görsel ya da carousel)</MenuItem>
        <MenuItem value="ARTICLE">NartGo makalesi</MenuItem>
      </TextField>
      {channel === 'INSTAGRAM' ? (
        <Stack spacing={1.5}>
          <TextField multiline minRows={3} label="Açıklama ve etiketler" value={caption} onChange={e => setCaption(e.target.value)} />
          <TextField label="Slayt görsel kimlikleri (sırayla, virgülle)" value={assets} onChange={e => setAssets(e.target.value)}
            helperText="Desk'te yüklenen görsellerin kimliği." />
        </Stack>
      ) : (
        <Stack spacing={1.5}>
          <TextField label="Başlık" value={article.title} onChange={e => setArticle({ ...article, title: e.target.value })} />
          <TextField label="Özet (en çok 160)" value={article.summary} onChange={e => setArticle({ ...article, summary: e.target.value })} />
          <TextField multiline minRows={4} label="Metin (HTML)" value={article.body} onChange={e => setArticle({ ...article, body: e.target.value })} />
          <TextField select label="Kategori" value={article.category} onChange={e => setArticle({ ...article, category: e.target.value })}>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
        </Stack>
      )}
      <Button data-edit variant="outlined" onClick={create} sx={{ mt: 1.5, textTransform: 'none' }}>Önizleme paketini oluştur</Button>
    </Paper>
  );
}

function PackageView({ pkg, status, onScheduled }: { pkg: Pkg; status: Status; onScheduled: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [account, setAccount] = useState(pkg.channel === 'ARTICLE' ? 'nartgo' : '');
  const [when, setWhen] = useState('');
  const [confirm, setConfirm] = useState(false);
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);
  const content = pkg.manifest.content as Record<string, string>;

  /** datetime-local değeri İstanbul saati kabul edilir (UTC+3, yaz saati yok). */
  const scheduledAt = when ? new Date(`${when}:00+03:00`).toISOString() : '';

  const approve = async () => {
    setConfirm(false);
    try {
      await api.post(`${BASE}/packages/${pkg.id}/approve-and-schedule`, { digest: pkg.digest, account, scheduledAt, idempotencyKey });
      enqueueSnackbar('Onaylandı ve zamanlandı', { variant: 'success' });
      onScheduled();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Onaylanamadı'), { variant: 'error' });
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
      <Typography fontWeight={700}>Önizleme Paketi · {CHANNEL_LABEL[pkg.channel]}</Typography>
      <Typography variant="caption" color="text.secondary">Proje sürümü {pkg.projectVersion} · özet {pkg.digest.slice(0, 12)}… · {pkg.manifest.assets.length} görsel</Typography>
      <Divider sx={{ my: 1.5 }} />
      {pkg.channel === 'INSTAGRAM'
        ? <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{content.caption}</Typography>
        : (
          <Box>
            <Typography fontWeight={700}>{content.title}</Typography>
            <Typography variant="body2" color="text.secondary">{content.summary}</Typography>
            <Box sx={{ mt: 1, '& img': { maxWidth: '100%' } }} dangerouslySetInnerHTML={{ __html: content.body }} />
          </Box>
        )}
      {status.canApprove ? (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} mt={2}>
          <TextField size="small" label="Hedef hesap" value={account} onChange={e => setAccount(e.target.value)} />
          <TextField size="small" type="datetime-local" label="Zaman (İstanbul)" InputLabelProps={{ shrink: true }}
            value={when} onChange={e => setWhen(e.target.value)} />
          <Button data-edit variant="contained" disabled={!account || !when} onClick={() => setConfirm(true)} sx={{ textTransform: 'none' }}>
            Onayla ve zamanla
          </Button>
        </Stack>
      ) : (
        <Typography variant="caption" color="text.secondary" display="block" mt={1.5}>Onay ve zamanlama yayın sorumlusunda (yönetici).</Typography>
      )}
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Bu sürümü yayınla</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Kanal: <b>{CHANNEL_LABEL[pkg.channel]}</b></Typography>
          <Typography variant="body2">Hesap: <b>{account}</b></Typography>
          <Typography variant="body2">Zaman: <b>{when && fmt(scheduledAt)}</b> (İstanbul)</Typography>
          <Typography variant="body2">Paket özeti: <b>{pkg.digest.slice(0, 16)}…</b>, proje sürümü {pkg.projectVersion}</Typography>
          <Typography variant="body2" mt={1.5}>
            {status.publishMode === 'LIVE'
              ? 'Sunucu bu zamanda tam olarak bu paketi gönderir. Proje, görsel ya da hak değişirse yayın durur.'
              : 'Sunucu simülasyonda: gerçek hesaba hiçbir şey gönderilmez.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Vazgeç</Button>
          <Button variant="contained" onClick={approve}>Onayla</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}

function ReconcileButton({ publication, onDone }: { publication: Publication; onDone: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const [open, setOpen] = useState(false);
  const [externalId, setExternalId] = useState('');
  const send = async (outcome: 'PUBLISHED' | 'FAILED') => {
    try {
      await api.post(`${BASE}/publications/${publication.id}/reconcile`, { outcome, externalId: externalId || undefined, note: 'Panelden uzlaştırıldı' });
      setOpen(false);
      onDone();
    } catch (e) {
      enqueueSnackbar(errorText(e, 'Uzlaştırılamadı'), { variant: 'error' });
    }
  };
  return (
    <>
      <Button data-edit size="small" color="warning" onClick={() => setOpen(true)}>Sonucu uzlaştır</Button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Belirsiz sonucu uzlaştır</DialogTitle>
        <DialogContent>
          <Typography variant="body2" mb={1.5}>
            Gönderim başladı ama sonuç alınamadı. {CHANNEL_LABEL[publication.channel]} hesabında kontrol edin. Otomatik tekrar yapılmaz.
          </Typography>
          <TextField fullWidth size="small" label="Kanal kimliği (yayınlandıysa)" value={externalId} onChange={e => setExternalId(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => send('FAILED')}>Yayınlanmadı</Button>
          <Button variant="contained" disabled={!externalId} onClick={() => send('PUBLISHED')}>Yayınlandı</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
