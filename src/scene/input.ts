import type { CameraRig } from './camera.ts';

interface Handlers {
  onTap(x: number, y: number): void;
  onHover(x: number, y: number): void;
  onLeave(): void;
  /** Called before the first change a gesture makes to the camera. */
  onGrab(): void;
}

const DRAG_THRESHOLD = 6;

/** Mouse, touch, wheel and arrow keys on the canvas. Returns a function that removes every listener. */
export function listen(canvas: HTMLCanvasElement, rig: CameraRig, handlers: Handlers): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  const stop = new AbortController();
  const options = { signal: stop.signal };
  let moved = 0;
  let pinch = 0;

  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) moved = 0;
    else moved = DRAG_THRESHOLD + 1;
    pinch = spread();
  }, options);

  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) {
      if (event.pointerType === 'mouse') handlers.onHover(event.clientX, event.clientY);
      return;
    }
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    const before = moved;
    moved += Math.hypot(dx, dy);
    if (moved <= DRAG_THRESHOLD) return;
    if (before <= DRAG_THRESHOLD) handlers.onLeave();
    handlers.onGrab();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const height = canvas.clientHeight || 1;
    if (pointers.size >= 2) {
      const now = spread();
      if (pinch > 0 && now > 0) rig.zoom(pinch / now);
      pinch = now;
      rig.pan(-dx / height / 2, dy / height / 2);
    } else if (event.shiftKey || event.buttons === 2) {
      rig.pan(-dx / height, dy / height);
    } else {
      rig.turn((-dx / height) * 2.6, (dy / height) * 1.7);
    }
  }, options);

  const lift = (event: PointerEvent) => {
    const tracked = pointers.delete(event.pointerId);
    if (tracked && event.type === 'pointerup' && pointers.size === 0 && moved <= DRAG_THRESHOLD) {
      handlers.onTap(event.clientX, event.clientY);
    }
    pinch = spread();
  };
  canvas.addEventListener('pointerup', lift, options);
  canvas.addEventListener('pointercancel', lift, options);
  canvas.addEventListener('pointerleave', () => handlers.onLeave(), options);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options);

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    handlers.onGrab();
    const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    rig.zoom(Math.exp(Math.max(-120, Math.min(120, step)) * (event.ctrlKey ? 0.009 : 0.0016)));
  }, { ...options, passive: false });

  canvas.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const act = {
      ArrowLeft: () => rig.turn(0.12, 0),
      ArrowRight: () => rig.turn(-0.12, 0),
      ArrowUp: () => rig.turn(0, 0.07),
      ArrowDown: () => rig.turn(0, -0.07),
      '+': () => rig.zoom(0.86),
      '=': () => rig.zoom(0.86),
      '-': () => rig.zoom(1.16),
    }[event.key];
    if (!act) return;
    event.preventDefault();
    handlers.onGrab();
    act();
  }, options);

  return () => stop.abort();
}
