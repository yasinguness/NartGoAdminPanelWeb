import { useCallback, useState } from 'react';
import { useEventStore } from '../store/events/eventStore';
import { useSnackbar } from 'notistack';
import { askConfirm } from '../components/Feedback/confirm';
import { apiErrorMessage } from '../utils/apiError';
import { EventCategoryDto } from '../types/events/eventModel';

export const useEventCategories = () => {
  const { enqueueSnackbar } = useSnackbar();
  const {
    categories,
    loading,
    error,
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory,
  } = useEventStore();

  const [openDialog, setOpenDialog] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<EventCategoryDto | null>(null);
  const [editedCategory, setEditedCategory] = useState<Partial<EventCategoryDto> | null>(null);

  const handleOpenDialog = useCallback((category?: EventCategoryDto) => {
    if (category) {
      setSelectedCategory(category);
      setEditedCategory({ ...category });
    } else {
      setSelectedCategory(null);
      setEditedCategory({ name: '', description: '' });
    }
    setOpenDialog(true);
  }, []);

  const handleCloseDialog = useCallback(() => {
    setOpenDialog(false);
    setSelectedCategory(null);
    setEditedCategory(null);
  }, []);

  const handleInputChange = useCallback((field: keyof EventCategoryDto, value: string) => {
    setEditedCategory(prev => ({
      ...prev,
      [field]: value
    }));
  }, []);

  const handleSave = useCallback(async () => {
    if (!editedCategory) return;

    try {
      if (selectedCategory) {
        await updateCategory(selectedCategory.id, editedCategory as EventCategoryDto);
        enqueueSnackbar('Kategori güncellendi.', { variant: 'success' });
      } else {
        await createCategory(editedCategory as EventCategoryDto);
        enqueueSnackbar('Kategori eklendi.', { variant: 'success' });
      }
      handleCloseDialog();
      fetchCategories();
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Kategori kaydedilemedi.'), { variant: 'error' });
    }
  }, [selectedCategory, editedCategory, updateCategory, createCategory, fetchCategories, handleCloseDialog, enqueueSnackbar]);

  const handleDelete = useCallback(async (category: EventCategoryDto) => {
    const ok = await askConfirm({
      title: 'Kategori silinsin mi?',
      message: `"${category.name}" kategorisi silinir. Bu işlem geri alınamaz.`,
      confirmText: 'Kategoriyi Sil', danger: true,
    });
    if (!ok) return;
    try {
      await deleteCategory(category.id);
      enqueueSnackbar('Kategori silindi.', { variant: 'success' });
      fetchCategories();
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Kategori silinemedi.'), { variant: 'error' });
    }
  }, [deleteCategory, fetchCategories, enqueueSnackbar]);

  return {
    categories,
    loading,
    error,
    openDialog,
    selectedCategory,
    editedCategory,
    fetchCategories,
    handleOpenDialog,
    handleCloseDialog,
    handleInputChange,
    handleSave,
    handleDelete,
  };
};
