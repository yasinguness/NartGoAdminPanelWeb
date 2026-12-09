import { useMemo, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Link, Stack, Table,
  TableBody, TableCell, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
import {
  musicService, SECTION_LABEL, type LineInput, type SourceAspect, type SourceKind, type Title,
} from '../../services/musicService';
import { useMusicCaps } from './musicUi';

/**
 * Toplu aktarma: kitaptan çıkarılmış şarkı paketini (nartmusic-bulk-v1) taslak şarkı olarak açar.
 * Her şarkı taslak eser + söz sürümleri (kitap başına bir sürüm) + kaynak bağlantısı olur; hiçbir şey yayınlanmaz.
 * Paket docs/plan/nartmusic-aktarim/ altındaki betikle PDF'ten üretilir (bkz. rapor.md).
 */

interface BulkLine { section: string; orig: string | null; latn?: string | null; pron?: string | null }
interface BulkIssue { kind: string; orig: string | null; other: string | null }
interface BulkVersion { label: string; source: string; pages: number[]; baseScript: 'cyrl' | 'latn'; lines: BulkLine[]; issues: BulkIssue[] }
interface BulkSong {
  key: string; titleCyrl: string | null; titleLatn: string | null; titlePron: string | null; dialectCode: string | null;
  credits: string | null; notes: string[]; versions: BulkVersion[]; pronFilled: number;
}
interface BulkSource { kind: SourceKind; citation: string; rightsHolder: string | null; aspects: SourceAspect[] }
interface Bundle { format: string; ethnosCode: string; dialectCode: string; sources: Record<string, BulkSource>; songs: BulkSong[] }

type RowState =
  | { kind: 'new' }
  | { kind: 'exists'; workId: string }
  | { kind: 'running' }
  | { kind: 'done'; workId: string }
  | { kind: 'failed'; message: string; workId?: string };

/** Başlık karşılaştırması: büyük/küçük harf, palochka yazımı ve noktalama farkı yok sayılır. */
const skel = (s?: string | null) => (s ?? '').toLowerCase().replace(/[ӀӏIl1|]/g, '').replace(/[^\p{L}\p{N}]/gu, '');

const errText = (e: unknown) => {
  const r = (e as { response?: { data?: { message?: string; error?: { message?: string } } } })?.response?.data;
  return r?.error?.message ?? r?.message ?? (e instanceof Error ? e.message : 'Bilinmeyen hata');
};

export default function NartMusicImport() {
  const { canEdit } = useMusicCaps();
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [fileName, setFileName] = useState('');
  const [states, setStates] = useState<Record<string, RowState>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [preview, setPreview] = useState<BulkSong | null>(null);

  const songs = bundle?.songs ?? [];
  const counts = useMemo(() => {
    const c = { new: 0, exists: 0, done: 0, failed: 0 };
    for (const s of songs) {
      const st = states[s.key]?.kind;
      if (st === 'exists') c.exists++;
      else if (st === 'done') c.done++;
      else if (st === 'failed') c.failed++;
      else c.new++;
    }
    return c;
  }, [songs, states]);

  /** Paketi okur ve her şarkı için panelde aynı adlı şarkı var mı bakar (varsa seçilmez). */
  const load = async (file: File) => {
    let b: Bundle;
    try {
      b = JSON.parse(await file.text());
    } catch {
      enqueueSnackbar('Dosya okunamadı: geçerli bir JSON değil.', { variant: 'error' });
      return;
    }
    if (b?.format !== 'nartmusic-bulk-v1' || !Array.isArray(b.songs)) {
      enqueueSnackbar('Bu dosya NartMusic aktarma paketi değil.', { variant: 'error' });
      return;
    }
    setBundle(b);
    setFileName(file.name);
    setStates({});
    setSelected(new Set());
    setChecking({ done: 0, total: b.songs.length });
    const found: Record<string, RowState> = {};
    let done = 0;
    const queue = [...b.songs];
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        try {
          const q = s.titleCyrl ?? s.titleLatn ?? '';
          const page = await musicService.works({ q, size: 10 });
          const hit = page.items.find((w) =>
            (s!.titleCyrl && skel(w.titleCyrl) === skel(s!.titleCyrl)) || (s!.titleLatn && skel(w.titleLatn) === skel(s!.titleLatn)));
          found[s.key] = hit ? { kind: 'exists', workId: hit.id } : { kind: 'new' };
        } catch {
          found[s.key] = { kind: 'new' };
        }
        done++;
        setChecking({ done, total: b.songs.length });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    setStates(found);
    setSelected(new Set(b.songs.filter((s) => found[s.key]?.kind !== 'exists').map((s) => s.key)));
    setChecking(null);
  };

  /** Paketteki kaynakları (kitapları) panelde bulur ya da açar; anahtar → kaynak kimliği. */
  const ensureSources = async (b: Bundle) => {
    const ids: Record<string, string> = {};
    for (const [key, src] of Object.entries(b.sources)) {
      const existing = (await musicService.sources(src.citation)).find((x) => x.citation.trim() === src.citation.trim());
      ids[key] = existing?.id
        ?? (await musicService.createSource({ kind: src.kind, citation: src.citation, rightsHolder: src.rightsHolder ?? null,
          note: 'Toplu aktarma ile eklendi. Yayından önce hak sahibinden yazılı izin alınmalı.' })).id;
    }
    return ids;
  };

  const importOne = async (b: Bundle, s: BulkSong, sourceIds: Record<string, string>) => {
    const titles: Title[] = [];
    if (s.titleLatn) titles.push({ script: 'latn', text: s.titleLatn, canonical: true });
    if (s.titlePron) titles.push({ script: 'pron_tr', text: s.titlePron, canonical: true });
    const context = [s.credits, ...s.notes].filter(Boolean).join(' ').slice(0, 240) || null;
    const work = await musicService.createWork({
      titleCyrl: s.titleCyrl, ethnosCode: b.ethnosCode, dialectCode: s.dialectCode ?? b.dialectCode,
      context, isTraditional: !s.credits, infoCertainty: 'uncertain', titles,
    });
    try {
      // İlk sürüm sunucuda kendiliğinden esas sürüm olur.
      for (const v of s.versions) {
        const version = await musicService.createLyricVersion(work.id, { label: v.label, baseScript: v.baseScript });
        const lines: LineInput[] = v.lines
          .filter((l) => l.orig || l.latn || l.pron)
          .map((l) => ({ section: l.section, orig: l.orig ?? null, latn: l.latn ?? null, pron: l.pron ?? null }));
        await musicService.saveLyricLines(version.id, lines);
        const src = b.sources[v.source];
        const srcId = sourceIds[v.source];
        if (src && srcId) {
          for (const aspect of src.aspects) {
            await musicService.linkSource(srcId, { subjectType: 'lyric_version', subjectId: version.id, aspect });
          }
        }
      }
    } catch (e) {
      throw Object.assign(new Error(errText(e)), { workId: work.id });
    }
    return work.id;
  };

  const run = async () => {
    if (!bundle) return;
    setConfirm(false);
    const todo = songs.filter((s) => selected.has(s.key));
    setRunning({ done: 0, total: todo.length });
    let sourceIds: Record<string, string>;
    try {
      sourceIds = await ensureSources(bundle);
    } catch (e) {
      enqueueSnackbar(`Kaynak kaydı açılamadı: ${errText(e)}`, { variant: 'error' });
      setRunning(null);
      return;
    }
    let ok = 0;
    for (const [i, s] of todo.entries()) {
      setStates((p) => ({ ...p, [s.key]: { kind: 'running' } }));
      try {
        const workId = await importOne(bundle, s, sourceIds);
        ok++;
        setStates((p) => ({ ...p, [s.key]: { kind: 'done', workId } }));
        setSelected((p) => { const n = new Set(p); n.delete(s.key); return n; });
      } catch (e) {
        setStates((p) => ({ ...p, [s.key]: { kind: 'failed', message: errText(e), workId: (e as { workId?: string }).workId } }));
      }
      setRunning({ done: i + 1, total: todo.length });
    }
    setRunning(null);
    qc.invalidateQueries({ queryKey: ['music'] });
    enqueueSnackbar(`${ok} şarkı taslak olarak açıldı${ok < todo.length ? `, ${todo.length - ok} şarkıda hata var` : ''}.`,
      { variant: ok === todo.length ? 'success' : 'warning' });
  };

  const toggle = (key: string) => setSelected((p) => { const n = new Set(p); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const selectable = songs.filter((s) => !['done', 'running'].includes(states[s.key]?.kind ?? ''));
  const allOn = selectable.length > 0 && selectable.every((s) => selected.has(s.key));

  return (
    <PageContainer>
      <PageHeader
        title="Toplu Aktarma"
        subtitle="Kitaptan çıkarılmış şarkıları taslak olarak açın. Hiçbir şey yayınlanmaz; sözler onay bekler."
        breadcrumbs={[{ label: 'NartMusic', href: '/music' }, { label: 'Şarkılar', href: '/music/works' }, { label: 'Toplu Aktarma' }]}
      />

      {!canEdit ? <Alert severity="info" sx={{ mb: 2 }}>Aktarma için müzik editörü yetkisi gerekir.</Alert> : null}

      <PageSection title="Aktarma Dosyası" subtitle="docs/plan/nartmusic-aktarim/bundle.json gibi bir paket seçin." mb={2.5}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <Button variant="outlined" startIcon={<UploadFileIcon />} disabled={!canEdit || !!running || !!checking}
            onClick={() => fileRef.current?.click()}>
            Dosya Seç
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f); }} />
          {bundle ? (
            <Typography variant="body2" color="text.secondary">
              {fileName}: {songs.length} şarkı. Kaynaklar: {Object.values(bundle.sources).map((s) => s.citation).join(' · ')}
            </Typography>
          ) : null}
        </Stack>
        {checking ? (
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              Paneldeki şarkılarla karşılaştırılıyor ({checking.done}/{checking.total})
            </Typography>
            <LinearProgress variant="determinate" value={(checking.done / Math.max(1, checking.total)) * 100} />
          </Box>
        ) : null}
      </PageSection>

      {bundle && !checking ? (
        <PageSection
          title="Şarkılar"
          subtitle={`Yeni ${counts.new} · panelde zaten var ${counts.exists} · aktarıldı ${counts.done}${counts.failed ? ` · hata ${counts.failed}` : ''}`}
          headerActions={(
            <Button variant="contained" startIcon={<PlaylistAddIcon />} disabled={!canEdit || !!running || selected.size === 0}
              onClick={() => setConfirm(true)}>
              Seçilenleri Taslak Olarak Aç ({selected.size})
            </Button>
          )}
          noPadding
        >
          {running ? (
            <Box sx={{ px: 2.5, pt: 2 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                Aktarılıyor ({running.done}/{running.total}). Bitene kadar sayfadan ayrılmayın.
              </Typography>
              <LinearProgress variant="determinate" value={(running.done / Math.max(1, running.total)) * 100} />
            </Box>
          ) : null}
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox checked={allOn} indeterminate={!allOn && selected.size > 0} disabled={!!running}
                      onChange={() => setSelected(allOn ? new Set() : new Set(selectable.map((s) => s.key)))} />
                  </TableCell>
                  <TableCell>Kiril Başlık</TableCell>
                  <TableCell>Latin Başlık</TableCell>
                  <TableCell>Türkçe Okunuş</TableCell>
                  <TableCell>Söz Sürümleri</TableCell>
                  <TableCell align="right">Satır</TableCell>
                  <TableCell>Not</TableCell>
                  <TableCell>Durum</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {songs.map((s) => {
                  const st = states[s.key] ?? { kind: 'new' };
                  const issues = s.versions.flatMap((v) => v.issues.map((i) => ({ ...i, label: v.label })));
                  return (
                    <TableRow key={s.key} hover selected={selected.has(s.key)}>
                      <TableCell padding="checkbox">
                        <Checkbox checked={selected.has(s.key)} disabled={!!running || st.kind === 'done' || st.kind === 'running'}
                          onChange={() => toggle(s.key)} />
                      </TableCell>
                      <TableCell>
                        <Link component="button" type="button" onClick={() => setPreview(s)} sx={{ fontWeight: 600, textAlign: 'left' }}>
                          {s.titleCyrl ?? '(başlıksız)'}
                        </Link>
                      </TableCell>
                      <TableCell>{s.titleLatn ?? <Typography variant="body2" color="text.disabled">Yok</Typography>}</TableCell>
                      <TableCell>{s.titlePron ?? <Typography variant="body2" color="text.disabled">Yok</Typography>}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                          {s.versions.map((v) => <Chip key={v.label} size="small" label={v.label} variant="outlined" />)}
                        </Stack>
                      </TableCell>
                      <TableCell align="right">{s.versions[0]?.lines.length ?? 0}</TableCell>
                      <TableCell sx={{ maxWidth: 280 }}>
                        <Stack spacing={0.5}>
                          {s.credits ? <Typography variant="caption">{s.credits}</Typography> : null}
                          {s.notes.map((n) => <Typography key={n} variant="caption" color="text.secondary">{n}</Typography>)}
                          {issues.length ? (
                            <Tooltip title={<Box sx={{ whiteSpace: 'pre-line' }}>{issues.slice(0, 8).map((i) => `${i.label}: ${i.orig ?? '(boş)'} ↔ ${i.other ?? '(boş)'}`).join('\n')}</Box>}>
                              <Chip size="small" color="warning" variant="outlined" label={`${issues.length} satır kontrol edilmeli`} sx={{ alignSelf: 'flex-start' }} />
                            </Tooltip>
                          ) : null}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {st.kind === 'exists' ? (
                          <Chip size="small" label="Panelde Var" component={RouterLink} to={`/music/works/${st.workId}`} clickable />
                        ) : st.kind === 'done' ? (
                          <Chip size="small" color="success" label="Taslak Açıldı" component={RouterLink} to={`/music/works/${st.workId}`} clickable />
                        ) : st.kind === 'running' ? (
                          <Chip size="small" color="info" label="Aktarılıyor" />
                        ) : st.kind === 'failed' ? (
                          <Tooltip title={st.message}>
                            {st.workId
                              ? <Chip size="small" color="error" label="Yarım Kaldı" component={RouterLink} to={`/music/works/${st.workId}`} clickable />
                              : <Chip size="small" color="error" label="Hata" />}
                          </Tooltip>
                        ) : (
                          <Chip size="small" variant="outlined" label="Yeni" />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        </PageSection>
      ) : null}

      <Dialog open={confirm} onClose={() => setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{selected.size} şarkı taslak olarak açılsın mı?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Her şarkı taslak olarak açılır, kitap başına bir söz sürümü eklenir ve kaynak olarak kitap bağlanır.
            Hiçbir şarkı yayınlanmaz. Sözler Onay Bekleyenler sayfasında kontrol edilir.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Vazgeç</Button>
          <Button variant="contained" onClick={() => void run()}>Taslak Olarak Aç</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!preview} onClose={() => setPreview(null)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {preview?.titleCyrl}
          <Typography variant="body2" color="text.secondary">
            {[preview?.titleLatn, preview?.titlePron].filter(Boolean).join(' · ')}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {preview?.versions.map((v) => (
            <Box key={v.label} sx={{ mb: 3 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{v.label} · kitapta sayfa {v.pages.join(', ')}</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 90 }}>Bölüm</TableCell>
                    <TableCell>Kiril</TableCell>
                    {v.lines.some((l) => l.latn) ? <TableCell>Latin Harfleri</TableCell> : null}
                    {v.lines.some((l) => l.pron) ? <TableCell>Türkçe Okunuş</TableCell> : null}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {v.lines.map((l, i) => (
                    <TableRow key={i}>
                      <TableCell><Typography variant="caption" color="text.secondary">{SECTION_LABEL[l.section] ?? l.section}</Typography></TableCell>
                      <TableCell>{l.orig}</TableCell>
                      {v.lines.some((x) => x.latn) ? <TableCell>{l.latn}</TableCell> : null}
                      {v.lines.some((x) => x.pron) ? <TableCell>{l.pron}</TableCell> : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          ))}
        </DialogContent>
        <DialogActions><Button onClick={() => setPreview(null)}>Kapat</Button></DialogActions>
      </Dialog>
    </PageContainer>
  );
}
