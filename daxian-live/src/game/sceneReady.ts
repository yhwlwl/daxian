// Keep the scene clock stopped until essential art has actually decoded.
// Retry on the same element so the renderer always receives the repaired frame.
async function decode(img: HTMLImageElement, signal: AbortSignal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) return false;
    const url = img.src;
    let timer = 0;
    const ok = await Promise.race([
      img.decode().then(
        () => img.naturalWidth > 0,
        () => false,
      ),
      new Promise<boolean>((resolve) => {
        timer = window.setTimeout(() => resolve(false), 14000);
      }),
    ]);
    clearTimeout(timer);
    if (ok) return true;
    if (signal.aborted) return false;
    if (img.src === url && /^https?:/.test(url)) {
      const next = new URL(url);
      next.searchParams.set('retry', String(Date.now()));
      img.src = next.href;
    }
  }
  return false;
}

export async function sceneReady(
  host: HTMLElement,
  images: HTMLImageElement[],
  message: string,
  signal: AbortSignal,
  start: () => void,
) {
  if (signal.aborted) return;
  const curtain = document.createElement('div');
  curtain.className = 'sceneWait';
  curtain.setAttribute('role', 'status');
  curtain.textContent = message;
  host.appendChild(curtain);
  const close = () => curtain.remove();
  signal.addEventListener('abort', close, { once: true });
  async function run() {
    curtain.textContent = message;
    const results = await Promise.all(images.map((img) => decode(img, signal)));
    if (signal.aborted) return;
    if (results.every(Boolean)) {
      signal.removeEventListener('abort', close);
      close();
      start();
    } else {
      const retry = document.createElement('button');
      retry.className = 'btn-ghost';
      retry.textContent = '画面没加载完整，点此重试';
      retry.onclick = run;
      curtain.replaceChildren(retry);
    }
  }
  await run();
}
