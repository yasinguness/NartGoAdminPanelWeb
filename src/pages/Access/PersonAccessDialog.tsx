import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Stack, TextField, Typography,
} from '@mui/material';
import { askConfirm } from '../../components/Feedback';
import LoadError from '../../components/Feedback/LoadError';
import { NARTBUSINESS_ENABLED } from '../../config/workspaces';
import { accessError, accessService, type AccessPerson } from '../../services/access/accessService';
import { ACCESS_KEY, AbilityList, Rows, totalPermissions, useCatalog, usePanelRoles } from './accessUi';

/** Kişiye rol verme ve alma. `person` verilmezse önce kişi aranır. */
export default function PersonAccessDialog({ person: initial, onClose }: { person: AccessPerson | null; onClose: () => void }) {
  const client = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [person, setPerson] = useState(initial);
  const [roles, setRoles] = useState<string[]>([]);
  const [ready, setReady] = useState<string[]>([]);
  const catalog = useCatalog();
  const allRoles = usePanelRoles();
  const access = useQuery({
    queryKey: [...ACCESS_KEY, 'person', person?.userId], queryFn: () => accessService.person(person!.userId),
    enabled: !!person, staleTime: 0, refetchOnWindowFocus: false,
  });
  const current = access.data;
  useEffect(() => { if (current) { setRoles(current.roles); setReady(current.readyRoles); } }, [current]);

  const readyList = (catalog.data?.readyRoles ?? [])
    .filter((r) => (r.assignable && (NARTBUSINESS_ENABLED || !r.key.startsWith('NB_'))) || ready.includes(r.key));
  const total = useMemo(
    () => (catalog.data && allRoles.data ? totalPermissions(catalog.data, allRoles.data, roles, ready) : new Set<string>()),
    [catalog.data, allRoles.data, roles, ready],
  );
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const changed = !!current && !(same(roles, current.roles) && same(ready, current.readyRoles));

  const save = useMutation({
    mutationFn: () => accessService.setPerson(person!.userId, { roles, readyRoles: ready }),
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: ACCESS_KEY });
      enqueueSnackbar(result.syncPending
        ? 'Kaydedildi. Giriş sistemine yazılması sürüyor, bir iki dakika içinde tamamlanır.'
        : 'Yetkiler kaydedildi. Kişi panele yeniden giriş yapınca geçerli olur.', { variant: result.syncPending ? 'warning' : 'success' });
      onClose();
    },
  });

  const submit = async () => {
    if (ready.includes('ADMIN') && !current?.readyRoles.includes('ADMIN')
      && !(await askConfirm({ title: 'Yönetici yapılsın mı?', message: `${person!.name} panelin tamamını açabilir, başkalarına rol verip alabilir.`, confirmText: 'Yönetici Yap', danger: true }))) return;
    save.mutate();
  };

  const toggle = (set: typeof setRoles, id: string) => (_: unknown, on: boolean) =>
    set((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));

  const loadFailed = catalog.isError || allRoles.isError || access.isError;
  const ready2 = !!catalog.data && !!allRoles.data && !!current;

  return (
    <Dialog open onClose={save.isPending ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{person ? `${person.name} için yetkiler` : 'Kişiye yetki ver'}</DialogTitle>
      <DialogContent dividers>
        {!initial && <PersonPicker onPick={setPerson} />}
        {person && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{person.email}</Typography>}
        {save.isError && <Alert severity="error" sx={{ mb: 2 }}>{accessError(save.error)}</Alert>}
        {person && loadFailed && (
          <LoadError message="Kişinin yetkileri alınamadı." onRetry={() => { void catalog.refetch(); void allRoles.refetch(); void access.refetch(); }} />
        )}
        {person && !loadFailed && !ready2 && <Rows n={4} />}
        {person && !loadFailed && ready2 && (current.canSignIn ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
            <Stack spacing={2.5}>
              <RoleGroup title="Sizin oluşturduğunuz roller" empty="Henüz rol oluşturulmadı. Roller sekmesinden yeni rol ekleyebilirsiniz."
                items={allRoles.data!.map((r) => ({ id: r.id, name: r.name, hint: r.description ?? '', on: roles.includes(r.id), change: toggle(setRoles, r.id) }))} />
              <RoleGroup title="Hazır roller"
                items={readyList.map((r) => ({ id: r.key, name: r.label, hint: r.description, on: ready.includes(r.key), disabled: !r.assignable, change: toggle(setReady, r.key) }))} />
            </Stack>
            <Box sx={{ bgcolor: 'background.default', borderRadius: 2, p: 2, alignSelf: 'start' }}>
              <Typography variant="subtitle1" component="h3" fontWeight={700} sx={{ mb: 1 }}>Bu kişi panelde neler yapabilir</Typography>
              {ready.includes('ADMIN')
                ? <Typography variant="body2">Panelin tamamını açar, rol verir ve alır.</Typography>
                : <AbilityList catalog={catalog.data!} keys={total} />}
              {ready.filter((k) => k !== 'ADMIN').map((k) => readyList.find((r) => r.key === k)).filter((r) => r && !r.permissions.length).map((r) => (
                <Typography key={r!.key} variant="body2" color="text.secondary" sx={{ mt: 1.5 }}><b>{r!.label}:</b> {r!.description}</Typography>
              ))}
              {current.syncPending && <Alert severity="warning" sx={{ mt: 2 }}>Son değişiklik giriş sistemine henüz yazılamadı; dakikada bir yeniden deneniyor.</Alert>}
            </Box>
          </Box>
        ) : <Alert severity="info">Bu kişinin giriş hesabı yok, rol verilemez.</Alert>)}
      </DialogContent>
      <DialogActions>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, pl: 2 }}>
          Kaldırılan yetki en geç yarım dakikada kapanır.
        </Typography>
        <Button onClick={onClose} disabled={save.isPending}>Vazgeç</Button>
        <Button variant="contained" disabled={!changed || save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Kaydediliyor' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function PersonPicker({ onPick }: { onPick: (p: AccessPerson | null) => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: [...ACCESS_KEY, 'people', q], queryFn: () => accessService.people(q), enabled: q.length >= 2, staleTime: 30_000 });
  return (
    <Autocomplete
      options={q.length >= 2 ? found.data ?? [] : []} filterOptions={(x) => x} loading={found.isFetching}
      getOptionLabel={(p) => p.name || p.email} isOptionEqualToValue={(a, b) => a.userId === b.userId}
      onChange={(_, p) => onPick(p)} onInputChange={(_, v, reason) => { if (reason !== 'reset') setText(v); }}
      noOptionsText={q.length < 2 ? 'En az iki harf yazın' : found.isError ? 'Arama yapılamadı, yeniden deneyin' : 'Kişi bulunamadı'} loadingText="Aranıyor"
      renderOption={(props, p) => (
        <li {...props} key={p.userId}>
          <Box>
            <Typography variant="body2" fontWeight={600}>{p.name}</Typography>
            <Typography variant="caption" color="text.secondary">{p.email}</Typography>
          </Box>
        </li>
      )}
      renderInput={(params) => <TextField {...params} autoFocus label="Ad, soyad ya da e-posta ile arayın" />}
      sx={{ mb: 2 }}
    />
  );
}

interface RoleOption { id: string; name: string; hint: string; on: boolean; disabled?: boolean; change: (e: unknown, on: boolean) => void }

function RoleGroup({ title, items, empty }: { title: string; items: RoleOption[]; empty?: string }) {
  return (
    <Box>
      <Typography variant="subtitle1" component="h3" fontWeight={700}>{title}</Typography>
      {!items.length && empty && <Typography variant="body2" color="text.secondary">{empty}</Typography>}
      {items.map((r) => (
        <FormControlLabel key={r.id} sx={{ display: 'flex', alignItems: 'flex-start', m: 0, py: 0.25 }}
          control={<Checkbox size="small" checked={r.on} disabled={r.disabled} onChange={r.change} />}
          label={(
            <Box sx={{ pt: 0.75 }}>
              <Typography variant="body2" fontWeight={600}>{r.name}</Typography>
              {r.hint && <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{r.hint}</Typography>}
            </Box>
          )} />
      ))}
    </Box>
  );
}
