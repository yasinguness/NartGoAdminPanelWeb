import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Skeleton, Stack, Typography } from '@mui/material';
import { accessService, type AccessCatalog, type PanelRole, type PermissionInfo } from '../../services/access/accessService';

export const ACCESS_KEY = ['panel-access'] as const;

export const useCatalog = () =>
  useQuery({ queryKey: [...ACCESS_KEY, 'catalog'], queryFn: accessService.catalog, staleTime: 60 * 60_000 });
export const usePanelRoles = () =>
  useQuery({ queryKey: [...ACCESS_KEY, 'roles'], queryFn: accessService.roles, staleTime: 30_000 });

/** Katalog sırası korunarak bölüm bölüm yetkiler. */
export function groupPermissions(list: PermissionInfo[]): [string, PermissionInfo[]][] {
  const groups = new Map<string, PermissionInfo[]>();
  list.forEach((p) => groups.set(p.group, [...(groups.get(p.group) ?? []), p]));
  return [...groups];
}

export const viewOf = (key: string) => (key.endsWith('.manage') ? key.replace(/\.manage$/, '.view') : null);

/** Seçilen rollerin toplam yetkisi; yönetme yetkisi görmeyi de içerir. */
export function totalPermissions(catalog: AccessCatalog, roles: PanelRole[], roleIds: string[], readyKeys: string[]): Set<string> {
  const keys = [
    ...roles.filter((r) => roleIds.includes(r.id)).flatMap((r) => r.permissions),
    ...catalog.readyRoles.filter((r) => readyKeys.includes(r.key)).flatMap((r) => r.permissions),
  ];
  return new Set(keys.flatMap((k) => { const v = viewOf(k); return v ? [k, v] : [k]; }));
}

/** "Bu kişi panelde ne yapabilir" listesi. */
export function AbilityList({ catalog, keys }: { catalog: AccessCatalog; keys: Set<string> }) {
  const groups = useMemo(() => groupPermissions(catalog.permissions.filter((p) => keys.has(p.key))), [catalog, keys]);
  if (!groups.length) return <Typography variant="body2" color="text.secondary">Panelde açabileceği bir bölüm yok.</Typography>;
  return (
    <Stack spacing={1.5}>
      {groups.map(([group, list]) => (
        <Box key={group}>
          <Typography variant="body2" fontWeight={700}>{group}</Typography>
          <Typography variant="body2" color="text.secondary">
            {/* Yönetme yetkisi varken aynı bölümün görme yetkisi ayrıca yazılmaz. */}
            {list.filter((p) => !list.some((x) => viewOf(x.key) === p.key)).map((p) => p.label).join(', ')}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}

export const Rows = ({ n = 5 }: { n?: number }) => (
  <Box sx={{ p: 2 }}>{Array.from({ length: n }, (_, i) => <Skeleton key={i} height={48} />)}</Box>
);
