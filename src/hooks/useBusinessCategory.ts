import { useCallback, useEffect } from 'react';
import { useBusinessCategoryStore, BusinessCategory } from '../store/businessCategoryStore';
import { useSnackbar } from 'notistack';

export const useBusinessCategory = () => {
  const { enqueueSnackbar } = useSnackbar();
  const {
    categories,
    loading,
    error,
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    updateActiveStatus,
    getCategoryById,
  } = useBusinessCategoryStore();

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleCreateCategory = useCallback(
    async (category: Omit<BusinessCategory, 'id'>) => {
      try {
        await createCategory(category);
        enqueueSnackbar('Kategori eklendi.', { variant: 'success' });
      } catch (error) {
        enqueueSnackbar('Kategori eklenemedi.', { variant: 'error' });
        throw error;
      }
    },
    [createCategory, enqueueSnackbar]
  );

  const handleUpdateCategory = useCallback(
    async (id: string, category: Omit<BusinessCategory, 'id'>) => {
      try {
        await updateCategory(id, category);
        enqueueSnackbar('Kategori güncellendi.', { variant: 'success' });
      } catch (error) {
        enqueueSnackbar('Kategori güncellenemedi.', { variant: 'error' });
        throw error;
      }
    },
    [updateCategory, enqueueSnackbar]
  );

  const handleDeleteCategory = useCallback(
    async (id: string) => {
      try {
        await deleteCategory(id);
        enqueueSnackbar('Kategori silindi.', { variant: 'success' });
      } catch (error) {
        enqueueSnackbar('Kategori silinemedi.', { variant: 'error' });
        throw error;
      }
    },
    [deleteCategory, enqueueSnackbar]
  );

  const handleUpdateActiveStatus = useCallback(
    async (id: string, active: boolean) => {
      try {
        await updateActiveStatus(id, active);
        enqueueSnackbar(
          active ? 'Kategori açıldı.' : 'Kategori kapatıldı.',
          { variant: 'success' }
        );
      } catch (error) {
        enqueueSnackbar('Kategori durumu değiştirilemedi.', { variant: 'error' });
        throw error;
      }
    },
    [updateActiveStatus, enqueueSnackbar]
  );

  return {
    categories,
    loading,
    error,
    fetchCategories,
    createCategory: handleCreateCategory,
    updateCategory: handleUpdateCategory,
    deleteCategory: handleDeleteCategory,
    updateActiveStatus: handleUpdateActiveStatus,
    getCategoryById,
  };
}; 