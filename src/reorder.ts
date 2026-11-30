/**
 * Pointer-based drag-to-reorder (mouse, touch and pen) driven from a grip handle.
 * The DOM is only transformed while dragging; the actual reorder is a single
 * store action on drop, so the store stays the single source of truth.
 */

export interface ReorderOptions {
  list: HTMLElement;
  handleSelector: string;
  itemSelector: string;
  onDrop(fromId: string, toId: string): void;
}

export function enablePointerReorder({ list, handleSelector, itemSelector, onDrop }: ReorderOptions): void {
  list.addEventListener('pointerdown', (event) => {
    const handle = (event.target as Element).closest<HTMLElement>(handleSelector);
    if (!handle || event.button !== 0 || !event.isPrimary) return;
    const item = handle.closest<HTMLElement>(itemSelector);
    if (!item) return;

    const items = [...list.querySelectorAll<HTMLElement>(itemSelector)];
    const from = items.indexOf(item);
    if (items.length < 2 || from < 0) return;

    event.preventDefault();
    handle.setPointerCapture(event.pointerId);

    const rects = items.map((el) => el.getBoundingClientRect());
    const origin = rects[from]!;
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const step = origin.height + gap;
    const startY = event.clientY;
    let target = from;
    let moved = false;

    list.classList.add('is-sorting');
    item.classList.add('is-dragging');

    const onMove = (e: PointerEvent): void => {
      const dy = e.clientY - startY;
      if (!moved && Math.abs(dy) < 4) return;
      moved = true;
      // Clamp so the item can't be dragged far outside the list.
      const minDy = rects[0]!.top - origin.top;
      const maxDy = rects[rects.length - 1]!.top - origin.top;
      const clamped = Math.max(minDy - 12, Math.min(maxDy + 12, dy));
      item.style.transform = `translateY(${clamped}px)`;

      const centre = origin.top + origin.height / 2 + clamped;
      target = from;
      items.forEach((el, i) => {
        if (i === from) return;
        const mid = rects[i]!.top + rects[i]!.height / 2;
        let shift = 0;
        if (i < from && centre < mid) {
          shift = step;
          target = Math.min(target, i);
        } else if (i > from && centre > mid) {
          shift = -step;
          target = Math.max(target, i);
        }
        el.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };

    const finish = (e: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', finish);
      handle.removeEventListener('pointercancel', finish);
      if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
      list.classList.remove('is-sorting');
      item.classList.remove('is-dragging');
      for (const el of items) el.style.transform = '';
      const fromId = item.dataset.id;
      const toId = items[target]?.dataset.id;
      if (e.type === 'pointerup' && moved && fromId && toId && fromId !== toId) onDrop(fromId, toId);
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
  });
}
