import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { musicError, musicService, type AuditEntry } from '../../../services/musicService';
import { clock, dayOf, dayTitle, Empty, Panel } from '../listening/parts';

/** Şarkı geçmişi: kim, ne zaman, ne yaptı; yayından kaldırmada gerekçe. Art arda aynı işlem tek satırda toplanır. */
const WHAT: Record<string, string> = {
  'work.create': 'Şarkıyı ekledi', 'work.update': 'Şarkı bilgilerini düzenledi', 'work.archive': 'Şarkıyı arşivledi',
  'work.unarchive': 'Şarkıyı arşivden çıkardı', 'work.visuals': 'Görselleri değiştirdi', 'work.credits': 'Emek verenleri düzenledi',
  'work.artists': 'Sanatçıyı değiştirdi', 'work.lyric_default': 'Esas söz sürümünü değiştirdi',
  'work.publish_lyrics': 'Sözü yayına aldı', 'work.unpublish_lyrics': 'Sözü yayından kaldırdı',
  'recording.create': 'Ses kaydı ekledi', 'recording.update': 'Ses kaydını düzenledi', 'recording.delete': 'Ses kaydını sildi',
  'recording.credits': 'Kaydın emek verenlerini düzenledi', 'recording.publish': 'Ses kaydını yayına aldı',
  'recording.unpublish': 'Ses kaydını yayından kaldırdı', 'recording.rollback': 'Önceki yayına döndü',
  'recording.timing': 'Söz zamanlamasını düzenledi', 'recording.timing_auto': 'Sözleri otomatik zamanladı',
  'recording.timing_previewed': 'Zamanlamayı onayladı', 'recording.lyrics_find': 'Söz arattı',
  'lyric_version.create': 'Söz sürümü ekledi', 'lyric_version.update': 'Söz sürümünün adını değiştirdi', 'lyric_version.lines': 'Sözleri düzenledi',
  'lyric_version.base_script': 'Sözün ana yazısını değiştirdi', 'lyric_version.approve': 'Sözü gözden geçirdi',
  'lyric_version.unapprove': 'Sözün gözden geçirme işaretini kaldırdı',
};
const ROLE: Record<string, string> = { admin: 'Yönetici', music_admin: 'Müzik yöneticisi', music_editor: 'Editör', rights_officer: 'Yayın sorumlusu', music_panel: 'NartMusic yetkilisi' };
const SUBJECT: Record<string, string> = { work: 'Şarkıda', recording: 'Ses kaydında', lyric_version: 'Sözde' };

const what = (e: AuditEntry) => WHAT[`${e.entityType}.${e.action}`] ?? `${SUBJECT[e.entityType] ?? 'Şarkıda'} değişiklik yaptı`;
const who = (e: AuditEntry) => e.actorName || (e.actorRole && ROLE[e.actorRole]) || 'Adı bilinmiyor';

type Row = { first: AuditEntry; count: number };
type Day = { key: string; at: string; rows: Row[] };

function group(entries: AuditEntry[]): Day[] {
  const days: Day[] = [];
  entries.forEach((e) => {
    const key = dayOf(e.at);
    let day = days[days.length - 1];
    if (day?.key !== key) { day = { key, at: e.at, rows: [] }; days.push(day); }
    const last = day.rows[day.rows.length - 1];
    if (last && !e.note && !last.first.note && last.first.actorId === e.actorId && what(last.first) === what(e)) last.count += 1;
    else day.rows.push({ first: e, count: 1 });
  });
  return days;
}

export default function HistoryTab({ workId }: { workId: string }) {
  const { data = [], isLoading, error, refetch } = useQuery({ queryKey: ['music', 'audit', workId], queryFn: () => musicService.workAudit(workId) });
  if (isLoading) return <Skeleton variant="rounded" height={240} sx={{ maxWidth: 860 }} />;
  if (error) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Yeniden Dene</Button>}>{musicError(error, 'Geçmiş alınamadı')}</Alert>;
  return (
    <Box sx={{ maxWidth: 860 }}>
      <Panel title="Geçmiş" note="Bu şarkıda yapılan son 100 işlem." flush>
        {data.length === 0 ? <Empty>Henüz işlem yok.</Empty> : group(data).map((day) => (
          <Box key={day.key} component="section">
            <Typography variant="body2" component="h3" fontWeight={600} color="text.secondary" sx={{ px: 2.5, py: 1, bgcolor: 'action.hover' }}>{dayTitle(day.at)}</Typography>
            {day.rows.map(({ first: e, count }, i) => (
              <Stack key={e.id} direction="row" spacing={2} sx={{ px: 2.5, py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
                <Typography variant="body2" color="text.secondary" sx={{ width: 44, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{clock(e.at)}</Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2">{what(e)}{count > 1 ? ` (${count} kez)` : ''}</Typography>
                  {e.note ? <Typography variant="body2" color="text.secondary">Gerekçe: {e.note}</Typography> : null}
                </Box>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: '40%' }}>{who(e)}</Typography>
              </Stack>
            ))}
          </Box>
        ))}
      </Panel>
    </Box>
  );
}
