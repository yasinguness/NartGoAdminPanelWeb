import { Chip, type ChipProps } from '@mui/material';
import { useRole } from '../../hooks/useRole';
import { useQuery } from '@tanstack/react-query';
import {
  musicService, MEDIA_STATUS_LABEL, RECORDING_STATUS_LABEL, WORK_STATUS_LABEL,
  type MediaStatus, type MissingKind, type RecordingStatus, type WorkStatus,
} from '../../services/musicService';

/** Ortak parçalar: yetkiler ve durum çipleri. */

/** Hangi düğmenin kime açık olduğu; sunucudaki `MusicRoles` ile aynı ayrım. */
export function useMusicCaps() {
  const { can, hasRole } = useRole();
  const canSongs = can('music.songs.edit'), canLyrics = can('music.lyrics.edit'), canCatalog = can('music.catalog.edit');
  const canDelete = can('music.delete');
  return {
    canSongs, canLyrics, canCatalog,
    canApprove: can('music.lyrics.approve'),
    canPublish: can('music.publish'),
    canCommunity: can('music.community'),
    canSettings: can('music.settings'),
    /** Uygulamada önce hangi yazının görüneceği; editör de değiştirir. */
    canPrimaryScript: can('music.settings') || hasRole('MUSIC_EDITOR'),
    /** Albüme toplu şarkı aktarma iki işi birden yapar. */
    canAlbumUpload: canSongs && canCatalog,
    canSources: can('music.songs.edit', 'music.lyrics.edit', 'music.rights'),
    // Silme, o bölümü düzenleme yetkisiyle birlikte geçerlidir.
    canDeleteSongs: canDelete && canSongs, canDeleteLyrics: canDelete && canLyrics, canDeleteCatalog: canDelete && canCatalog,
    /** Dinlenme özeti: hazır müzik rolleri ya da dinleme yetkisi. */
    canSeeListening: can('music.listening') || hasRole('MUSIC_EDITOR', 'RIGHTS_OFFICER'),
    /** Kişi kişi dinleme verisi. */
    canSeeListeners: can('music.listening'),
  };
}

export function useDictionaries() {
  return useQuery({ queryKey: ['music', 'dictionaries'], queryFn: musicService.dictionaries, staleTime: 10 * 60_000 });
}

/** Eksik süzgeçleri; Şarkılar ve Genel Bakış'ta aynı sıra ve ad. */
export const MISSING: { kind: MissingKind; label: string; todo: string }[] = [
  { kind: 'artist', label: 'Sanatçı Yok', todo: 'şarkının sanatçısı girilmemiş.' },
  { kind: 'cover', label: 'Kapak Yok', todo: 'şarkının kapağı yok.' },
  { kind: 'ethnos', label: 'Halk Belirtilmedi', todo: 'şarkının halkı belirtilmemiş.' },
  { kind: 'audio', label: 'Ses Yok', todo: 'şarkının hazır sesi yok.' },
  { kind: 'lyrics', label: 'Söz Yok', todo: 'şarkının sözü yok.' },
  { kind: 'lyrics_unpublished', label: 'Söz Yayında Değil', todo: 'şarkının sözü girilmiş ama yayında değil.' },
];

export function useMissingCounts() {
  return useQuery({ queryKey: ['music', 'works-missing'], queryFn: musicService.missingCounts });
}

const workColor: Record<WorkStatus, ChipProps['color']> = { draft: 'default', published: 'success', unpublished: 'warning', archived: 'default' };
const recColor: Record<RecordingStatus, ChipProps['color']> = { draft: 'default', in_review: 'info', published: 'success', unpublished: 'warning' };
const mediaColor: Record<MediaStatus, ChipProps['color']> = { pending: 'default', uploaded: 'info', processing: 'info', ready: 'success', failed: 'error' };

export const WorkStatusChip = ({ status }: { status: WorkStatus }) =>
  <Chip size="small" label={WORK_STATUS_LABEL[status] ?? status} color={workColor[status]} variant="outlined" />;
export const RecordingStatusChip = ({ status }: { status: RecordingStatus }) =>
  <Chip size="small" label={RECORDING_STATUS_LABEL[status] ?? status} color={recColor[status]} variant="outlined" />;
export const MediaStatusChip = ({ status }: { status?: MediaStatus }) =>
  status ? <Chip size="small" label={MEDIA_STATUS_LABEL[status] ?? status} color={mediaColor[status]} variant="outlined" /> : null;

export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtDateTime = (iso?: string) =>
  (iso ? new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/** Şarkı silme onayı; panelin her yerinde aynı. */
export const deleteWorkMessage = (title: string, live: boolean) =>
  `"${title}" ses dosyası, sözleri ve dinlenme sayılarıyla kalıcı olarak silinecek. ${live ? 'Şarkı şu an yayında; dinleyiciler de artık göremez. ' : ''}Albümlerden ve çalma listelerinden de çıkar. Bu işlem geri alınamaz.`;

/** Kayıt türünün Türkçe adı; panelin her yerinde aynı. */
export const recordingKindLabel = (kind: 'original' | 'instrumental') => (kind === 'instrumental' ? 'Altyapı (karaoke)' : 'Şarkı kaydı');
/** "Sözlü kayıt, Köy kaydı (1968)" biçiminde kayıt adı. */
export const recordingLabel = (r: { kind: 'original' | 'instrumental'; titleNote?: string; year?: number }, withYear = true) =>
  `${recordingKindLabel(r.kind)}${r.titleNote ? `, ${r.titleNote}` : ''}${withYear && r.year ? ` (${r.year})` : ''}`;
