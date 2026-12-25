import { useState } from 'react';
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import { DataTable } from '../../../components/Data';
import LoadError from '../../../components/Feedback/LoadError';
import { useAssociationTransactions } from '../../../hooks/subscriptionPayments/useSubscriptionPayments';
import { AdminSubscriptionPaymentDto, SubscriptionType } from '../../../types/subscriptionPayment/adminSubscriptionPaymentDto';
import { SubscriptionStatus } from '../../../types/enums/subscriptionStatus';

type Tone = 'success' | 'error' | 'warning' | 'default';

const STATUS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Aktif', tone: 'success' },
  TRIAL: { label: 'Deneme', tone: 'success' },
  PENDING: { label: 'Bekliyor', tone: 'warning' },
  SUSPENDED: { label: 'Askıda', tone: 'warning' },
  PAUSED: { label: 'Durduruldu', tone: 'warning' },
  EXPIRED: { label: 'Süresi Doldu', tone: 'default' },
  CANCELLED: { label: 'İptal Edildi', tone: 'default' },
  INACTIVE: { label: 'Pasif', tone: 'default' },
};

const EVENT: Record<string, string> = {
  INITIAL_PURCHASE: 'Yeni Abonelik',
  RENEWAL: 'Yenileme',
  UPGRADE: 'Üst Pakete Geçiş',
  DOWNGRADE: 'Alt Pakete Geçiş',
  CANCELLATION: 'İptal',
  EXPIRATION: 'Süre Bitti',
  REFUND: 'İade',
};

const PLATFORM: Record<string, string> = { APP_STORE: 'App Store', PLAY_STORE: 'Google Play', GOOGLE_PLAY: 'Google Play' };

const statusOf = (s?: string) => STATUS[(s ?? '').toUpperCase()] ?? { label: s || 'Bilinmiyor', tone: 'default' as Tone };
const eventOf = (s?: string) => EVENT[(s ?? '').toUpperCase()] ?? s ?? 'Bilinmiyor';
const money = (tx: AdminSubscriptionPaymentDto) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: tx.currency || 'TRY' }).format(tx.amount || 0);
const day = (d?: Date | string | null) => (d ? new Date(d).toLocaleDateString('tr-TR') : '');

/** Derneğin abonelik ödemeleri: üyelerin ödedikleri ve derneğin kendi aboneliği. */
export default function AssociationTransactions({ associationId }: { associationId: string }) {
  const [type, setType] = useState(SubscriptionType.MEMBER_SUBSCRIPTION);
  const [page, setPage] = useState(1);
  const [member, setMember] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<AdminSubscriptionPaymentDto | null>(null);

  const query = useAssociationTransactions(
    associationId,
    { subscriptionType: type, memberName: member.trim() || undefined, status: (status || undefined) as SubscriptionStatus | undefined },
    page - 1,
    20,
  );
  const rows: AdminSubscriptionPaymentDto[] = query.data?.data?.content ?? [];
  const total = query.data?.data?.totalElements ?? 0;
  const filtered = !!member.trim() || !!status;

  return (
    <Box>
      <Tabs value={type} onChange={(_, v) => { setType(v); setPage(1); }} sx={{ mb: 2 }}>
        <Tab value={SubscriptionType.MEMBER_SUBSCRIPTION} label="Üye Ödemeleri" />
        <Tab value={SubscriptionType.BUSINESS_SUBSCRIPTION} label="Derneğin Aboneliği" />
      </Tabs>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" label="Üye adı" value={member} onChange={(e) => { setMember(e.target.value); setPage(1); }} sx={{ minWidth: 240 }} />
        <TextField size="small" select label="Durum" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 180 }}>
          <MenuItem value="">Tümü</MenuItem>
          {Object.values(SubscriptionStatus).map((k) => <MenuItem key={k} value={k}>{statusOf(k).label}</MenuItem>)}
        </TextField>
      </Stack>

      {query.isError ? (
        <LoadError message="Ödemeler alınamadı." onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          columns={[
            { id: 'date', label: 'Tarih', render: (tx) => day(tx.paymentDate) },
            {
              id: 'member', label: 'Üye', render: (tx) => (
                <>
                  <Typography variant="body2" fontWeight={600}>{tx.memberName || tx.businessName || 'Ad yok'}</Typography>
                  <Typography variant="caption" color="text.secondary">{tx.memberEmail}</Typography>
                </>
              ),
            },
            { id: 'event', label: 'İşlem', render: (tx) => eventOf(tx.eventType) },
            { id: 'status', label: 'Durum', render: (tx) => { const s = statusOf(tx.status); return <Chip size="small" label={s.label} color={s.tone} />; } },
            { id: 'amount', label: 'Tutar', align: 'right', render: money },
          ]}
          data={rows}
          loading={query.isLoading}
          getRowKey={(tx) => tx.id}
          onRowClick={setOpen}
          pagination={{ page, pageSize: 20, total, onPageChange: setPage }}
          emptyState={filtered
            ? { title: 'Aramanıza uyan ödeme yok', description: 'Üye adını ya da durumu değiştirin.' }
            : { title: 'Henüz ödeme yok', description: 'Abonelik ödemesi alındığında burada görünür.' }}
        />
      )}

      <Dialog open={!!open} onClose={() => setOpen(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Ödeme Ayrıntısı</DialogTitle>
        {open && (
          <DialogContent>
            <Row label="Üye" value={open.memberName} />
            <Row label="E-posta" value={open.memberEmail} />
            <Row label="Üye No" value={open.membershipNumber} />
            <Row label="Dernek" value={open.businessName} />
            <Row label="Tutar" value={money(open)} />
            <Row label="Ödeme Tarihi" value={open.paymentDate ? new Date(open.paymentDate).toLocaleString('tr-TR') : ''} />
            <Row label="İşlem" value={eventOf(open.eventType)} />
            <Row label="Durum" value={statusOf(open.status).label} />
            <Row label="Bitiş Tarihi" value={day(open.expirationDate)} />
            <Row label="Mağaza" value={PLATFORM[(open.platform ?? '').toUpperCase()] ?? open.platform} />
            <Row label="Ortam" value={(open.environment ?? '').toUpperCase() === 'SANDBOX' ? 'Test ödemesi' : 'Gerçek ödeme'} />
            <Row label="Ürün" value={open.productId} />
            <Row label="İşlem No" value={open.revenuecatTransactionId} />
          </DialogContent>
        )}
        <DialogActions><Button onClick={() => setOpen(null)}>Kapat</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <Stack direction="row" spacing={2} sx={{ py: 0.75 }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 120, flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>
    </Stack>
  );
}
