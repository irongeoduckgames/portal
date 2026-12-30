import * as THREE from '../vendor/three.module.js';

// Every solid in the level is a box: { pos, size, rot (Euler, optional), color }.
// This one list drives both rendering and collision.
export const LEVEL = [
  // The baseplate. Its top surface is y = 0.
  { pos: [0, -0.5, 0], size: [60, 1, 60], color: 0x4f7a52, grid: true },

  // Practice pieces for climbing. Delete these for a bare baseplate.
  { pos: [-4, 0.4, -5], size: [2, 0.8, 2], color: 0x8b8f98 },
  { pos: [-4, 0.8, -7], size: [2, 1.6, 2], color: 0x767a84 },
  { pos: [0, 1.5, -9], size: [3, 3, 0.5], color: 0xa7674b }, // two facing walls
  { pos: [0, 1.5, -7.6], size: [3, 3, 0.5], color: 0xa7674b },
  { pos: [5, 0.6, -6], size: [2.5, 0.3, 5], rot: [0.35, 0, 0], color: 0x5c7fa3 }, // ramp
];

export class World {
  constructor(level = LEVEL) {
    this.boxes = level.map((b) => {
      const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(b.rot ?? [0, 0, 0])));
      return {
        ...b,
        center: new THREE.Vector3(...b.pos),
        half: new THREE.Vector3(...b.size).multiplyScalar(0.5),
        quat,
        inverse: quat.clone().invert(),
      };
    });
  }

  // Pushes a sphere out of any box it overlaps, moving `center` in place.
  // Returns the contact normals (empty when nothing was touched).
  pushOut(center, radius) {
    const normals = [];
    for (const box of this.boxes) {
      const local = center.clone().sub(box.center).applyQuaternion(box.inverse);
      const nearest = local.clone().clamp(box.half.clone().negate(), box.half);
      const normal = local.clone().sub(nearest);
      const distance = normal.length();
      let depth;
      if (distance > 1e-7) {
        depth = radius - distance;
        normal.divideScalar(distance);
      } else {
        // Center is inside the box: leave through the closest face.
        let axis = 'x';
        for (const a of ['y', 'z']) {
          if (box.half[a] - Math.abs(local[a]) < box.half[axis] - Math.abs(local[axis])) axis = a;
        }
        normal.set(0, 0, 0);
        normal[axis] = Math.sign(local[axis]) || 1;
        depth = radius + box.half[axis] - Math.abs(local[axis]);
      }
      if (depth <= 1e-5) continue;
      normal.applyQuaternion(box.quat);
      center.addScaledVector(normal, depth);
      normals.push(normal);
    }
    return normals;
  }

  // Moves a sphere from `from` toward `to`, stopping at the first surface.
  sweep(from, to, radius) {
    const steps = Math.max(1, Math.ceil(from.distanceTo(to) / (radius * 0.5)));
    const position = from.clone();
    for (let i = 1; i <= steps; i++) {
      position.lerpVectors(from, to, i / steps);
      if (this.pushOut(position, radius).length) return { position, hit: true };
    }
    return { position, hit: false };
  }

  createMeshes() {
    return this.boxes.map((box) => {
      const material = new THREE.MeshLambertMaterial({ color: box.color });
      if (box.grid) {
        material.map = gridTexture();
        material.map.repeat.set(box.size[0], box.size[2]); // one tile per meter
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...box.size), material);
      mesh.position.copy(box.center);
      mesh.quaternion.copy(box.quat);
      return mesh;
    });
  }
}

function gridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#a8b0a8';
  g.lineWidth = 6;
  g.strokeRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
