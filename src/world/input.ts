// Keyboard, mouse and touch input in one place. The game reads a snapshot
// each frame. Input is ignored while a panel is open or a text field has focus.

export interface MoveInput {
  x: number;
  z: number;
  jump: boolean;
  jumpPressed: boolean;
  sprint: boolean;
}

type Action = 'interact' | 'ora' | 'journal' | 'menu' | 'map' | 'goto' | 'autoplace';

export class Input {
  enabled = true;
  /** A setting: Tab moves between buttons instead of opening the Ora panel. */
  tabMoves = false;
  /** A setting: G opens the Go to list and F finds a spot for a build. */
  easy = false;
  orbitDX = 0;
  orbitDY = 0;
  zoom = 0;
  private keys = new Set<string>();
  private jumpQueued = false;
  private actionHandlers = new Map<Action, () => void>();
  private touchMove = { x: 0, z: 0 };
  private touchJump = false;
  readonly isTouch: boolean;

  constructor(private canvas: HTMLCanvasElement, touchRoot: HTMLElement) {
    this.isTouch = window.matchMedia('(pointer: coarse)').matches;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    this.bindMouse();
    if (this.isTouch) this.bindTouch(touchRoot);
  }

  on(action: Action, fn: () => void): void {
    this.actionHandlers.set(action, fn);
  }

  private fire(action: Action): void {
    this.actionHandlers.get(action)?.();
  }

  private typing(e: Event): boolean {
    const t = e.target as HTMLElement | null;
    if (!t) return false;
    if (t.tagName === 'INPUT') {
      // Sliders, checkboxes and buttons take no text, so keys like Esc still work.
      const type = (t as HTMLInputElement).type;
      return !['range', 'checkbox', 'radio', 'button', 'submit', 'file'].includes(type);
    }
    return t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
  }

  /** A button or other control has keyboard focus, so Enter and Space belong to it. */
  private onControl(e: Event): boolean {
    const t = e.target as HTMLElement | null;
    return !!t?.closest?.('button, a[href], summary, input, [role="button"], [role="switch"], [tabindex]:not([tabindex="-1"])');
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (this.typing(e)) return;
    if (down && e.code === 'Escape') {
      this.fire('menu');
      return;
    }
    if (!this.enabled) {
      if (!down) this.keys.delete(e.code);
      return;
    }
    if (down) {
      if (e.code === 'Tab') {
        // With the setting on, Tab does what it does on any page.
        if (this.tabMoves) return;
        e.preventDefault();
        if (!e.repeat) this.fire('ora');
        return;
      }
      if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && this.onControl(e)) return;
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Enter') this.fire('interact');
      if (e.code === 'KeyO') this.fire('ora');
      if (e.code === 'KeyJ') this.fire('journal');
      if (e.code === 'KeyM') this.fire('map');
      if (this.easy && e.code === 'KeyG') this.fire('goto');
      if (this.easy && e.code === 'KeyF') this.fire('autoplace');
      if (e.code === 'Space') {
        e.preventDefault();
        this.jumpQueued = true;
      }
      this.keys.add(e.code);
    } else {
      this.keys.delete(e.code);
    }
  }

  private bindMouse(): void {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerType === 'touch') return;
      this.orbitDX += e.clientX - lastX;
      this.orbitDY += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    const end = () => (dragging = false);
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom += Math.sign(e.deltaY);
      },
      { passive: false },
    );
  }

  private bindTouch(root: HTMLElement): void {
    root.hidden = false;
    const stick = root.querySelector<HTMLElement>('.stick')!;
    const knob = root.querySelector<HTMLElement>('.knob')!;
    const jumpBtn = root.querySelector<HTMLElement>('[data-touch="jump"]')!;
    const useBtn = root.querySelector<HTMLElement>('[data-touch="use"]')!;
    let stickId: number | null = null;
    let lookId: number | null = null;
    let ox = 0;
    let oy = 0;
    let lx = 0;
    let ly = 0;
    const R = 46;

    jumpBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.enabled) return;
      this.jumpQueued = true;
      this.touchJump = true;
    });
    jumpBtn.addEventListener('touchend', () => (this.touchJump = false));
    useBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.enabled) this.fire('interact');
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.clientX < window.innerWidth * 0.45 && stickId === null) {
            stickId = t.identifier;
            ox = t.clientX;
            oy = t.clientY;
            stick.style.left = `${ox}px`;
            stick.style.top = `${oy}px`;
            stick.classList.add('on');
          } else if (lookId === null) {
            lookId = t.identifier;
            lx = t.clientX;
            ly = t.clientY;
          }
        }
        e.preventDefault();
      },
      { passive: false },
    );
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === stickId) {
            let dx = t.clientX - ox;
            let dy = t.clientY - oy;
            const len = Math.hypot(dx, dy);
            if (len > R) {
              dx = (dx / len) * R;
              dy = (dy / len) * R;
            }
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            this.touchMove = { x: dx / R, z: -dy / R };
          } else if (t.identifier === lookId) {
            this.orbitDX += (t.clientX - lx) * 1.4;
            this.orbitDY += (t.clientY - ly) * 1.4;
            lx = t.clientX;
            ly = t.clientY;
          }
        }
        e.preventDefault();
      },
      { passive: false },
    );
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          stickId = null;
          this.touchMove = { x: 0, z: 0 };
          knob.style.transform = '';
          stick.classList.remove('on');
        }
        if (t.identifier === lookId) lookId = null;
      }
    };
    this.canvas.addEventListener('touchend', end);
    this.canvas.addEventListener('touchcancel', end);
  }

  /** Read and clear this frame's input. */
  read(): MoveInput {
    if (!this.enabled) {
      this.jumpQueued = false;
      this.orbitDX = 0;
      this.orbitDY = 0;
      this.zoom = 0;
      return { x: 0, z: 0, jump: false, jumpPressed: false, sprint: false };
    }
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let z = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.isTouch && x === 0 && z === 0) {
      x = this.touchMove.x;
      z = this.touchMove.z;
    }
    const jumpPressed = this.jumpQueued;
    this.jumpQueued = false;
    return {
      x,
      z,
      jump: k.has('Space') || this.touchJump || jumpPressed,
      jumpPressed,
      sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
    };
  }

  releaseAll(): void {
    this.keys.clear();
    this.touchMove = { x: 0, z: 0 };
    this.jumpQueued = false;
  }
}
