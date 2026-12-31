const KEY = 'panel_build';

/** Sayfanın yüklediği ana betik; her yayında adı değişir. */
export const entryOf = (html: string) => html.match(/assets\/index-[\w-]+\.js/)?.[0] ?? null;

/**
 * Sunucu sayfa için önbellek süresi bildirmiyor, tarayıcı yayından sonra eski paneli açabiliyor.
 * Açılışta sunucudaki sürüme bakılır; farklıysa sayfa bir kez yenilenir (aynı sürüm için ikinci kez değil).
 */
export async function ensureFreshBuild(): Promise<void> {
  const running = entryOf([...document.scripts].map((s) => s.src).join(' '));
  if (!running) return;
  try {
    const res = await fetch(window.location.pathname, { cache: 'no-cache' });
    const live = res.ok ? entryOf(await res.text()) : null;
    if (!live || live === running || sessionStorage.getItem(KEY) === live) return;
    sessionStorage.setItem(KEY, live);
    window.location.reload();
  } catch {
    // Bağlantı yoksa ya da depolama kapalıysa açık olan sürümle devam edilir.
  }
}
