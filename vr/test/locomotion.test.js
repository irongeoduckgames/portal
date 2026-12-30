import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../vendor/three.module.js';
import { World } from '../src/world.js';
import { Locomotion, TUNING } from '../src/locomotion.js';

const HEAD = new Vector3(0, 1.6, 0);
const FLOOR = { pos: [0, -0.5, 0], size: [60, 1, 60] };
const REST = 0.62;

// Runs `seconds` of play. `hands(t)` gives hand offsets from the head.
function run(loco, seconds, hands = () => [null, null], { fps = 90, head = () => HEAD, each } = {}) {
  const frames = Math.round(seconds * fps);
  for (let i = 1; i <= frames; i++) {
    const h = head(i / fps);
    loco.step(1 / fps, h, hands(i / fps).map((o) => o && new Vector3(...o).add(h)));
    each?.();
  }
}
const settled = (level = [FLOOR]) => {
  const loco = new Locomotion(new World(level));
  run(loco, 2);
  return loco;
};
const near = (a, b, tolerance = 0.01) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);

test('body falls and rests on the baseplate', () => {
  const loco = settled();
  near(loco.head.y, REST);
  near(loco.velocity.length(), 0);
});

test('hands stop at the floor and pushing down lifts the body', () => {
  const loco = settled();
  run(loco, 1.5, (t) => {
    const y = -0.5 - Math.min(t, 1) * 0.3;
    return [[-0.2, y, -0.2], [0.2, y, -0.2]];
  });
  near(loco.head.y, 0.8 + TUNING.handRadius, 0.02);
  for (const hand of loco.hands) near(hand.position.y, TUNING.handRadius);
});

for (const fps of [72, 90, 120]) {
  test(`pulling hands back launches forward at ${fps} fps`, () => {
    const loco = settled();
    run(loco, 0.1, () => [[-0.2, -0.62, -0.4], [0.2, -0.62, -0.4]], { fps });
    run(loco, 0.2, (t) => [[-0.2, -0.62 - t, -0.4 + 4 * t], [0.2, -0.62 - t, -0.4 + 4 * t]], { fps });
    run(loco, 0.05, () => [[-0.2, -0.3, 0], [0.2, -0.3, 0]], { fps });
    assert.ok(loco.velocity.z < -2.5, `velocity ${loco.velocity.z}`);
    assert.ok(loco.velocity.y > 0, `velocity ${loco.velocity.y}`);
    run(loco, 4);
    near(loco.velocity.length(), 0);
  });
}

test('launch speed is capped', () => {
  const loco = settled();
  run(loco, 0.1, () => [[0, -0.6, 0], null]);
  let top = 0;
  run(loco, 0.05, (t) => [[0, -0.6 - 12 * t, 0], null], {
    each: () => (top = Math.max(top, loco.velocity.length())),
  });
  assert.ok(top > 3 && top <= TUNING.maxLaunchSpeed + 1e-6, `top ${top}`);
});

test('walking the real head into a wall does not go through it', () => {
  const loco = settled([FLOOR, { pos: [0, 2, -1], size: [4, 4, 0.2] }]);
  run(loco, 2, undefined, { head: (t) => new Vector3(0, 1.6, -t * 1.5) });
  near(loco.head.z, -0.9 + 0.17);
});

test('a hand cannot reach through a wall, even when tracking resumes', () => {
  const loco = settled([FLOOR, { pos: [0, 2, -0.5], size: [4, 4, 0.2] }]);
  run(loco, 0.5, () => [[0, 0, -0.9], null]);
  assert.ok(loco.hands[0].position.z >= -0.4 + TUNING.handRadius - 1e-3);
});

test('a hand hooked over a ledge holds the body up', () => {
  const loco = new Locomotion(new World([FLOOR, { pos: [0, 1.5, -0.6], size: [2, 3, 0.6] }]), new Vector3(0, 3, 0));
  run(loco, 2, () => [[0, 0.1, -0.5], null]);
  near(loco.head.y, 3 + TUNING.handRadius - 0.1, 0.03);
});

test('turning pivots around the head', () => {
  const loco = settled();
  const head = new Vector3(0.5, 1.6, 0.3);
  run(loco, 0.1, undefined, { head: () => head });
  const before = loco.head.clone();
  loco.turn(Math.PI / 6, head);
  near(loco.toWorld(head).distanceTo(before), 0);
});

test('headset recenter does not move the player', () => {
  const loco = settled();
  const before = loco.head.clone();
  run(loco, 0.5, undefined, { head: () => new Vector3(3, 0, 2) });
  near(loco.head.distanceTo(before), 0);
});
