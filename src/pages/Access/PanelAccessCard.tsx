import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Chip, Skeleton, Stack, Typography } from '@mui/material';
import LoadError from '../../components/Feedback/LoadError';
import { accessService } from '../../services/access/accessService';
import { ACCESS_KEY, AbilityList, useCatalog, usePanelRoles } from './accessUi';
import PersonAccessDialog from './PersonAccessDialog';

/** Kullanıcı sayfasında: kişinin panel rolleri ve neler yapabildiği. Yalnız yöneticiye çizilir. */
export default function PanelAccessCard({ userId }: { userId: string }) {
  const [editing, setEditing] = useState(false);
  const catalog = useCatalog();
  const roles = usePanelRoles();
  const access = useQuery({ queryKey: [...ACCESS_KEY, 'person', userId], queryFn: () => accessService.person(userId), staleTime: 30_000 });

  if (catalog.isError || roles.isError || access.isError)
    return <LoadError message="Panel yetkileri alınamadı." onRetry={() => { void catalog.refetch(); void roles.refetch(); void access.refetch(); }} />;
  if (!catalog.data || !roles.data || !access.data) return <Box><Skeleton height={32} width="40%" /><Skeleton height={48} /></Box>;

  const a = access.data;
  const names = [
    ...a.readyRoles.map((k) => catalog.data.readyRoles.find((r) => r.key === k)?.label ?? k),
    ...a.roles.map((id) => roles.data.find((r) => r.id === id)?.name ?? 'Silinmiş Rol'),
  ];
  return (
    <Stack spacing={2} alignItems="flex-start">
      {names.length
        ? <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>{names.map((n) => <Chip key={n} size="small" variant="outlined" label={n} />)}</Stack>
        : <Typography variant="body2" color="text.secondary">Bu kişinin panelde rolü yok.</Typography>}
      {a.readyRoles.includes('ADMIN')
        ? <Typography variant="body2">Panelin tamamını açar, rol verir ve alır.</Typography>
        : a.permissions.length > 0 && <AbilityList catalog={catalog.data} keys={new Set(a.permissions)} />}
      {a.canSignIn
        ? <Button variant="outlined" onClick={() => setEditing(true)}>{names.length ? 'Yetkileri Düzenle' : 'Yetki Ver'}</Button>
        : <Typography variant="body2" color="text.secondary">Giriş hesabı olmadığı için rol verilemez.</Typography>}
      {editing && <PersonAccessDialog person={a} onClose={() => setEditing(false)} />}
    </Stack>
  );
}
