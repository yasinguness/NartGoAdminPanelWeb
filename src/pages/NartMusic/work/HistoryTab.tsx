import { useQuery } from '@tanstack/react-query';
import { Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { musicService } from '../../../services/musicService';
import { fmtDateTime } from '../musicUi';

/** Denetim kaydı: kim, ne zaman, ne yaptı; hak ve yayın işlemlerinde gerekçe. */
const ACTION: Record<string, string> = {
  create: 'Ekledi', update: 'Düzenledi', delete: 'Sildi', archive: 'Arşivledi', unarchive: 'Arşivden çıkardı',
  credits: 'Emek verenleri düzenledi', publish: 'Yayına aldı', unpublish: 'Yayından kaldırdı', rollback: 'Önceki sürüme döndü',
  publish_lyrics: 'Sözü yayına aldı', unpublish_lyrics: 'Sözü yayından kaldırdı', upload: 'Dosya yükledi', retry: 'Yeniden dönüştürdü',
  link: 'Kaynak bağladı', unlink: 'Kaynak bağını kaldırdı', open: 'İtiraz kaydetti', decide: 'İtirazı karara bağladı',
};
const ENTITY: Record<string, string> = {
  work: 'Şarkı', recording: 'Kayıt', rights: 'Hak kaydı', source: 'Kaynak', dispute: 'İtiraz', media: 'Dosya', person: 'Kişi',
};
const ROLE: Record<string, string> = { admin: 'Yönetici', music_admin: 'Müzik yöneticisi', music_editor: 'Editör', rights_officer: 'Hak sorumlusu' };

export default function HistoryTab({ workId }: { workId: string }) {
  const { data = [], isLoading } = useQuery({ queryKey: ['music', 'audit', workId], queryFn: () => musicService.workAudit(workId) });
  if (isLoading) return <LinearProgress />;
  if (!data.length) return <Typography color="text.secondary">Henüz kayıt yok.</Typography>;
  return (
    <Paper variant="outlined">
      <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
        {data.map((e) => (
          <Box key={e.id} sx={{ px: 2.5, py: 1.5 }}>
            <Typography variant="body2">
              <b>{ENTITY[e.entityType] ?? e.entityType}</b>: {ACTION[e.action] ?? e.action}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {fmtDateTime(e.at)} · {e.actorRole ? ROLE[e.actorRole] ?? e.actorRole : ''} ({e.actorId.slice(0, 8)})
            </Typography>
            {e.note ? <Typography variant="body2" sx={{ mt: 0.5 }}>Gerekçe: {e.note}</Typography> : null}
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
