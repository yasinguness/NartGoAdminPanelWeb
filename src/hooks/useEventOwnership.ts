import { useMemo } from 'react';
import { useRole } from './useRole';
import { useAuthStore } from '../store/authStore';
import { EventResponseDTO } from '../types/events/eventModel';

/**
 * Kullanıcının bir etkinlikte admin veya organizatör sahibi olup olmadığını kontrol eder.
 *
 * - Admin her etkinlikte full access
 * - Panelden "Etkinlikler" yetkisi alan kişi bütün etkinlikleri görür; yönetme yetkisi varsa düzenler
 * - Event Organizator sadece kendi etkinliklerinde full access
 * - Diğer roller → read-only (veya tamamen yasak, çağırana göre)
 */
export function useEventOwnership(event: EventResponseDTO | null | undefined) {
  const { isAdmin, isOrganizer, can } = useRole();
  const sees = can('events.view'), manages = can('events.manage');
  const currentUser = useAuthStore(s => s.user);

  return useMemo(() => {
    if (!event) {
      return {
        isOwner: false,
        canView: false,
        canEdit: false,
        canDelete: false,
        canManage: false,
      };
    }

    // Sunucu listeyi düzenleyen e-postasıyla da eşleştirir; eski kayıtlarda kimlik farklı olabilir.
    const sameEmail = !!currentUser?.email && !!event.organizerEmail
      && currentUser.email.toLowerCase() === event.organizerEmail.toLowerCase();
    const isOwner = (!!currentUser?.id && currentUser.id === event.organizerId) || sameEmail;
    const canManage = manages || (isOrganizer && isOwner);

    return {
      isOwner,
      canView: sees || isOwner,
      canEdit: canManage,
      canDelete: isAdmin, // Silme sadece admin
      canManage,
    };
  }, [event, isAdmin, isOrganizer, sees, manages, currentUser?.id, currentUser?.email]);
}
