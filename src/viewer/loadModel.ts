import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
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
export function createManager(files: Map<string, File>): {
  manager: THREE.LoadingManager;
  missing: Set<string>;
  idle: () => Promise<void>;
  release: () => void;
} {
  const byName = new Map<string, File>();
  files.forEach((f, name) => byName.set(baseName(name), f));
  const urls = new Map<string, string>();
  const missing = new Set<string>();
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    // Solo se buscan entre los archivos soltados las rutas relativas; las absolutas son de la propia app.
    if (/^(blob|data):|^(https?:)?\/\/|^\//.test(url)) return url;
    const file = byName.get(baseName(url));
    if (!file) {
      missing.add(baseName(url));
      return url;
    }
    if (!urls.has(file.name)) urls.set(file.name, URL.createObjectURL(file));
    return urls.get(file.name)!;
  });
  // Cuenta las cargas en curso (texturas que llegan después del modelo, como las de un .mtl).
  let pending = 0;
  let waiters: (() => void)[] = [];
  const settle = () => {
    if (pending > 0) return;
    waiters.forEach((w) => w());
    waiters = [];
  };
  const start = manager.itemStart.bind(manager);
  const end = manager.itemEnd.bind(manager);
  manager.itemStart = (url) => {
    pending++;
    start(url);
  };
  manager.itemEnd = (url) => {
    pending = Math.max(0, pending - 1);
    end(url);
    settle();
  };
  const idle = () =>
    new Promise<void>((resolve) => {
      if (pending === 0) return resolve();
      waiters.push(resolve);
      setTimeout(resolve, 10_000); // una textura rota no debe bloquear la apertura
    });
  return { manager, missing, idle, release: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}

/** Convierte un OBJ (texto) en escena. Función pura para poder probarla sin navegador. */
export function parseObj(text: string, materials?: MTLLoader.MaterialCreator): THREE.Group {
  const loader = new OBJLoader();
  if (materials) loader.setMaterials(materials);
  return loader.parse(text);
}

/**
 * Convierte un STL en escena. Los STL vienen de CAD e impresión 3D: no traen material ni
 * jerarquía, y casi siempre usan Z como «arriba». Se gira para que quede de pie.
 */
export function parseStl(data: ArrayBuffer, name: string): THREE.Group {
  const geometry = new STLLoader().parse(data);
  geometry.rotateX(-Math.PI / 2);
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const hasColors = !!geometry.attributes.color;
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ name: 'STL', color: hasColors ? 0xffffff : 0xb9bcc6, vertexColors: hasColors, roughness: 0.55, metalness: 0.1 }),
  );
  mesh.name = name.replace(/\.stl$/i, '');
  const group = new THREE.Group();
  group.add(mesh);
  return group;
}

// Los lectores menos comunes se descargan solo cuando un modelo los necesita.
let ktx2: import('three/addons/loaders/KTX2Loader.js').KTX2Loader | null = null;
let draco: import('three/addons/loaders/DRACOLoader.js').DRACOLoader | null = null;

/** ¿El GLB/glTF usa compresión que requiere decodificador? Se mira el JSON de extensiones. */
export function requiredExtensions(data: ArrayBuffer): string[] {
  const bytes = new Uint8Array(data);
  let json = '';
  if (String.fromCharCode(...bytes.subarray(0, 4)) === 'glTF') {
    const view = new DataView(data);
    const len = view.getUint32(12, true);
    json = new TextDecoder().decode(bytes.subarray(20, 20 + len));
  } else {
    json = new TextDecoder().decode(bytes);
  }
  try {
    return (JSON.parse(json).extensionsUsed as string[] | undefined) ?? [];
  } catch {
    return [];
  }
}

export async function loadModel(model: ModelFiles, renderer?: THREE.WebGLRenderer): Promise<LoadedModel & { missing: string[] }> {
  const { manager, missing, idle, release } = createManager(model.all);
  try {
    let result: LoadedModel;
    if (model.format === 'glb' || model.format === 'gltf') {
      const data = await model.main.arrayBuffer();
      const used = requiredExtensions(data);
      const loader = new GLTFLoader(manager);
      loader.setMeshoptDecoder(MeshoptDecoder);
      // three.js trae sus decodificadores y Vite los sirve desde el mismo sitio: no se usa ningún CDN.
      if (used.includes('KHR_draco_mesh_compression')) {
        const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
        draco ??= new DRACOLoader();
        loader.setDRACOLoader(draco);
      }
      if (renderer && used.includes('KHR_texture_basisu')) {
        const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');
        ktx2 ??= new KTX2Loader().detectSupport(renderer);
        loader.setKTX2Loader(ktx2);
      }
      const gltf = await loader.parseAsync(data, '');
      result = { scene: gltf.scene, animations: gltf.animations };
    } else if (model.format === 'obj') {
      // Si viene su .mtl, se usan sus materiales (y las texturas que menciona).
      const mtlFile = [...model.all.values()].find((f) => /\.mtl$/i.test(f.name));
      let materials: MTLLoader.MaterialCreator | undefined;
      if (mtlFile) {
        materials = new MTLLoader(manager).parse(await mtlFile.text(), '');
        materials.preload();
      }
      result = { scene: parseObj(await model.main.text(), materials), animations: [] };
    } else if (model.format === 'fbx') {
      const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
      const group = new FBXLoader(manager).parse(await model.main.arrayBuffer(), '');
      result = { scene: group, animations: group.animations };
    } else {
      result = { scene: parseStl(await model.main.arrayBuffer(), model.main.name), animations: [] };
    }
    // Espera a que terminen de cargar las texturas para saber cuáles faltan.
    await idle();
    return { ...result, missing: [...missing] };
  } finally {
    setTimeout(release, 5000);
  }
}

