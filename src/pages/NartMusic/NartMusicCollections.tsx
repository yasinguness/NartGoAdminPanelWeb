import { Navigate, useSearchParams } from 'react-router-dom';
import { LinearProgress } from '@mui/material';
import { useCollections } from './collections/useCollections';
import { collectionHref } from './collections/collectionModel';

/** Eski adres (`/music/collections?liste=`): kayıtlı bağlantılar albümün ya da listenin kendi sayfasına gider. */
export default function NartMusicCollections() {
  const [params] = useSearchParams();
  const id = params.get('liste');
  const { data, isLoading } = useCollections();
  if (id && isLoading) return <LinearProgress />;
  const found = data?.find((c) => c.id === id);
  return <Navigate to={found ? collectionHref(found) : '/music/albums'} replace />;
}
