import { Box, Paper, Stack, Typography } from '@mui/material';
import { HistoryOutlined as HistoryIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { EmptyState } from '../../../components/Data';
import { eventKeys } from '../../../hooks/useEventData';
import { adminOperationsService } from '../../../services/admin/adminOperationsService';
import { formatDateTime } from '../../../utils/dateUtils';
import { SectionProps } from '../sections';
import { SectionError, SectionListSkeleton } from './_shared';

interface AuditRow {
  id: string;
  actorEmail?: string;
  actionType: string;
  previousState?: string;
  nextState?: string;
  reason?: string;
  occurredAt: string;
}

const ACTION_LABEL: Record<string, string> = {
  EVENT_PAUSE: 'Yayından kaldırıldı',
  EVENT_RESUME: 'Yayına alındı',
  EVENT_CANCEL: 'İptal edildi',
  EVENT_COMPLETE: 'Tamamlandı olarak işaretlendi',
  EVENT_UPDATE: 'Bilgiler düzenlendi',
  EVENT_CLOSE_SALES: 'Satış kapatıldı',
  CAPACITY_UPDATE: 'Kapasite değişti',
  CATEGORY_CAPACITY_UPDATE: 'Bilet tipinin kapasitesi değişti',
  SEAT_OVERRIDE: 'Koltuk durumu değişti',
  SEAT_TOPOLOGY_ADD: 'Koltuk eklendi',
  SEAT_TOPOLOGY_MOVE: 'Koltuk taşındı',
  SEAT_TOPOLOGY_REMOVE: 'Koltuk kaldırıldı',
  SEATING_CONFIG_BACKFILL: 'Koltuk planı yenilendi',
  TICKET_OVERRIDE_CANCEL: 'Bilet iptal edildi',
  TICKET_OVERRIDE_REFUND: 'Bilet iade edildi',
  ORDER_REFUND_REQUESTED: 'İade başlatıldı',
  ORDER_BULK_CANCEL_REFUND: 'Siparişler toplu iade edildi',
  CUSTOMER_SUPPORT_RESEND_TICKET: 'Bilet yeniden gönderildi',
  CUSTOMER_SUPPORT_RESET_CHECKIN: 'Giriş kaydı sıfırlandı',
  BOX_OFFICE_PRINT_TICKETS: 'Gişede bilet basıldı',
};

const actionLabel = (type: string) =>
  ACTION_LABEL[type] ?? (type.startsWith('CHECKIN_') ? 'Bilet okutuldu' : type);

/** Kapasite kaydı "kapasite/katılımcı" biçiminde tutulur. */
function detail(row: AuditRow): string {
  if (row.actionType === 'CAPACITY_UPDATE') {
    return `${row.previousState?.split('/')[0]} yerine ${row.nextState?.split('/')[0]}${row.reason ? `, ${row.reason}` : ''}`;
  }
  // Sunucunun kendi yazdığı İngilizce nedenler tekrar bilgisi taşımaz.
  return row.reason && !/^Event /.test(row.reason) ? row.reason : '';
}

export default function HistorySection({ event }: SectionProps) {
  const query = useQuery<AuditRow[]>({
    queryKey: eventKeys.audit(event.id),
    queryFn: async () => {
      const { data } = await adminOperationsService.getAdminAudit({ eventId: event.id }) as { data?: unknown };
      return Array.isArray(data) ? (data as AuditRow[]) : [];
    },
  });

  if (query.isLoading) return <SectionListSkeleton rows={5} />;
  if (query.isError) return <SectionError title="İşlem geçmişi yüklenemedi" error={query.error} onRetry={() => { void query.refetch(); }} />;

  const rows = query.data ?? [];
  return (
    <Paper variant="outlined">
      {rows.length === 0
        ? <EmptyState icon={<HistoryIcon />} title="Kayıtlı işlem yok" description="Yayın, kapasite ve bilgi değişiklikleri burada listelenir." />
        : rows.map((row, i) => (
          <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} sx={{ p: 2, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary" sx={{ width: { sm: 160 }, flexShrink: 0 }}>{formatDateTime(row.occurredAt)}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{actionLabel(row.actionType)}</Typography>
              {detail(row) && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{detail(row)}</Typography>}
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{row.actorEmail}</Typography>
          </Stack>
        ))}
    </Paper>
  );
}
