const EDGE = 80;

// Pointer events cover mouse, touch and pen. The other blocks slide to make
// space, and the lesson changes only when the block is dropped.
export function enableDrag(list, { onDrop }) {
  list.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.drag-handle');
    if (!handle || event.button !== 0) return;
    event.preventDefault();
    const items = [...list.children];
    const dragged = handle.closest('.block');
    const from = items.indexOf(dragged);
    const boxes = items.map((item) => { const box = item.getBoundingClientRect(); return { middle: box.top + box.height / 2 + scrollY, height: box.height }; });
    const gap = items[1] ? items[1].getBoundingClientRect().top - items[0].getBoundingClientRect().bottom : 0;
    const startY = event.clientY + scrollY;
    let pointerY = event.clientY;
    let to = from;
    let frame = null;

    handle.setPointerCapture(event.pointerId);
    dragged.classList.add('dragging');
    list.classList.add('is-dragging');

    const update = () => {
      frame = null;
      const nearTop = pointerY < EDGE;
      const nearBottom = pointerY > innerHeight - EDGE;
      const before = scrollY;
      if (nearTop || nearBottom) scrollBy(0, nearTop ? -10 : 10);
      const distance = pointerY + scrollY - startY;
      const middle = boxes[from].middle + distance;
      to = boxes.filter((box, index) => index !== from && box.middle < middle).length;
      dragged.style.transform = `translateY(${distance}px)`;
      items.forEach((item, index) => {
        if (index === from) return;
        let shift = 0;
        if (index > from && index <= to) shift = -(boxes[from].height + gap);
        if (index < from && index >= to) shift = boxes[from].height + gap;
        item.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      if (scrollY !== before) frame = requestAnimationFrame(update);
    };
    const move = (moveEvent) => { pointerY = moveEvent.clientY; frame ??= requestAnimationFrame(update); };
    const end = (endEvent) => {
      cancelAnimationFrame(frame);
      if (endEvent.type === 'pointerup') { pointerY = endEvent.clientY; update(); cancelAnimationFrame(frame); }
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      list.classList.remove('is-dragging');
      dragged.classList.remove('dragging');
      items.forEach((item) => { item.style.transform = ''; });
      if (endEvent.type === 'pointerup' && to !== from) onDrop(dragged.dataset.id, to);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
}
