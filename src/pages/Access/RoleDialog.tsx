import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Stack, TextField, Typography,
} from '@mui/material';
import { accessError, accessService, type AccessCatalog, type PanelRole } from '../../services/access/accessService';
import { ACCESS_KEY, groupPermissions, viewOf } from './accessUi';

/** Sık istenen dar roller; seçince ad ve yetkiler dolar, kaydetmeden değiştirilebilir. */
const EXAMPLES: { name: string; description: string; permissions: string[] }[] = [
  { name: 'Söz Ekleyen', description: 'NartMusic şarkılarına söz girer ve düzeltir', permissions: ['music.lyrics.edit'] },
  { name: 'Şarkı Ekleyen', description: 'NartMusic’e şarkı ve ses ekler', permissions: ['music.songs.edit'] },
  { name: 'Sülale Latin Adları', description: 'Sülale adlarının Latin yazılışını düzeltir', permissions: ['heritage.family.latin'] },
  { name: 'Sülale Kiril Adları', description: 'Sülale adlarının Kiril yazılışını düzeltir', permissions: ['heritage.family.cyrillic'] },
];

export default function RoleDialog({ role, catalog, onClose }: { role: PanelRole | null; catalog: AccessCatalog; onClose: () => void }) {
  const client = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [keys, setKeys] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const groups = useMemo(() => groupPermissions(catalog.permissions), [catalog]);

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: description.trim(), permissions: [...keys] };
      return role ? accessService.updateRole(role.id, body) : accessService.createRole(body);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ACCESS_KEY });
      enqueueSnackbar(role ? 'Rol güncellendi.' : 'Rol oluşturuldu. Şimdi bir kişiye verebilirsiniz.', { variant: 'success' });
      onClose();
    },
  });

  const toggle = (key: string, on: boolean) => setKeys((prev) => {
    const next = new Set(prev);
    if (on) {
      next.add(key);
      const view = viewOf(key);
      if (view) next.add(view);
    } else {
      next.delete(key);
      if (key.endsWith('.view')) next.delete(key.replace(/\.view$/, '.manage'));
    }
    return next;
  });

  return (
    <Dialog open onClose={save.isPending ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{role ? 'Rolü düzenle' : 'Yeni rol'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {save.isError && <Alert severity="error">{accessError(save.error)}</Alert>}
          {!role && (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Hazır bir örnekle başlayabilirsiniz:</Typography>
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
                {EXAMPLES.map((e) => (
                  <Button key={e.name} size="small" variant="outlined"
                    onClick={() => { setName(e.name); setDescription(e.description); setKeys(new Set(e.permissions)); }}>
                    {e.name}
                  </Button>
                ))}
              </Stack>
            </Box>
          )}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Rolün adı" required value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 80 }} sx={{ flex: 1 }} />
            <TextField label="Açıklama" value={description} onChange={(e) => setDescription(e.target.value)} inputProps={{ maxLength: 300 }} sx={{ flex: 2 }} />
          </Stack>
          {!!role?.memberCount && (
            <Alert severity="info">Bu rol {role.memberCount} kişide var. Yetkileri değiştirirseniz bu kişilerin panelden yeniden giriş yapması gerekir.</Alert>
          )}
          {groups.map(([group, list]) => {
            const on = list.filter((p) => keys.has(p.key)).length;
            return (
              <Box key={group} component="fieldset" sx={{ border: 1, borderColor: 'divider', borderRadius: 2, px: 2, py: 1.5, m: 0, minWidth: 0 }}>
                <FormControlLabel
                  sx={{ mb: 0.5 }}
                  control={<Checkbox checked={on === list.length} indeterminate={on > 0 && on < list.length}
                    onChange={() => setKeys((prev) => {
                      const next = new Set(prev);
                      list.forEach((p) => (on === list.length ? next.delete(p.key) : next.add(p.key)));
                      return next;
                    })} />}
                  label={<Typography fontWeight={700}>{group}</Typography>}
                />
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, columnGap: 2, pl: { sm: 2 } }}>
                  {list.map((p) => (
                    <FormControlLabel
                      key={p.key} sx={{ alignItems: 'flex-start', m: 0, py: 0.25 }}
                      control={<Checkbox size="small" checked={keys.has(p.key)} onChange={(_, v) => toggle(p.key, v)} />}
                      label={(
                        <Box sx={{ pt: 0.75 }}>
                          <Typography variant="body2" fontWeight={600}>{p.label}</Typography>
                          <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{p.description}</Typography>
                        </Box>
                      )}
                    />
                  ))}
                </Box>
              </Box>
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, pl: 2 }}>
          {keys.size ? `${keys.size} yetki seçili` : 'En az bir yetki seçin'}
        </Typography>
        <Button onClick={onClose} disabled={save.isPending}>Vazgeç</Button>
        <Button variant="contained" disabled={!name.trim() || !keys.size || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Kaydediliyor' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
