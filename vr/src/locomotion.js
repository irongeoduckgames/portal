import * as THREE from '../vendor/three.module.js';

// Arm-swing locomotion: there are no legs and no walk stick. A hand that touches
// a surface sticks to it, so moving the real hand moves the body the opposite
// way. Letting go mid-push launches you with the speed you built up.

export const TUNING = {
  gravity: 9.8,
  handRadius: 0.05,
  maxArmLength: 1.2, // meters from head to hand
  unstickDistance: 1, // a stuck hand lets go when the real one is this far away
  minLaunchSpeed: 0.4, // slower pushes just hold you in place
  launchMultiplier: 1.1,
  maxLaunchSpeed: 6.5,
  velocityWindow: 0.1, // seconds of motion averaged into a launch
  bodyFriction: 6, // m/s^2 while sliding on the ground
};

// The body is a stack of spheres hanging from the head: [offset below head, radius].
// The lowest point sets how high your head sits when resting: 0.62 m.
const BODY = [[0, 0.15], [0.22, 0.17], [0.45, 0.17]];
const BODY_STEP = 0.07;
const MAX_TRACKING_JUMP = 1; // larger head jumps are recenters, not movement
const UP = new THREE.Vector3(0, 1, 0);

export class Locomotion {
  constructor(world, spawn = new THREE.Vector3(0, 1.2, 0)) {
    this.world = world;
    this.spawn = spawn;
    this.position = new THREE.Vector3(); // tracking-space origin in the world
    this.yaw = 0;
    this.velocity = new THREE.Vector3();
    this.head = null; // world position, null until the first step
    this.grounded = false;
    this.hands = [0, 1].map(() => ({
      position: new THREE.Vector3(),
      tracked: false,
      touching: false,
    }));
    this.history = [];
  }

  toWorld(local) {
    return local.clone().applyAxisAngle(UP, this.yaw).add(this.position);
  }

  // Shifts the tracking space so that headLocal lands on `target`.
  alignHead(headLocal, target) {
    const error = target.clone().sub(this.toWorld(headLocal));
    this.position.add(error);
  }

  respawn(headLocal) {
    this.velocity.set(0, 0, 0);
    this.placeHead(headLocal, this.spawn);
  }

  // Moves the tracking space so the head is at `target`, ignoring collision.
  placeHead(headLocal, target) {
    this.alignHead(headLocal, target);
    this.head = target.clone();
    this.history = [];
    this.releaseHands();
  }

  turn(angle, headLocal) {
    this.yaw += angle;
    this.alignHead(headLocal, this.head); // pivot on the head
    this.velocity.applyAxisAngle(UP, angle);
    for (const sample of this.history) sample.move.applyAxisAngle(UP, angle);
    this.releaseHands();
  }

  releaseHands() {
    for (const hand of this.hands) hand.tracked = hand.touching = false;
  }

  // headLocal and handsLocal are tracking-space positions; a hand may be null.
  step(dt, headLocal, handsLocal) {
    if (dt <= 0) return;
    if (!this.head) this.respawn(headLocal);
    if (this.toWorld(headLocal).distanceTo(this.head) > MAX_TRACKING_JUMP) {
      this.placeHead(headLocal, this.head.clone());
    }

    const start = this.position.clone();
    this.grounded = false;

    this.velocity.y -= TUNING.gravity * dt;
    this.moveBody(headLocal, this.velocity.clone().multiplyScalar(dt));

    // Find which hands are pressing on something, and how far the body has to
    // move for each real hand to line up with its contact point.
    const push = new THREE.Vector3();
    let contacts = 0;
    let released = false;
    this.hands.forEach((hand, i) => {
      const wasTouching = hand.touching;
      hand.touching = false;
      if (!handsLocal[i]) {
        hand.tracked = false;
        return;
      }
      const target = this.handTarget(handsLocal[i]);
      if (!hand.tracked || hand.position.distanceTo(target) > TUNING.unstickDistance) {
        // Restart from the head so a hand can never appear behind a wall.
        hand.position.copy(this.world.sweep(this.head, target, TUNING.handRadius).position);
        hand.tracked = true;
        return;
      }
      // Slight downward bias so a hand resting on a surface carries weight.
      const pressed = target.clone();
      pressed.y -= 2 * TUNING.gravity * dt * dt;
      const { position, hit } = this.world.sweep(hand.position, pressed, TUNING.handRadius);
      if (hit) {
        if (!wasTouching) hand.position.copy(position); // new grip point
        hand.touching = true;
        push.add(hand.position).sub(target);
        contacts++;
      } else if (wasTouching) {
        released = true;
      }
    });

    if (contacts) {
      this.velocity.set(0, 0, 0);
      this.moveBody(headLocal, push.divideScalar(contacts));
    }

    this.hands.forEach((hand, i) => {
      if (!hand.tracked || hand.touching) return;
      const target = this.handTarget(handsLocal[i]);
      hand.position.copy(this.world.sweep(hand.position, target, TUNING.handRadius).position);
    });

    this.recordMotion(this.position.clone().sub(start), dt);
    if (contacts || released) this.launch();
    else if (this.grounded) this.applyFriction(dt);
  }

  handTarget(local) {
    const offset = this.toWorld(local).sub(this.head);
    return offset.clampLength(0, TUNING.maxArmLength).add(this.head);
  }

  // Slides the body from where it was to where tracking plus `move` puts it.
  moveBody(headLocal, move) {
    const goal = this.toWorld(headLocal).add(move);
    const travel = goal.clone().sub(this.head);
    const steps = Math.max(1, Math.ceil(travel.length() / BODY_STEP));
    travel.divideScalar(steps);
    for (let i = 0; i < steps; i++) {
      this.head.add(travel);
      for (let pass = 0; pass < 3; pass++) {
        if (!this.pushBodyOut()) break;
      }
    }
    this.alignHead(headLocal, this.head);
  }

  pushBodyOut() {
    let touched = false;
    for (const [below, radius] of BODY) {
      const center = this.head.clone();
      center.y -= below;
      for (const normal of this.world.pushOut(center, radius)) {
        touched = true;
        if (normal.y > 0.7) this.grounded = true;
        const into = this.velocity.dot(normal);
        if (into < 0) this.velocity.addScaledVector(normal, -into);
      }
      center.y += below;
      this.head.copy(center);
    }
    return touched;
  }

  recordMotion(move, dt) {
    this.history.push({ move, dt });
    let total = this.history.reduce((sum, s) => sum + s.dt, 0);
    while (this.history.length > 1 && total - this.history[0].dt >= TUNING.velocityWindow) {
      total -= this.history.shift().dt;
    }
  }

  launch() {
    const average = new THREE.Vector3();
    let time = 0;
    for (const sample of this.history) {
      average.add(sample.move);
      time += sample.dt;
    }
    average.divideScalar(time);
    if (average.length() < TUNING.minLaunchSpeed) return;
    this.velocity
      .copy(average)
      .multiplyScalar(TUNING.launchMultiplier)
      .clampLength(0, TUNING.maxLaunchSpeed);
  }

  applyFriction(dt) {
    const { x, z } = this.velocity;
    const speed = Math.hypot(x, z);
    if (!speed) return;
    const keep = Math.max(0, speed - TUNING.bodyFriction * dt) / speed;
    this.velocity.x *= keep;
    this.velocity.z *= keep;
  }
}
