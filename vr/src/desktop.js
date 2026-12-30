// Flat-screen preview so the level can be checked without a headset.
// Drag to look, WASD to move, Space to jump.
const SPEED = 4;
const JUMP = 4.5;

export class DesktopControls {
  constructor(element) {
    this.pitch = 0;
    this.turned = 0;
    this.keys = new Set();
    addEventListener('keydown', (e) => this.keys.add(e.code));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    element.style.touchAction = 'none';
    element.addEventListener('pointerdown', (e) => element.setPointerCapture(e.pointerId));
    element.addEventListener('pointermove', (e) => {
      if (!e.buttons) return;
      this.turned -= e.movementX * 0.004;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.004));
    });
  }

  drive(locomotion) {
    locomotion.yaw += this.turned;
    this.turned = 0;
    const axis = (plus, minus) => Number(this.keys.has(plus)) - Number(this.keys.has(minus));
    const x = axis('KeyD', 'KeyA');
    const z = axis('KeyS', 'KeyW');
    if (x || z) {
      const scale = SPEED / Math.hypot(x, z);
      const sin = Math.sin(locomotion.yaw);
      const cos = Math.cos(locomotion.yaw);
      locomotion.velocity.x = (x * cos + z * sin) * scale;
      locomotion.velocity.z = (z * cos - x * sin) * scale;
    }
    if (this.keys.has('Space') && locomotion.grounded) locomotion.velocity.y = JUMP;
  }
}
