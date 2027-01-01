import { useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Avatar, Box, Button, Chip, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tabs, TextField, Typography,
} from '@mui/material';
import AdminShell from '../../components/AdminShell';
import { askConfirm } from '../../components/Feedback';
import LoadError from '../../components/Feedback/LoadError';
import { rbacService } from '../../services/rbac/rbacService';
import {
  accessError, accessService, type AccessCatalog, type AccessMember, type AccessPerson, type PanelRole,
} from '../../services/access/accessService';
import { AUDIT_ACTION_LABEL } from '../../utils/adminLabels';
import { foldText } from '../../utils/foldText';
import { ACCESS_KEY, Rows, useCatalog, usePanelRoles, viewOf } from './accessUi';
import PersonAccessDialog from './PersonAccessDialog';
import RoleDialog from './RoleDialog';

type View = 'kisiler' | 'roller' | 'gecmis';

/** Roller, yetkiler ve kimde olduğu. Adres yalnız yöneticiye açıktır; sunucu da aynı kuralı uygular. */
export default function AccessPage() {
  const [params, setParams] = useSearchParams();
  const view = (['roller', 'gecmis'].includes(params.get('sekme') ?? '') ? params.get('sekme') : 'kisiler') as View;
  const roleFilter = params.get('rol') ?? '';
  const client = useQueryClient();
  const catalog = useCatalog();
  const roles = usePanelRoles();
  const members = useQuery({ queryKey: [...ACCESS_KEY, 'members'], queryFn: accessService.members, staleTime: 30_000 });
  const [person, setPerson] = useState<AccessPerson | 'new' | null>(null);
  const [role, setRole] = useState<PanelRole | 'new' | null>(null);

  const open = (next: View, rol = '') => setParams({ ...(next !== 'kisiler' && { sekme: next }), ...(rol && { rol }) }, { replace: true });
  const failed = catalog.isError || roles.isError || members.isError;

  return (
    <AdminShell
      title="Roller ve Yetkiler"
      subtitle="Bir role hangi işlerin yapılabileceğini seçin, sonra o rolü kişilere verin. Kişi panelde yalnız bu işlerin ekranlarını görür."
      isFetching={members.isFetching || roles.isFetching}
      onRefresh={() => void client.invalidateQueries({ queryKey: ACCESS_KEY })}
      actions={(
        <>
          <Button variant="outlined" disabled={!catalog.data} onClick={() => setRole('new')}>Yeni Rol</Button>
          <Button variant="contained" onClick={() => setPerson('new')}>Kişiye Yetki Ver</Button>
        </>
      )}
    >
      {failed && <LoadError message="Rol bilgileri alınamadı." onRetry={() => void client.invalidateQueries({ queryKey: ACCESS_KEY })} sx={{ mb: 2 }} />}
      <Tabs value={view} onChange={(_, v: View) => open(v)} sx={{ mb: 2 }} aria-label="Rol yönetimi bölümleri">
        <Tab value="kisiler" label="Kişiler" />
        <Tab value="roller" label="Roller" />
        <Tab value="gecmis" label="Son Değişiklikler" />
      </Tabs>

      {view === 'kisiler' && (
        <People members={members.data} roles={roles.data ?? []} catalog={catalog.data} loading={members.isPending || roles.isPending || catalog.isPending}
          filter={roleFilter} onFilter={(r) => open('kisiler', r)} onEdit={setPerson} />
      )}
      {view === 'roller' && (
        <Roles roles={roles.data} members={members.data} catalog={catalog.data} onEdit={setRole} onShowMembers={(r) => open('kisiler', r)} />
      )}
      {view === 'gecmis' && <History />}

      {person && <PersonAccessDialog person={person === 'new' ? null : person} onClose={() => setPerson(null)} />}
      {role && catalog.data && <RoleDialog role={role === 'new' ? null : role} catalog={catalog.data} onClose={() => setRole(null)} />}
    </AdminShell>
  );
}

function People({ members, roles, catalog, loading, filter, onFilter, onEdit }: {
  members?: AccessMember[]; roles: PanelRole[]; catalog?: AccessCatalog; loading: boolean;
  filter: string; onFilter: (role: string) => void; onEdit: (p: AccessPerson) => void;
}) {
  const [text, setText] = useState('');
  const names = useMemo(() => new Map([
    ...roles.map((r) => [r.id, r.name] as const),
    ...(catalog?.readyRoles ?? []).map((r) => [r.key, r.label] as const),
  ]), [roles, catalog]);
  const options = useMemo(() => {
    const used = new Set((members ?? []).flatMap((m) => [...m.roles, ...m.readyRoles]));
    if (filter) used.add(filter);
    return [...used].filter((k) => names.has(k));
  }, [members, names, filter]);
  const q = foldText(text.trim());
  const shown = (members ?? []).filter((m) =>
    (!filter || m.roles.includes(filter) || m.readyRoles.includes(filter)) && (!q || foldText(`${m.name} ${m.email}`).includes(q)));

  return (
    <Paper variant="outlined">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2 }}>
        <TextField size="small" label="Kişi ara" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, maxWidth: { sm: 360 } }} />
        <TextField size="small" select label="Rol" value={options.includes(filter) ? filter : ''} onChange={(e) => onFilter(e.target.value)} sx={{ minWidth: 240 }}>
          <MenuItem value="">Bütün roller</MenuItem>
          {options.map((k) => <MenuItem key={k} value={k}>{names.get(k)}</MenuItem>)}
        </TextField>
      </Stack>
      {loading ? <Rows /> : (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow><TableCell>Kişi</TableCell><TableCell>Roller</TableCell><TableCell align="right" /></TableRow>
            </TableHead>
            <TableBody>
              {shown.map((m) => (
                <TableRow key={m.userId} hover>
                  <TableCell>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Avatar src={m.imageUrl ?? undefined} alt="" sx={{ width: 36, height: 36 }}>{m.name?.[0]}</Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography component={RouterLink} to={`/users/${m.userId}`} variant="body2" fontWeight={600} sx={{ color: 'text.primary', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>{m.name}</Typography>
                        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{m.email}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
                      {m.readyRoles.map((k) => <Chip key={k} size="small" variant="outlined" color={k === 'ADMIN' ? 'primary' : 'default'} label={names.get(k) ?? k} />)}
                      {m.roles.map((k) => <Chip key={k} size="small" variant="outlined" label={names.get(k) ?? 'Silinmiş Rol'} />)}
                      {m.syncPending && <Chip size="small" color="warning" variant="outlined" label="Yazılıyor" />}
                      {m.status !== 'ACTIVE' && <Chip size="small" color="error" variant="outlined" label="Hesap Açık Değil" />}
                    </Stack>
                  </TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => onEdit(m)}>Düzenle</Button></TableCell>
                </TableRow>
              ))}
              {!shown.length && (
                <TableRow><TableCell colSpan={3}>
                  <Typography variant="body2" color="text.secondary">{members?.length ? 'Aramanıza uyan kişi yok.' : 'Panelde rolü olan kimse bulunamadı.'}</Typography>
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>
  );
}

function Roles({ roles, members, catalog, onEdit, onShowMembers }: {
  roles?: PanelRole[]; members?: AccessMember[]; catalog?: AccessCatalog;
  onEdit: (r: PanelRole | 'new') => void; onShowMembers: (key: string) => void;
}) {
  const client = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const remove = useMutation({
    mutationFn: (r: PanelRole) => accessService.deleteRole(r.id),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ACCESS_KEY }); enqueueSnackbar('Rol silindi.', { variant: 'success' }); },
    onError: (e) => enqueueSnackbar(accessError(e), { variant: 'error' }),
  });
  const askRemove = async (r: PanelRole) => {
    const message = r.memberCount ? `${r.memberCount} kişi bu rolle gelen yetkilerini kaybeder.` : 'Bu rol kimsede yok.';
    if (await askConfirm({ title: `“${r.name}” silinsin mi?`, message, confirmText: 'Sil', danger: true })) remove.mutate(r);
  };
  if (!roles || !catalog) return <Paper variant="outlined"><Rows /></Paper>;
  const labels = (keys: string[]) => catalog.permissions
    .filter((p) => keys.includes(p.key) && !keys.some((k) => viewOf(k) === p.key))
    .map((p) => `${p.group}: ${p.label}`).join(', ');

  return (
    <Stack spacing={3}>
      <Box component="section">
        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>Sizin oluşturduğunuz roller</Typography>
        <Paper variant="outlined">
          {roles.map((r) => (
            <RoleRow key={r.id} name={r.name} description={r.description} abilities={labels(r.permissions)} count={r.memberCount} onCount={() => onShowMembers(r.id)}>
              <Button size="small" onClick={() => onEdit(r)}>Düzenle</Button>
              <Button size="small" color="error" disabled={remove.isPending} onClick={() => void askRemove(r)}>Sil</Button>
            </RoleRow>
          ))}
          {!roles.length && (
            <Box sx={{ p: 2.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Henüz rol oluşturulmadı. Örneğin yalnız şarkı sözü ekleyen ya da yalnız sülalelerin Kiril adlarını düzelten bir rol açabilirsiniz.</Typography>
              <Button variant="outlined" size="small" onClick={() => onEdit('new')}>İlk Rolü Oluştur</Button>
            </Box>
          )}
        </Paper>
      </Box>
      <Box component="section">
        <Typography variant="h6" component="h2">Hazır roller</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Bu rollerin yetkileri sabittir; kişilere verilip alınabilir.</Typography>
        <Paper variant="outlined">
          {catalog.readyRoles.filter((r) => r.assignable).map((r) => (
            <RoleRow key={r.key} name={r.label} description={r.description}
              count={members?.filter((m) => m.readyRoles.includes(r.key)).length} onCount={() => onShowMembers(r.key)} />
          ))}
        </Paper>
      </Box>
    </Stack>
  );
}

function RoleRow({ name, description, abilities, count, onCount, children }: {
  name: string; description?: string | null; abilities?: string; count?: number; onCount: () => void; children?: React.ReactNode;
}) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ px: 2.5, py: 1.75, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={600}>{name}</Typography>
        {description && <Typography variant="body2" color="text.secondary">{description}</Typography>}
        {abilities && <Typography variant="body2" sx={{ mt: 0.5 }}>{abilities}</Typography>}
      </Box>
      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexShrink: 0 }}>
        <Button size="small" disabled={!count} onClick={onCount}>{count === undefined ? '…' : `${count} Kişi`}</Button>
        {children}
      </Stack>
    </Stack>
  );
}

function History() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: [...ACCESS_KEY, 'history'], queryFn: rbacService.overview, staleTime: 30_000 });
  if (isError) return <LoadError message="Değişiklikler alınamadı." onRetry={() => void refetch()} />;
  const rows = data?.recentRoleChanges ?? [];
  return (
    <Paper variant="outlined">
      {isPending ? <Rows /> : (
        <TableContainer>
          <Table>
            <TableHead><TableRow><TableCell>Zaman</TableCell><TableCell>İşlem</TableCell><TableCell>Kime / hangi rol</TableCell><TableCell>Yapan</TableCell></TableRow></TableHead>
            <TableBody>
              {rows.map((c, i) => (
                <TableRow key={`${c.createdAt}-${i}`}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{c.createdAt ? new Date(c.createdAt).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}</TableCell>
                  <TableCell>{AUDIT_ACTION_LABEL[c.action as keyof typeof AUDIT_ACTION_LABEL] ?? c.action ?? '-'}</TableCell>
                  <TableCell>{c.targetEmail || '-'}</TableCell>
                  <TableCell>{c.actorEmail || '-'}</TableCell>
                </TableRow>
              ))}
              {!rows.length && <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">Kayıtlı rol değişikliği yok.</Typography></TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Box sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
        <Button size="small" component={RouterLink} to="/audit-log">Bütün İşlem Geçmişi</Button>
      </Box>
    </Paper>
  );
}
