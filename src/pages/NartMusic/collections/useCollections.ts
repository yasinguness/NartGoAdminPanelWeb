import { useQuery } from '@tanstack/react-query';
import { musicService } from '../../../services/musicService';

/** Bütün albümler, listeler ve halk sayfaları; panelin her yerinde aynı önbellek. */
export const useCollections = () => useQuery({ queryKey: ['music', 'collections'], queryFn: musicService.collections });
