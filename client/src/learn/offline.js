// Stores the page, its files and the lesson's uploaded images, so the lesson
// opens without internet. Service workers need HTTPS or localhost.
export async function keepForOffline(lesson) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) return false;
  await navigator.serviceWorker.register('/sw.js');
  await document.fonts.ready;
  const loaded = performance.getEntriesByType('resource').map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith('/assets/'))
    .map((url) => url.pathname);
  const linked = [...document.querySelectorAll('script[src], link[rel="stylesheet"], link[rel="modulepreload"]')]
    .map((element) => new URL(element.src || element.href).pathname);
  const images = lesson.blocks.map((block) => block.image?.url).filter((url) => url?.startsWith('/uploads/'));
  const cache = await caches.open('lessonlab-v1');
  await cache.addAll([...new Set(['/learn.html', '/icon.svg', ...loaded, ...linked, ...images])]);
  await navigator.serviceWorker.ready;
  return true;
}
