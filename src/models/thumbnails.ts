// One small off-screen renderer shared by everything that needs a picture of a model:
// library thumbnails (a three-quarter view), and model layers in the editor (seen straight
// on, as on the page, copied into the layer's own 2D canvas).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let R: THREE.WebGLRenderer | null = null;
let envTex: THREE.Texture | null = null;

export function sharedRenderer() {
  if (!R) {
    const c = document.createElement('canvas');
    R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.setPixelRatio(1);
    R.setClearColor(0x000000, 0);
    const pm = new THREE.PMREMGenerator(R);
    envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return R;
}

/** Soft studio light: an environment for shiny materials plus a key light from the top left. */
export function studio(scene: THREE.Scene) {
  sharedRenderer();
  scene.environment = envTex;
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-1, 1.4, 2);
  scene.add(key);
  return scene;
}

/** A three-quarter picture of a model (any size; it is framed to fit), as a PNG. */
export async function thumbnailOf(obj: THREE.Object3D, size = 256): Promise<Blob | null> {
  const r = sharedRenderer();
  r.setSize(size, size, false);
  const scene = studio(new THREE.Scene());
  const holder = new THREE.Group();
  holder.add(obj);
  scene.add(holder);
  const box = new THREE.Box3().setFromObject(obj, true);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const d = (sphere.radius || 0.5) / Math.sin((15 * Math.PI) / 180);
  cam.position.copy(sphere.center).add(new THREE.Vector3(0.55, 0.45, 1).normalize().multiplyScalar(d));
  cam.lookAt(sphere.center);
  r.render(scene, cam);
  holder.remove(obj);
  return new Promise((ok) => r.domElement.toBlob((b) => ok(b), 'image/png'));
}

/**
 * Draws a model seen straight on, as it sits on the page: `root` is in page units
 * (x right, y up, z out of the paper) centred on the layer; the target canvas covers
 * `w` × `h` page units around the centre.
 */
export function drawStraightOn(target: HTMLCanvasElement, root: THREE.Object3D, w: number, h: number) {
  const r = sharedRenderer();
  r.setSize(target.width, target.height, false);
  const scene = studio(new THREE.Scene());
  scene.add(root);
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -5000, 5000);
  cam.position.set(0, 0, 2000);
  cam.lookAt(0, 0, 0);
  r.render(scene, cam);
  scene.remove(root);
  const g = target.getContext('2d')!;
  g.clearRect(0, 0, target.width, target.height);
  g.drawImage(r.domElement, 0, 0);
}

/** One frame of a model turning slowly on the spot (three-quarter view), into a 2D canvas. */
export function drawTurntable(target: HTMLCanvasElement, obj: THREE.Object3D, angle: number) {
  const r = sharedRenderer();
  r.setSize(target.width, target.height, false);
  const scene = studio(new THREE.Scene());
  const spin = new THREE.Group();
  spin.rotation.y = angle;
  spin.add(obj);
  scene.add(spin);
  const cam = new THREE.PerspectiveCamera(30, target.width / target.height, 0.01, 100);
  const d = 0.62 / Math.sin((15 * Math.PI) / 180);
  cam.position.set(0, 0.32, 1).normalize().multiplyScalar(d);
  cam.lookAt(0, 0, 0);
  r.render(scene, cam);
  spin.remove(obj);
  const g = target.getContext('2d')!;
  g.clearRect(0, 0, target.width, target.height);
  g.drawImage(r.domElement, 0, 0);
}
