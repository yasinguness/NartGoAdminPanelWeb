import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import {
  Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
} from '@mui/material';

/**
 * Kaydedilmemiş değişiklik varken sayfadan ayrılmayı sorar.
 *
 * React Router'ın `useBlocker`'ı yalnız data router'da çalışır; panel
 * `BrowserRouter` kullandığı için üç çıkış yolu burada ayrı ayrı tutulur:
 * uygulama içi geçiş (Link, navigate), tarayıcının geri ve ileri tuşu,
 * sekmeyi kapatma ya da yenileme.
 *
 * @returns ekrana konacak onay penceresi
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const [pending, setPending] = useState<{ proceed: () => void } | null>(null);
  const restoring = useRef(false);

  useEffect(() => {
    if (!dirty) return undefined;

    const { push, replace } = navigator;
    const release = () => { navigator.push = push; navigator.replace = replace; };
    let released = false;
    const ask = (proceed: () => void) => setPending({
      proceed: () => { released = true; release(); proceed(); },
    });
    navigator.push = (...args) => ask(() => push.apply(navigator, args));
    navigator.replace = (...args) => ask(() => replace.apply(navigator, args));

    const currentIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
    const here = currentIndex();

    // Yakalama aşamasında dinlenir: yönlendirici adresi görmeden geri alınır.
    const onPopState = (event: PopStateEvent) => {
      if (released) return;
      event.stopImmediatePropagation();
      if (restoring.current) { restoring.current = false; return; }
      const delta = currentIndex() - here;
      if (delta === 0) return;
      restoring.current = true;
      window.history.go(-delta);
      ask(() => window.history.go(delta));
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('popstate', onPopState, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      release();
      window.removeEventListener('popstate', onPopState, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty, navigator]);

  const stay = useCallback(() => setPending(null), []);
  const leave = () => {
    const { proceed } = pending!;
    setPending(null);
    proceed();
  };

  return (
    <Dialog open={!!pending} onClose={stay} maxWidth="xs" fullWidth>
      <DialogTitle>Kaydedilmemiş değişiklikler var</DialogTitle>
      <DialogContent>
        <DialogContentText>Bu sayfadan ayrılırsanız yaptığınız değişiklikler silinir.</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button color="error" onClick={leave}>Değişiklikleri Sil</Button>
        <Button variant="contained" onClick={stay} autoFocus>Düzenlemeye Dön</Button>
      </DialogActions>
    </Dialog>
  );
}
