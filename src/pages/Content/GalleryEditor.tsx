/**
 * Galeri türündeki makalenin görselleri: çoklu yükleme, sıralama, kaldırma.
 * Görseller makaleye bağlı kayıtlardır (article_media); bu yüzden önce taslak kaydedilmiş olmalı.
 */
import { useRef, useState } from 'react';
import { Box, Button, IconButton, LinearProgress, Paper, Stack, Tooltip, Typography } from '@mui/material';
import {
  AddPhotoAlternate as AddPhotoIcon, ArrowUpward as UpIcon, ArrowDownward as DownIcon, DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { articleService } from '../../services/article/articleService';
import type { ArticleMediaDto } from '../../types/article/articleModel';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

interface Props {
  articleId?: string;
  media: ArticleMediaDto[];
  onChange: (media: ArticleMediaDto[]) => void;
  uploadImage: (file: File, pathPrefix: string) => Promise<string>;
}

export default function GalleryEditor({ articleId, media, onChange, uploadImage }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!articleId) {
    return (
      <Paper elevation={0} sx={{ mt: 1.5, p: 3, borderRadius: 3, border: '2px dashed', borderColor: 'divider', textAlign: 'center' }}>
        <AddPhotoIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
        <Typography variant="body2" fontWeight={600} color="text.secondary">Galeri görselleri</Typography>
        <Typography variant="caption" color="text.secondary">Görsel eklemek için önce taslağı kaydedin.</Typography>
      </Paper>
    );
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    let list = [...media];
    const all = Array.from(files);
    for (let i = 0; i < all.length; i++) {
      const file = all[i];
      if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_SIZE_BYTES) {
        enqueueSnackbar(`${file.name}: yalnız 10 MB'a kadar görsel yüklenebilir`, { variant: 'warning' });
        continue;
      }
      setBusy(`${i + 1} / ${all.length} yükleniyor`);
      try {
        const url = await uploadImage(file, 'articles/gallery');
        const res = await articleService.addMedia(articleId, url);
        const created = (res?.data ?? res) as ArticleMediaDto;
        list = [...list, created];
        onChange(list);
      } catch {
        enqueueSnackbar(`${file.name} yüklenemedi`, { variant: 'error' });
      }
    }
    setBusy(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const move = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= media.length) return;
    const next = [...media];
    [next[index], next[target]] = [next[target], next[index]];
    const previous = media;
    onChange(next);
    try {
      onChange(await articleService.reorderMedia(articleId, next.map(m => m.id)));
    } catch {
      onChange(previous);
      enqueueSnackbar('Sıra kaydedilemedi', { variant: 'error' });
    }
  };

  const remove = async (item: ArticleMediaDto) => {
    try {
      await articleService.deleteMedia(articleId, item.id);
      onChange(media.filter(m => m.id !== item.id).map((m, i) => ({ ...m, orderIndex: i })));
    } catch {
      enqueueSnackbar('Görsel kaldırılamadı', { variant: 'error' });
    }
  };

  return (
    <Paper elevation={0} sx={{ mt: 1.5, p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Typography variant="body2" fontWeight={700}>Galeri görselleri ({media.length})</Typography>
        <Button size="small" variant="outlined" startIcon={<AddPhotoIcon />} disabled={!!busy}
          onClick={() => inputRef.current?.click()} sx={{ textTransform: 'none', fontWeight: 600 }}>
          Görsel ekle
        </Button>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => handleFiles(e.target.files)} />
      </Stack>
      {busy && (
        <Box mb={1.5}>
          <LinearProgress />
          <Typography variant="caption" color="text.secondary">{busy}</Typography>
        </Box>
      )}
      {media.length === 0 ? (
        <Typography variant="caption" color="text.secondary">Henüz görsel yok. Birden fazla görsel seçebilirsiniz.</Typography>
      ) : (
        <Stack spacing={1}>
          {media.map((item, i) => (
            <Stack key={item.id} direction="row" spacing={1.5} alignItems="center"
              sx={{ p: 1, borderRadius: 2, bgcolor: '#F9FAFB' }}>
              <Typography variant="caption" color="text.secondary" sx={{ width: 20, textAlign: 'right' }}>{i + 1}</Typography>
              <Box component="img" src={item.mediaUrl} alt={item.caption || ''}
                sx={{ width: 72, height: 54, objectFit: 'cover', borderRadius: 1 }} />
              <Typography variant="caption" sx={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.caption || item.mediaUrl.split('/').pop()}
              </Typography>
              <Tooltip title="Yukarı taşı"><span>
                <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)}><UpIcon fontSize="small" /></IconButton>
              </span></Tooltip>
              <Tooltip title="Aşağı taşı"><span>
                <IconButton size="small" disabled={i === media.length - 1} onClick={() => move(i, 1)}><DownIcon fontSize="small" /></IconButton>
              </span></Tooltip>
              <Tooltip title="Kaldır">
                <IconButton size="small" onClick={() => remove(item)}><DeleteIcon fontSize="small" /></IconButton>
              </Tooltip>
            </Stack>
          ))}
        </Stack>
      )}
    </Paper>
  );
}
