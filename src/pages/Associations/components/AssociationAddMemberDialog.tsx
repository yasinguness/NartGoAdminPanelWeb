import { useState } from 'react';
import { useSnackbar } from 'notistack';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import UserSearchAutocomplete from '../../../components/UserSearchAutocomplete';
import { associationService } from '../../../services/association/associationService';
import { PackageType } from '../../../types/associationMember/packageType';
import type { UserDTO } from '../../../types/users/userModel';
import { apiErrorMessage } from '../../../utils/apiError';

const PACKAGE_LABEL: Record<PackageType, string> = {
  BASIC: 'Temel', STANDARD: 'Standart', PREMIUM: 'Premium', CUSTOM: 'Özel',
};

/** NartGo hesabı olan bir kişiyi derneğe üye yapar. */
export default function AssociationAddMemberDialog({ associationId, open, onClose, onAdded }: {
  associationId: string; open: boolean; onClose: () => void; onAdded: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [packageType, setPackageType] = useState<PackageType>(PackageType.STANDARD);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await associationService.createAssociationMemberAdmin(associationId, { userId: user.id, packageType });
      enqueueSnackbar('Üye eklendi.', { variant: 'success' });
      setUser(null);
      onAdded();
      onClose();
    } catch (e) {
      enqueueSnackbar(apiErrorMessage(e, 'Üye eklenemedi.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Üye Ekle</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <UserSearchAutocomplete value={user} onChange={setUser} label="Kişi" helperText="Kişinin NartGo hesabı olmalı." required />
          <TextField select size="small" label="Üyelik Paketi" value={packageType}
            onChange={(e) => setPackageType(e.target.value as PackageType)}>
            {Object.values(PackageType).map((p) => <MenuItem key={p} value={p}>{PACKAGE_LABEL[p]}</MenuItem>)}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">Vazgeç</Button>
        <Button variant="contained" onClick={() => { void save(); }} disabled={!user || saving}>
          {saving ? 'Ekleniyor' : 'Üye Ekle'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
