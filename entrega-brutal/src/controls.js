const keys = {
  KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down',
  KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right',
  Space:'nitro', ShiftLeft:'drift', ShiftRight:'drift',
};

export const touchDevice = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
const compact = matchMedia('(max-width: 760px), (max-height: 500px)');

export class Controls {
  constructor(throwPackage) {
    this.root = document.getElementById('touch-controls');
    this.pads = document.getElementById('pads');
    this.buttons = new Map(Array.from(this.pads.querySelectorAll('button'),
      button => [button.dataset.action, button]));
    this.throwPackage = throwPackage;
    this.fingers = new Map();
    this.heldKeys = new Set();
    this.input = {};
    this.reset();
    this.pads.addEventListener('contextmenu', e => e.preventDefault());
    this.pads.addEventListener('pointerdown', e => this.press(e));
    this.pads.addEventListener('pointermove', e => this.move(e));
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      this.pads.addEventListener(type, e => {
        if (this.fingers.delete(e.pointerId)) this.sync();
      });
    }
  }

  resize(active) {
    this.touch = touchDevice || compact.matches;
    document.documentElement.classList.toggle('touch',this.touch);
    this.root.hidden = !this.touch || !active;
    if (this.root.hidden) return null;
    const area = this.root.getBoundingClientRect();
    const pads = this.pads.getBoundingClientRect();
    const leftPad = this.pads.querySelector('.steering').getBoundingClientRect();
    return {
      x:area.left, y:area.top, width:area.width, height:area.height,
      padTop:pads.top-area.top, gaugesAbove:area.width < area.height || (pads.width-2*leftPad.width)<202,
    };
  }

  key(code, pressed) {
    if (!keys[code]) return;
    if (pressed) this.heldKeys.add(code);
    else this.heldKeys.delete(code);
    this.sync();
  }

  press(e) {
    if (e.button !== 0 || this.root.hidden) return;
    const button = e.target.closest('[data-action]');
    if (!button) return;
    e.preventDefault();
    const action = button.dataset.action;
    const bounds = button.parentElement.getBoundingClientRect();
    this.pads.setPointerCapture(e.pointerId);
    this.fingers.set(e.pointerId, {action, bounds, steering:button.parentElement.classList.contains('steering')});
    if (action === 'throw') this.throwPackage();
    this.sync();
  }

  move(e) {
    const touch = this.fingers.get(e.pointerId);
    if (!touch || touch.action === 'throw') return;
    const {left,top,width,height} = touch.bounds;
    const x = (e.clientX-left)/width;
    const y = (e.clientY-top)/height;
    // Uma pequena margem permite arrastar o polegar sem perder a curva.
    let action = '';
    if (x >= -.18 && x <= 1.18 && y >= -.22 && y <= 1.22) {
      if (touch.steering) {
        action = x < .5 ? 'left' : 'right';
        if (y < .43) action = Math.abs(x-.5) < .11 ? 'drift' : 'drift '+action;
      } else if (x >= .5) {
        action = y < .43 ? 'nitro' : 'up';
      } else if (y >= .43) {
        action = 'down';
      }
      // O pacote exige um toque novo, nunca um deslize acidental sobre LANÇAR.
    }
    if (touch.action === action) return;
    touch.action = action;
    this.sync();
  }

  reset() {
    this.fingers.clear();
    this.heldKeys.clear();
    this.sync();
  }

  sync() {
    const active = new Set();
    for (const code of this.heldKeys) active.add(keys[code]);
    for (const {action} of this.fingers.values()) {
      for (const key of action.split(' ')) active.add(key);
    }
    if (active.has('down') && this.fingers.size) {
      active.delete('nitro');
      active.delete('up');
    }
    for (const [action, button] of this.buttons) {
      button.classList.toggle('pressed', active.has(action));
      if (action !== 'throw') this.input[action] = active.has(action);
    }
  }

  feedback(car) {
    this.buttons.get('throw').classList.toggle('cooling', car.dead || car.throwCooldown > 0);
    this.buttons.get('nitro').classList.toggle('cooling', car.dead || car.nitro <= 2);
  }
}
