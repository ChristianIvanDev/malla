import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ModelFiles } from '../App';

export interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

/** Normaliza una ruta para comparar: «./texturas/Madera%20Base.png» → «madera base.png». */
export function baseName(url: string): string {
  const clean = decodeURIComponent(url.split(/[?#]/)[0]).replace(/\\/g, '/');
  return clean.split('/').pop()!.toLowerCase();
}

/**
 * Los modelos se refieren a otros archivos por su nombre («escena.bin», «madera.png»).
 * Este gestor intercepta esas peticiones y las sirve desde los archivos que soltó el usuario,
 * con URLs blob: locales. Así nada sale a la red y da igual la carpeta en la que estaban.
 */
export function createManager(files: Map<string, File>): { manager: THREE.LoadingManager; missing: Set<string>; release: () => void } {
  const byName = new Map<string, File>();
  files.forEach((f, name) => byName.set(baseName(name), f));
  const urls = new Map<string, string>();
  const missing = new Set<string>();
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url)) return url;
    const file = byName.get(baseName(url));
    if (!file) {
      missing.add(baseName(url));
      return url;
    }
    if (!urls.has(file.name)) urls.set(file.name, URL.createObjectURL(file));
    return urls.get(file.name)!;
  });
  return { manager, missing, release: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}

export async function loadModel(model: ModelFiles): Promise<LoadedModel & { missing: string[] }> {
  const { manager, missing, release } = createManager(model.all);
  try {
    const data = await model.main.arrayBuffer();
    const loader = new GLTFLoader(manager);
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(data, '');
    return { scene: gltf.scene, animations: gltf.animations, missing: [...missing] };
  } finally {
    // Las texturas ya se decodificaron: las URLs temporales se pueden liberar.
    setTimeout(release, 5000);
  }
}
