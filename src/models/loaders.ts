// Reading 3D models: glTF/GLB (with Draco and meshopt compression), OBJ (+MTL). Every
// model is normalised the same way — centred, its largest side 1 unit — so a layer only
// needs to say how big it should be on the page. Imports are stored as one .glb.

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { modelsRepo, type ModelMeta, type ModelSource } from './store';
import type { ModelLayer } from '../model/types';
import { buildGenerated } from './generated';
import { thumbnailOf } from './thumbnails';

export interface ModelTemplate {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  /** The normalised bounding box (largest side 1). */
  box: THREE.Box3;
  skinned: boolean;
}

let gltfLoader: GLTFLoader | null = null;
function loader(manager?: THREE.LoadingManager) {
  if (!manager && gltfLoader) return gltfLoader;
  const l = new GLTFLoader(manager);
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('draco/', window.location.href).href);
  l.setDRACOLoader(draco);
  l.setMeshoptDecoder(MeshoptDecoder);
  if (!manager) gltfLoader = l;
  return l;
}

export function parseGlb(data: ArrayBuffer | string, manager?: THREE.LoadingManager, path = ''): Promise<GLTF> {
  return new Promise((ok, fail) => loader(manager).parse(data, path, ok, fail));
}

/** Centres the model and scales it so its largest side is 1; keeps its own up and front. */
export function normalise(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  const size = box.getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.y, size.z) || 1;
  const c = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  holder.name = '__normalised';
  while (root.children.length) holder.add(root.children[0]);
  holder.position.copy(c).multiplyScalar(-1 / big);
  holder.scale.setScalar(1 / big);
  // keep the root's own transform inside the holder
  const inner = new THREE.Group();
  inner.position.copy(root.position);
  inner.quaternion.copy(root.quaternion);
  inner.scale.copy(root.scale);
  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  while (holder.children.length) inner.add(holder.children[0]);
  holder.add(inner);
  root.add(holder);
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root, true);
}

function prepare(scene: THREE.Object3D) {
  let skinned = false;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
      // animated or skinned parts move outside their rest bounds
      m.frustumCulled = false;
    }
  });
  return skinned;
}

const templates = new Map<string, Promise<ModelTemplate | null>>();

async function fromGlb(buf: ArrayBuffer): Promise<ModelTemplate> {
  const g = await parseGlb(buf);
  const scene = g.scene;
  const skinned = prepare(scene);
  const box = normalise(scene);
  return { scene, animations: g.animations, box, skinned };
}

/** The model of a layer (shared template; use `instance` to put it in a scene). */
export function modelTemplate(l: Pick<ModelLayer, 'modelId' | 'gen'>): Promise<ModelTemplate | null> {
  const key = l.gen ? `gen:${JSON.stringify(l.gen)}` : `id:${l.modelId}`;
  let p = templates.get(key);
  if (!p) {
    p = (async () => {
      try {
        if (l.gen) {
          const scene = await buildGenerated(l.gen);
          const skinned = prepare(scene);
          return { scene, animations: [], box: normalise(scene), skinned };
        }
        if (!l.modelId) return null;
        const buf = await modelsRepo.glb(l.modelId);
        return buf ? await fromGlb(buf) : null;
      } catch (e) {
        console.warn('model failed to load', e);
        return null;
      }
    })();
    templates.set(key, p);
    // a failed load may work later (file still downloading)
    void p.then((t) => { if (!t) templates.delete(key); });
  }
  return p;
}

/** A copy of a template that can be posed and animated on its own. */
export function instance(t: ModelTemplate): THREE.Object3D {
  return t.skinned ? SkeletonUtils.clone(t.scene) : t.scene.clone(true);
}

export function forgetTemplate(modelId: string) {
  templates.delete(`id:${modelId}`);
}

// ---- import -------------------------------------------------------------------------------

const ext = (name: string) => name.toLowerCase().split('?')[0].split('.').pop() ?? '';

async function toGlb(scene: THREE.Object3D, animations: THREE.AnimationClip[]): Promise<ArrayBuffer> {
  const out = await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: true });
  return out as ArrayBuffer;
}

function countTris(scene: THREE.Object3D) {
  let n = 0;
  scene.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!(o as THREE.Mesh).isMesh || !g) return;
    n += (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
  });
  return Math.round(n);
}

export interface ImportInfo {
  name: string;
  source: ModelSource;
  author?: string;
  license?: string;
  url?: string;
  attribution?: string;
  category?: string;
  tags?: string[];
}

/** Stores a .glb in the library with a picture of it; returns its entry. */
export async function saveGlb(buf: ArrayBuffer, info: ImportInfo, id = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`): Promise<ModelMeta> {
  const g = await parseGlb(buf.slice(0));
  const meta: ModelMeta = {
    id, name: info.name, source: info.source, author: info.author, license: info.license, url: info.url,
    attribution: info.attribution, category: info.category, tags: info.tags,
    clips: g.animations.map((a) => a.name || 'Animasyon'), tris: countTris(g.scene), bytes: buf.byteLength, createdAt: Date.now(),
  };
  const scene = g.scene;
  prepare(scene);
  normalise(scene);
  const thumb = await thumbnailOf(scene, 256).catch(() => null);
  await modelsRepo.put(meta, new Blob([buf], { type: 'model/gltf-binary' }), thumb);
  forgetTemplate(id);
  return meta;
}

/** Files picked by the user: a .glb, a .gltf with its .bin and textures, or an .obj (+ .mtl). */
export async function importFiles(files: File[]): Promise<ModelMeta> {
  const main = files.find((f) => ext(f.name) === 'glb') ?? files.find((f) => ext(f.name) === 'gltf') ?? files.find((f) => ext(f.name) === 'obj');
  if (!main) throw new Error('.glb, .gltf ya da .obj dosyası seç');
  const name = main.name.replace(/\.[^.]+$/, '');
  const byName = new Map(files.map((f) => [f.name.split('/').pop()!.toLowerCase(), f]));
  return importParts(main.name, async (n) => {
    const f = byName.get(n.split('/').pop()!.toLowerCase());
    return f ? f.arrayBuffer() : null;
  }, { name, source: 'file' });
}

/** A link to a .glb / .gltf / .obj file (its textures and .bin are fetched next to it). */
export async function importUrl(url: string, getBinary: (u: string) => Promise<ArrayBuffer>): Promise<ModelMeta> {
  const base = url.split('?')[0];
  const name = decodeURIComponent(base.split('/').pop() ?? 'model').replace(/\.[^.]+$/, '') || 'model';
  return importParts(url, async (n) => {
    if (n === url) return getBinary(url);
    try {
      return await getBinary(new URL(n, url).href);
    } catch {
      return null;
    }
  }, { name, source: 'url', url });
}

/**
 * Brings any supported model in through `read` (which returns the bytes of a file by name,
 * relative to the main one) and saves it as one .glb.
 */
export async function importParts(mainName: string, read: (name: string) => Promise<ArrayBuffer | null>, info: ImportInfo): Promise<ModelMeta> {
  const mainBuf = await read(mainName);
  if (!mainBuf) throw new Error('Dosya okunamadı');
  const kind = ext(mainName);
  const magic = new Uint8Array(mainBuf, 0, 4);
  const isGlb = magic[0] === 0x67 && magic[1] === 0x6c && magic[2] === 0x54 && magic[3] === 0x46; // "glTF"
  if (kind === 'glb' || isGlb) return saveGlb(mainBuf, info);

  // everything else is loaded with its side files, then written out as one .glb
  const urls: string[] = [];
  const manager = new THREE.LoadingManager();
  const blobs = new Map<string, string>();
  const prefetch = async (names: string[]) => {
    for (const n of names) {
      if (blobs.has(n)) continue;
      const b = await read(n);
      if (!b) continue;
      const u = URL.createObjectURL(new Blob([b]));
      urls.push(u);
      blobs.set(n, u);
    }
  };
  manager.setURLModifier((u) => {
    const key = [...blobs.keys()].find((k) => u.endsWith(k) || u.endsWith(encodeURI(k)));
    return key ? blobs.get(key)! : u;
  });
  try {
    if (kind === 'gltf') {
      const text = new TextDecoder().decode(mainBuf);
      const json = JSON.parse(text) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
      const side = [...(json.buffers ?? []), ...(json.images ?? [])].map((x) => x.uri).filter((u): u is string => !!u && !u.startsWith('data:'));
      await prefetch(side.map((s) => decodeURIComponent(s)));
      const g = await parseGlb(text, manager, '');
      return saveGlb(await toGlb(g.scene, g.animations), info);
    }
    if (kind === 'obj') {
      const text = new TextDecoder().decode(mainBuf);
      const mtlName = text.match(/^mtllib\s+(.+)$/m)?.[1]?.trim();
      const obj = new OBJLoader(manager);
      if (mtlName) {
        const mtlBuf = await read(mtlName);
        if (mtlBuf) {
          const mtlText = new TextDecoder().decode(mtlBuf);
          const maps = [...mtlText.matchAll(/^\s*map_\w+\s+(?:-\S+\s+\S+\s+)*(.+)$/gm)].map((m) => m[1].trim());
          await prefetch(maps);
          const mats = new MTLLoader(manager).parse(mtlText, '');
          mats.preload();
          obj.setMaterials(mats);
        }
      }
      const group = obj.parse(text);
      // wait for textures referenced by the materials
      await new Promise<void>((r) => { if (!urls.length) r(); else { manager.onLoad = () => r(); setTimeout(r, 4000); } });
      return saveGlb(await toGlb(group, []), info);
    }
    throw new Error('Desteklenen biçimler: .glb, .gltf, .obj');
  } finally {
    setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 10000);
  }
}
