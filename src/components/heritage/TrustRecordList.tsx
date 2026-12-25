import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { errorText } from '../../services/heritageReviewService';
import { heritageVillageService, type FamilyOption } from '../../services/heritageVillageService';
import { askConfirm } from '../Feedback/confirm';

export interface TrustRecord {
  id: string;
  type: 'name' | 'family';
  villageId: string;
  label: string;
  /** Halk (sülalede) ya da yazı türü (adda). */
  detail?: string | null;
  trust: 'pending' | 'disputed';
  confirms: number;
  disputes: { reason: string | null; created_at: string }[];
  addedAt: string;
  /** Köy adı ve yeri; köyün kendi sayfasında gerekmez. */
  place?: string;
  link?: string;
}

const DETAIL_LABEL: Record<string, string> = {
  latin: 'Latin', cyrillic: 'Kiril', adige: 'Çerkes (Adige)', abhaz: 'Abhaz / Abaza', cecen: 'Çeçen', oset: 'Oset', dagistan: 'Dağıstan', karacay: 'Karaçay',
};
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const reasonOf = (r: TrustRecord) => [...new Set(r.disputes.map((d) => d.reason?.trim() || 'Gerekçe yazılmamış'))];

interface Group { key: string; reason: string | null; place?: string; rows: TrustRecord[] }

/** Aynı köyde aynı gerekçeyle itiraz edilenler tek başlıkta toplanır; gerekçe bir kez okunur. */
function groupRecords(records: TrustRecord[]): Group[] {
  const groups = new Map<string, Group>();
  for (const r of records) {
    const reasons = reasonOf(r);
    const key = reasons.length === 1 && reasons[0] !== 'Gerekçe yazılmamış' ? `${r.villageId}|${reasons[0].toLocaleLowerCase('tr')}` : `tek|${r.type}|${r.id}`;
    const g = groups.get(key);
    if (g) g.rows.push(r);
    else groups.set(key, { key, reason: reasons.length === 1 ? reasons[0] : null, place: r.place, rows: [r] });
  }
  return [...groups.values()];
}

/**
 * Topluluğun eklediği ad ve sülale kayıtlarında karar: kabul, köyden kaldırma, doğrusuyla değiştirme; tek tek ya da topluca.
 * Köy penceresi ve Sülale Atlası › İtiraz edilenler aynı listeyi kullanır.
 */
export default function TrustRecordList({ records, resolve, onDone }: {
  records: TrustRecord[];
  resolve: (record: TrustRecord, action: 'keep' | 'remove') => Promise<void>;
  onDone: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState<TrustRecord | null>(null);
  const groups = useMemo(() => groupRecords(records), [records]);
  const picked = records.filter((r) => checked.includes(r.id));

  const finish = () => {
    setChecked([]);
    void queryClient.invalidateQueries({ queryKey: ['admin-badge-counts'] });
    onDone();
  };

  const decide = async (rows: TrustRecord[], action: 'keep' | 'remove') => {
    const disputed = rows.filter((r) => r.disputes.length > 0).length;
    const one = rows.length === 1;
    const names = rows.length <= 6 ? rows.map((r) => r.label).join(', ') : `Seçtiğiniz ${rows.length} kayıt`;
    const lines = action === 'remove'
      ? [
        `${names} bu köyün sayfasından kalkar.`,
        disputed > 0 ? 'İtiraz haklı bulunmuş olur ve kapanır.' : null,
        'Yalnız bu köydeki kayıt kalkar; öteki köyler değişmez.',
        'Kaydı bir üye eklediyse kaldırıldığı ona bildirilir; üyeler aynısını bu köye yeniden ekleyemez.',
        'Fikriniz değişirse köyün "Sülaleler" ya da "Çerkesçe Adlar" sekmesinden siz geri ekleyebilirsiniz.',
      ]
      : [
        `${names} köy sayfasında kalır ve kesinleşmiş görünür.`,
        disputed > 0 ? 'İtiraz haksız bulunmuş olur ve kapanır.' : null,
        'Kaydı bir üye eklediyse onaylandığı ona bildirilir.',
      ];
    if (!await askConfirm({
      title: action === 'remove' ? (one ? `"${rows[0].label}" köyden kaldırılsın mı?` : `${rows.length} kayıt köyden kaldırılsın mı?`) : (one ? `"${rows[0].label}" köyde kalsın mı?` : `${rows.length} kayıt köyde kalsın mı?`),
      message: lines.filter(Boolean).map((l) => `• ${l}`).join('\n'),
      confirmText: action === 'remove' ? 'Köyden Kaldır' : 'Köyde Kalsın', danger: action === 'remove',
    })) return;
    setBusy(true);
    let done = 0; let failure: unknown = null;
    // Sırayla: aynı köyün kayıtları sunucuda birbirini beklemesin.
    for (const r of rows) {
      try { await resolve(r, action); done += 1; } catch (e) { failure = e; }
    }
    setBusy(false);
    const verb = action === 'keep' ? 'köyde kaldı' : 'köyden kaldırıldı';
    if (failure) enqueueSnackbar(done ? `${done} kayıt ${verb}, ${rows.length - done} kayıtta hata oldu: ${errorText(failure)}` : errorText(failure), { variant: done ? 'warning' : 'error' });
    else enqueueSnackbar(rows.length === 1 ? `"${rows[0].label}" ${verb}.` : `${done} kayıt ${verb}.`, { variant: 'success' });
    finish();
  };

  const toggle = (ids: string[], on: boolean) => setChecked((c) => (on ? [...new Set([...c, ...ids])] : c.filter((x) => !ids.includes(x))));

  const row = (r: TrustRecord, reasonShown: boolean) => (
    <Stack key={r.id} direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} alignItems={{ sm: 'center' }}
      sx={{ px: 1.5, py: 1.25, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 }, bgcolor: checked.includes(r.id) ? 'action.selected' : undefined }}>
      <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ flex: 1, minWidth: 0 }}>
        {records.length > 1 && (
          <Checkbox size="small" checked={checked.includes(r.id)} disabled={busy} onChange={(_, on) => toggle([r.id], on)}
            inputProps={{ 'aria-label': `${r.label} seç` }} sx={{ p: 0.5, mt: -0.25 }} />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={600}>{r.label}</Typography>
            {r.trust === 'pending' && <Chip size="small" variant="outlined" label={r.confirms ? `${r.confirms} Köylü Doğruladı` : 'Henüz Doğrulanmadı'} />}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {[r.type === 'family' ? 'Sülale' : 'Köy adı', r.detail ? DETAIL_LABEL[r.detail] ?? r.detail : null, reasonShown ? null : r.place, `${day(r.addedAt)} eklendi`, r.trust === 'disputed' && r.confirms > 0 ? `${r.confirms} köylü “doğru” dedi` : null].filter(Boolean).join(' · ')}
            {r.link && <> · <Link href={r.link} target="_blank" rel="noreferrer">Köy sayfası</Link></>}
          </Typography>
          {!reasonShown && r.disputes.length > 0 && reasonOf(r).map((x) => <Objection key={x}>{x}</Objection>)}
        </Box>
      </Stack>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
        <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => void decide([r], 'remove')}>Köyden Kaldır</Button>
        <Button size="small" variant="outlined" disabled={busy} onClick={() => void decide([r], 'keep')}>Köyde Kalsın</Button>
        <Button size="small" color="inherit" disabled={busy} onClick={() => setReplacing(r)}>Yazımını Düzelt</Button>
      </Stack>
    </Stack>
  );

  const anyDispute = records.some((r) => r.disputes.length > 0);
  return (
    <Stack spacing={1.5}>
      {/* Düğmelerin ne yaptığı: itirazı mı, kaydı mı kaldırdığı karışıyordu. */}
      <Box component="dl" sx={{ m: 0, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'max-content 1fr' }, columnGap: 2, rowGap: { xs: 0.25, sm: 0.5 } }}>
        {[
          ['Köyden Kaldır', anyDispute ? 'İtiraz haklı. Sülale ya da ad bu köyün sayfasından kalkar.' : 'Kayıt yanlış. Sülale ya da ad bu köyün sayfasından kalkar.'],
          ['Köyde Kalsın', anyDispute ? 'İtiraz haksız. Kayıt sayfada kalır, itiraz kapanır.' : 'Kayıt doğru. Köylülerin doğrulaması beklenmeden kesinleşir.'],
          ['Yazımını Düzelt', 'Sülale ya da ad doğru ama yanlış yazılmış. Doğrusunu seçersiniz, bunun yerine geçer.'],
        ].map(([k, v]) => (
          <Box key={k} sx={{ display: 'contents' }}>
            <Typography component="dt" variant="body2" fontWeight={600}>{k}</Typography>
            <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0, mb: { xs: 0.75, sm: 0 } }}>{v}</Typography>
          </Box>
        ))}
      </Box>
      {records.length > 1 && (
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap
          sx={{ minHeight: 40, position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper', borderRadius: 1 }}>
          <Checkbox size="small" disabled={busy} checked={picked.length === records.length} indeterminate={picked.length > 0 && picked.length < records.length}
            onChange={(_, on) => setChecked(on ? records.map((r) => r.id) : [])} inputProps={{ 'aria-label': 'Hepsini seç' }} sx={{ p: 0.5, ml: 1.5 }} />
          <Typography variant="body2" fontWeight={picked.length ? 600 : 400} color={picked.length ? 'text.primary' : 'text.secondary'}>
            {picked.length ? `${picked.length} kayıt seçili` : `${records.length} kayıt`}
          </Typography>
          {picked.length > 0 && (
            <>
              <Box sx={{ flex: 1 }} />
              <Button size="small" variant="contained" color="error" disabled={busy} onClick={() => void decide(picked, 'remove')}>{`Seçilen ${picked.length} Kaydı Köyden Kaldır`}</Button>
              <Button size="small" variant="outlined" disabled={busy} onClick={() => void decide(picked, 'keep')}>Köyde Kalsın</Button>
            </>
          )}
        </Stack>
      )}
      {groups.map((g) => {
        const together = g.rows.length > 1;
        const ids = g.rows.map((r) => r.id);
        const all = ids.every((x) => checked.includes(x));
        return (
          <Paper key={g.key} variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
            {together && (
              <Stack direction="row" spacing={2} alignItems="center" sx={{ px: 2, py: 1.25, bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" color="text.secondary">{[g.place, `Bu ${g.rows.length} kayda aynı gerekçeyle itiraz edildi`].filter(Boolean).join(' · ')}</Typography>
                  <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>“{g.reason}”</Typography>
                </Box>
                <Button size="small" disabled={busy} onClick={() => toggle(ids, !all)} sx={{ flexShrink: 0 }}>{all ? 'Seçimi Bırak' : 'Hepsini Seç'}</Button>
              </Stack>
            )}
            <Box>{g.rows.map((r) => row(r, together))}</Box>
          </Paper>
        );
      })}
      {replacing && <ReplaceDialog record={replacing} remove={() => resolve(replacing, 'remove')} onClose={() => setReplacing(null)} onDone={() => { setReplacing(null); finish(); }} />}
    </Stack>
  );
}

function Objection({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" sx={{ mt: 0.75, wordBreak: 'break-word' }}>
      <Box component="span" sx={{ color: 'error.main', fontWeight: 600 }}>Bir üye itiraz etti:</Box> “{children}”
    </Typography>
  );
}

/** Yazımı yanlış ya da mükerrer kayıt: doğru kayıt köye eklenir, yanlışı kaldırılır. */
function ReplaceDialog({ record, remove, onClose, onDone }: { record: TrustRecord; remove: () => Promise<void>; onClose: () => void; onDone: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const family = record.type === 'family';
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<FamilyOption[]>([]);
  const [choice, setChoice] = useState<FamilyOption | null>(null);
  const [name, setName] = useState(record.label);
  const [script, setScript] = useState<'latin' | 'cyrillic'>(record.detail === 'cyrillic' ? 'cyrillic' : 'latin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = input.trim();
    if (!family || q.length < 2) { setOptions([]); return; }
    let live = true;
    const t = window.setTimeout(() => { heritageVillageService.searchFamilies(q).then((r) => { if (live) setOptions(r); }).catch(() => { if (live) setOptions([]); }); }, 300);
    return () => { live = false; window.clearTimeout(t); };
  }, [input, family]);

  const right = family ? choice?.family_name ?? '' : name.trim();
  const same = !family && right === record.label && script === (record.detail === 'cyrillic' ? 'cyrillic' : 'latin');
  const ready = family ? choice !== null : right.length >= 2 && !same;

  const save = async () => {
    setBusy(true); setError('');
    let added = false;
    try {
      if (family) await heritageVillageService.addFamily(record.villageId, choice!.id);
      else await heritageVillageService.addName(record.villageId, right, script);
      added = true;
      // Seçilen kayıt itirazlı kaydın ta kendisiyse (birleşmiş sülale) ekleme onu kabul etmiştir; kaldırılırsa ikisi de gider.
      const still = (await heritageVillageService.contributions(record.villageId)).community.some((c) => c.id === record.id);
      if (still) await remove();
      enqueueSnackbar(still ? `"${record.label}" yerine "${right}" kaydedildi.` : `"${record.label}" zaten "${right}" kaydına bağlıymış; kayıt kabul edildi.`, { variant: 'success' });
      onDone();
    } catch (e) {
      setError(added ? `"${right}" eklendi ama "${record.label}" kaldırılamadı: ${errorText(e)} Pencereyi kapatıp "Köyden Kaldır" ile kaldırabilirsiniz.` : errorText(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{`"${record.label}" yerine doğru ${family ? 'sülale' : 'ad'}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {record.disputes.length > 0 && <Box>{reasonOf(record).map((x) => <Objection key={x}>{x}</Objection>)}</Box>}
          {family ? (
            <Autocomplete<FamilyOption> options={options} value={choice} inputValue={input} disabled={busy}
              onInputChange={(_, v) => setInput(v)} onChange={(_, v) => setChoice(v)} filterOptions={(o) => o}
              isOptionEqualToValue={(a, b) => a.id === b.id} getOptionKey={(o) => o.id}
              getOptionLabel={(o) => `${o.family_name} · ${DETAIL_LABEL[o.race] ?? o.race}`}
              noOptionsText={input.trim().length < 2 ? 'En az 2 harf yazın' : 'Sülale bulunamadı'}
              renderInput={(p) => <TextField {...p} autoFocus label="Doğru sülale" placeholder="Sülale adı yazın" />} />
          ) : (
            <Stack direction="row" spacing={1}>
              <TextField autoFocus fullWidth label="Doğru ad" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
              <TextField select label="Yazı" value={script} disabled={busy} onChange={(e) => setScript(e.target.value as 'latin' | 'cyrillic')} sx={{ minWidth: 120 }}>
                <MenuItem value="latin">Latin</MenuItem>
                <MenuItem value="cyrillic">Kiril</MenuItem>
              </TextField>
            </Stack>
          )}
          <Typography variant="body2" color="text.secondary">
            {ready ? `"${right}" bu köye eklenir, "${record.label}" bu köyden kaldırılır.` : 'Doğrusu köye eklenir, bu kayıt kaldırılır.'}
            {family && <> Yalnız bu köy değişir. İki yazımı her yerde birleştirmek için <Link component={RouterLink} to="/heritage/families?tab=3">Sülale Atlası, Birleştirme</Link>.</>}
          </Typography>
          {error && <Typography variant="body2" color="error.main" role="alert">{error}</Typography>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" disabled={busy} onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={busy || !ready} onClick={() => void save()}>{busy ? 'Kaydediliyor…' : 'Değiştir'}</Button>
      </DialogActions>
    </Dialog>
  );
}
