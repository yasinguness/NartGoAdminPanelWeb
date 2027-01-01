import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { Box, Button, Grid } from '@mui/material';
import { PageContainer, PageHeader } from '../../components/Page';
import { ErrorState, LoadingState, askConfirm } from '../../components/Feedback';
import { useAssociationById, useAssociationStats, useDeleteAssociation } from '../../hooks/associations/useAssociations';
import { useRole } from '../../hooks/useRole';
import { apiErrorMessage } from '../../utils/apiError';
import AssociationEditDialog from './components/AssociationEditDialog';
import AssociationInfoSidebar from './components/AssociationInfoSidebar';
import AssociationStats from './components/AssociationStats';
import AssociationTabs from './components/AssociationTabs';

export default function AssociationDetails() {
  const navigate = useNavigate();
  const { isAdmin } = useRole();
  const { enqueueSnackbar } = useSnackbar();
  const { associationId, ownerId } = useParams<{ associationId: string; ownerId: string }>();
  const [editing, setEditing] = useState(false);

  const { data: association, isLoading, error, refetch } = useAssociationById(associationId);
  const { data: stats } = useAssociationStats(associationId);
  const remove = useDeleteAssociation();

  if (isLoading) return <LoadingState message="Dernek yükleniyor" />;
  if (error || !association) {
    return <ErrorState title="Dernek yüklenemedi" message={apiErrorMessage(error, 'Bağlantınızı kontrol edip tekrar deneyin.')} onRetry={() => { void refetch(); }} />;
  }

  const handleDelete = async () => {
    const ok = await askConfirm({
      title: 'Dernek silinsin mi?',
      message: `"${association.name}" uygulamadan kalkar${association.activeMemberCount ? ` ve ${association.activeMemberCount} üyelik iptal edilir` : ''}.`,
      confirmText: 'Derneği Sil', danger: true,
    });
    if (!ok) return;
    remove.mutate(association.id, {
      onSuccess: () => { enqueueSnackbar('Dernek silindi.', { variant: 'success' }); navigate('/associations'); },
      onError: (e) => enqueueSnackbar(apiErrorMessage(e, 'Dernek silinemedi.'), { variant: 'error' }),
    });
  };

  return (
    <PageContainer>
      <PageHeader title={association.name} subtitle={association.shortDescription}
        actions={
          <>
            {isAdmin && (
              <Button color="error" disabled={remove.isPending} onClick={() => { void handleDelete(); }}>Sil</Button>
            )}
            <Button data-edit variant="outlined" onClick={() => setEditing(true)}>Düzenle</Button>
          </>
        } />

      <AssociationStats stats={stats} />

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <AssociationTabs associationId={association.id} ownerId={ownerId ?? association.ownerId} />
        </Grid>
        <Grid item xs={12} lg={4}>
          <Box><AssociationInfoSidebar association={association} /></Box>
        </Grid>
      </Grid>

      <AssociationEditDialog associationId={editing ? association.id : null} onClose={() => setEditing(false)} />
    </PageContainer>
  );
}
