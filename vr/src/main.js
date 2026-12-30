import * as THREE from '../vendor/three.module.js';
import { VRButton } from '../vendor/VRButton.js';
import { World } from './world.js';
import { Locomotion, TUNING } from './locomotion.js';
import { DesktopControls } from './desktop.js';

const SNAP_TURN = Math.PI / 6;
const FALL_LIMIT = -15;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.append(renderer.domElement, VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c4d6);
scene.fog = new THREE.Fog(0xa9c4d6, 25, 70);
scene.add(new THREE.HemisphereLight(0xffffff, 0x55605a, 2));
const sun = new THREE.DirectionalLight(0xfff2dd, 2);
sun.position.set(4, 10, 6);
scene.add(sun);

const world = new World();
scene.add(...world.createMeshes());

const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
const player = new THREE.Group(); // the headset's tracking space
player.add(camera);
scene.add(player);

const handMeshes = [0x3fb6a8, 0xf0a13a].map((color) => {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(TUNING.handRadius, 20, 14),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
});

const locomotion = new Locomotion(world);
const desktop = new DesktopControls(renderer.domElement);
let snapReady = true;
let lastTime = 0;

function toVector({ x, y, z }) {
  return new THREE.Vector3(x, y, z);
}

function stepVR(dt, frame) {
  const space = renderer.xr.getReferenceSpace();
  const viewer = space && frame.getViewerPose(space);
  if (!viewer) return;
  const head = toVector(viewer.transform.position);

  const hands = [null, null];
  const sources = [null, null];
  for (const source of frame.session.inputSources) {
    const index = ['left', 'right'].indexOf(source.handedness);
    if (index < 0 || !source.gripSpace) continue;
    sources[index] = source;
    const pose = frame.getPose(source.gripSpace, space);
    if (pose) hands[index] = toVector(pose.transform.position);
  }

  const before = locomotion.hands.map((hand) => hand.touching);
  locomotion.step(dt, head, hands);
  locomotion.hands.forEach((hand, i) => {
    if (hand.touching && !before[i]) {
      sources[i]?.gamepad?.hapticActuators?.[0]?.pulse?.(0.4, 40);
    }
  });

  const stick = sources[1]?.gamepad?.axes[2] ?? 0;
  if (snapReady && Math.abs(stick) > 0.7) {
    locomotion.turn(-Math.sign(stick) * SNAP_TURN, head);
    snapReady = false;
  } else if (Math.abs(stick) < 0.3) {
    snapReady = true;
  }
  if (locomotion.head.y < FALL_LIMIT) locomotion.respawn(head);
}

function stepDesktop(dt) {
  const head = new THREE.Vector3();
  desktop.drive(locomotion);
  locomotion.step(dt, head, [null, null]);
  if (locomotion.head.y < FALL_LIMIT) locomotion.respawn(head);
  camera.position.copy(head);
  camera.rotation.set(desktop.pitch, 0, 0);
}

function resize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
renderer.xr.addEventListener('sessionend', resize);
resize();

renderer.setAnimationLoop((time, frame) => {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  if (renderer.xr.isPresenting) stepVR(dt, frame);
  else stepDesktop(dt);

  player.position.copy(locomotion.position);
  player.rotation.y = locomotion.yaw;
  handMeshes.forEach((mesh, i) => {
    mesh.visible = locomotion.hands[i].tracked;
    mesh.position.copy(locomotion.hands[i].position);
  });
  renderer.render(scene, camera);
});

window.game = { locomotion, world }; // for poking at from the browser console
