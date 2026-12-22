export function showFolderMenu(card: HTMLElement, x: number, y: number) {
  const menu = card.querySelector<HTMLElement>(".folder-menu");
  if (!menu) return;
  menu.showPopover();
  const bounds = menu.getBoundingClientRect();
  menu.style.left = Math.max(4, Math.min(x, window.innerWidth - bounds.width - 4)) + "px";
  menu.style.top = Math.max(4, Math.min(y, window.innerHeight - bounds.height - 4)) + "px";
  menu.querySelector("button")?.focus({ preventScroll: true });
}

export function startTouchDrag(card: HTMLElement, start: Touch, handlers: {
  activate: () => void;
  highlight: (id?: string) => void;
  finish: () => void;
  drop: (id: string) => void;
}) {
  const controller = new AbortController();
  const { signal } = controller;
  const sheet = card.closest<HTMLElement>(".book-sheet");
  let active = false;
  let moved = false;
  let frame = 0;
  let x = start.clientX;
  let y = start.clientY;
  const timer = window.setTimeout(() => {
    active = true;
    handlers.activate();
  }, 400);

  function target() {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-folder-id]");
    if (hit && hit !== card && sheet?.contains(hit)) return hit.dataset.folderId;
  }

  function track() {
    if (sheet) {
      const bounds = sheet.getBoundingClientRect();
      const speed = y < bounds.top + 48 ? -6 : y > bounds.bottom - 48 ? 6 : 0;
      if (speed) sheet.scrollTop += speed;
    }
    handlers.highlight(target());
    frame = requestAnimationFrame(track);
  }

  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    controller.abort();
    handlers.finish();
  }

  // Swiping before the hold completes leaves scrolling to the browser.
  card.addEventListener("touchmove", event => {
    if (event.touches.length !== 1 || !event.cancelable) return cancel();
    const touch = event.touches[0];
    x = touch.clientX;
    y = touch.clientY;
    const distance = Math.hypot(x - start.clientX, y - start.clientY);
    if (!active) {
      if (distance > 9) cancel();
      return;
    }
    event.preventDefault();
    if (!moved && distance > 9) {
      moved = true;
      track();
    }
  }, { passive: false, signal });

  card.addEventListener("touchend", event => {
    if (!active) return cancel();
    event.preventDefault();
    const end = event.changedTouches[0];
    x = end.clientX;
    y = end.clientY;
    const destination = target();
    cancel();
    if (!moved) showFolderMenu(card, x, y);
    else if (destination) handlers.drop(destination);
  }, { passive: false, signal });
  card.addEventListener("touchcancel", cancel, { signal });
  window.addEventListener("blur", cancel, { signal });
  document.addEventListener("touchstart", cancel, { capture: true, signal });
  return cancel;
}
