import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, FormControlLabel, IconButton, Link,
  MenuItem, Stack, Tab, Tabs, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import type { Permission } from '../../config/permissions';
import { askConfirm } from '../Feedback/confirm';
import LoadError from '../Feedback/LoadError';
import SendToAdminDialog from './SendToAdminDialog';
import SpellingsField from './SpellingsField';
import { errorText } from '../../services/heritageReviewService';
import { familyAtlasService, type FamilyListItem, type VillageHit } from '../../services/familyAtlasService';
import { heritageVillageService } from '../../services/heritageVillageService';
import {
  FAMILY_RACES, familyRaceLabel, heritageFamilyService, type FamilyBody, type FamilyChange, type FamilyRecord, type SameNameFamily,
} from '../../services/heritageFamilyService';

const SITE = 'https://nartgo.net/harita/sulale/';
const empty = (name = ''): FamilyBody => ({ name, race: 'adige', cyrillic: '', spellings: [] });
const toBody = (d: FamilyRecord): FamilyBody => ({ name: d.name, race: d.race, cyrillic: d.cyrillic ?? '', spellings: d.spellings });

export interface FamilyEditorProps {
  familyId: number | 'new';
  /** Yeni sülalede ad kutusuna gelen metin (aramada bulunamayan ad). */
  initialName?: string;
  onClose: () => void;
  onChanged: () => void;
  /** Köyün düzenleme penceresi bunun üstünde açılır. */
  onOpenVillage?: (id: string) => void;
  /** Yeni sülale kaydedilince, ayrıntı yüklenmeden önce (köyden açıldıysa o köye bağlanır). */
  onCreated?: (id: number) => Promise<void>;
  /** Üstte açılan pencere kapanınca değişir: ayrıntı yenilenir, yazılanlar silinmez. */
  refreshKey?: number;
}

/** Sülale ekleme ve düzenleme penceresi: ad, yazılışlar, Kiril yazım, köyler, birleştirme, geçmiş. */
export default function FamilyEditor(props: FamilyEditorProps) {
  const dirty = useRef(false);
  const phone = useMediaQuery(useTheme().breakpoints.down('sm'));
  const leave = async (go: () => void) => {
    if (dirty.current && !await askConfirm({ title: 'Değişiklikler kaydedilmedi', message: 'Sülale bilgilerinde yaptığınız değişiklikler kaybolacak.', confirmText: 'Kaydetmeden Çık', danger: true })) return;
    dirty.current = false;
    go();
  };
  const close = () => void leave(props.onClose);
  return (
    <Dialog open onClose={close} fullWidth maxWidth="md" fullScreen={phone} scroll="paper" PaperProps={{ sx: phone ? undefined : { height: 'min(760px, calc(100vh - 64px))' } }}>
      <Body key={props.familyId} {...props} dirty={dirty} onClose={close} />
    </Dialog>
  );
}

function Body({ familyId, initialName, onClose, onChanged, onOpenVillage, onCreated, refreshKey = 0, dirty }: FamilyEditorProps & { dirty: MutableRefObject<boolean> }) {
  const { isAdmin, can } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const [id, setId] = useState<number | null>(familyId === 'new' ? null : familyId);
  const [detail, setDetail] = useState<FamilyRecord | null>(null);
  const [body, setBody] = useState<FamilyBody>(() => empty(initialName));
  const [saved, setSaved] = useState(() => JSON.stringify(empty()));
  const [keepOld, setKeepOld] = useState(true);
  const [reviewed, setReviewed] = useState(false);
  const [same, setSame] = useState<SameNameFamily[]>([]);
  const [failed, setFailed] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState(0);

  const edited = JSON.stringify(body) !== saved;
  useEffect(() => { dirty.current = edited; }, [edited, dirty]);

  /** keepEdits: köy eklenince ad kutusuna yazılanlar silinmesin. */
  const load = useCallback(async (target: number, keepEdits = false) => {
    setFailed('');
    try {
      const d = await heritageFamilyService.detail(target);
      setDetail(d);
      if (d.id !== target) setId(d.id);
      if (keepEdits && dirty.current) return;
      setBody(toBody(d)); setSaved(JSON.stringify(toBody(d))); setKeepOld(true);
    } catch (e) { setFailed(errorText(e)); }
  }, [dirty]);
  useEffect(() => { if (id) void load(id); }, [id, load]);
  const seenRefresh = useRef(refreshKey);
  useEffect(() => { if (seenRefresh.current !== refreshKey) { seenRefresh.current = refreshKey; if (id) void load(id, true); } }, [refreshKey, id, load]);

  const renamed = !!detail && body.name.trim() !== detail.name;
  // Aynı ya da aynı okunan adla kayıt varsa kaydetmeden önce gösterilir.
  useEffect(() => {
    setSame([]); setReviewed(false);
    if (body.name.trim().length < 2 || (id && !renamed)) return;
    let live = true;
    const t = window.setTimeout(() => { heritageFamilyService.sameName(body.name.trim(), id ?? undefined).then((r) => { if (live) setSame(r); }).catch(() => undefined); }, 500);
    return () => { live = false; window.clearTimeout(t); };
  }, [body.name, id, renamed]);

  const set = (patch: Partial<FamilyBody>) => setBody((b) => ({ ...b, ...patch }));
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  const save = () => run(async () => {
    const payload = { ...body, name: body.name.trim(), cyrillic: body.cyrillic.trim() };
    if (id) {
      const r = await heritageFamilyService.update(id, { ...payload, keepOldName: keepOld });
      dirty.current = false;
      await load(id);
      enqueueSnackbar(r.changed ? 'Sülale güncellendi.' : 'Kayıtta değişiklik yok.', { variant: r.changed ? 'success' : 'info' });
    } else {
      const r = await heritageFamilyService.create({ ...payload, duplicateReviewed: reviewed });
      dirty.current = false;
      await onCreated?.(r.id);
      setId(r.id); setTab(1);
      enqueueSnackbar(onCreated ? 'Sülale açıldı ve köye eklendi.' : 'Sülale eklendi. Şimdi köylerini ekleyebilirsiniz.', { variant: 'success' });
    }
    onChanged();
  });

  const remove = async () => {
    if (!id || !detail) return;
    const effects = [detail.villages.length ? `${detail.villages.length} köyün listesinden kalkacak` : '', detail.people ? `${detail.people} üye bu sülaleyi profiline yazmış` : ''].filter(Boolean).join('; ');
    if (!await askConfirm({ message: `"${detail.name}" silinsin mi?${effects ? ` ${effects}.` : ''} "Silinenler" listesinden geri alabilirsiniz.`, confirmText: 'Sülaleyi Sil', danger: true })) return;
    await run(async () => {
      await heritageFamilyService.remove(id);
      enqueueSnackbar('Sülale silindi.', { variant: 'success' });
      dirty.current = false;
      onChanged(); onClose();
    });
  };
  const restore = () => run(async () => {
    if (!id) return;
    await heritageFamilyService.restore(id);
    enqueueSnackbar('Sülale geri alındı.', { variant: 'success' });
    onChanged(); await load(id);
  });

  const mustReview = !id && same.some((s) => s.name.toLocaleLowerCase('tr') === body.name.trim().toLocaleLowerCase('tr'));
  const loading = !!id && detail?.id !== id;
  const locked = !!detail?.deleted;
  // Her alanın yetkisi ayrıdır; kural sunucuda (HeritageFamilyAdminService).
  const canCreate = can('heritage.family.create'), canDelete = can('heritage.family.delete');
  const canLatin = can('heritage.family.latin') || (!id && canCreate);
  const canCyrillic = can('heritage.family.cyrillic'), canSpellings = can('heritage.family.spellings');
  const canSave = id ? canLatin || canCyrillic || canSpellings : canCreate;
  const partly = !!id && canSave && !(canLatin && canCyrillic && canSpellings);

  return (
    <>
      <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, pb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography component="h2" variant="h6" fontWeight={700}>{id ? detail?.name ?? 'Sülale' : 'Yeni Sülale Ekle'}</Typography>
            {locked && <Chip size="small" color="warning" label="Silinmiş" />}
          </Stack>
          {detail && (
            <Typography variant="body2" color="text.secondary">
              {familyRaceLabel(detail.race)} · {detail.villages.length} köy · {detail.people} üye
              {!locked && <>{' · '}<Link href={SITE + detail.slug} target="_blank" rel="noreferrer">Açık sayfayı gör</Link></>}
            </Typography>
          )}
        </Box>
        <IconButton onClick={onClose} aria-label="Kapat"><CloseIcon /></IconButton>
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ px: { xs: 1, sm: 3 }, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
        <Tab value={0} label="Ad ve Yazılışlar" />
        <Tab value={1} disabled={!id} label={detail?.villages.length ? `Köyler (${detail.villages.length})` : 'Köyler'} />
        {can('heritage.family.merge') && <Tab value={2} disabled={!id || locked} label="Birleştir" />}
        <Tab value={3} disabled={!id} label="Geçmiş" />
      </Tabs>
      <DialogContent sx={{ '&&': { pt: 2.5 } }}>
        {failed ? <LoadError message={failed} onRetry={() => { if (id) void load(id); }} /> : loading ? <Box sx={{ p: 6, textAlign: 'center' }}><CircularProgress /></Box> : (
          <>
            {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
            {locked && <Alert severity="warning" sx={{ mb: 2 }} action={canDelete ? <Button color="inherit" size="small" disabled={busy} onClick={() => void restore()}>Geri Al</Button> : undefined}>Bu sülale silinmiş. {canDelete ? 'Düzenlemek için önce geri alın.' : 'Geri almak için sülale silme yetkisi gerekir.'}</Alert>}
            {tab === 0 && (
              <Stack component="fieldset" disabled={locked} spacing={2.5} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
                {!canSave && <Alert severity="info">Bu kaydı yalnız görüntüleyebilirsiniz.</Alert>}
                {partly && <Alert severity="info">Size açık alanlar: {[canLatin && 'Latin ad', canSpellings && 'Latin yazılışlar', canCyrillic && 'Kiril yazım'].filter(Boolean).join(', ')}.</Alert>}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField label="Sülale adı" disabled={!canLatin} required fullWidth autoFocus={!id} value={body.name} onChange={(e) => set({ name: e.target.value })} helperText="Sayfada ve haritada görünen ad." />
                  <TextField select label="Halk" value={FAMILY_RACES.some(([v]) => v === body.race.toLowerCase()) ? body.race.toLowerCase() : ''} disabled={locked || (!!id && !isAdmin)}
                    onChange={(e) => set({ race: e.target.value })} sx={{ minWidth: { sm: 220 } }} helperText={id && !isAdmin ? 'Halkı yalnız yönetici değiştirir.' : undefined}>
                    {FAMILY_RACES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                  </TextField>
                </Stack>
                {renamed && canSpellings && (
                  <FormControlLabel control={<Checkbox checked={keepOld} onChange={(e) => setKeepOld(e.target.checked)} />}
                    label={`Eski ad "${detail?.name}" yazılış olarak kalsın (aramada bulunur)`} />
                )}
                {same.length > 0 && (
                  <Alert severity="warning">
                    <Typography fontWeight={600}>Aynı ya da aynı okunan adla kayıt var:</Typography>
                    {same.map((s) => <Typography key={s.familyId} variant="body2">{s.name} · {s.villages} köy</Typography>)}
                    <Typography variant="body2" sx={{ mt: 0.5 }}>{id ? 'Aynı sülaleyse "Birleştir" sekmesinden tek kayda toplayın.' : 'Aynı sülaleyse yeni kayıt açmak yerine onu düzenleyin.'}</Typography>
                    {mustReview && <FormControlLabel control={<Checkbox checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />} label="Ayrı bir sülale, yine de ekle" />}
                  </Alert>
                )}
                <SpellingsField disabled={!canSpellings} canMakeMain={canLatin} value={body.spellings} onChange={(spellings) => set({ spellings })}
                  onMakeMain={(s) => setBody((b) => ({ ...b, name: s, spellings: [...b.spellings.filter((x) => x !== s), ...(b.name.trim() && b.name.trim() !== detail?.name ? [b.name.trim()] : [])] }))} />
                <TextField label="Kiril yazım" disabled={!canCyrillic} value={body.cyrillic} onChange={(e) => set({ cyrillic: e.target.value })} placeholder="Örn. Къэнэкъо" sx={{ maxWidth: { sm: 360 } }} />
                {!!detail?.unplaced.length && (
                  <Alert severity="info">Kaynaklarda bu adın geçtiği {detail.unplaced.length} köy henüz sistemde yok: {detail.unplaced.slice(0, 6).map((u) => `${u.name} (${u.district}, ${u.province})`).join('; ')}{detail.unplaced.length > 6 ? ' ve diğerleri' : ''}.</Alert>
                )}
              </Stack>
            )}
            {tab === 1 && detail && <VillagesTab detail={detail} locked={locked} onChange={() => { void load(detail.id, true); onChanged(); }}
              onOpenVillage={onOpenVillage} />}
            {tab === 2 && detail && <MergeTab detail={detail} isAdmin={isAdmin} edited={edited} onMerged={(kept) => { onChanged(); if (kept === detail.id) void load(kept); else setId(kept); setTab(0); }} />}
            {tab === 3 && detail && <LogTab log={detail.log} busy={busy} onUndo={(b) => void run(async () => {
              await heritageFamilyService.undo(b);
              enqueueSnackbar('Düzenleme geri alındı.', { variant: 'success' });
              onChanged(); dirty.current = false; await load(detail.id);
            })} />}
          </>
        )}
      </DialogContent>
      {tab === 0 && !loading && !failed && !locked && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {detail && canDelete && (isAdmin || detail.people === 0
            ? <Button color="error" disabled={busy} onClick={() => void remove()}>Sülaleyi Sil</Button>
            : <Typography variant="body2" color="text.secondary">{detail.people} üyesi olduğu için yalnız yönetici silebilir.</Typography>)}
          <Box sx={{ flex: 1 }} />
          {edited && id && <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>Kaydedilmemiş değişiklik var</Typography>}
          {canSave && <Button variant="contained" onClick={() => void save()} disabled={busy || body.name.trim().length < 2 || (!!id && !edited) || (mustReview && !reviewed)}>
            {busy ? 'Kaydediliyor…' : id ? 'Değişiklikleri Kaydet' : 'Sülaleyi Ekle'}
          </Button>}
        </Box>
      )}
    </>
  );
}

const place = (v: { province?: string; district?: string }) => [v.district, v.province].filter(Boolean).join(', ');

function VillagesTab({ detail, locked: deleted, onChange, onOpenVillage }: { detail: FamilyRecord; locked: boolean; onChange: () => void; onOpenVillage?: (id: string) => void }) {
  const { can, canAccess } = useRole();
  const locked = deleted || !can('heritage.family.villages');
  const { enqueueSnackbar } = useSnackbar();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<VillageHit[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    let live = true;
    const t = window.setTimeout(() => { familyAtlasService.searchVillages(q).then((r) => { if (live) setHits(r); }).catch(() => { if (live) setHits([]); }); }, 300);
    return () => { live = false; window.clearTimeout(t); };
  }, [q]);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };
  const linked = new Set(detail.villages.map((v) => v.id));
  return (
    <Stack spacing={2}>
      {!locked && (
        <Autocomplete<VillageHit> options={hits} value={null} inputValue={q} onInputChange={(_, v) => setQ(v)} disabled={busy} filterOptions={(o) => o}
          getOptionLabel={(o) => `${o.name} · ${place(o)}`} getOptionKey={(o) => o.id} getOptionDisabled={(o) => linked.has(o.id)}
          noOptionsText={q.trim().length < 2 ? 'En az 2 harf yazın' : 'Köy bulunamadı'}
          onChange={(_, v) => { if (v) { setQ(''); void act(() => heritageVillageService.addFamily(v.id, detail.id)); } }}
          renderInput={(p) => <TextField {...p} size="small" label="Köy arayın ve ekleyin" />} />
      )}
      {detail.villages.length === 0 && <Typography color="text.secondary">Bu sülale henüz bir köye bağlı değil.</Typography>}
      <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
        {detail.villages.map((v) => (
          <Stack key={v.linkId} direction="row" spacing={1} alignItems="center" sx={{ py: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography fontWeight={600}>{v.name}</Typography>
              <Typography variant="body2" color="text.secondary">{place(v)}{v.trust === 'pending' ? ' · Teyit Bekliyor' : v.trust === 'disputed' ? ' · İtiraz Var' : ''}</Typography>
            </Box>
            {onOpenVillage && canAccess('/heritage/villages') && <Button size="small" onClick={() => onOpenVillage(v.id)}>Köyü Düzenle</Button>}
            {!locked && <Button size="small" color="error" disabled={busy} onClick={async () => {
              if (await askConfirm({ message: `"${detail.name}" sülalesi ${v.name} köyünden kaldırılsın mı?`, confirmText: 'Kaldır', danger: true })) void act(() => heritageVillageService.removeFamily(v.id, v.linkId));
            }}>Kaldır</Button>}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

function MergeTab({ detail, isAdmin, edited, onMerged }: { detail: FamilyRecord; isAdmin: boolean; edited: boolean; onMerged: (kept: number) => void }) {
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<FamilyListItem[]>([]);
  const [other, setOther] = useState<FamilyListItem | null>(null);
  const [keep, setKeep] = useState<number>(detail.id);
  const [busy, setBusy] = useState(false);
  const [send, setSend] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    let live = true;
    const t = window.setTimeout(() => { familyAtlasService.searchFamilies(q).then((r) => { if (live) setHits([...r.exact, ...r.suggestions].filter((f) => f.id && f.id !== detail.id)); }).catch(() => { if (live) setHits([]); }); }, 300);
    return () => { live = false; window.clearTimeout(t); };
  }, [q, detail.id]);

  const crossRace = !!other && (other.race ?? '').toLowerCase() !== detail.race.toLowerCase();
  const merge = async () => {
    if (!other?.id) return;
    const kept = keep === detail.id ? detail.name : other.name, gone = keep === detail.id ? other.name : detail.name;
    if (!await askConfirm({ message: `"${gone}" kaydı "${kept}" kaydına katılacak: köyleri, yazılışları ve üyeleri tek kayıtta toplanır.`, confirmText: 'Birleştir' })) return;
    setBusy(true);
    try {
      const r = await familyAtlasService.decide(detail.id, other.id, 'merge', keep);
      enqueueSnackbar(`"${gone}", "${kept}" kaydına katıldı.`, {
        variant: 'success', autoHideDuration: 10_000,
        action: (key) => <Button color="inherit" size="small" onClick={() => {
          closeSnackbar(key);
          familyAtlasService.undo(r.decisionId).then(() => { enqueueSnackbar('Birleştirme geri alındı.', { variant: 'success' }); onMerged(detail.id); }).catch((e) => enqueueSnackbar(errorText(e), { variant: 'error' }));
        }}>Geri Al</Button>,
      });
      onMerged(keep);
    } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">Aynı ailenin ikinci kaydını arayıp seçin. Köyler, yazılışlar ve üyeler tek kayıtta toplanır.</Typography>
      {edited && <Alert severity="info">Ad ve yazılışlarda kaydedilmemiş değişiklik var. Birleştirmeden önce kaydedin.</Alert>}
      <Autocomplete<FamilyListItem> options={hits} value={other} inputValue={q} onInputChange={(_, v) => setQ(v)} filterOptions={(o) => o}
        onChange={(_, v) => { setOther(v); setKeep(v?.id && v.villages > detail.villages.length ? v.id : detail.id); }}
        getOptionLabel={(o) => `${o.name} · ${familyRaceLabel(o.race)} · ${o.villages} köy`} getOptionKey={(o) => o.slug} isOptionEqualToValue={(a, b) => a.slug === b.slug}
        noOptionsText={q.trim().length < 2 ? 'En az 2 harf yazın' : 'Sülale bulunamadı'}
        renderInput={(p) => <TextField {...p} size="small" label="Birleştirilecek sülale" />} />
      {other?.id && (
        <TextField select size="small" label="Kalacak ad" value={keep} onChange={(e) => setKeep(Number(e.target.value))} helperText="Diğer ad yazılış olarak kalır." sx={{ maxWidth: 420 }}>
          <MenuItem value={detail.id}>{detail.name} ({detail.villages.length} köy)</MenuItem>
          <MenuItem value={other.id}>{other.name} ({other.villages} köy)</MenuItem>
        </TextField>
      )}
      {other?.id && crossRace && <Alert severity="warning">Bu iki kayıt farklı halklara yazılmış: {familyRaceLabel(detail.race)} ve {familyRaceLabel(other.race)}.{isAdmin ? '' : ' Birleştirme kararını yönetici verir.'}</Alert>}
      {other?.id && (
        <Box>
          {crossRace && !isAdmin
            ? <Button variant="contained" onClick={() => setSend(true)}>Yöneticiye Gönder</Button>
            : <Button variant="contained" disabled={busy || edited} onClick={() => void merge()}>{busy ? 'Birleştiriliyor…' : 'Birleştir'}</Button>}
        </Box>
      )}
      {send && other?.id && (
        <SendToAdminDialog open kind="family_merge" target={`${detail.id}:${other.id}`} subject={`${detail.name} (${familyRaceLabel(detail.race)}) ve ${other.name} (${familyRaceLabel(other.race)})`}
          onClose={() => setSend(false)} onSent={(already) => { setSend(false); enqueueSnackbar(already ? 'Bu çift zaten yöneticide bekliyor.' : 'Yöneticiye gönderildi.', { variant: 'success' }); }} />
      )}
    </Stack>
  );
}

const CHANGE_LABEL: Record<string, string> = {
  family_create: 'Sülale eklendi', family_update: 'Sülale düzenlendi', family_delete: 'Sülale silindi', family_restore: 'Sülale geri alındı',
  family_rename: 'Ad değiştirildi', family_spellings: 'Yazılışlar değiştirildi', family_merge: 'Birleştirildi',
};
function describe(c: FamilyChange): string {
  if (c.type === 'family_rename') return `${c.old.name ?? ''} yerine ${c.new.name ?? ''}`;
  if (c.type !== 'family_update') return '';
  const out: string[] = [];
  if (c.old.name !== c.new.name) out.push(`Ad: ${c.old.name} yerine ${c.new.name}`);
  if (c.old.race !== c.new.race) out.push(`Halk: ${familyRaceLabel(c.old.race)} yerine ${familyRaceLabel(c.new.race)}`);
  if ((c.old.cyrillic ?? '') !== (c.new.cyrillic ?? '')) out.push(`Kiril: ${c.new.cyrillic || 'silindi'}`);
  const before = Object.keys(c.old.spellings ?? {}), after = Object.keys(c.new.spellings ?? {});
  const added = after.filter((s) => !before.includes(s)), removed = before.filter((s) => !after.includes(s));
  if (added.length) out.push(`Eklenen yazılış: ${added.join(', ')}`);
  if (removed.length) out.push(`Silinen yazılış: ${removed.join(', ')}`);
  return out.join(' · ');
}

/** Geri alma da bir düzenlemedir: kayıtta değişen her alanın yetkisi gerekir. */
function undoAllowed(c: FamilyChange, can: (p: Permission) => boolean, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  const keys = (x: FamilyChange['old']) => JSON.stringify(Object.keys(x.spellings ?? {}).sort());
  return c.old.race === c.new.race
    && (c.old.name === c.new.name || can('heritage.family.latin'))
    && ((c.old.cyrillic ?? '') === (c.new.cyrillic ?? '') || can('heritage.family.cyrillic'))
    && (keys(c.old) === keys(c.new) || can('heritage.family.spellings'));
}

function LogTab({ log, busy, onUndo }: { log: FamilyChange[]; busy: boolean; onUndo: (batchId: string) => void }) {
  const { isAdmin, can } = useRole();
  if (!log.length) return <Typography color="text.secondary">Panelden yapılmış bir değişiklik yok.</Typography>;
  return (
    <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
      {log.map((c) => (
        <Stack key={`${c.batchId}${c.type}`} direction="row" spacing={2} alignItems="center" sx={{ py: 1.25 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography fontWeight={600}>{CHANGE_LABEL[c.type] ?? c.type}{c.undoneAt ? ' (geri alındı)' : ''}</Typography>
            {describe(c) && <Typography variant="body2">{describe(c)}</Typography>}
            <Typography variant="body2" color="text.secondary">{c.admin} · {new Date(c.createdAt).toLocaleString('tr-TR')}</Typography>
          </Box>
          {c.canUndo && undoAllowed(c, can, isAdmin) && <Button size="small" disabled={busy} onClick={() => onUndo(c.batchId)}>Geri Al</Button>}
        </Stack>
      ))}
    </Stack>
  );
}
