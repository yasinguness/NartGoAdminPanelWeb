import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Avatar, Box, Button, Chip, Divider, Drawer, IconButton, Skeleton, Stack, Typography } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { UserOverview, UserRow, userSearchService } from '../../services/user/userSearchService';
import { AGE_LABEL, TYPE_LABEL } from './userFilters';
import { ProfileBar, StatusBadge } from './userUi';
import { initials, loginAccountLabel, timeAgo } from './userFormat';

/** Kullanıcı listesinde satıra tıklayınca açılan özet. Liste yerinde kalır; tam sayfa düğmeyle açılır. */
export default function UserPeek({ row, detailHref, onClose, onNotify, onTag, onBlock, onUnblock }: {
  row: UserRow | null;
  detailHref: (id: string) => string;
  onClose: () => void;
  onNotify: (r: UserRow) => void;
  onTag: (r: UserRow) => void;
  onBlock: (r: UserRow) => void;
  onUnblock: (r: UserRow) => void;
}) {
  const [o, setO] = useState<UserOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const id = row?.id;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setO(null);
    setFailed(false);
    userSearchService.overview(id)
      .then((v) => { if (alive) setO(v); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id]);

  const village = row?.village
    ? `${row.village.name}${row.village.district ? `, ${row.village.district}` : ''}${row.village.province ? `, ${row.village.province}` : ''}`
    : row?.hometownCity || 'Seçilmemiş';
  const wait = <Skeleton width={90} />;
  const late = (v: React.ReactNode) => (o ? v : failed ? 'Alınamadı' : wait);

  const facts: [string, React.ReactNode][] = row ? [
    ['Hesap türü', TYPE_LABEL[row.accountType] ?? row.accountType ?? '-'],
    ['Köyü', village],
    ['Sülalesi', late(o?.familyName || 'Eklenmemiş')],
    ['Yaşadığı il', row.currentCity || 'Bilinmiyor'],
    ['Yaş aralığı', AGE_LABEL[row.ageBand] ?? row.ageBand],
    ['Telefon', late(o?.phoneMasked || 'Yok')],
    ['Giriş hesabı', late(loginAccountLabel(o?.identityProvider))],
    ['Son giriş', timeAgo(row.lastLoginAt)],
    ['Giriş sayısı', late(o?.loginCount.toLocaleString('tr-TR'))],
    ['Puan', late(o?.points.toLocaleString('tr-TR'))],
    ['Kayıt tarihi', row.createdAt ? new Date(row.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'],
  ] : [];

  return (
    <Drawer anchor="right" open={!!row} onClose={onClose} PaperProps={{ sx: { width: 400, maxWidth: '100%' } }}>
      {row && (
        <>
          <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ p: 2.5, pb: 2 }}>
            <Avatar src={row.imageUrl ?? undefined} alt="" sx={{ width: 52, height: 52 }}>{initials(row.name || row.email) || undefined}</Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h2" sx={{ overflowWrap: 'anywhere', lineHeight: 1.3 }}>{row.name || 'Adı Yok'}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{row.email}</Typography>
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
                <StatusBadge status={row.status} />
                {o?.tags.map((t) => <Chip key={t} size="small" label={t} />)}
              </Stack>
            </Box>
            <IconButton aria-label="Özeti kapat" onClick={onClose}><CloseIcon /></IconButton>
          </Stack>
          <Divider />
          <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5, py: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
              <Typography variant="body2" color="text.secondary">Profil doluluğu</Typography>
              <ProfileBar value={row.profileScore} width={120} />
            </Stack>
            {facts.map(([l, v]) => (
              <Stack key={l} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 1, borderTop: 1, borderColor: 'divider' }}>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 'none' }}>{l}</Typography>
                <Typography variant="body2" component="div" fontWeight={600} sx={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{v}</Typography>
              </Stack>
            ))}
          </Box>
          <Divider />
          <Stack spacing={1} sx={{ p: 2.5 }}>
            <Button component={RouterLink} to={detailHref(row.id)} variant="contained" fullWidth>Kullanıcı Sayfasını Aç</Button>
            <Stack direction="row" spacing={1}>
              <Button data-admin variant="outlined" fullWidth onClick={() => onNotify(row)}>Bildirim Gönder</Button>
              <Button data-admin variant="outlined" fullWidth onClick={() => onTag(row)}>Etiketle</Button>
              {row.status === 'BLOCKED'
                ? <Button data-edit variant="outlined" fullWidth onClick={() => onUnblock(row)}>Engeli Kaldır</Button>
                : <Button data-edit variant="outlined" color="error" fullWidth onClick={() => onBlock(row)}>Engelle</Button>}
            </Stack>
          </Stack>
        </>
      )}
    </Drawer>
  );
}
