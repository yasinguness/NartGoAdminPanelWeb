import { Chip, type ChipProps } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import {
  musicService, MEDIA_STATUS_LABEL, RECORDING_STATUS_LABEL, RIGHTS_STATUS_LABEL, WORK_STATUS_LABEL,
  type MediaStatus, type RecordingStatus, type RightsStatus, type WorkStatus,
} from '../../services/musicService';

/** Ortak parçalar: yetenekler (sunucudan) ve durum çipleri. */

export function useMusicCaps() {
  const { data } = useQuery({ queryKey: ['music', 'overview'], queryFn: musicService.overview, staleTime: 60_000 });
  const caps = data?.capabilities ?? [];
  return { canEdit: caps.includes('edit'), canRights: caps.includes('rights'), canManage: caps.includes('manage') };
}

export function useDictionaries() {
  return useQuery({ queryKey: ['music', 'dictionaries'], queryFn: musicService.dictionaries, staleTime: 10 * 60_000 });
}

const workColor: Record<WorkStatus, ChipProps['color']> = { draft: 'default', published: 'success', unpublished: 'warning', archived: 'default' };
const recColor: Record<RecordingStatus, ChipProps['color']> = { draft: 'default', in_review: 'info', published: 'success', unpublished: 'warning' };
const mediaColor: Record<MediaStatus, ChipProps['color']> = { pending: 'default', uploaded: 'info', processing: 'info', ready: 'success', failed: 'error' };
const rightsColor: Record<RightsStatus, ChipProps['color']> = {
  unknown: 'default', requested: 'info', granted: 'success', public_domain: 'success', own_production: 'success', rejected: 'error',
};

export const WorkStatusChip = ({ status }: { status: WorkStatus }) =>
  <Chip size="small" label={WORK_STATUS_LABEL[status] ?? status} color={workColor[status]} variant="outlined" />;
export const RecordingStatusChip = ({ status }: { status: RecordingStatus }) =>
  <Chip size="small" label={RECORDING_STATUS_LABEL[status] ?? status} color={recColor[status]} variant="outlined" />;
export const MediaStatusChip = ({ status }: { status?: MediaStatus }) =>
  status ? <Chip size="small" label={MEDIA_STATUS_LABEL[status] ?? status} color={mediaColor[status]} variant="outlined" /> : null;
export const RightsStatusChip = ({ status }: { status: RightsStatus }) =>
  <Chip size="small" label={RIGHTS_STATUS_LABEL[status] ?? status} color={rightsColor[status]} variant="outlined" />;

export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtDateTime = (iso?: string) =>
  (iso ? new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/** Kayıt türünün Türkçe adı; panelin her yerinde aynı. */
export const recordingKindLabel = (kind: 'original' | 'instrumental') => (kind === 'instrumental' ? 'Altyapı (karaoke)' : 'Şarkı kaydı');
/** "Sözlü kayıt, Köy kaydı (1968)" biçiminde kayıt adı. */
export const recordingLabel = (r: { kind: 'original' | 'instrumental'; titleNote?: string; year?: number }, withYear = true) =>
  `${recordingKindLabel(r.kind)}${r.titleNote ? `, ${r.titleNote}` : ''}${withYear && r.year ? ` (${r.year})` : ''}`;
