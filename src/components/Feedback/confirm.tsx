import { useEffect, useState } from 'react';
import ConfirmDialog from '../Actions/ConfirmDialog';

/**
 * Panelin onay penceresi. Tarayıcının kendi penceresi yerine kullanılır:
 *
 *   if (!(await askConfirm({ message: 'Kupon silinsin mi?', confirmText: 'Sil', danger: true }))) return;
 *
 * Pencereyi `ConfirmHost` çizer (App.tsx); sayfaların ayrıca bir şey koyması gerekmez.
 */
export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Geri alınamayan işlem: düğme kırmızı olur. */
  danger?: boolean;
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let show: ((p: Pending) => void) | null = null;

export function askConfirm(options: ConfirmOptions | string): Promise<boolean> {
  const o = typeof options === 'string' ? { message: options } : options;
  return new Promise((resolve) => {
    // Pencere hazır değilse işlem yapılmaz; onaysız devam etmek yanlış yönde hata olur.
    if (!show) resolve(false);
    else show({ ...o, resolve });
  });
}

export function ConfirmHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    show = (p) => {
      setPending((prev) => { prev?.resolve(false); return p; });
      setOpen(true);
    };
    return () => { show = null; };
  }, []);

  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setOpen(false);
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={() => answer(false)}
      onConfirm={() => answer(true)}
      title={pending?.title ?? 'Onayınız gerekiyor'}
      message={pending?.message ?? ''}
      confirmText={pending?.confirmText ?? 'Devam Et'}
      cancelText={pending?.cancelText ?? 'Vazgeç'}
      severity={pending?.danger ? 'error' : 'info'}
    />
  );
}
