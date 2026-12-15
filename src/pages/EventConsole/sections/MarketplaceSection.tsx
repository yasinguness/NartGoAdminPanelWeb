/**
 * Pazar yeri tahsilatı (docs/plan/nartgo-bilet-pazar-yeri-ve-cift-fiyat.md). Yalnız yönetici.
 *
 * Açıkken kartla ödenen bilet parası iyzico pazar yeri ile alınır: NartGo komisyonu kesilir, kalan tutar
 * düzenleyenin alt üye işyerine geçer. Kart bedeli (kart ve havale birlikte açıksa) NartGo'da kalır.
 * Para etkinlikten 24 saat sonra iyzico onayıyla düzenleyene aktarılır; "Şimdi Onayla" beklemeden aktarır.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Paper, Stack,
  Switch, TextField, FormControlLabel, Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { EventResponseDTO } from '../../../types/events/eventModel';
import { ticketService } from '../../../services/ticket/ticketService';
import { subMerchantService } from '../../../services/subMerchant/subMerchantService';
import type { MarketplaceSettings, MarketplaceSummary } from '../../../types/tickets/bankTransfer';
import type { SubMerchantSummary } from '../../../types/subMerchant';
import { SectionListSkeleton } from './_shared';

const money = (amount?: number | null) =>
  amount == null ? '' : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);

const errorText = (err: any, fallback: string) => err?.response?.data?.message || fallback;

/** iyzico'ya kaydedilmiş ve aktif alt üye işyeri seçilebilir. */
const isReady = (s: SubMerchantSummary) => s.status === 'ACTIVE' && !!s.iyzicoSubMerchantKey;

export default function MarketplaceSection({ event }: { event: EventResponseDTO }) {
  const { enqueueSnackbar } = useSnackbar();
  const [settings, setSettings] = useState<MarketplaceSettings | null>(null);
  const [summary, setSummary] = useState<MarketplaceSummary | null>(null);
  const [merchants, setMerchants] = useState<SubMerchantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [subMerchantId, setSubMerchantId] = useState('');
  const [rate, setRate] = useState('');
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [s, list, sum] = await Promise.all([
        ticketService.getMarketplaceSettings(event.id),
        subMerchantService.listSubMerchants({ page: 0, size: 200 }),
        ticketService.getMarketplaceSummary(event.id).catch(() => null),
      ]);
      setSettings(s);
      setMerchants(list.data?.content ?? []);
      setSummary(sum);
      setEnabled(!!s?.enabled);
      setSubMerchantId(s?.subMerchantId ?? '');
      setRate(s?.commissionRate != null ? String(s.commissionRate) : '');
    } catch (err) {
      setLoadError(errorText(err, 'Pazar yeri ayarı yüklenemedi.'));
    } finally {
      setLoading(false);
    }
  }, [event.id]);

  useEffect(() => { load(); }, [load]);

  const selected = useMemo(() => merchants.find(m => m.id === subMerchantId), [merchants, subMerchantId]);
  const rateNumber = Number(rate.replace(',', '.'));
  const rateValid = rate !== '' && Number.isFinite(rateNumber) && rateNumber >= 0 && rateNumber <= 50;
  const canSave = !enabled || (!!selected && isReady(selected) && rateValid);
  const example = rateValid ? 1000 * (1 - rateNumber / 100) : null;

  const save = async () => {
    setSaving(true);
    try {
      const res = await ticketService.updateMarketplaceSettings(event.id, {
        enabled,
        subMerchantId: enabled ? subMerchantId : settings?.subMerchantId ?? null,
        commissionRate: enabled ? rateNumber : settings?.commissionRate ?? null,
      });
      setSettings(res);
      enqueueSnackbar(enabled ? 'Pazar yeri tahsilatı açıldı.' : 'Pazar yeri tahsilatı kapatıldı.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Ayar kaydedilemedi.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const approveNow = async () => {
    setApproving(true);
    try {
      const r = await ticketService.approveMarketplaceNow(event.id);
      enqueueSnackbar(r && r.failed > 0
        ? `${r.approved} kalem onaylandı, ${r.failed} kalem onaylanamadı.`
        : `${r?.approved ?? 0} kalem onaylandı.`, { variant: r && r.failed > 0 ? 'warning' : 'success' });
      load();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Onay istenemedi.'), { variant: 'error' });
    } finally {
      setApproving(false);
      setConfirmApprove(false);
    }
  };

  if (loading && !settings) return <SectionListSkeleton rows={3} />;
  if (loadError) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Yeniden dene</Button>}>
        {loadError}
      </Alert>
    );
  }

  return (
    <Stack spacing={3}>
      {!event.isPaid && <Alert severity="info">Bu etkinlik ücretsiz. Pazar yeri yalnız kartla ödenen biletlerde kullanılır.</Alert>}

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ mb: 0.5 }}>Pazar Yeri ile Tahsil</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Açıkken kartla ödenen bilet parasından NartGo komisyonu kesilir, kalan tutar düzenleyenin iyzico hesabına geçer.
          Kart farkı ve iyzico ücreti NartGo payından karşılanır. Havale ile ödenen biletler değişmez.
        </Typography>

        <FormControlLabel
          control={<Switch checked={enabled} onChange={e => setEnabled(e.target.checked)} />}
          label={enabled ? 'Açık' : 'Kapalı'}
          sx={{ mb: 2 }}
        />

        {enabled && (
          <Stack spacing={2} sx={{ maxWidth: 520 }}>
            <TextField
              select
              label="Alt Üye İşyeri"
              value={subMerchantId}
              onChange={e => setSubMerchantId(e.target.value)}
              helperText={selected && !isReady(selected)
                ? 'Bu kayıt iyzico\'ya gönderilmemiş ya da aktif değil. Önce Alt Üye İşyerleri ekranından iyzico\'ya gönderin.'
                : 'Yalnız aktif ve iyzico\'ya kayıtlı olanlar seçilebilir.'}
              error={!!selected && !isReady(selected)}
            >
              {merchants.length === 0 && <MenuItem disabled value="">Kayıt yok</MenuItem>}
              {merchants.map(m => (
                <MenuItem key={m.id} value={m.id} disabled={!isReady(m)}>
                  {m.name}{isReady(m) ? '' : ' (iyzico kaydı yok)'}
                </MenuItem>
              ))}
            </TextField>
            <Box>
              <Button size="small" component={RouterLink} to={`/sub-merchants/new?${new URLSearchParams({ organizerId: event.organizerId ?? '', returnTo: `/event-console/${event.id}?section=marketplace` })}`}>Yeni Alt Üye İşyeri</Button>
            </Box>
            <TextField
              label="Komisyon (%)"
              value={rate}
              onChange={e => setRate(e.target.value)}
              error={rate !== '' && !rateValid}
              helperText={rate !== '' && !rateValid
                ? '0 ile 50 arasında bir oran yazın.'
                : example != null ? `Örnek: 1.000 TL'lik biletten düzenleyene ${money(example)} geçer.` : ' '}
              inputProps={{ inputMode: 'decimal' }}
            />
          </Stack>
        )}

        <Box sx={{ mt: 2 }}>
          <Button variant="contained" onClick={save} disabled={!canSave || saving}>
            {saving ? 'Kaydediliyor' : 'Kaydet'}
          </Button>
        </Box>
        {settings?.updatedBy && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Son değişiklik: {settings.updatedBy}
            {settings.updatedAt ? `, ${format(new Date(settings.updatedAt), 'd MMMM yyyy HH:mm', { locale: tr })}` : ''}
          </Typography>
        )}
      </Paper>

      {summary && summary.orderCount > 0 && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6">Pazar Yeri Satışları</Typography>
            <Box sx={{ flex: 1 }} />
            <Button size="small" onClick={load}>Yenile</Button>
          </Stack>
          <Grid container spacing={2}>
            {[
              ['Sipariş', String(summary.orderCount)],
              ['Tahsil Edilen', money(summary.grossAmount)],
              ['Düzenleyen Payı', money(summary.subMerchantAmount)],
              ['NartGo Payı', money(summary.platformAmount)],
              ['İade Edilen', money(summary.refundedAmount)],
              ['Aktarıldı', `${summary.approvedItems} kalem, ${money(summary.approvedSubMerchantAmount)}`],
              ['Aktarım Bekliyor', `${summary.pendingItems} kalem, ${money(summary.pendingSubMerchantAmount)}`],
            ].map(([label, value]) => (
              <Grid item xs={6} md={3} key={label}>
                <Typography variant="caption" color="text.secondary">{label}</Typography>
                <Typography variant="subtitle1">{value}</Typography>
              </Grid>
            ))}
          </Grid>
          {summary.failingItems > 0 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {summary.failingItems} kalemin iyzico onayı başarısız oldu. Tekrar denenecek; ayrıntı Telegram'da.
            </Alert>
          )}
          {summary.pendingItems > 0 && (
            <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {summary.nextApprovalAt
                  ? `Otomatik aktarım: ${format(new Date(summary.nextApprovalAt), 'd MMMM yyyy HH:mm', { locale: tr })}`
                  : 'Otomatik aktarım etkinlikten 24 saat sonra.'}
              </Typography>
              <Button variant="outlined" size="small" onClick={() => setConfirmApprove(true)} disabled={approving}>
                Şimdi Onayla
              </Button>
            </Stack>
          )}
        </Paper>
      )}

      <Dialog open={confirmApprove} onClose={() => setConfirmApprove(false)}>
        <DialogTitle>Bekleyen tutar şimdi aktarılsın mı?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {summary?.pendingItems} kalem için iyzico onayı istenir ve {money(summary?.pendingSubMerchantAmount)} düzenleyenin
            hesabına aktarılır. Aktarımdan sonra yapılacak iadelerin nasıl karşılanacağı iyzico'ya göre değişir; etkinlik
            gerçekleşmeden onaylamayın.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmApprove(false)}>Vazgeç</Button>
          <Button variant="contained" onClick={approveNow} disabled={approving}>Onayla</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
