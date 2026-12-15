/** Sunucunun mesajı varsa onu, yoksa ekranın kendi cümlesini döndürür. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const response = (error as { response?: { status?: number; data?: { message?: string } } } | null)?.response;
  if (response?.status === 403) return 'Bu işlem için yetkiniz yok.';
  return response?.data?.message || fallback;
}
