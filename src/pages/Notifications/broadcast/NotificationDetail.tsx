import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Chip, LinearProgress, Skeleton, Stack, Table, TableBody, TableCell, TableRow, Typography } from '@mui/material';
import { NumberStrip } from '../../../components/Data';
import LoadError from '../../../components/Feedback/LoadError';
import { PageContainer, PageHeader, PageSection } from '../../../components/Page';
import { useBroadcast } from '../../../hooks/useBroadcasts';
import type { Broadcast } from '../../../services/notification/broadcastService';
import { apiErrorMessage } from '../../../utils/apiError';
import { formatDateTime } from '../../../utils/dateUtils';
import { STATUS, audienceText, n, notReached } from './labels';
import PhonePreview from './PhonePreview';
import { useBroadcastActions } from './useBroadcastActions';

/** Bir bildirimin planı, canlı ilerlemesi ve sonucu. */
export default function NotificationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const query = useBroadcast(id);
  const actions = useBroadcastActions();
  const b = query.data;

  if (!b) {
    return (
      <PageContainer>
        <PageHeader title="Bildirim" showBackButton backPath="/notifications" />
        {query.isError
          ? <LoadError message={apiErrorMessage(query.error, 'Bildirim şu an alınamadı.')} onRetry={() => void query.refetch()} />
          : <Stack spacing={2} aria-busy="true"><Skeleton variant="rounded" height={84} /><Skeleton variant="rounded" height={280} /></Stack>}
      </PageContainer>
    );
  }

  const editable = b.status === 'DRAFT' || b.status === 'SCHEDULED';
  const started = !!b.startedAt;
  return (
    <PageContainer>
      <PageHeader title={b.title} titleStatus={<Chip size="small" label={STATUS[b.status].label} color={STATUS[b.status].color} />}
        showBackButton backPath="/notifications"
        actions={<>
          {editable && <Button data-edit variant="outlined" component={RouterLink} to={`/notifications/${b.id}/edit`}>Düzenle</Button>}
          {b.status === 'DRAFT' && <Button data-edit color="error" disabled={actions.busy} onClick={() => void actions.remove(b).then((ok) => ok && navigate('/notifications'))}>Sil</Button>}
          {b.status === 'SCHEDULED' && <Button data-edit color="error" disabled={actions.busy} onClick={() => void actions.cancel(b)}>Planı İptal Et</Button>}
          {b.status === 'SENDING' && <Button data-edit color="error" disabled={actions.busy} onClick={() => void actions.cancel(b)}>Gönderimi Durdur</Button>}
          {!editable && b.status !== 'SENDING' && <Button data-edit variant="outlined" component={RouterLink} to={`/notifications/new?from=${b.id}`}>Kopyasını Oluştur</Button>}
        </>} />
      <Stack spacing={2.5}>
        {query.isError && <LoadError message="Son durum alınamadı; gösterilen bilgi eski olabilir." onRetry={() => void query.refetch()} />}
        {b.status === 'SCHEDULED' && <Alert severity="info">{formatDateTime(b.scheduledAt)} saatinde gönderilecek. Alıcılar o anda hesaplanır. O zamana kadar değiştirebilir ya da iptal edebilirsiniz.</Alert>}
        {b.status === 'SENDING' && <Progress b={b} />}
        {b.needsAttention && (
          <Alert severity={b.status === 'FAILED' ? 'error' : 'warning'}
            action={<Button data-edit color="inherit" size="small" disabled={actions.busy} onClick={() => actions.acknowledge(b)}>Gördüm</Button>}>
            {b.failureReason || `${n(b.results.rejected + b.results.temporary + b.results.unknown)} telefonda sorun çıktı. Sebepleri aşağıda.`}
          </Alert>
        )}
        {!b.needsAttention && b.failureReason && <Alert severity="info">{b.failureReason}</Alert>}
        {b.status === 'CANCELLED' && <Alert severity="info">{started ? `Gönderim durduruldu. ${n(b.results.stopped)} telefona hiç gönderilmedi.` : 'Plan iptal edildi, kimseye gönderilmedi.'}</Alert>}

        {b.prepared && b.results.total > 0 && (
          <NumberStrip items={[
            { label: 'Gönderilen Telefon', value: n(b.results.accepted), hint: `${n(b.results.total)} telefondan` },
            { label: 'Gönderilen Üye', value: n(b.results.acceptedPeople), hint: b.counts.guestDevices > 0 ? 'giriş yapılmamış telefonlar hariç' : undefined },
            { label: 'Ulaşmayan Telefon', value: n(notReached(b) + b.results.stopped) },
            { label: 'Bildirimi Açan', value: n(b.results.opened), hint: b.results.accepted ? `yüzde ${(100 * b.results.opened / b.results.accepted).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : undefined },
          ]} />
        )}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 380px' }, gap: 2.5, alignItems: 'start' }}>
          <Stack spacing={2.5}>
            {b.prepared && <Reasons b={b} />}
            <PageSection title="Bilgiler">
              <Rows rows={[
                ['Kime', audienceText(b)],
                ['Acil Duyuru', b.urgent ? 'Evet, bildirimi kapatanlara da' : 'Hayır'],
                ['Açılacak Ekran', b.linkLabel || b.link],
                b.scheduledAt ? ['Planlanan Saat', formatDateTime(b.scheduledAt)] : null,
                b.startedAt ? ['Gönderim Başlangıcı', formatDateTime(b.startedAt)] : null,
                b.finishedAt ? [b.status === 'CANCELLED' ? 'İptal Saati' : 'Bitiş', formatDateTime(b.finishedAt)] : null,
                b.createdBy ? ['Hazırlayan', b.createdBy] : null,
              ]} />
            </PageSection>
          </Stack>
          <PageSection title="Telefonda Görünüşü"><PhonePreview title={b.title} body={b.body} /></PageSection>
        </Box>
      </Stack>
    </PageContainer>
  );
}

function Progress({ b }: { b: Broadcast }) {
  const { total, waiting } = b.results;
  const done = total - waiting;
  return (
    <PageSection>
      <Stack spacing={1} role="status">
        <Stack direction="row" justifyContent="space-between" spacing={2}>
          <Typography sx={{ fontWeight: 600 }}>{b.prepared ? 'Gönderiliyor' : 'Alıcılar Hazırlanıyor'}</Typography>
          {b.prepared && <Typography sx={{ fontVariantNumeric: 'tabular-nums' }}>{n(done)} / {n(total)} telefon</Typography>}
        </Stack>
        <LinearProgress variant={b.prepared && total ? 'determinate' : 'indeterminate'} value={total ? (100 * done) / total : undefined}
          aria-label="Gönderim ilerlemesi" sx={{ height: 8, borderRadius: 1 }} />
        <Typography variant="body2" color="text.secondary">Bu sayfayı kapatabilirsiniz, gönderim sunucuda sürer.</Typography>
      </Stack>
    </PageSection>
  );
}

/** Ulaşmayanlar ve hiç gönderilmeyenler, sebebiyle. */
function Reasons({ b }: { b: Broadcast }) {
  const r = b.results;
  const c = b.counts;
  const rows: ([string, string, string] | null)[] = [
    r.dead > 0 ? ['Uygulama silinmiş ya da adres değişmiş', `${n(r.dead)} telefon`, 'Kayıttan çıkarıldı, sonraki sayılara girmez.'] : null,
    r.temporary > 0 ? ['Firebase o an yanıt vermedi', `${n(r.temporary)} telefon`, 'Üç kez denendi.'] : null,
    r.rejected > 0 ? ['Firebase kabul etmedi', `${n(r.rejected)} telefon`, 'Çoğu telefonda görülüyorsa yazılım ekibine haber verin.'] : null,
    r.unknown > 0 ? ['Sonucu bilinmiyor', `${n(r.unknown)} telefon`, 'Gönderim yarıda kesildi. Çift gitmesin diye yeniden denenmedi.'] : null,
    r.stopped > 0 ? ['Gönderim durdurulduğu için gitmedi', `${n(r.stopped)} telefon`, ''] : null,
    !b.urgent && c.optedOutPeople > 0 ? ['Bildirimi uygulamadan kapatmış', `${n(c.optedOutPeople)} kişi`, 'Tercihine uyuldu, gönderilmedi.'] : null,
    c.quietPeople > 0 ? ['Kendi seçtiği sessiz saatte', `${n(c.quietPeople)} kişi`, 'Gönderilmedi.'] : null,
    c.noDevicePeople > 0 ? ['Kayıtlı telefonu yok', `${n(c.noDevicePeople)} kişi`, 'Seçtiğiniz kişilerden.'] : null,
  ];
  const shown = rows.filter((x): x is [string, string, string] => !!x);
  return (
    <PageSection title="Kime Ulaşmadı">
      {shown.length === 0
        ? <Typography variant="body2" color="text.secondary">{b.status === 'SENDING' ? 'Şu ana kadar sorun yok.' : 'Seçilen telefonların hepsine gönderildi.'}</Typography>
        : (
          <Table size="small">
            <TableBody>
              {shown.map(([label, value, note]) => (
                <TableRow key={label} sx={{ '&:last-child td': { border: 0 } }}>
                  <TableCell sx={{ pl: 0 }}>{label}{note && <Typography variant="caption" color="text.secondary" component="p">{note}</Typography>}</TableCell>
                  <TableCell align="right" sx={{ pr: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>
        "Gönderilen", Google ve Apple'ın bildirimi teslim aldığı telefondur. Telefon ayarından bildirimi kapatanlar da bu sayıdadır,
        ayrıca bildirilmez. Açanlar yalnız uygulamanın yeni sürümünden sayılır.
      </Typography>
    </PageSection>
  );
}

function Rows({ rows }: { rows: ([string, string] | null)[] }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '180px 1fr' }, rowGap: 1, columnGap: 2 }}>
      {rows.filter((r): r is [string, string] => !!r).map(([k, v]) => (
        <Box key={k} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">{k}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>{v}</Typography>
        </Box>
      ))}
    </Box>
  );
}
