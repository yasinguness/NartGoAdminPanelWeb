import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  Autorenew as SyncIcon,
  ArrowForward as ArrowForwardIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { DataTable, StatusChip } from '../../components/Data';
import { PageContainer, PageHeader, PageSection } from '../../components/Page';
import {
  useSubMerchantAuditLogs,
  useSubMerchantById,
  useSubMerchantIyzicoDetail,
  useSyncSubMerchantIyzico,
} from '../../hooks/subMerchants/useSubMerchants';
import { ACCOUNT_TYPE_LABELS, apiErrorText, formatDateTime, OWNER_TYPE_LABELS, STATUS_LABELS } from './subMerchantUtils';

const DetailItem = ({ label, value }: { label: string; value?: string }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="body1" fontWeight={500}>
      {value || '-'}
    </Typography>
  </Box>
);

export default function SubMerchantDetails() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { enqueueSnackbar } = useSnackbar();
  const detailQuery = useSubMerchantById(id);
  // iyzico'ya gönderilmemiş kaydın orada karşılığı yok; sorulursa yalnız hata döner.
  const iyzicoQuery = useSubMerchantIyzicoDetail(detailQuery.data?.iyzicoSubMerchantKey ? id : undefined);
  const auditQuery = useSubMerchantAuditLogs(id);
  const syncMutation = useSyncSubMerchantIyzico();

  const detail = detailQuery.data;
  const iyzico = iyzicoQuery.data;

  const syncStatus = useMemo(() => {
    if (iyzico?.syncedAt || detail?.iyzicoSubMerchantSyncedAt) {
      return 'SYNCED';
    }
    return 'PENDING';
  }, [detail?.iyzicoSubMerchantSyncedAt, iyzico?.syncedAt]);

  const handleSync = async () => {
    if (!id) {
      return;
    }

    try {
      await syncMutation.mutateAsync({
        id,
        idempotencyKey: crypto.randomUUID(),
      });
      enqueueSnackbar('iyzico\'ya gönderildi.', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(apiErrorText(error, 'iyzico\'ya gönderilemedi.'), { variant: 'error' });
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={detail?.name || 'Alt Üye İşyeri Detayı'}
        showBackButton
        backPath="/sub-merchants"
        breadcrumbs={[
          { label: 'Kontrol Paneli', href: '/dashboard' },
          { label: 'Alt Üye İşyeri', href: '/sub-merchants' },
          { label: detail?.name || 'Detay', active: true },
        ]}
        actions={
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" onClick={() => navigate('/sub-merchants')}>
              Listeye Dön
            </Button>
            <Button variant="outlined" onClick={() => navigate(`/sub-merchants/${id}/edit`)} disabled={!detail}>
              Düzenle
            </Button>
            <Button
              variant="contained"
              startIcon={<SyncIcon />}
              onClick={handleSync}
              disabled={syncMutation.isPending || !id}
            >
              {syncMutation.isPending ? 'Gönderiliyor' : 'iyzico\'ya Gönder'}
            </Button>
          </Stack>
        }
      />

      {(detailQuery.error || iyzicoQuery.error || auditQuery.error) && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          Bazı bilgiler yüklenemedi.
        </Alert>
      )}

      <PageSection title="Alt Üye İşyeri Bilgileri">
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <DetailItem label="Sahip Türü" value={detail?.ownerType && OWNER_TYPE_LABELS[detail.ownerType]} />
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="caption" color="text.secondary" component="div">
              Durum
            </Typography>
            {detail?.status && <StatusChip status={detail.status} label={STATUS_LABELS[detail.status]} />}
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Oluşturulma Tarihi" value={formatDateTime(detail?.createdAt)} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="E-posta" value={detail?.email} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Telefon" value={detail?.contactPhone} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="IBAN" value={detail?.iban} />
          </Grid>
          <Grid item xs={12}>
            <DetailItem label="Adres" value={detail?.address} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Yetkili Adı" value={detail?.contactName} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Yetkili Soyadı" value={detail?.contactSurname} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Kimlik No" value={detail?.identityNumber} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Vergi No" value={detail?.taxNumber} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Vergi Dairesi" value={detail?.taxOffice} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Resmi Unvan" value={detail?.legalCompanyTitle} />
          </Grid>
        </Grid>
      </PageSection>

      <PageSection
        title="iyzico Kaydı"
        headerActions={
          <Chip
            color={syncStatus === 'SYNCED' ? 'success' : 'warning'}
            label={syncStatus === 'SYNCED' ? 'Kayıtlı' : 'Gönderilmedi'}
          />
        }
        id="iyzico"
      >
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <DetailItem label="Hesap Türü" value={detail?.iyzicoSubMerchantType && ACCOUNT_TYPE_LABELS[detail.iyzicoSubMerchantType]} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="iyzico Numarası" value={iyzico?.iyzicoSubMerchantKey || detail?.iyzicoSubMerchantKey} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem
              label="Harici ID"
              value={iyzico?.iyzicoSubMerchantExternalId || detail?.iyzicoSubMerchantExternalId}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="Son Gönderim" value={formatDateTime(iyzico?.syncedAt || detail?.iyzicoSubMerchantSyncedAt)} />
          </Grid>
          <Grid item xs={12} md={4}>
            <DetailItem label="iyzico Yanıtı" value={iyzico?.status} />
          </Grid>
          <Grid item xs={12} md={4}>
            <Button
              variant="text"
              endIcon={<ArrowForwardIcon />}
              onClick={handleSync}
              disabled={syncMutation.isPending || !id}
            >
              Yeniden Gönder
            </Button>
          </Grid>
        </Grid>
      </PageSection>

      <PageSection title="İşlem Geçmişi">
        <DataTable
          columns={[
            { id: 'action', label: 'İşlem', accessor: 'action' },
            {
              id: 'actorName',
              label: 'Yapan',
              render: (row) => row.actorName || row.actorId || '-',
            },
            { id: 'details', label: 'Detay', accessor: 'details' },
            {
              id: 'createdAt',
              label: 'Tarih',
              render: (row) => formatDateTime(row.createdAt),
            },
          ]}
          data={auditQuery.data || []}
          loading={auditQuery.isLoading}
          emptyState={{
            title: 'Kayıt yok',
            description: 'Bu alt üye işyerinde henüz işlem yapılmadı.',
          }}
        />
      </PageSection>
    </PageContainer>
  );
}
