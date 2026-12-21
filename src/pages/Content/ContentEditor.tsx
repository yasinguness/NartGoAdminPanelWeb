import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  Box, Button, Chip, FormControl, Grid, InputLabel,
  MenuItem, Select, Stack, Switch, TextField, Typography, FormControlLabel,
  IconButton, LinearProgress, Divider, Paper, alpha,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert,
} from '@mui/material';
import {
  Save as SaveIcon, Publish as PublishIcon, ArrowBack as BackIcon,
  Visibility as PreviewIcon, Close as CloseIcon,
  Edit as EditIcon, Check as CheckMarkIcon,
  FiberManualRecord as DotIcon,
  DesktopWindows as DesktopIcon,
  PhoneIphone as MobileIcon,
  AccessTime as ReadTimeIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useNavigate, useParams } from 'react-router-dom';
import { useArticleStore } from '../../store/article/articleStore';
import { articleService } from '../../services/article/articleService';
import { api } from '../../services/api';
import {
  ArticleCategory, ArticleType, ArticleStatus,
  CATEGORY_LABELS, TYPE_LABELS,
} from '../../types/article/articleModel';
import type { ArticleCreateRequest, ArticleDto, ArticleMediaDto } from '../../types/article/articleModel';
import RichContentEditor, { RichContentRenderer } from '../../components/RichContentEditor';
import RichTextInput from '../../components/RichTextInput';
import CoverImageEditor from '../../components/CoverImageEditor';
import OptionalImageCropDialog from '../../components/OptionalImageCropDialog';
import type { ContentBlock } from '../../types/notification.types';
import { useRole } from '../../hooks/useRole';
import {
  slugify, buildUploadPath, sanitizeHtml, isDataUrl, looksLikeHtml, htmlToBlocks, blocksToHtml, blocksToPlainText,
  hasMeaningfulBlockContent,
} from './contentEditorUtils';
import {
  contentEditPath, saveLocalDraft, loadLocalDraft, clearLocalDraft, draftDiffers, isStaleVersionError, htmlToBlocksIssue, ARTICLES_HOME,
} from './contentDraft';
import type { LocalDraft } from './contentDraft';
import GalleryEditor from './GalleryEditor';

const initialForm: ArticleCreateRequest = {
  title: '', slug: '', summary: '', body: '',
  contentType: ArticleType.ARTICLE, category: ArticleCategory.CULTURE,
  coverMedia: undefined, author: '', tags: [],
  featured: false, breakingNews: false,
};

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
// ─── COMPONENT ──────────────────────────────────────
export default function ContentEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { createArticle, updateArticle } = useArticleStore();
  const { isEditorOnly, isOwner, userEmail } = useRole();

  const isEdit = !!id;
  const [form, setForm] = useState<ArticleCreateRequest>({ ...initialForm, author: userEmail || '' });
  const [richBlocks, setRichBlocks] = useState<ContentBlock[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [article, setArticle] = useState<ArticleDto | null>(null);
  const [autoSlug, setAutoSlug] = useState(true);
  const [editingSlug, setEditingSlug] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [cropDialogState, setCropDialogState] = useState<{ file: File; title: string } | null>(null);
  const [editorMode, setEditorMode] = useState<'blocks' | 'html'>('blocks');
  const [galleryMedia, setGalleryMedia] = useState<ArticleMediaDto[]>([]);
  /** Bu cihazda son otomatik taslak zamanı (sunucuya kayıt değil). */
  const [localSavedAt, setLocalSavedAt] = useState<number | null>(null);
  const [localSaveFailed, setLocalSaveFailed] = useState(false);
  /** Açılışta bulunan, sunucudakinden farklı yerel taslak. */
  const [recoveryDraft, setRecoveryDraft] = useState<LocalDraft | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const initialFormRef = useRef<string>('');
  const draftCheckedRef = useRef(false);
  const cropResolveRef = useRef<((file: File | null) => void) | null>(null);

  const useBlockEditor = form.contentType !== ArticleType.GALLERY;

  /** Bu cihazda kalan taslak açılan içerikten farklıysa kurtarma bandını gösterir (oturum başına bir kez). */
  const checkRecovery = useCallback((key: string | undefined, loaded: ArticleCreateRequest, blocks: ContentBlock[]) => {
    if (draftCheckedRef.current) return;
    draftCheckedRef.current = true;
    const draft = loadLocalDraft(key);
    if (draft && draftDiffers(draft, loaded, blocks)) setRecoveryDraft(draft);
    else if (draft) clearLocalDraft(key);
  }, []);

  const applyArticleToForm = useCallback((found: ArticleDto) => {
    if (isEditorOnly && !isOwner(found.author)) {
      enqueueSnackbar('Bu içeriği düzenleme yetkiniz yok', { variant: 'error' });
      navigate(ARTICLES_HOME);
      return false;
    }

    setArticle(found);
    setGalleryMedia([...(found.media || [])].sort((a, b) => a.orderIndex - b.orderIndex));
    const formData: ArticleCreateRequest = {
      title: found.title, slug: found.slug, summary: found.summary || '',
      body: found.body || '', contentType: found.contentType,
      category: found.category,
      coverMedia: found.coverMedia
        ? {
          originalUrl: found.coverMedia.originalUrl,
          width: found.coverMedia.width,
          height: found.coverMedia.height,
          mimeType: found.coverMedia.mimeType,
          alt: found.coverMedia.alt,
          focalPointX: found.coverMedia.focalPointX,
          focalPointY: found.coverMedia.focalPointY,
        }
        : undefined,
      author: found.author || '', tags: found.tags || [],
      featured: found.featured, breakingNews: found.breakingNews,
    };
    const nextBlocks = htmlToBlocks(found.body);
    // Normalize body through blocks→html round-trip to fix any double-escaped content
    if (nextBlocks.length > 0) {
      formData.body = blocksToHtml(nextBlocks);
    }
    setForm(formData);
    setRichBlocks(nextBlocks);
    const mode = formData.body && looksLikeHtml(formData.body) ? 'html' : 'blocks';
    setEditorMode(mode);
    setAutoSlug(false);
    initialFormRef.current = JSON.stringify({ form: formData, richBlocks: nextBlocks });
    checkRecovery(found.id, formData, nextBlocks);
    return true;
  }, [enqueueSnackbar, isEditorOnly, isOwner, navigate, checkRecovery]);

  // ─── LIFECYCLE ────────────────────────────────────
  useEffect(() => {
    if (isEdit && id) {
      // Always fetch the full article — the list endpoint omits `body`,
      // so using the router state article would leave the editor empty.
      loadArticle(id);
    } else {
      const blank = { ...initialForm, author: userEmail || '' };
      initialFormRef.current = JSON.stringify({ form: blank, richBlocks: [] });
      checkRecovery(undefined, blank, []);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  useEffect(() => {
    if (autoSlug && !isEdit) {
      setForm(prev => ({ ...prev, slug: slugify(prev.title) }));
    }
  }, [form.title, autoSlug, isEdit]);

  // Dirty tracking
  useEffect(() => {
    const current = JSON.stringify({ form, richBlocks });
    setIsDirty(current !== initialFormRef.current);
  }, [form, richBlocks]);

  // Otomatik taslak: değişiklik durunca 800 ms sonra bu cihaza yazılır; sunucuya yalnız düğmeyle kaydedilir.
  useEffect(() => {
    if (!isDirty || recoveryDraft) return;
    const t = window.setTimeout(() => {
      const at = saveLocalDraft(id, { baseVersion: article?.version ?? null, form, richBlocks, editorMode });
      setLocalSaveFailed(at == null);
      if (at != null) setLocalSavedAt(at);
    }, 800);
    return () => window.clearTimeout(t);
  }, [form, richBlocks, editorMode, isDirty, id, article?.version, recoveryDraft]);

  // Sunucu taslağı: yayında OLMAYAN kayıtlı makale 20 sn duraksamada sessizce sunucuya da yazılır, böylece
  // başka bilgisayardan açınca görünür. Yayındaki makaleye otomatik yazılmaz (okura yarım metin gitmesin).
  // Çakışmada (409) otomatik kayıt durur ve çakışma penceresi açılır; diğer hatalarda yerel taslak yeter.
  const latestRef = useRef('');
  latestRef.current = JSON.stringify({ form, richBlocks });
  const autoSavingRef = useRef(false);
  const [autoSaveStopped, setAutoSaveStopped] = useState(false);
  useEffect(() => {
    if (!isDirty || recoveryDraft || autoSaveStopped || !id || !article || article.status === ArticleStatus.PUBLISHED) return;
    const t = window.setTimeout(async () => {
      if (autoSavingRef.current || loading) return;
      const body = useBlockEditor && editorMode === 'blocks' ? blocksToHtml(richBlocks) : form.body;
      // validateForm uyarı gösterir; burada sessiz denetim: eksik ya da yüklenmemiş görselli metin sunucuya gitmez.
      if (!form.title.trim() || !body?.trim() || isDataUrl(form.coverMedia?.originalUrl)
        || richBlocks.some((b) => b.type === 'image' && isDataUrl(b.url))) return;
      const snapshot = latestRef.current;
      const payload = { ...form, body };
      autoSavingRef.current = true;
      try {
        const saved = await updateArticle(id, payload, article.version);
        if (saved) setArticle(saved);
        initialFormRef.current = snapshot;
        setLastSaved(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
        if (latestRef.current === snapshot) {
          clearLocalDraft(id);
          setLocalSavedAt(null);
          setIsDirty(false);
        }
      } catch (error) {
        if (isStaleVersionError(error)) {
          setAutoSaveStopped(true);
          handleSaveError(error, 'Kaydetme hatası');
        }
      } finally {
        autoSavingRef.current = false;
      }
    }, 20000);
    return () => window.clearTimeout(t);
    // handleSaveError ve updateArticle her çizimde yeni; zamanlayıcıyı yalnız içerik değişimi yeniler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, richBlocks, editorMode, isDirty, id, article?.version, article?.status, recoveryDraft, autoSaveStopped]);

  const restoreDraft = () => {
    if (!recoveryDraft) return;
    setForm(recoveryDraft.form);
    setRichBlocks(recoveryDraft.richBlocks);
    setEditorMode(recoveryDraft.editorMode);
    setAutoSlug(false);
    setRecoveryDraft(null);
    enqueueSnackbar('Bu cihazdaki taslak geri yüklendi. Kaydetmeyi unutmayın.', { variant: 'info' });
  };

  const discardDraft = () => {
    clearLocalDraft(id);
    setRecoveryDraft(null);
  };

  /** Sunucuya başarılı kayıttan sonra: yerel taslak silinir, sürüm ve başlangıç durumu güncellenir. */
  const markServerSaved = (saved: ArticleDto | undefined, payload: ArticleCreateRequest, key?: string) => {
    if (saved) setArticle(saved);
    clearLocalDraft(key);
    setLocalSavedAt(null);
    setLastSaved(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    setIsDirty(false);
    initialFormRef.current = JSON.stringify({ form: payload, richBlocks });
  };

  const handleSaveError = (error: unknown, fallback: string) => {
    if (isStaleVersionError(error)) {
      // Metin bu cihazda saklı kalsın: çakışma ekranından sonra kurtarma bandı geri getirir.
      saveLocalDraft(id, { baseVersion: article?.version ?? null, form, richBlocks, editorMode });
      setConflictOpen(true);
      return;
    }
    enqueueSnackbar(fallback, { variant: 'error' });
  };

  const copyMyText = async () => {
    const body = useBlockEditor && editorMode === 'blocks' ? blocksToHtml(richBlocks) : form.body || '';
    try {
      await navigator.clipboard.writeText(`${form.title}\n\n${form.summary || ''}\n\n${body}`);
      enqueueSnackbar('Metniniz panoya kopyalandı', { variant: 'success' });
    } catch {
      enqueueSnackbar('Panoya kopyalanamadı', { variant: 'error' });
    }
  };

  const openLatestVersion = () => {
    setConflictOpen(false);
    setAutoSaveStopped(false);
    if (!id) return;
    draftCheckedRef.current = false; // yeniden açılışta kurtarma bandı bu cihazdaki metni önerir
    loadArticle(id);
  };

  /** Blok ↔ HTML: içerik diğer moda taşınır; HTML kayıpsız bloka dönmüyorsa geçiş engellenir. */
  const switchEditorMode = (target: 'blocks' | 'html') => {
    if (target === editorMode) return;
    if (target === 'html') {
      updateField('body', blocksToHtml(richBlocks));
      setEditorMode('html');
      return;
    }
    const html = form.body || '';
    const issue = htmlToBlocksIssue(html);
    if (issue) {
      enqueueSnackbar(`${issue} İçerik kaybolmasın diye HTML modunda kalındı.`, { variant: 'warning' });
      return;
    }
    setRichBlocks(htmlToBlocks(html));
    setEditorMode('blocks');
  };

  // Browser close warning
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // ─── LOAD ─────────────────────────────────────────
  const loadArticle = useCallback(async (articleId: string) => {
    try {
      setLoading(true);
      const found = await articleService.getArticle(articleId);
      if (found) {
        applyArticleToForm(found);
      }
    } catch {
      enqueueSnackbar('İçerik yüklenemedi', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [applyArticleToForm, enqueueSnackbar]);

  // ─── VALIDATION ───────────────────────────────────
  const validateForm = (): boolean => {
    if (!form.title.trim()) {
      enqueueSnackbar('Başlık zorunludur', { variant: 'warning' });
      return false;
    }
    if (useBlockEditor && editorMode === 'blocks' && richBlocks.length === 0) {
      enqueueSnackbar('İçerik alanı boş bırakılamaz', { variant: 'warning' });
      return false;
    }
    if (useBlockEditor && editorMode === 'html' && !form.body?.trim()) {
      enqueueSnackbar('HTML içerik alanı boş bırakılamaz', { variant: 'warning' });
      return false;
    }
    if (isDataUrl(form.coverMedia?.originalUrl)) {
      enqueueSnackbar('Kapak görseli henüz yüklenmedi. Lütfen yeniden yükleyip URL oluşmasını bekleyin.', { variant: 'warning' });
      return false;
    }
    if (useBlockEditor && editorMode === 'blocks' && richBlocks.some((block) => block.type === 'image' && isDataUrl(block.url))) {
      enqueueSnackbar('İçerikte yüklenmemiş görsel var. Lütfen problemli görseli yeniden yükleyin.', { variant: 'warning' });
      return false;
    }
    return true;
  };

  // ─── SAVE AS DRAFT (stays on page) ────────────────
  const handleSaveDraft = async () => {
    if (!validateForm()) return;
    try {
      setLoading(true);
      const payload = {
        ...form,
        body: useBlockEditor && editorMode === 'blocks' ? blocksToHtml(richBlocks) : form.body,
      };
      if (isEdit && id) {
        const saved = await updateArticle(id, payload, article?.version);
        markServerSaved(saved, payload, id);
        enqueueSnackbar('Taslak kaydedildi', { variant: 'success' });
      } else {
        const created = await createArticle(payload);
        enqueueSnackbar('Taslak oluşturuldu', { variant: 'success' });
        if (created?.id) {
          markServerSaved(created, payload, undefined);
          draftCheckedRef.current = true; // az önce kaydedilen metin için kurtarma bandı açılmasın
          navigate(contentEditPath(created.id), { replace: true });
          return;
        }
      }
    } catch (error) {
      handleSaveError(error, 'Kaydetme hatası');
    } finally {
      setLoading(false);
    }
  };

  // ─── PUBLISH (confirm → save + publish → navigate) ─
  const handlePublish = async () => {
    if (!validateForm()) return;
    setShowPublishConfirm(true);
  };

  const handlePublishConfirmed = async () => {
    setShowPublishConfirm(false);
    try {
      setLoading(true);
      const payload = {
        ...form,
        body: useBlockEditor && editorMode === 'blocks' ? blocksToHtml(richBlocks) : form.body,
      };
      if (isEdit && id) {
        const saved = await updateArticle(id, payload, article?.version);
        markServerSaved(saved, payload, id);
        await articleService.publishArticle(id);
      } else {
        const created = await createArticle(payload);
        markServerSaved(created, payload, undefined);
        if (created?.id) await articleService.publishArticle(created.id);
      }
      enqueueSnackbar('İçerik yayınlandı', { variant: 'success' });
      navigate(ARTICLES_HOME);
    } catch (error) {
      handleSaveError(error, 'Yayınlama hatası');
    } finally {
      setLoading(false);
    }
  };

  // ─── ARCHIVE (unpublish) ───────────────────────────
  const handleArchive = async () => {
    if (!id) return;
    try {
      setLoading(true);
      // Save any pending changes first, then archive
      const payload = {
        ...form,
        body: useBlockEditor && editorMode === 'blocks' ? blocksToHtml(richBlocks) : form.body,
      };
      const saved = await updateArticle(id, payload, article?.version);
      markServerSaved(saved, payload, id);
      await articleService.archiveArticle(id);
      enqueueSnackbar('İçerik yayından kaldırıldı', { variant: 'success' });
      navigate(ARTICLES_HOME);
    } catch (error) {
      handleSaveError(error, 'Yayından kaldırma hatası');
    } finally {
      setLoading(false);
    }
  };


  // ─── TAGS ─────────────────────────────────────────
  const handleAddTag = (input?: string) => {
    const tag = (input || tagInput).trim();
    if (tag && !form.tags?.includes(tag) && (form.tags?.length || 0) < 10) {
      setForm({ ...form, tags: [...(form.tags || []), tag] });
      setTagInput('');
    }
  };

  // ─── IMAGE UPLOAD ─────────────────────────────────
  const closeCropDialog = useCallback((file: File | null) => {
    cropResolveRef.current?.(file);
    cropResolveRef.current = null;
    setCropDialogState(null);
  }, []);

  const requestOptionalCrop = useCallback((file: File) => {
    return new Promise<File | null>((resolve) => {
      cropResolveRef.current = resolve;
      setCropDialogState({ file, title: 'Kapak görseli' });
    });
  }, []);

  // ─── BACK HANDLER ─────────────────────────────────
  const handleBack = () => {
    if (isDirty) { setLeaveDialogOpen(true); return; }
    navigate(ARTICLES_HOME);
  };

  const updateField = useCallback(<K extends keyof ArticleCreateRequest>(key: K, value: ArticleCreateRequest[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  }, []);

  const uploadImage = useCallback(async (file: File, pathPrefix: string, onProgress?: (progress: number) => void) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('path', buildUploadPath(pathPrefix, file));
    const response = await api.post('/media/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (event.total && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      },
    });
    const url = response.data?.data?.cdnUrl
      || response.data?.data?.originalUrl
      || response.data?.data?.url
      || response.data?.data?.mediaUrl;
    if (!url) throw new Error('Upload response missing url');
    return url as string;
  }, []);

  const handleCoverUpload = useCallback(async (file: File, onProgress: (p: number) => void) => {
    const url = await uploadImage(file, 'articles/covers', onProgress);
    enqueueSnackbar('Görsel yüklendi', { variant: 'success' });
    return url;
  }, [uploadImage, enqueueSnackbar]);

  const handleBlockImageUpload = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_SIZE_BYTES) return null;

    const preparedFile = await requestOptionalCrop(file);
    if (!preparedFile) return null;

    try {
      const url = await uploadImage(preparedFile, 'articles/content');
      enqueueSnackbar('İçerik görseli yüklendi', { variant: 'success' });
      return url;
    } catch {
      enqueueSnackbar('İçerik görseli yüklenemedi. Bloka eklenmedi, lütfen tekrar deneyin.', { variant: 'error' });
      return null;
    }
  }, [enqueueSnackbar, requestOptionalCrop, uploadImage]);

  // ─── COMPUTED ─────────────────────────────────────
  const wordCount = useMemo(() => {
    const sourceText = useBlockEditor && editorMode === 'blocks'
      ? blocksToPlainText(richBlocks)
      : (form.body || '').replace(/<[^>]*>/g, ' ');
    const text = sourceText.split(/\s+/).filter(w => w.length > 0);
    return text.length;
  }, [form.body, richBlocks, form.contentType, editorMode]);
  const readTime = Math.max(1, Math.ceil(wordCount / 200));
  const titleLen = form.title?.length || 0;
  const summaryLen = form.summary?.length || 0;
  const seoTitleOk = titleLen >= 30 && titleLen <= 60;
  const seoDescOk = summaryLen >= 50 && summaryLen <= 160;
  const normalizedHtmlBody = useMemo(() => sanitizeHtml(form.body || ''), [form.body]);
  const previewBlocks = useMemo(
    () => (useBlockEditor && editorMode === 'blocks' ? richBlocks : htmlToBlocks(normalizedHtmlBody)),
    [editorMode, normalizedHtmlBody, richBlocks, useBlockEditor],
  );
  const hasPreviewContent = useMemo(() => {
    return Boolean(
      form.title?.trim()
      || form.summary?.trim()
      || form.coverMedia?.originalUrl?.trim()
      || hasMeaningfulBlockContent(previewBlocks),
    );
  }, [form.coverMedia?.originalUrl, form.summary, form.title, previewBlocks]);
  // ─── RENDER ───────────────────────────────────────
  return (
    <Box sx={{ bgcolor: '#f8fafc', minHeight: '100vh', pb: 8 }}>
      {loading && <LinearProgress sx={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999 }} />}

      {/* ═══ TOP BAR ═══ */}
      <Box sx={{ bgcolor: 'background.paper', borderBottom: '0.5px solid', borderColor: 'divider', px: 4, py: 1.5, position: 'sticky', top: 0, zIndex: 10 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={2} alignItems="center">
            <Button variant="outlined" startIcon={<BackIcon />} onClick={handleBack}
              sx={{ borderRadius: 2, textTransform: 'none', px: 2, borderColor: 'divider', color: 'text.primary', fontWeight: 600, fontSize: 13 }}>
              Geri
            </Button>
            <Box>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="subtitle1" fontWeight={800}>{isEdit ? 'İçeriği Düzenle' : 'Yeni İçerik'}</Typography>
                {isDirty && (
                  <Typography variant="caption" sx={{ color: '#D97706', fontWeight: 600, fontSize: 11, display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <DotIcon sx={{ fontSize: 8 }} /> Sunucuya kaydedilmedi
                  </Typography>
                )}
              </Stack>
              <Typography variant="caption" color={localSaveFailed ? 'error' : 'text.secondary'}>
                {loading ? 'Kaydediliyor…'
                  : isDirty && localSaveFailed ? 'Bu cihazda saklanamadı, kaydetmeden çıkmayın'
                  : isDirty && localSavedAt ? `Bu cihazda saklandı ${new Date(localSavedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                  : lastSaved ? `Sunucuya kaydedildi ${lastSaved}` : ''}
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" startIcon={<PreviewIcon />} onClick={() => setShowPreview(true)}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600, fontSize: 13, borderColor: '#D1D5DB', color: '#374151' }}>
              Önizle
            </Button>
            {article?.status === ArticleStatus.PUBLISHED ? (
              <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveDraft}
                sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, fontSize: 13, px: 3, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
                Değişiklikleri Kaydet
              </Button>
            ) : (
              <>
                <Button variant="outlined" startIcon={<SaveIcon />} onClick={handleSaveDraft}
                  sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600, fontSize: 13, bgcolor: '#F3F4F6', color: '#374151', borderColor: '#D1D5DB' }}>
                  Taslak Kaydet
                </Button>
                <Button variant="contained" startIcon={<PublishIcon />} onClick={handlePublish}
                  sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, fontSize: 13, px: 3, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
                  Yayınla
                </Button>
              </>
            )}
          </Stack>
        </Stack>
      </Box>

      {/* ═══ MAIN CONTENT ═══ */}
      <Box sx={{ p: 4 }}>
        {recoveryDraft && (
          <Alert severity="warning" sx={{ mb: 3, borderRadius: 3 }}
            action={(
              <Stack direction="row" spacing={1}>
                <Button size="small" color="inherit" onClick={discardDraft} sx={{ textTransform: 'none' }}>Sil</Button>
                <Button size="small" variant="contained" color="warning" onClick={restoreDraft} sx={{ textTransform: 'none' }}>Geri yükle</Button>
              </Stack>
            )}>
            Bu cihazda {new Date(recoveryDraft.savedAt).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} tarihli,
            sunucuya kaydedilmemiş bir taslak var.
            {recoveryDraft.baseVersion != null && article?.version != null && recoveryDraft.baseVersion !== article.version
              && ' Bu taslak, içeriğin daha eski bir sürümü üzerine yazılmıştı; geri yüklerseniz sonraki değişikliklerin üzerine yazılır.'}
          </Alert>
        )}
        <Grid container spacing={3}>
          {/* ═══ LEFT COLUMN ═══ */}
          <Grid item xs={12} lg={9}>
            <Stack spacing={3}>
              <Paper elevation={0} sx={{ p: 4, borderRadius: 4 }}>
                {/* Title */}
                <TextField fullWidth value={form.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="Başlığı buraya girin..."
                  variant="standard"
                  InputProps={{ sx: { fontSize: 32, fontWeight: 800, '&:before': { borderBottom: 'none' } }, disableUnderline: true }}
                />
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 0.5 }}>
                  {/* Slug */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Typography variant="caption" color="text.disabled" fontWeight={600}>nartgo.net/kesfet/</Typography>
                    {editingSlug ? (
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <TextField variant="standard" size="small" value={form.slug}
                          onChange={(e) => { setAutoSlug(false); updateField('slug', slugify(e.target.value)); }}
                          InputProps={{ sx: { fontSize: 12, fontWeight: 600, color: '#1a5c28' }, disableUnderline: true }}
                          autoFocus
                        />
                        <IconButton size="small" onClick={() => setEditingSlug(false)}><CheckMarkIcon sx={{ fontSize: 14, color: 'success.main' }} /></IconButton>
                        <IconButton size="small" onClick={() => { setEditingSlug(false); setAutoSlug(true); }}><CloseIcon sx={{ fontSize: 14 }} /></IconButton>
                      </Stack>
                    ) : (
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Typography variant="caption" sx={{ color: '#1a5c28', fontWeight: 500 }}>{form.slug || '...'}</Typography>
                        <IconButton size="small" onClick={() => setEditingSlug(true)}><EditIcon sx={{ fontSize: 12 }} /></IconButton>
                        {autoSlug && <Chip label="Otomatik" size="small" sx={{ height: 18, fontSize: 9, fontWeight: 700 }} />}
                      </Stack>
                    )}
                  </Box>
                  {/* Title char count */}
                  <Typography variant="caption" sx={{
                    fontSize: 11,
                    color: titleLen > 60 ? '#DC2626' : titleLen > 50 ? '#D97706' : '#9CA3AF',
                  }}>
                    {titleLen} / 60 karakter
                  </Typography>
                </Stack>

                {/* Summary */}
                <Box sx={{ mt: 4 }}>
                  <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">Özet</Typography>
                  <TextField fullWidth multiline rows={2} value={form.summary}
                    onChange={(e) => updateField('summary', e.target.value)}
                    placeholder="Arama sonuçları ve önizlemelerde gösterilecek özet metin..."
                    sx={{ mt: 1, '& .MuiOutlinedInput-notchedOutline': { border: 'none' }, bgcolor: '#F9FAFB', borderRadius: 2 }}
                  />
                  <Typography variant="caption" sx={{
                    display: 'block', textAlign: 'right', mt: 0.5, fontSize: 11,
                    color: summaryLen > 160 ? '#DC2626' : summaryLen > 130 ? '#D97706' : '#9CA3AF',
                  }}>
                    {summaryLen} / 160 karakter
                  </Typography>
                </Box>

                <Divider sx={{ my: 4 }} />

                {/* Cover Image */}
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="baseline" mb={1.5}>
                    <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">
                      Kapak Görseli
                    </Typography>
                    {form.coverMedia?.originalUrl && (
                      <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>
                        Görsele tıklayarak odak noktasını ayarla
                      </Typography>
                    )}
                  </Stack>
                  <CoverImageEditor
                    value={form.coverMedia}
                    onChange={(v) => updateField('coverMedia', v)}
                    onUpload={handleCoverUpload}
                    onRequestCrop={requestOptionalCrop}
                  />
                </Box>

                <Divider sx={{ my: 4 }} />

                {/* ═══ EDITOR ═══ */}
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                    <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">İçerik</Typography>
                    {useBlockEditor && (
                      <Stack direction="row" spacing={0.5} sx={{
                        bgcolor: '#F3F4F6', borderRadius: 2, p: 0.5,
                      }}>
                        <Button
                          size="small"
                          onClick={() => switchEditorMode('blocks')}
                          sx={{
                            borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1.5, py: 0.5,
                            bgcolor: editorMode === 'blocks' ? 'white' : 'transparent',
                            color: editorMode === 'blocks' ? 'text.primary' : 'text.secondary',
                            boxShadow: editorMode === 'blocks' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                            minWidth: 0,
                            '&:hover': { bgcolor: editorMode === 'blocks' ? 'white' : alpha('#000', 0.04) },
                          }}
                        >
                          Blok Editör
                        </Button>
                        <Button
                          size="small"
                          onClick={() => switchEditorMode('html')}
                          sx={{
                            borderRadius: 1.5, textTransform: 'none', fontWeight: 700, fontSize: 11, px: 1.5, py: 0.5,
                            bgcolor: editorMode === 'html' ? 'white' : 'transparent',
                            color: editorMode === 'html' ? 'text.primary' : 'text.secondary',
                            boxShadow: editorMode === 'html' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                            minWidth: 0,
                            '&:hover': { bgcolor: editorMode === 'html' ? 'white' : alpha('#000', 0.04) },
                          }}
                        >
                          HTML Yapıştır
                        </Button>
                      </Stack>
                    )}
                  </Stack>

                  {useBlockEditor && editorMode === 'blocks' && (
                    <Paper elevation={0} sx={{ borderRadius: 3, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
                      <Box sx={{ p: { xs: 2, md: 4 }, minHeight: 500 }}>
                        <RichContentEditor blocks={richBlocks} onChange={setRichBlocks} onImageUpload={handleBlockImageUpload} />
                      </Box>
                      <Box sx={{ px: 2.5, py: 1, borderTop: '0.5px solid #E5E7EB', bgcolor: '#F9FAFB' }}>
                        <Typography variant="caption" sx={{ fontSize: 11, color: '#9CA3AF' }}>
                          {wordCount} kelime · ~{readTime} dk okuma
                        </Typography>
                      </Box>
                    </Paper>
                  )}

                  {useBlockEditor && editorMode === 'html' && (
                    <Paper elevation={0} sx={{ borderRadius: 3, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
                      {/* Info bar */}
                      <Box sx={{ px: 2.5, py: 1.25, bgcolor: alpha('#1a5c28', 0.04), borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="caption" fontWeight={600} color="#1a5c28" sx={{ fontSize: 11 }}>
                          Metni biçimlendirin, bağlantı ekleyin veya başka sayfadan HTML yapıştırın — otomatik temizlenir.
                        </Typography>
                      </Box>
                      <RichTextInput
                        value={form.body || ''}
                        onChange={(html) => updateField('body', html)}
                        onImageUpload={handleBlockImageUpload}
                        placeholder="Buraya HTML yapıştırın veya metin yazıp biçimlendirin..."
                        minHeight={400}
                        fontSize={15}
                        lineHeight={1.7}
                        sx={{ borderRadius: 0, border: 'none' }}
                      />
                      <Box sx={{ px: 2.5, py: 1, borderTop: '0.5px solid #E5E7EB', bgcolor: '#F9FAFB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="caption" sx={{ fontSize: 11, color: '#9CA3AF' }}>
                          {wordCount} kelime · ~{readTime} dk okuma
                        </Typography>
                        <Typography variant="caption" sx={{ fontSize: 11, color: '#9CA3AF' }}>
                          {(form.body || '').replace(/<[^>]*>/g, '').length} karakter
                        </Typography>
                      </Box>
                    </Paper>
                  )}

                  {/* Gallery mode */}
                  {form.contentType === ArticleType.GALLERY && (
                    <GalleryEditor
                      articleId={isEdit ? id : undefined}
                      media={galleryMedia}
                      onChange={setGalleryMedia}
                      uploadImage={(file, prefix) => uploadImage(file, prefix)}
                    />
                  )}

                </Box>

                {/* Tags */}
                <Box sx={{ mt: 5 }}>
                  <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">Etiketler</Typography>
                  <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 1 }}>Virgül veya Enter ile etiket ekleyin (maks 10)</Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
                    {form.tags?.map((tag) => (
                      <Chip key={tag} label={tag}
                        onDelete={() => setForm({ ...form, tags: form.tags?.filter(t => t !== tag) })}
                        sx={{ borderRadius: 1.5, fontWeight: 700, bgcolor: '#F1F5F9' }}
                      />
                    ))}
                    <TextField size="small" variant="standard" placeholder="+ Ekle"
                      value={tagInput} onChange={(e) => {
                        if (e.target.value.includes(',')) { handleAddTag(e.target.value.replace(',', '')); return; }
                        setTagInput(e.target.value);
                      }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); } }}
                      InputProps={{ disableUnderline: true, sx: { fontSize: 13, borderBottom: '1px solid', borderColor: 'divider', width: 100 } }}
                    />
                  </Stack>
                </Box>
              </Paper>
            </Stack>
          </Grid>

          {/* ═══ RIGHT SIDEBAR ═══ */}
          <Grid item xs={12} lg={3}>
            <Stack spacing={3} sx={{ position: 'sticky', top: 72 }}>
              {/* Status + Actions */}
              <Paper elevation={0} sx={{ p: 3, borderRadius: 4 }}>
                <Stack direction="row" spacing={1} alignItems="center" mb={2}>
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: article?.status === ArticleStatus.PUBLISHED ? '#10B981' : '#F59E0B' }} />
                  <Typography variant="subtitle2" fontWeight={800}>{article?.status === ArticleStatus.PUBLISHED ? 'Yayında' : 'Taslak'}</Typography>
                </Stack>
                {article?.status === ArticleStatus.PUBLISHED ? (
                  <Button fullWidth variant="outlined" color="warning" onClick={handleArchive}
                    sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, mb: 1 }}>
                    Yayından Kaldır
                  </Button>
                ) : (
                  <Button fullWidth variant="outlined" onClick={handleSaveDraft}
                    sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, mb: 1, bgcolor: '#F3F4F6', color: '#374151', borderColor: '#D1D5DB' }}>
                    Taslak Kaydet
                  </Button>
                )}
                {article?.status === ArticleStatus.PUBLISHED ? (
                  <Button fullWidth variant="contained" onClick={handleSaveDraft}
                    sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
                    Değişiklikleri Kaydet
                  </Button>
                ) : (
                  <Button fullWidth variant="contained" onClick={handlePublish}
                    sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
                    Yayınla
                  </Button>
                )}
              </Paper>

              {/* Settings */}
              <Paper elevation={0} sx={{ p: 3, borderRadius: 4 }}>
                <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">İçerik Ayarları</Typography>
                <Stack spacing={2.5} sx={{ mt: 2 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel sx={{ fontWeight: 700, fontSize: 13 }}>İçerik Türü</InputLabel>
                    <Select value={form.contentType} label="İçerik Türü"
                      onChange={(e) => updateField('contentType', e.target.value as ArticleType)}
                      sx={{ borderRadius: 2, fontWeight: 700 }}>
                      {Object.entries(TYPE_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <FormControl fullWidth size="small">
                    <InputLabel sx={{ fontWeight: 700, fontSize: 13 }}>Kategori</InputLabel>
                    <Select value={form.category} label="Kategori"
                      onChange={(e) => updateField('category', e.target.value as ArticleCategory)}
                      sx={{ borderRadius: 2, fontWeight: 700 }}>
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Box>
                    <Typography variant="caption" fontWeight={700} color="text.secondary" mb={0.5} display="block">Yazar</Typography>
                    <TextField fullWidth size="small" value={form.author}
                      onChange={(e) => updateField('author', e.target.value)}
                      placeholder="Yazar seçin..."
                      InputProps={{ sx: { borderRadius: 2, bgcolor: '#F1F5F9', border: 'none', fontWeight: 700, '& fieldset': { border: 'none' } } }}
                    />
                  </Box>
                </Stack>
              </Paper>

              {/* Properties — hidden for editors */}
              {!isEditorOnly && (
                <Paper elevation={0} sx={{ p: 3, borderRadius: 4 }}>
                  <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">Özellikler</Typography>
                  <Stack spacing={1} mt={1}>
                    <FormControlLabel
                      control={<Switch checked={form.featured} onChange={(e) => updateField('featured', e.target.checked)} color="primary" />}
                      label={<Box><Typography variant="body2" fontWeight={700}>Öne Çıkar</Typography><Typography variant="caption" color="text.secondary">Ana sayfada büyük göster</Typography></Box>}
                    />
                    <FormControlLabel
                      control={<Switch checked={form.breakingNews} onChange={(e) => updateField('breakingNews', e.target.checked)} color="error" />}
                      label={<Box><Typography variant="body2" fontWeight={700}>Son Dakika</Typography><Typography variant="caption" color="text.secondary">Kırmızı badge + banner</Typography></Box>}
                    />
                  </Stack>
                </Paper>
              )}

              {/* SEO Preview */}
              <Paper elevation={0} sx={{ p: 3, borderRadius: 4, bgcolor: '#F9FAFB' }}>
                <Typography variant="caption" fontWeight={800} color="text.secondary" textTransform="uppercase">SEO Önizleme</Typography>
                <Box sx={{ mt: 2, p: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                  <Typography color="primary" variant="body2" fontWeight={600} sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {form.title?.slice(0, 60) || 'Başlık Alanı'}
                  </Typography>
                  <Typography color="success.main" variant="caption" sx={{ display: 'block', my: 0.5 }}>
                    nartgo.net › kesfet › {form.slug || '...'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {form.summary?.slice(0, 160) || 'Arama sonuçlarında görünecek açıklama metni...'}
                  </Typography>
                </Box>
                <Stack spacing={0.5} sx={{ mt: 1.5 }}>
                  <Typography variant="caption" sx={{ fontSize: 10, color: seoTitleOk ? '#059669' : titleLen > 60 ? '#DC2626' : '#D97706' }}>
                    Başlık: {titleLen}/60 {titleLen > 60 ? '⚠ Çok uzun' : titleLen < 30 ? '⚠ Çok kısa' : '✓'}
                  </Typography>
                  <Typography variant="caption" sx={{ fontSize: 10, color: seoDescOk ? '#059669' : summaryLen > 160 ? '#DC2626' : '#D97706' }}>
                    Açıklama: {summaryLen}/160 {summaryLen > 160 ? '⚠ Çok uzun' : ''}
                  </Typography>
                </Stack>
              </Paper>
            </Stack>
          </Grid>
        </Grid>
      </Box>

      {/* ═══ PREVIEW DIALOG ═══ */}
      <Dialog
        open={showPreview}
        onClose={() => setShowPreview(false)}
        fullScreen
        PaperProps={{ sx: { bgcolor: '#F1F5F9' } }}
      >
        {/* Preview top bar */}
        <Box sx={{
          bgcolor: '#1a5c28',
          px: 3,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          gap: 2,
        }}>
          {/* Left: title + status badge */}
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
            <PreviewIcon sx={{ color: 'rgba(255,255,255,0.8)', fontSize: 20 }} />
            <Typography variant="subtitle1" fontWeight={700} color="white" noWrap>
              İçerik Önizleme
            </Typography>
            <Chip
              label={article?.status === ArticleStatus.PUBLISHED ? 'Yayında' : 'Taslak'}
              size="small"
              sx={{ bgcolor: 'rgba(0,0,0,0.10)', color: 'white', fontWeight: 700, fontSize: 11, height: 22 }}
            />
            {isDirty && (
              <Chip
                label="Kaydedilmemiş değişiklikler var"
                size="small"
                sx={{ bgcolor: 'rgba(217,119,6,0.3)', color: '#FDE68A', fontWeight: 600, fontSize: 11, height: 22 }}
              />
            )}
          </Stack>

          {/* Right: device switcher + back button */}
          <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
            {/* Device toggle */}
            <Box sx={{ display: 'flex', bgcolor: 'rgba(0,0,0,0.25)', borderRadius: 2, p: 0.5, gap: 0.5 }}>
              <Button
                size="small"
                startIcon={<DesktopIcon sx={{ fontSize: '16px !important' }} />}
                onClick={() => setPreviewDevice('desktop')}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 12,
                  px: 1.5,
                  py: 0.5,
                  borderRadius: 1.5,
                  color: previewDevice === 'desktop' ? '#1a5c28' : 'rgba(255,255,255,0.7)',
                  bgcolor: previewDevice === 'desktop' ? 'white' : 'transparent',
                  '&:hover': { bgcolor: previewDevice === 'desktop' ? 'white' : 'rgba(0,0,0,0.08)' },
                  minWidth: 0,
                }}
              >
                Masaüstü
              </Button>
              <Button
                size="small"
                startIcon={<MobileIcon sx={{ fontSize: '16px !important' }} />}
                onClick={() => setPreviewDevice('mobile')}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 12,
                  px: 1.5,
                  py: 0.5,
                  borderRadius: 1.5,
                  color: previewDevice === 'mobile' ? '#1a5c28' : 'rgba(255,255,255,0.7)',
                  bgcolor: previewDevice === 'mobile' ? 'white' : 'transparent',
                  '&:hover': { bgcolor: previewDevice === 'mobile' ? 'white' : 'rgba(0,0,0,0.08)' },
                  minWidth: 0,
                }}
              >
                Mobil
              </Button>
            </Box>

            <Button
              variant="outlined"
              startIcon={<BackIcon />}
              onClick={() => setShowPreview(false)}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 13,
                borderColor: 'rgba(255,255,255,0.4)',
                color: 'white',
                borderRadius: 2,
                '&:hover': { bgcolor: 'rgba(0,0,0,0.08)', borderColor: 'white' },
              }}
            >
              Düzenlemeye Dön
            </Button>
          </Stack>
        </Box>

        {/* Preview content area */}
        <Box sx={{ flex: 1, overflow: 'auto', py: 4, px: 2, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
          <Box
            sx={{
              width: '100%',
              maxWidth: previewDevice === 'mobile' ? 390 : 860,
              mx: 'auto',
              transition: 'max-width 0.3s ease',
              ...(previewDevice === 'mobile' && {
                boxShadow: '0 0 0 10px #1f2937, 0 0 0 12px #374151, 0 20px 60px rgba(0,0,0,0.4)',
                borderRadius: 5,
                overflow: 'hidden',
              }),
            }}
          >
            <Paper
              elevation={0}
              sx={{
                p: previewDevice === 'mobile' ? 3 : 5,
                borderRadius: previewDevice === 'mobile' ? 0 : 4,
                minHeight: 600,
                border: previewDevice === 'mobile' ? 'none' : '1px solid',
                borderColor: 'divider',
              }}
            >
              {!hasPreviewContent ? (
                <Box sx={{ minHeight: 400, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <PreviewIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
                  <Typography variant="h6" fontWeight={700} color="text.secondary">Önizlenecek içerik yok</Typography>
                  <Typography variant="body2" color="text.disabled" sx={{ mt: 0.5 }}>
                    Başlık, özet veya içerik ekleyerek önizlemeyi aktif edin.
                  </Typography>
                  <Button variant="outlined" startIcon={<BackIcon />} onClick={() => setShowPreview(false)} sx={{ mt: 3 }}>
                    Düzenlemeye Dön
                  </Button>
                </Box>
              ) : (
                <>
                  {/* Cover image */}
                  {form.coverMedia?.originalUrl && (
                    <Box
                      component="img"
                      src={form.coverMedia.originalUrl}
                      alt={form.coverMedia.alt || form.title}
                      sx={{ width: '100%', maxHeight: previewDevice === 'mobile' ? 220 : 420, objectFit: 'cover', borderRadius: previewDevice === 'mobile' ? 2 : 3, mb: 3 }}
                    />
                  )}

                  {/* Category + flags */}
                  <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap">
                    <Chip
                      label={CATEGORY_LABELS[form.category] || form.category}
                      size="small"
                      sx={{ fontWeight: 700, fontSize: 11, bgcolor: alpha('#1a5c28', 0.08), color: '#1a5c28' }}
                    />
                    {form.breakingNews && (
                      <Chip label="Son Dakika" size="small" color="error" sx={{ fontWeight: 700, fontSize: 11 }} />
                    )}
                    {form.featured && (
                      <Chip label="Öne Çıkan" size="small" color="primary" sx={{ fontWeight: 700, fontSize: 11 }} />
                    )}
                  </Stack>

                  {/* Title */}
                  <Typography
                    variant={previewDevice === 'mobile' ? 'h5' : 'h3'}
                    fontWeight={800}
                    sx={{ mb: 1.5, lineHeight: 1.25 }}
                  >
                    {form.title || 'Başlıksız İçerik'}
                  </Typography>

                  {/* Author + read time */}
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }}>
                    {form.author && (
                      <Typography variant="caption" fontWeight={700} color="text.secondary">{form.author}</Typography>
                    )}
                    {form.author && <Typography variant="caption" color="text.disabled">·</Typography>}
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <ReadTimeIcon sx={{ fontSize: 13, color: 'text.disabled' }} />
                      <Typography variant="caption" color="text.secondary">{readTime} dk okuma</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.disabled">·</Typography>
                    <Typography variant="caption" color="text.secondary">{wordCount} kelime</Typography>
                  </Stack>

                  {/* Summary / lead */}
                  {form.summary && (
                    <Typography
                      variant="body1"
                      color="text.secondary"
                      sx={{
                        mb: 4,
                        fontSize: previewDevice === 'mobile' ? 15 : 17,
                        lineHeight: 1.75,
                        fontStyle: 'normal',
                        borderLeft: '4px solid #1a5c28',
                        pl: 2.5,
                        py: 0.5,
                      }}
                    >
                      {form.summary}
                    </Typography>
                  )}

                  <Divider sx={{ mb: 4 }} />

                  {/* Body content */}
                  {normalizedHtmlBody ? (
                    <Box
                      sx={{
                        '& h1,& h2,& h3,& h4': { fontWeight: 700, lineHeight: 1.3, mt: 4, mb: 1.5 },
                        '& h1': { fontSize: '2em' },
                        '& h2': { fontSize: '1.5em' },
                        '& h3': { fontSize: '1.25em' },
                        '& p': { mb: 1.5, lineHeight: 1.85, fontSize: previewDevice === 'mobile' ? 15 : 16 },
                        '& ul,& ol': { pl: 3, mb: 1.5 },
                        '& li': { mb: 0.5, lineHeight: 1.8 },
                        '& blockquote': { borderLeft: '4px solid #1a5c28', pl: 2.5, ml: 0, color: 'text.secondary', my: 2.5, fontStyle: 'normal' },
                        '& img': { maxWidth: '100%', borderRadius: 2, my: 1.5 },
                        '& a': { color: '#1a5c28', fontWeight: 600 },
                        '& strong,& b': { fontWeight: 700 },
                        '& em,& i': { fontStyle: 'normal' },
                        '& pre,& code': { fontFamily: 'monospace', bgcolor: '#F3F4F6', borderRadius: 1, p: 0.5, fontSize: 14 },
                        '& hr': { border: 'none', borderTop: '1px solid', borderColor: 'divider', my: 4 },
                        '& table': { width: '100%', borderCollapse: 'collapse', mb: 2 },
                        '& th,& td': { border: '1px solid', borderColor: 'divider', p: 1 },
                      }}
                      dangerouslySetInnerHTML={{ __html: normalizedHtmlBody }}
                    />
                  ) : (
                    <RichContentRenderer blocks={previewBlocks} />
                  )}

                  {/* Tags */}
                  {(form.tags?.length ?? 0) > 0 && (
                    <Stack direction="row" spacing={1} flexWrap="wrap" gap={1} sx={{ mt: 5, pt: 3, borderTop: '1px solid', borderColor: 'divider' }}>
                      {form.tags?.map(tag => (
                        <Chip key={tag} label={`#${tag}`} size="small" variant="outlined" sx={{ fontWeight: 700, fontSize: 11, borderColor: '#1a5c28', color: '#1a5c28' }} />
                      ))}
                    </Stack>
                  )}
                </>
              )}
            </Paper>
          </Box>
        </Box>
      </Dialog>

      {/* ═══ PUBLISH CONFIRM DIALOG ═══ */}
      <Dialog open={showPublishConfirm} onClose={() => setShowPublishConfirm(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>İçeriği yayınla</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            <strong>"{form.title}"</strong> başlıklı içerik herkese açık hale gelecek. Onaylıyor musunuz?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setShowPublishConfirm(false)}
            sx={{ textTransform: 'none', fontWeight: 600 }}>
            İptal
          </Button>
          <Button variant="contained" onClick={handlePublishConfirmed}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
            Yayınla
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══ SÜRÜM ÇAKIŞMASI (409) ═══ */}
      <Dialog open={conflictOpen} onClose={() => setConflictOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>İçerik başka bir kayıtla değişti</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Siz bu sayfayı açtıktan sonra içerik başka bir sekmede ya da başka bir editör tarafından kaydedildi.
            Değişikliğinizin üzerine yazılmadı. Metniniz bu cihazda saklı.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            Güncel sürümü açtığınızda metninizi geri yükleme seçeneği görünür. İsterseniz önce metninizi kopyalayın.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={copyMyText} sx={{ textTransform: 'none', fontWeight: 600 }}>Metnimi kopyala</Button>
          <Button variant="contained" onClick={openLatestVersion}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
            Güncel sürümü aç
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══ LEAVE DIALOG ═══ */}
      <Dialog open={leaveDialogOpen} onClose={() => setLeaveDialogOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Kaydedilmemiş değişiklikler var</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Değişiklikleriniz sunucuya kaydedilmedi. Çıkarsanız bu cihazda saklanan taslak, sayfayı yeniden açtığınızda geri yüklenebilir.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => { setLeaveDialogOpen(false); navigate(ARTICLES_HOME); }}
            sx={{ textTransform: 'none', color: '#DC2626', fontWeight: 600 }}>
            Çık (kaydetme)
          </Button>
          <Button variant="contained" onClick={() => setLeaveDialogOpen(false)}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#1a5c28', '&:hover': { bgcolor: '#155220' } }}>
            Sayfada Kal
          </Button>
        </DialogActions>
      </Dialog>

      <OptionalImageCropDialog
        open={!!cropDialogState}
        file={cropDialogState?.file || null}
        title={cropDialogState?.title}
        onCancel={() => closeCropDialog(null)}
        onUseOriginal={(file) => closeCropDialog(file)}
        onConfirmCrop={(file) => closeCropDialog(file)}
      />
    </Box>
  );
}
