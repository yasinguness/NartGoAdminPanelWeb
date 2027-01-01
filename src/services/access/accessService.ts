import { api } from '../api';

/** Rol ve yetki yönetimi; yalnız tam yönetici. docs/plan/nartgo-rol-yetki-yonetimi.md */
export interface PermissionInfo { key: string; group: string; label: string; description: string }
export interface ReadyRoleInfo { key: string; label: string; description: string; assignable: boolean; permissions: string[] }
export interface AccessCatalog { permissions: PermissionInfo[]; readyRoles: ReadyRoleInfo[] }
export interface PanelRole {
  id: string; name: string; description?: string | null; permissions: string[];
  memberCount: number; updatedAt?: string; updatedBy?: string | null;
}
export interface AccessPerson { userId: string; name: string; email: string; imageUrl?: string | null }
export interface AccessMember extends AccessPerson { status: string; roles: string[]; readyRoles: string[]; syncPending: boolean }
export interface PersonAccess {
  userId: string; name: string; email: string; canSignIn: boolean;
  roles: string[]; readyRoles: string[]; permissions: string[]; syncPending: boolean;
}
export type RoleInput = { name: string; description: string; permissions: string[] };

const BASE = '/auth/admin/access';

export const accessService = {
  catalog: () => api.get<AccessCatalog>(`${BASE}/catalog`).then((r) => r.data),
  roles: () => api.get<PanelRole[]>(`${BASE}/roles`).then((r) => r.data),
  createRole: (body: RoleInput) => api.post(`${BASE}/roles`, body),
  updateRole: (id: string, body: RoleInput) => api.put(`${BASE}/roles/${id}`, body),
  deleteRole: (id: string) => api.delete(`${BASE}/roles/${id}`),
  members: () => api.get<AccessMember[]>(`${BASE}/members`).then((r) => r.data),
  people: (q: string) => api.get<AccessPerson[]>(`${BASE}/people`, { params: { q } }).then((r) => r.data),
  person: (userId: string) => api.get<PersonAccess>(`${BASE}/users/${userId}`).then((r) => r.data),
  setPerson: (userId: string, body: { roles: string[]; readyRoles: string[] }) =>
    api.put<PersonAccess>(`${BASE}/users/${userId}`, body).then((r) => r.data),
};

/** Sunucunun gerekçesi ("Son yöneticinin rolü alınamaz." gibi) ekranda aynen okunur. */
export const accessError = (e: unknown): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message
  ?? (e as Error)?.message ?? 'İşlem tamamlanamadı.';
