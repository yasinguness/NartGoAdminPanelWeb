import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, Divider, FormControlLabel,
  IconButton, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PrevIcon from '@mui/icons-material/ChevronLeft';
import NextIcon from '@mui/icons-material/ChevronRight';
import { useSnackbar } from 'notistack';
import { useRole } from '../../hooks/useRole';
import type { Permission } from '../../config/permissions';
import SendToAdminDialog, { AdminRequestBadge } from '../../components/heritage/SendToAdminDialog';
import { useAdminRequestTargets } from '../../hooks/useAdminRequestTargets';
import { errorText } from '../../services/heritageReviewService';
import {
  ACTION_LABEL, CONFIDENCE_LABEL, PRECISION_LABEL, emptyBody, heritageVillageService,
  type FamilyOption, type GeoCandidate, type Precision, type VillageBody, type VillageCheck, type VillageContributions, type VillageDetail,
} from '../../services/heritageVillageService';
import VillagePlaceFields from '../../components/heritage/VillagePlaceFields';
import { countryLabel } from '../../data/heritagePlaces';
import ContributionsTab from './ContributionsTab';
import GeocodeFinder from './GeocodeFinder';
import PickMap, { type LatLng } from './PickMap';
import { askConfirm } from '../../components/Feedback/confirm';
import LoadError from '../../components/Feedback/LoadError';

const toBody = (d: VillageDetail): VillageBody => ({
  officialName: d.official_name, province: d.province, district: d.district, countryCode: d.country_code, adminType: d.admin_type,
  latitude: d.latitude, longitude: d.longitude, precision: d.location_precision, sourceNote: d.location_source_note ?? '',
  duplicateReviewed: false, osmId: d.osm_id ?? '', aliases: d.aliases,
});

const complete = (b: VillageBody) => b.officialName.trim().length >= 2 && b.province.trim() && b.district.trim() && b.latitude != null && b.longitude != null;

/**
 * Köy ekleme / düzenleme penceresi. Yeni köyde önce bilgiler ve konum; kaydedince Çerkesçe ad, sülale ve geçmiş sekmeleri açılır.
 * Konum: haritaya tıkla, iğneyi sürükle ya da "Konumu bul" ile Google/OpenStreetMap'ten çek. Uyarılar kaydetmeden önce canlı gösterilir.
 */
/** Sekmeler: 0 bilgiler, 1 kullanıcı katkıları, 2 Çerkesçe adlar, 3 sülaleler, 4 geçmiş. */
export const CONTRIBUTIONS_TAB = 1;

interface EditorProps {
  villageId: string | 'new';
  onClose: () => void;
  onChanged: () => void;
  initialTab?: number;
  /** Listedeki köyler, açıldığı andaki sırayla: önceki / sonraki köye pencereden çıkmadan geçilir. */
  queue?: string[];
  onOpen?: (id: string) => void;
  /** Sülalenin düzenleme penceresi bunun üstünde açılır; 'new' yeni sülale açıp bu köye bağlar. */
  onOpenFamily?: (id: number | 'new', name?: string) => void;
  /** Üstte açılan pencere kapanınca değişir: ayrıntı yenilenir, yazılanlar silinmez. */
  refreshKey?: number;
}

/** Pencere açık kalır, içindeki köy değişir; kaydedilmemiş değişiklik varsa kapatmadan önce sorulur. */
export default function VillageEditor(props: EditorProps) {
  const dirty = useRef(false);
  const phone = useMediaQuery(useTheme().breakpoints.down('sm'));
  const leave = async (go: () => void) => {
    if (dirty.current && !await askConfirm({ title: 'Değişiklikler kaydedilmedi', message: 'Köy bilgilerinde yaptığınız değişiklikler kaybolacak.', confirmText: 'Kaydetmeden Çık', danger: true })) return;
    dirty.current = false;
    go();
  };
  const close = () => void leave(props.onClose);
  return (
    <Dialog open onClose={close} fullWidth maxWidth="lg" fullScreen={phone} scroll="paper"
      PaperProps={{ sx: phone ? undefined : { height: 'min(860px, calc(100vh - 64px))' } }}>
      <EditorBody key={props.villageId} {...props} dirty={dirty} onClose={close} onOpen={(id) => void leave(() => props.onOpen?.(id))} />
    </Dialog>
  );
}

function EditorBody({ villageId, onClose, onChanged, initialTab = 0, queue = [], onOpen, onOpenFamily, refreshKey = 0, dirty }: EditorProps & { dirty: MutableRefObject<boolean> }) {
  const { isAdmin, can } = useRole();
  const canReview = can('heritage.review'), canCreate = can('heritage.village.create'), canDelete = can('heritage.village.delete');
  const { enqueueSnackbar } = useSnackbar();
  // Köy Editörü üyesi olmayan köyü kaldırır; üyesi olanı gerekçesiyle yöneticiye önerir (kural sunucuda).
  const requests = useAdminRequestTargets(!isAdmin);
  const [sendRemove, setSendRemove] = useState(false);
  const [id, setId] = useState<string | null>(villageId === 'new' ? null : villageId);
  const [detail, setDetail] = useState<VillageDetail | null>(null);
  const [body, setBody] = useState<VillageBody>(emptyBody());
  const [loading, setLoading] = useState(villageId !== 'new');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [check, setCheck] = useState<VillageCheck | null>(null);
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [tab, setTab] = useState(initialTab === CONTRIBUTIONS_TAB && !canReview ? 0 : initialTab);
  const [contrib, setContrib] = useState<VillageContributions | null>(null);
  const [contribFailed, setContribFailed] = useState(false);

  // Kayıtlı hâl: alanlar bundan ayrılırsa kaydedilmemiş değişiklik vardır.
  const [saved, setSaved] = useState(() => JSON.stringify(emptyBody()));
  // Ad ve tür ile konum ayrı yetkidir; yeni köyü açan kişi hepsini doldurur. Kural sunucuda (HeritageVillageAdminService).
  const canInfo = id ? can('heritage.village.info') : canCreate;
  const canPlace = id ? can('heritage.village.location') : canCreate;
  const canSave = canInfo || canPlace;
  const edited = JSON.stringify({ ...body, duplicateReviewed: false }) !== saved;
  useEffect(() => { dirty.current = edited; }, [edited, dirty]);

  /** keepEdits: başka sekmede verilen karardan sonra yenilenirken "Bilgiler"e yazılanlar silinmesin. */
  const load = useCallback(async (target: string, keepEdits = false) => {
    if (!keepEdits) setLoading(true);
    try {
      const d = await heritageVillageService.detail(target);
      setDetail(d);
      if (keepEdits && dirty.current) return;
      setBody(toBody(d)); setSaved(JSON.stringify(toBody(d)));
      if (d.latitude != null && d.longitude != null) setFocus({ lat: d.latitude, lng: d.longitude });
    } catch (e) { setError(errorText(e)); } finally { setLoading(false); }
  }, [dirty]);

  const loadContrib = useCallback(async (target: string) => {
    if (!canReview) return;
    setContribFailed(false);
    try { setContrib(await heritageVillageService.contributions(target)); } catch { setContrib(null); setContribFailed(true); }
  }, [canReview]);

  useEffect(() => { if (id) { void load(id); void loadContrib(id); } }, [id, load, loadContrib]);
  const seenRefresh = useRef(refreshKey);
  useEffect(() => { if (seenRefresh.current !== refreshKey) { seenRefresh.current = refreshKey; if (id) void load(id, true); } }, [refreshKey, id, load]);
  const contribCount = contrib ? contrib.pending.length + contrib.community.length + contrib.tasks.length : 0;

  const set = <K extends keyof VillageBody>(key: K, value: VillageBody[K]) => setBody((b) => ({ ...b, [key]: value, ...(key === 'latitude' || key === 'longitude' || key === 'officialName' ? { duplicateReviewed: false } : {}) }));

  // Canlı kontrol: alanlar tamamlanınca kaydetmeden uyarıları göster.
  useEffect(() => {
    if (!canSave || !complete(body)) { setCheck(null); return; }
    const t = window.setTimeout(() => {
      heritageVillageService.check(body, id ?? undefined).then(setCheck).catch(() => setCheck(null));
    }, 600);
    return () => window.clearTimeout(t);
  }, [body.officialName, body.province, body.district, body.countryCode, body.latitude, body.longitude, body.osmId, id, canSave]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (p: LatLng) => setBody((b) => ({ ...b, latitude: Number(p.lat.toFixed(6)), longitude: Number(p.lng.toFixed(6)), duplicateReviewed: false }));

  const fromCandidate = (c: GeoCandidate) => {
    setBody((b) => {
      const fillArea = !b.province.trim() && !b.district.trim();
      return {
        ...b,
        latitude: Number(c.latitude.toFixed(6)), longitude: Number(c.longitude.toFixed(6)), duplicateReviewed: false,
        officialName: b.officialName.trim() ? b.officialName : c.name,
        countryCode: fillArea && c.countryCode ? c.countryCode : b.countryCode,
        province: fillArea ? c.province : b.province,
        district: fillArea ? c.district : b.district,
        osmId: c.osmId ?? b.osmId,
        sourceNote: b.sourceNote || `Konum: ${c.sourceLabel}${c.address ? ` (${c.address})` : ''}`,
      };
    });
    setFocus({ lat: c.latitude, lng: c.longitude });
  };

  const save = async () => {
    setSaving(true); setError('');
    try {
      if (id) {
        await heritageVillageService.update(id, body);
        enqueueSnackbar('Köy güncellendi.', { variant: 'success' });
        await load(id);
      } else {
        const created = await heritageVillageService.create(body);
        enqueueSnackbar('Köy eklendi. Şimdi Çerkesçe ad ve sülale ekleyebilirsiniz.', { variant: 'success' });
        setId(created.id); setTab(2);
      }
      onChanged();
    } catch (e) { setError(errorText(e)); } finally { setSaving(false); }
  };

  const removeOrRestore = async () => {
    if (!id || !detail) return;
    const removing = detail.status === 'approved';
    if (removing && !await askConfirm({ message: `"${detail.official_name}" haritadan ve aramadan kalkacak${detail.memberCount ? `; ${detail.memberCount} kişi bu köyü profiline bağlamış` : ''}. Silinmez, "Kaldırılanlar" listesinden geri alınabilir.`, confirmText: 'Köyü Kaldır', danger: true })) return;
    setSaving(true); setError('');
    try {
      if (removing) await heritageVillageService.remove(id); else await heritageVillageService.restore(id);
      enqueueSnackbar(removing ? 'Köy kaldırıldı.' : 'Köy geri alındı.', { variant: 'success' });
      onChanged();
      await load(id);
    } catch (e) { setError(errorText(e)); } finally { setSaving(false); }
  };

  const point = body.latitude != null && body.longitude != null ? { lat: body.latitude, lng: body.longitude } : null;
  const nearby = useMemo(() => (check?.duplicates ?? []).map((d) => ({ id: d.id, name: `${d.official_name} · ${d.distance_m} m`, lat: d.latitude, lng: d.longitude })), [check]);
  const isTurkey = body.countryCode === 'TR';
  const removed = detail?.status === 'removed';
  const canRemove = isAdmin || removed || !detail?.memberCount;
  const at = id ? queue.indexOf(id) : -1;

  return (
    <>
      <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, pb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography component="h2" variant="h6" fontWeight={700}>{id ? (detail?.official_name ?? 'Köy') : 'Yeni Köy Ekle'}</Typography>
            {removed && <Chip size="small" color="warning" label="Kaldırılmış" />}
          </Stack>
          {detail && (
            <Typography variant="body2" color="text.secondary">
              {[`${detail.district}, ${detail.province}`, countryLabel(detail.country_code), `Konum: ${(CONFIDENCE_LABEL[detail.confidence] ?? detail.confidence).toLocaleLowerCase('tr')}`,
                detail.memberCount ? `${detail.memberCount} üye` : null].filter(Boolean).join(' · ')}
            </Typography>
          )}
        </Box>
        {at >= 0 && queue.length > 1 && (
          <Stack direction="row" alignItems="center" sx={{ flexShrink: 0 }}>
            <Tooltip title="Önceki köy"><span><IconButton aria-label="Önceki köy" disabled={at === 0} onClick={() => onOpen?.(queue[at - 1])}><PrevIcon /></IconButton></span></Tooltip>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 52, textAlign: 'center' }}>{at + 1} / {queue.length}</Typography>
            <Tooltip title="Sonraki köy"><span><IconButton aria-label="Sonraki köy" disabled={at === queue.length - 1} onClick={() => onOpen?.(queue[at + 1])}><NextIcon /></IconButton></span></Tooltip>
          </Stack>
        )}
        <IconButton onClick={onClose} aria-label="Kapat"><CloseIcon /></IconButton>
      </DialogTitle>
      {/* Sekmeler kaydırılan alanın dışında: uzun listede de görünür kalır. */}
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ px: { xs: 1, sm: 3 }, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
        <Tab value={0} label="Bilgiler ve Konum" />
        {canReview && <Tab value={1} disabled={!id} label={contribCount > 0 ? `Kullanıcı Katkıları (${contribCount})` : 'Kullanıcı Katkıları'} />}
        <Tab value={2} label="Çerkesçe Adlar" disabled={!id} />
        <Tab value={3} label="Sülaleler" disabled={!id} />
        <Tab value={4} label="Geçmiş" disabled={!id} />
      </Tabs>
      <DialogContent sx={{ '&&': { pt: 2.5 } }}>
        {loading ? <Box sx={{ p: 6, textAlign: 'center' }}><CircularProgress /></Box> : (
          <>
            {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
            {tab === 0 && !canSave && <Alert severity="info" sx={{ mb: 2 }}>Köyün adını ve konumunu yalnız görüntüleyebilirsiniz.</Alert>}
            {tab === 0 && canInfo !== canPlace && <Alert severity="info" sx={{ mb: 2 }}>{canInfo ? 'Size açık alanlar: köy adı, tür ve eski adlar.' : 'Size açık alanlar: yer bilgisi ve konum.'}</Alert>}
            {tab === 0 && (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' }, gap: 3 }}>
                <Stack spacing={2}>
                  <TextField label="Köy adı" disabled={!canInfo} required value={body.officialName} onChange={(e) => set('officialName', e.target.value)} />
                  <TextField select label="Tür" disabled={!canInfo} value={body.adminType} onChange={(e) => set('adminType', e.target.value as VillageBody['adminType'])}>
                    <MenuItem value="village">Köy</MenuItem>
                    <MenuItem value="neighbourhood">Mahalle</MenuItem>
                  </TextField>
                  <Box component="fieldset" disabled={!canPlace} sx={{ border: 0, p: 0, m: 0, minWidth: 0, ...(canPlace ? {} : { opacity: 0.6, pointerEvents: 'none' }) }}>
                  <VillagePlaceFields value={body} onChange={({ countryCode, province, district }) => setBody((b) => ({ ...b, countryCode, province, district }))}
                    onCenter={(p) => { setBody((b) => ({ ...b, latitude: p.lat, longitude: p.lng, precision: 'APPROXIMATE', duplicateReviewed: false, osmId: '' })); setFocus(p); }} />
                  </Box>
                  {!isTurkey && <Typography variant="caption" color="text.secondary">Türkiye dışında sınır kontrolü yapılmaz; yalnız yakındaki aynı köy kontrolü çalışır.</Typography>}
                  <Autocomplete multiple freeSolo disabled={!canInfo} options={[]} value={body.aliases} onChange={(_, v) => set('aliases', v as string[])}
                    renderTags={(v, getTagProps) => v.map((o, i) => <Chip size="small" label={o} {...getTagProps({ index: i })} key={o} />)}
                    renderInput={(p) => <TextField {...p} label="Takma adlar / eski adlar" helperText="Yazıp Enter'a basın. Aramada bu adlarla da bulunur." />} />
                  <TextField select label="Konum hassasiyeti" disabled={!canPlace} value={body.precision} onChange={(e) => set('precision', e.target.value as Precision)}
                    helperText={body.precision === 'HISTORICAL' ? 'Tarihî konum haritada görünmez; köy sayfasında yazıyla anılır.' : body.precision === 'DISTRICT' ? 'Köyün yeri bilinmiyor. İlçe ya da bölge içinde bir nokta verin (Türkiye dışında "Konumu bul" ile bölgenin merkezi alınabilir). Haritada nokta olarak çizilmez, aramada bulunur.' : body.precision === 'APPROXIMATE' ? 'Köyün tam yeri bilinmiyor ya da emin değilsiniz. Haritada içi boş nokta olarak görünür; köylüler teyit edebilir.' : 'Tam yerini bulamadıysanız "Yaklaşık" seçin.'}>
                    {(Object.keys(PRECISION_LABEL) as Precision[]).map((k) => <MenuItem key={k} value={k}>{PRECISION_LABEL[k]}</MenuItem>)}
                  </TextField>
                  <TextField label="Konum kaynağı notu" disabled={!canPlace} value={body.sourceNote} onChange={(e) => set('sourceNote', e.target.value)} multiline minRows={2}
                    helperText="Örnek: Google Haritalar, köy muhtarlığı, dernek kaydı. Boşsa 'Admin panelinden elle girildi' yazılır." />
                </Stack>
                <Stack spacing={2}>
                  {canPlace && <GeocodeFinder query={[body.officialName].filter(Boolean).join(' ')} province={body.province} district={body.district} country={body.countryCode} onPick={fromCandidate} />}
                  <PickMap point={point} nearby={nearby} focus={focus} onPick={canPlace ? pick : () => undefined} />
                  <Stack direction="row" spacing={1}>
                    <TextField size="small" label="Enlem" disabled={!canPlace} type="number" value={body.latitude ?? ''} onChange={(e) => set('latitude', e.target.value === '' ? null : Number(e.target.value))} inputProps={{ step: 'any' }} />
                    <TextField size="small" label="Boylam" disabled={!canPlace} type="number" value={body.longitude ?? ''} onChange={(e) => set('longitude', e.target.value === '' ? null : Number(e.target.value))} inputProps={{ step: 'any' }} />
                  </Stack>
                  {canPlace && <Typography variant="caption" color="text.secondary">Haritaya tıklayarak ya da iğneyi sürükleyerek konumu belirleyin.</Typography>}
                  <CheckPanel check={check} body={body} onDistrict={(province, district) => setBody((b) => ({ ...b, province, district }))} onReviewed={(v) => set('duplicateReviewed', v)} />
                </Stack>
              </Box>
            )}
            {tab === 1 && id && (contrib ? <ContributionsTab villageId={id} data={contrib} onChange={() => { void loadContrib(id); void load(id, true); onChanged(); }} />
              : contribFailed ? <LoadError message="Kullanıcı katkıları alınamadı." onRetry={() => void loadContrib(id)} />
              : <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress size={24} /></Box>)}
            {tab === 2 && id && detail && <NamesTab detail={detail} onChange={() => { void load(id, true); onChanged(); }} />}
            {tab === 3 && id && detail && <FamiliesTab detail={detail} onOpenFamily={onOpenFamily} onChange={() => { void load(id, true); onChanged(); }} />}
            {tab === 4 && detail && <LogTab detail={detail} edited={edited} onChange={() => { void load(detail.id); onChanged(); }} />}
          </>
        )}
      </DialogContent>
      {/* Köyün kendisini değiştiren düğmeler yalnız bilgilerin yanında; katkı kararlarına karışmaz. */}
      {tab === 0 && !loading && (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        {detail && canDelete && canRemove && (
          <Button color={removed ? 'primary' : 'error'} onClick={() => void removeOrRestore()} disabled={saving}>{removed ? 'Geri Al' : 'Köyü Kaldır'}</Button>
        )}
        {detail && canDelete && !canRemove && (requests.get('village_remove', detail.id)?.status === 'open'
          ? <AdminRequestBadge value={requests.get('village_remove', detail.id)} />
          : <>
              <Button color="error" onClick={() => setSendRemove(true)}>Kaldırılmasını Yöneticiye Öner</Button>
              <AdminRequestBadge value={requests.get('village_remove', detail.id)} />
            </>)}
        {detail && sendRemove && (
          <SendToAdminDialog open kind="village_remove" target={detail.id} subject={`${detail.official_name} köyünü kaldırma`}
            onClose={() => setSendRemove(false)}
            onSent={(already) => { setSendRemove(false); void requests.reload(); enqueueSnackbar(already ? 'Bu köy zaten yöneticide bekliyor.' : 'Yöneticiye gönderildi.', { variant: 'success' }); }} />
        )}
        <Box sx={{ flex: 1 }} />
        {edited && id && <Typography variant="body2" color="text.secondary">Kaydedilmemiş değişiklik var</Typography>}
        {canSave && <Button variant="contained" onClick={() => void save()} disabled={saving || !complete(body) || (!!id && !edited)}>
          {saving ? 'Kaydediliyor…' : id ? 'Değişiklikleri Kaydet' : 'Köyü Ekle'}
        </Button>}
      </Box>
      )}
    </>
  );
}

function CheckPanel({ check, body, onDistrict, onReviewed }: {
  check: VillageCheck | null; body: VillageBody; onDistrict: (province: string, district: string) => void; onReviewed: (v: boolean) => void;
}) {
  if (!check) return null;
  const has = (f: string) => check.flags.includes(f);
  const other = check.pointDistricts.filter((d) => d.province !== body.province || d.district !== body.district);
  return (
    <Stack spacing={1}>
      {has('outside_country') && <Alert severity="error">Nokta Türkiye sınırları dışında. Köy başka bir ülkedeyse ülkeyi değiştirin; değilse noktayı düzeltin.</Alert>}
      {has('water') && <Alert severity="warning">Nokta deniz ya da göl üzerinde görünüyor. Tarihî (su altında kalmış) bir konumsa hassasiyeti "Tarihî" seçin, değilse noktayı kaydırın.</Alert>}
      {has('outside_district') && (
        <Alert severity="warning" action={other.length === 1 ? <Button size="small" onClick={() => onDistrict(other[0].province, other[0].district)}>Düzelt</Button> : undefined}>
          Nokta seçtiğiniz ilçenin sınırları dışında.{other.length > 0 && ` Noktanın bulunduğu yer: ${other.map((d) => `${d.district}, ${d.province}`).join(' / ')}.`} Kayıt yine yapılabilir.
        </Alert>
      )}
      {has('pending_duplicate') && <Alert severity="info">Bu köy için bekleyen bir katkı var (Köy Konumları masası). Çift kayıt olmaması için önce oradan bakın.</Alert>}
      {has('moved_over_3km') && <Alert severity="info">Nokta, eşleşen yerleşim kaydından 3 km'den fazla uzakta.</Alert>}
      {has('possible_duplicate') && (
        <Alert severity="warning">
          <Typography fontWeight={600}>Yakında aynı köy olabilir:</Typography>
          {check.duplicates.map((d) => <div key={d.id}>{d.official_name} · {d.district}, {d.province} · {d.distance_m} m</div>)}
          <FormControlLabel control={<Checkbox checked={body.duplicateReviewed} onChange={(e) => onReviewed(e.target.checked)} />} label="Farklı bir köy, yine de kaydet" />
        </Alert>
      )}
      {check.flags.length === 0 && <Alert severity="success">{check.geoChecked === false ? 'Yakında aynı adlı kayıt yok.' : 'Konum kontrolleri temiz: sınır, ilçe ve tekrar kontrolü geçti.'}</Alert>}
    </Stack>
  );
}

function NamesTab({ detail, onChange }: { detail: VillageDetail; onChange: () => void }) {
  const canEdit = useRole().can('heritage.village.info');
  const { enqueueSnackbar } = useSnackbar();
  const [name, setName] = useState('');
  const [script, setScript] = useState<'latin' | 'cyrillic'>('latin');
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };
  const active = detail.names.filter((n) => n.status === 'approved');
  // Ada tıklanınca kutuya gelir ve yerinde düzeltilir.
  const [editing, setEditing] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const stop = () => { setEditing(null); setName(''); };
  const current = active.find((n) => n.id === editing);
  const submit = () => void act(async () => {
    if (current) await heritageVillageService.updateName(detail.id, current.id, name.trim(), script);
    else await heritageVillageService.addName(detail.id, name.trim(), script);
    stop();
  });
  const blocked = busy || name.trim().length < 2 || (!!current && name.trim() === current.name && script === current.script);
  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">Köyün Çerkesçe ya da eski adları. Köy sayfasında ve aramada görünür{canEdit ? '; düzeltmek için ada tıklayın' : ''}.</Typography>
      {canEdit && <Stack direction="row" spacing={1}>
        <TextField size="small" label={current ? `"${current.name}" adını düzeltin` : 'Ad'} value={name} onChange={(e) => setName(e.target.value)} fullWidth inputRef={box}
          onKeyDown={(e) => { if (e.key === 'Enter' && !blocked) { e.preventDefault(); submit(); } if (e.key === 'Escape' && current) { e.stopPropagation(); stop(); } }} />
        <TextField size="small" select label="Yazı" value={script} onChange={(e) => setScript(e.target.value as 'latin' | 'cyrillic')} sx={{ minWidth: 130 }}>
          <MenuItem value="latin">Latin</MenuItem>
          <MenuItem value="cyrillic">Kiril</MenuItem>
        </TextField>
        <Button variant="contained" disabled={blocked} onClick={submit}>{current ? 'Düzelt' : 'Ekle'}</Button>
        {current && <Button color="inherit" onClick={stop}>Vazgeç</Button>}
      </Stack>}
      <Divider />
      {active.length === 0 && <Typography color="text.secondary">Henüz ad yok.</Typography>}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {active.map((n) => (
          <Chip key={n.id} label={`${n.name} · ${n.script === 'cyrillic' ? 'Kiril' : 'Latin'}${n.trust === 'pending' ? ' · teyit bekliyor' : n.trust === 'disputed' ? ' · itiraz var' : ''}`}
            color={editing === n.id ? 'primary' : n.trust === 'disputed' ? 'error' : 'default'} variant={editing === n.id ? 'filled' : 'outlined'}
            title={canEdit ? 'Düzeltmek için tıklayın' : undefined} onClick={!canEdit ? undefined : () => { setEditing(n.id); setName(n.name); setScript(n.script === 'cyrillic' ? 'cyrillic' : 'latin'); box.current?.focus(); }}
            onDelete={!canEdit ? undefined : async () => { if (await askConfirm({ message: `"${n.name}" bu köyden kaldırılsın mı?`, confirmText: 'Kaldır', danger: true })) void act(() => heritageVillageService.removeName(detail.id, n.id)); }} />
        ))}
      </Stack>
    </Stack>
  );
}

function FamiliesTab({ detail, onChange, onOpenFamily }: { detail: VillageDetail; onChange: () => void; onOpenFamily?: (id: number | 'new', name?: string) => void }) {
  const { can, canAccess } = useRole();
  const canLink = can('heritage.family.villages'), canOpen = canAccess('/heritage/families');
  const { enqueueSnackbar } = useSnackbar();
  const [options, setOptions] = useState<FamilyOption[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (input.trim().length < 2) { setOptions([]); return; }
    const t = window.setTimeout(() => { heritageVillageService.searchFamilies(input.trim()).then(setOptions).catch(() => setOptions([])); }, 300);
    return () => window.clearTimeout(t);
  }, [input]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); onChange(); } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };
  const active = detail.families.filter((f) => f.status === 'approved').sort((a, b) => Number(b.trust === 'disputed') - Number(a.trust === 'disputed') || a.name.localeCompare(b.name, 'tr'));
  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">Bu köyde yaşayan (ya da yaşamış) sülaleler.{canOpen ? ' Kaydını açmak için sülaleye tıklayın.' : ''}</Typography>
      {canLink && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <Autocomplete<FamilyOption> options={options} inputValue={input} onInputChange={(_, v) => setInput(v)} value={null} disabled={busy}
        getOptionLabel={(o) => `${o.family_name} (${o.race})`} filterOptions={(o) => o} noOptionsText={input.trim().length < 2 ? 'En az 2 harf yazın' : 'Sülale bulunamadı'}
        onChange={(_, v) => { if (v) { setInput(''); void act(() => heritageVillageService.addFamily(detail.id, v.id)); } }}
        renderInput={(p) => <TextField {...p} size="small" label="Sülale ara ve ekle" />} sx={{ flex: 1 }} />
      {onOpenFamily && can('heritage.family.create') && <Button variant="outlined" disabled={busy} onClick={() => { onOpenFamily('new', input.trim()); setInput(''); }} sx={{ flexShrink: 0 }}>Yeni Sülale Aç</Button>}
      </Stack>}
      <Divider />
      {active.length === 0 && <Typography color="text.secondary">Bu köye bağlı sülale yok.</Typography>}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {active.map((f) => (
          <Chip key={f.id} variant="outlined" onClick={onOpenFamily && canOpen ? (() => onOpenFamily(f.family_id)) : undefined} color={f.trust === 'disputed' ? 'error' : 'default'} label={`${f.name}${f.trust === 'pending' ? ' · teyit bekliyor' : f.trust === 'disputed' ? ' · itiraz var' : ''}`}
            onDelete={!canLink ? undefined : async () => { if (await askConfirm({ message: `"${f.name}" bu köyden kaldırılsın mı?`, confirmText: 'Kaldır', danger: true })) void act(() => heritageVillageService.removeFamily(detail.id, f.id)); }} />
        ))}
      </Stack>
    </Stack>
  );
}

/** Kayıttaki ayrıntıyı okunur cümleye çevirir: eski değer yerine yeni değer. */
function describeLog(action: string, raw: string): string {
  let d: Record<string, unknown>;
  try { d = JSON.parse(raw) as Record<string, unknown>; } catch { return ''; }
  if (action === 'UNDO') return ACTION_LABEL[String(d.of)] ?? '';
  const out: string[] = [];
  const pair = (key: string): [unknown, unknown] | null => (Array.isArray(d[key]) && (d[key] as unknown[]).length === 2 ? d[key] as [unknown, unknown] : null);
  const name = pair('name');
  if (name) out.push(`Ad: ${name[0]} yerine ${name[1]}`); else if (typeof d.name === 'string') out.push(d.name);
  const area = pair('area');
  if (area) out.push(`Yer: ${String(area[0]).split('/').slice(1).reverse().join(', ')} yerine ${String(area[1]).split('/').slice(1).reverse().join(', ')}`);
  const moved = pair('moved') as [number[], number[]] | null;
  if (moved) out.push(`Konum: ${moved.map((p) => p.map((n) => Number(n).toFixed(5)).join(', ')).join(' yerine ')}`);
  const precision = pair('precision');
  if (precision) out.push(`Hassasiyet: ${PRECISION_LABEL[precision[1] as keyof typeof PRECISION_LABEL] ?? precision[1]}`);
  const aliases = pair('aliases') as [string[], string[]] | null;
  if (aliases) {
    const added = aliases[1].filter((a) => !aliases[0].includes(a)), removed = aliases[0].filter((a) => !aliases[1].includes(a));
    if (added.length) out.push(`Eklenen eski ad: ${added.join(', ')}`);
    if (removed.length) out.push(`Silinen eski ad: ${removed.join(', ')}`);
  }
  const type = pair('adminType');
  if (type) out.push(`Tür: ${type[1] === 'neighbourhood' ? 'Mahalle' : 'Köy'}`);
  return out.join(' · ');
}

/** Geri alma da bir düzenlemedir: kayıtta değişen alanın yetkisi gerekir (sunucudaki kuralla aynı). */
function undoAllowed(action: string, raw: string, can: (p: Permission) => boolean): boolean {
  if (action.includes('NAME')) return can('heritage.village.info');
  if (action.includes('FAMILY')) return can('heritage.family.villages');
  let keys: string[] = [];
  try { keys = Object.keys(JSON.parse(raw) as object); } catch { /* ayrıntısı okunamayan kayıtta karar sunucunun */ }
  const info = keys.some((k) => ['name', 'adminType', 'aliases'].includes(k)), place = keys.some((k) => !['name', 'adminType', 'aliases'].includes(k));
  return (!info || can('heritage.village.info')) && (!place || can('heritage.village.location'));
}

function LogTab({ detail, edited, onChange }: { detail: VillageDetail; edited: boolean; onChange: () => void }) {
  const { can } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const [busy, setBusy] = useState(false);
  const undo = async (logId: string) => {
    setBusy(true);
    try {
      await heritageVillageService.undo(detail.id, logId);
      enqueueSnackbar('Değişiklik geri alındı.', { variant: 'success' });
      onChange();
    } catch (e) { enqueueSnackbar(errorText(e), { variant: 'error' }); } finally { setBusy(false); }
  };
  if (detail.log.length === 0) return <Typography color="text.secondary">Panelden yapılmış bir değişiklik yok.</Typography>;
  return (
    <>
      {edited && <Alert severity="info" sx={{ mb: 1 }}>"Bilgiler ve Konum"da kaydedilmemiş değişiklik var. Geri almadan önce kaydedin ya da pencereyi kapatıp yeniden açın.</Alert>}
      <Stack divider={<Divider />}>
        {detail.log.map((l) => {
          const text = describeLog(l.action, l.detail);
          return (
            <Stack key={l.id} direction="row" spacing={2} alignItems="center" sx={{ py: 1.25 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontWeight={600}>{ACTION_LABEL[l.action] ?? l.action}{l.undone ? ' (geri alındı)' : ''}</Typography>
                {text && <Typography variant="body2">{text}</Typography>}
                <Typography variant="body2" color="text.secondary">{l.admin_name ?? 'Bilinmiyor'} · {new Date(l.created_at).toLocaleString('tr-TR')}</Typography>
              </Box>
              {l.can_undo && undoAllowed(l.action, l.detail, can) && <Button size="small" disabled={busy || edited} onClick={() => void undo(l.id)}>Geri Al</Button>}
            </Stack>
          );
        })}
      </Stack>
    </>
  );
}
