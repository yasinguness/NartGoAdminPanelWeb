import { useState } from 'react';
import {
  Alert, Box, Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { FileDownloadOutlined as DownloadIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { eventKeys } from '../../../hooks/useEventData';
import {
  SalesChannel, SalesReport, SalesReportStatement, salesReportService,
} from '../../../services/ticket/salesReportService';
import { apiErrorMessage } from '../../../utils/apiError';
import { eventFileName } from '../../../utils/eventFileName';
import { SectionProps } from '../sections';
import { SectionError, SectionListSkeleton } from './_shared';

const CHANNEL_LABEL: Record<SalesChannel, string> = {
  IYZICO: 'Kart (NartGo)',
  MARKETPLACE: 'Kart (iyzico Pazar Yeri)',
  ORGANIZER_POS: 'Kart (Düzenleyen POS\'u)',
  BANK_TRANSFER: 'Havale/EFT',
};

/** Rapor tutarları her zaman iki kuruş hanesiyle; PDF ile aynı görünür. */
const money = (amount: number, currency: string) =>
  `${amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency === 'TRY' ? 'TL' : currency}`;
const minus = (amount: number, currency: string) => (amount > 0 ? `-${money(amount, currency)}` : money(0, currency));

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.75 }}>
      <Typography variant="body2" fontWeight={strong ? 600 : 400}>{label}</Typography>
      <Typography variant="body2" fontWeight={strong ? 600 : 400} sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    </Stack>
  );
}

function SimpleTable({ head, rows, totalRow }: { head: string[]; rows: string[][]; totalRow?: boolean }) {
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>{head.map((h, i) => <TableCell key={h} align={i ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((cells, r) => (
            <TableRow key={r}>
              {cells.map((cell, i) => (
                <TableCell key={head[i]} align={i ? 'right' : 'left'}
                  sx={{ fontWeight: totalRow && r === rows.length - 1 ? 600 : 400, whiteSpace: i ? 'nowrap' : 'normal' }}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function Statement({ report, s }: { report: SalesReport; s: SalesReportStatement }) {
  const card = s.channels.find(c => c.channel === 'IYZICO');
  const direct = s.channels.filter(c => c.channel !== 'IYZICO');
  const m = (amount: number) => money(amount, s.currency);
  const free = s.ticketTotal.free > 0;
  return (
    <Stack spacing={3} useFlexGap>
      {card && (
        <Box sx={{ maxWidth: 520 }}>
          <Typography variant="subtitle2" component="h3">NartGo'nun Ödeyeceği Tutar</Typography>
          <Line label="Kartla satış" value={m(card.gross)} />
          <Line label="İadeler" value={minus(card.refund, s.currency)} />
          <Line label="İade sonrası satış" value={m(card.sales)} strong />
          <Line label={`iyzico komisyonu (%${report.commissionPercent.toLocaleString('tr-TR')})`} value={minus(card.commission, s.currency)} />
          <Line label="Komisyon sonrası kalan (KDV dahil)" value={m(card.afterCommission)} strong />
          <Line label={`İçindeki KDV (%${report.vatPercent.toLocaleString('tr-TR')})`} value={minus(card.vat, s.currency)} />
          <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ pt: 1.5, mt: 0.75, borderTop: 1, borderColor: 'divider' }}>
            <Typography fontWeight={700}>Ödenecek net tutar</Typography>
            <Typography fontWeight={700} color="primary.main" sx={{ whiteSpace: 'nowrap' }}>{m(s.payable)}</Typography>
          </Stack>
        </Box>
      )}

      {direct.length > 0 && (
        <Box>
          <Typography variant="subtitle2" component="h3">Doğrudan Düzenleyene Geçen Satışlar</Typography>
          <SimpleTable head={['Ödeme Yöntemi', 'Satış', 'İade', 'Komisyon', 'Düzenleyene Geçen']}
            rows={direct.map(c => [c.channel ? CHANNEL_LABEL[c.channel] : '', m(c.gross), minus(c.refund, s.currency), minus(c.commission, s.currency), m(c.net)])} />
        </Box>
      )}

      <Box>
        <Typography variant="subtitle2" component="h3">Bilet Türlerine Göre Satış</Typography>
        <SimpleTable totalRow
          head={['Bilet Türü', 'Satılan', 'İade Edilen', ...(free ? ['Ücretsiz'] : []), 'Satış', 'İade', 'Kalan']}
          rows={[...s.ticketTypes, s.ticketTotal].map(t => [
            t.name, String(t.sold), String(t.refunded), ...(free ? [String(t.free)] : []),
            m(t.gross), minus(t.refund, s.currency), m(t.sales),
          ])} />
      </Box>

      {s.cardFee > 0 && (
        <Typography variant="body2" color="text.secondary">
          Alıcılar kartla ödemede ayrıca {m(s.cardFee)} ödeme kuruluşu bedeli ödedi. Bu bedel satışa dahil değildir, NartGo'da kalır.
        </Typography>
      )}
      {s.incompleteRefunds > 0 && (
        <Alert severity="warning">
          {s.incompleteRefunds} siparişin iadesi tamamlanmadı ve satışta sayıldı. Raporu göndermeden önce Siparişler bölümünden kontrol edin.
        </Alert>
      )}
    </Stack>
  );
}

/** Düzenleyene gönderilen satış ve ödeme raporu: satış, kesintiler, ödenecek net tutar ve PDF. */
export default function SalesReportCard({ event }: SectionProps) {
  const { enqueueSnackbar } = useSnackbar();
  const [downloading, setDownloading] = useState(false);
  const query = useQuery({
    queryKey: [...eventKeys.orders(event.id), 'sales-report'],
    queryFn: () => salesReportService.get(event.id),
    staleTime: 30_000,
  });

  const download = async () => {
    setDownloading(true);
    try {
      const url = URL.createObjectURL(await salesReportService.pdf(event.id));
      const link = document.createElement('a');
      link.href = url;
      link.download = eventFileName(event.name, 'Satış ve Ödeme Raporu', 'pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Rapor indirilemedi'), { variant: 'error' });
    } finally {
      setDownloading(false);
    }
  };

  if (query.isLoading) return <SectionListSkeleton rows={3} />;
  if (query.isError || !query.data) {
    return <SectionError title="Satış ve ödeme raporu yüklenemedi" error={query.error} onRetry={() => { void query.refetch(); }} />;
  }
  const report = query.data;
  if (report.statements.length === 0) return null;

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-start' }} spacing={1.5} sx={{ mb: 2 }}>
        <Box>
          <Typography variant="subtitle1" component="h2" fontWeight={600}>Satış ve Ödeme Raporu</Typography>
          <Typography variant="body2" color="text.secondary">
            {report.eventEnded
              ? 'Düzenleyene gönderebilirsiniz. Alıcı bilgisi içermez, fatura yerine geçmez.'
              : 'Etkinlik henüz bitmedi, tutarlar değişebilir. Alıcı bilgisi içermez, fatura yerine geçmez.'}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<DownloadIcon />} disabled={downloading} onClick={() => { void download(); }} sx={{ flexShrink: 0 }}>
          {downloading ? 'Hazırlanıyor' : 'PDF İndir'}
        </Button>
      </Stack>
      <Stack spacing={4} useFlexGap>
        {report.statements.map(s => <Statement key={s.currency} report={report} s={s} />)}
      </Stack>
    </Paper>
  );
}
