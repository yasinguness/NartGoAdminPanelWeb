/**
 * Havale/EFT ile bilet satışı (docs/plan/nartgo-etkinlik-havale-satisi.md).
 *
 * Etkinliğin ödeme yöntemi (kart ya da havale), IBAN ve alıcı adı; ödeme bekleyen siparişler ve
 * "Ödeme Alındı" / "Reddet". Onay mobil uygulamadaki ile aynı uçtan geçer: bilet, QR ve e-posta gider.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { EventResponseDTO } from '../../../types/events/eventModel';
import { ticketService } from '../../../services/ticket/ticketService';
import type { CardFeeType, EventPaymentMethodView, EventPaymentSettings, TransferOrder } from '../../../types/tickets/bankTransfer';
import { formatIban } from '../../../types/tickets/bankTransfer';
import { SectionEmpty, SectionListSkeleton } from './_shared';

const TR_IBAN = /^TR\d{24}$/;

const money = (amount?: number, currency?: string) =>
  amount == null ? '' : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: currency || 'TRY' }).format(amount);

const errorText = (err: any, fallback: string) => err?.response?.data?.message || fallback;

/** Ekrandaki seçim; sunucuda "Kart ve Havale" = BANK_TRANSFER + cardAlsoEnabled. */
type MethodChoice = 'IYZICO' | 'BANK_TRANSFER' | 'CARD_AND_TRANSFER';

export default function BankTransferSection({ event }: { event: EventResponseDTO }) {
  const { enqueueSnackbar } = useSnackbar();
  const [settings, setSettings] = useState<EventPaymentSettings | null>(null);
  const [orders, setOrders] = useState<TransferOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [method, setMethod] = useState<MethodChoice>('IYZICO');
  const [feeType, setFeeType] = useState<CardFeeType>('NONE');
  const [feeValue, setFeeValue] = useState('');
  const [prices, setPrices] = useState<EventPaymentMethodView | null>(null);
  const [iban, setIban] = useState('');
  const [holder, setHolder] = useState('');
  const [bank, setBank] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<TransferOrder | null>(null);
  const [rejecting, setRejecting] = useState<TransferOrder | null>(null);
  const [reason, setReason] = useState('');

  // Arama: kod, ad soyad, e-posta ya da banka açıklamasının tamamı (sunucuda süzülür).
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TransferOrder[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults(null); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await ticketService.getPendingTransferOrders(event.id, q);
        if (!cancelled) setResults(res.data ?? []);
      } catch (err) {
        if (!cancelled) enqueueSnackbar(errorText(err, 'Arama yapılamadı.'), { variant: 'error' });
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query, event.id, orders, enqueueSnackbar]);

  const shown = results ?? orders;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const s = (await ticketService.getBankTransferSettings(event.id)).data ?? null;
      setSettings(s);
      if (s) {
        setMethod(s.paymentMethod === 'BANK_TRANSFER' && s.cardAlsoEnabled ? 'CARD_AND_TRANSFER' : s.paymentMethod);
        setFeeType(s.cardFeeType ?? 'NONE');
        setFeeValue(s.cardFeeValue != null ? String(s.cardFeeValue) : '');
        setIban(formatIban(s.iban));
        setHolder(s.accountHolder ?? '');
        setBank(s.bankName ?? '');
        setNote(s.note ?? '');
      }
      setPrices(await ticketService.getEventPaymentMethod(event.id).catch(() => null));
      if (s?.paymentMethod === 'BANK_TRANSFER') {
        setOrders((await ticketService.getPendingTransferOrders(event.id)).data ?? []);
      } else {
        setOrders([]);
      }
    } catch (err) {
      setLoadError(errorText(err, 'Havale bilgileri yüklenemedi.'));
    } finally {
      setLoading(false);
    }
  }, [event.id]);

  useEffect(() => { load(); }, [load]);

  const compactIban = iban.replace(/[\s-]/g, '').toUpperCase();
  const needsBank = method !== 'IYZICO';
  const feeNumber = Number(feeValue.replace(',', '.'));
  const feeValid = feeType === 'NONE' || (feeValue !== '' && Number.isFinite(feeNumber) && feeNumber > 0
    && (feeType === 'FIXED' || feeNumber <= 20));
  const ibanError = needsBank && iban !== '' && !TR_IBAN.test(compactIban)
    ? 'IBAN TR ile başlamalı ve 26 karakter olmalı.' : null;
  const canSave = method === 'IYZICO'
    || (TR_IBAN.test(compactIban) && holder.trim().length >= 3 && (method !== 'CARD_AND_TRANSFER' || feeValid));

  const save = async () => {
    setSaving(true);
    try {
      const res = await ticketService.updateBankTransferSettings(event.id, {
        paymentMethod: method === 'IYZICO' ? 'IYZICO' : 'BANK_TRANSFER',
        cardAlsoEnabled: method === 'CARD_AND_TRANSFER',
        cardFeeType: method === 'CARD_AND_TRANSFER' ? feeType : 'NONE',
        cardFeeValue: method === 'CARD_AND_TRANSFER' && feeType !== 'NONE' ? feeNumber : null,
        iban: compactIban || null,
        accountHolder: holder.trim() || null,
        bankName: bank.trim() || null,
        note: note.trim() || null,
      });
      setSettings(res.data ?? null);
      enqueueSnackbar('Ödeme ayarı kaydedildi.', { variant: 'success' });
      load();
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Ödeme ayarı kaydedilemedi.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const confirm = async (o: TransferOrder) => {
    setBusy(o.orderId);
    try {
      await ticketService.confirmTransferOrder(event.id, o.orderId);
      setOrders(list => list.filter(x => x.orderId !== o.orderId));
      setResults(list => list && list.filter(x => x.orderId !== o.orderId));
      enqueueSnackbar(`${o.customerName ?? 'Kişi'} için bilet tanımlandı.`, { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Ödeme onaylanamadı.'), { variant: 'error' });
      load();
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  const reject = async (o: TransferOrder) => {
    setBusy(o.orderId);
    try {
      await ticketService.rejectTransferOrder(event.id, o.orderId, reason.trim() || undefined);
      setOrders(list => list.filter(x => x.orderId !== o.orderId));
      setResults(list => list && list.filter(x => x.orderId !== o.orderId));
      enqueueSnackbar('Sipariş iptal edildi.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorText(err, 'Sipariş iptal edilemedi.'), { variant: 'error' });
      load();
    } finally {
      setBusy(null);
      setRejecting(null);
      setReason('');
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

  const isTransfer = settings?.paymentMethod === 'BANK_TRANSFER';

  return (
    <Stack spacing={3}>
      {!event.isPaid && (
        <Alert severity="info">Bu etkinlik ücretsiz. Havale/EFT yalnız ücretli etkinliklerde kullanılır.</Alert>
      )}

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ mb: 0.5 }}>Ödeme Yöntemi</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Havale/EFT'de bilet ve QR, ödeme onaylanınca gönderilir; onaylanmayan sipariş {settings?.holdHours ?? 48} saat
          sonra iptal olur. "Kart ve Havale" seçilirse alıcı ikisinden birini seçer; bilet fiyatı havale fiyatıdır,
          kartla ödemeye aşağıdaki fark eklenir ve alıcıya ödeme kuruluşu bedeli olarak gösterilir.
        </Typography>

        <ToggleButtonGroup
          exclusive
          size="small"
          value={method}
          onChange={(_, v: MethodChoice | null) => v && setMethod(v)}
          sx={{ mb: 2 }}
        >
          <ToggleButton value="IYZICO">Kartla Ödeme</ToggleButton>
          <ToggleButton value="BANK_TRANSFER">Havale/EFT</ToggleButton>
          <ToggleButton value="CARD_AND_TRANSFER">Kart ve Havale</ToggleButton>
        </ToggleButtonGroup>

        {settings?.marketplace && method !== 'BANK_TRANSFER' && (
          <Alert severity="info" sx={{ mb: 2, maxWidth: 520 }}>
            Bu etkinlikte kartla ödenen para pazar yeri ile düzenleyenin iyzico hesabına geçer.
          </Alert>
        )}

        {method === 'CARD_AND_TRANSFER' && (
          <Stack spacing={2} sx={{ maxWidth: 520, mb: 2 }}>
            <Typography variant="subtitle2">Kartla Ödeme Farkı</Typography>
            <ToggleButtonGroup exclusive size="small" value={feeType}
              onChange={(_, v: CardFeeType | null) => v && setFeeType(v)}>
              <ToggleButton value="NONE">Fark Yok</ToggleButton>
              <ToggleButton value="FIXED">Bilet Başına TL</ToggleButton>
              <ToggleButton value="PERCENT">Yüzde</ToggleButton>
            </ToggleButtonGroup>
            {feeType !== 'NONE' && (
              <TextField
                label={feeType === 'FIXED' ? 'Bilet başına fark (TL)' : 'Fark (%)'}
                value={feeValue}
                onChange={e => setFeeValue(e.target.value)}
                error={feeValue !== '' && !feeValid}
                helperText={feeValue !== '' && !feeValid
                  ? (feeType === 'PERCENT' ? 'En çok %20 olabilir.' : 'Sıfırdan büyük bir tutar yazın.')
                  : feeValid && feeValue !== ''
                    ? `Örnek: havale 1.000 TL ise kart ${money(feeType === 'FIXED' ? 1000 + feeNumber : 1000 * (1 + feeNumber / 100))}.`
                    : ' '}
                inputProps={{ inputMode: 'decimal' }}
              />
            )}
          </Stack>
        )}

        {needsBank && (
          <Stack spacing={2} sx={{ maxWidth: 520 }}>
            <TextField
              label="IBAN"
              placeholder="TR00 0000 0000 0000 0000 0000 00"
              value={iban}
              onChange={e => setIban(e.target.value.toUpperCase())}
              error={!!ibanError}
              helperText={ibanError ?? ' '}
              inputProps={{ spellCheck: false }}
            />
            <TextField
              label="Alıcı Adı"
              placeholder="Hesap sahibinin adı"
              value={holder}
              onChange={e => setHolder(e.target.value)}
              inputProps={{ maxLength: 140 }}
            />
            <TextField
              label="Banka"
              placeholder="İsteğe bağlı"
              value={bank}
              onChange={e => setBank(e.target.value)}
              inputProps={{ maxLength: 100 }}
            />
            <TextField
              label="Alıcıya Not"
              placeholder="İsteğe bağlı"
              value={note}
              onChange={e => setNote(e.target.value)}
              multiline
              minRows={2}
              inputProps={{ maxLength: 300 }}
            />
          </Stack>
        )}

        <Box sx={{ mt: 2 }}>
          <Button variant="contained" onClick={save} disabled={!canSave || saving}>
            {saving ? 'Kaydediliyor' : 'Kaydet'}
          </Button>
        </Box>

        {prices && prices.cardEnabled && prices.transferEnabled && prices.prices.length > 0 && (
          <Box sx={{ mt: 3, maxWidth: 640 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Alıcının Gördüğü Fiyatlar</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Bilet</TableCell>
                  <TableCell align="right">Havale</TableCell>
                  <TableCell align="right">Kart</TableCell>
                  <TableCell align="right">Fark</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {prices.prices.map(p => (
                  <TableRow key={p.ticketTypeId}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell align="right">{money(p.transferPrice, p.currency)}</TableCell>
                    <TableCell align="right">{money(p.cardPrice, p.currency)}</TableCell>
                    <TableCell align="right">{money(p.cardFee, p.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      {isTransfer && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
            <Typography variant="h6">Ödeme Bekleyen Siparişler</Typography>
            {orders.length > 0 && <Chip size="small" color="warning" label={orders.length} />}
            <Box sx={{ flex: 1 }} />
            <Button size="small" onClick={load}>Yenile</Button>
          </Stack>

          {orders.length > 0 && (
            <TextField
              fullWidth
              size="small"
              sx={{ mb: 2 }}
              label="Ara"
              placeholder="Kod, ad soyad ya da e-posta"
              value={query}
              onChange={e => setQuery(e.target.value)}
              helperText={searching
                ? 'Aranıyor'
                : 'Banka hareketindeki açıklamayı olduğu gibi yapıştırabilirsiniz; kod ve ad soyad bulunur.'}
              inputProps={{ spellCheck: false }}
            />
          )}

          {orders.length === 0 ? (
            <SectionEmpty title="Onay bekleyen havale yok." />
          ) : shown.length === 0 ? (
            <SectionEmpty title="Aramayla eşleşen havale yok." />
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Kişi</TableCell>
                  <TableCell>Biletler</TableCell>
                  <TableCell align="right">Tutar</TableCell>
                  <TableCell>Açıklama Kodu</TableCell>
                  <TableCell>Son Tarih</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map(o => (
                  <TableRow key={o.orderId} hover>
                    <TableCell>
                      {o.customerName || '-'}
                      {o.customerEmail && (
                        <Typography variant="caption" color="text.secondary" display="block">{o.customerEmail}</Typography>
                      )}
                    </TableCell>
                    <TableCell>{o.ticketSummary || o.quantity}</TableCell>
                    <TableCell align="right">{money(o.amount, o.currency)}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{o.transferCode}</TableCell>
                    <TableCell>
                      {o.expiresAt ? format(new Date(o.expiresAt), 'd MMM HH:mm', { locale: tr }) : '-'}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Button size="small" variant="contained" disabled={busy === o.orderId}
                        onClick={() => setConfirming(o)}>
                        Ödeme Alındı
                      </Button>
                      <Button size="small" color="error" sx={{ ml: 1 }} disabled={busy === o.orderId}
                        onClick={() => setRejecting(o)}>
                        Reddet
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paper>
      )}

      <Dialog open={!!confirming} onClose={() => setConfirming(null)}>
        <DialogTitle>Ödeme alındı mı?</DialogTitle>
        <DialogContent>
          <Typography>
            {confirming?.customerName}, {money(confirming?.amount, confirming?.currency)}, kod {confirming?.transferCode}.
            Onaylarsanız bilet, QR ve e-posta hemen gönderilir.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(null)}>Vazgeç</Button>
          <Button variant="contained" disabled={!!busy} onClick={() => confirming && confirm(confirming)}>
            Ödeme Alındı
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!rejecting} onClose={() => setRejecting(null)} fullWidth maxWidth="xs">
        <DialogTitle>Sipariş iptal edilsin mi?</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>Sipariş iptal olur, kişiye bildirim gider.</Typography>
          <TextField
            fullWidth
            label="Sebep"
            placeholder="İsteğe bağlı"
            value={reason}
            onChange={e => setReason(e.target.value)}
            inputProps={{ maxLength: 300 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejecting(null)}>Vazgeç</Button>
          <Button color="error" variant="contained" disabled={!!busy} onClick={() => rejecting && reject(rejecting)}>
            Reddet
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
