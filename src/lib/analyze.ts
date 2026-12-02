import * as THREE from 'three';

export interface TextureInfo {
  texture: THREE.Texture;
  name: string;
  width: number;
  height: number;
  /** Mapas en los que se usa: «color», «normal», «rugosidad»… */
  slots: string[];
  /** Memoria aproximada en la GPU, en bytes (RGBA8 con mipmaps, salvo formatos comprimidos). */
  gpuBytes: number;
  compressed: boolean;
}

export interface MeshInfo {
  mesh: THREE.Mesh;
  triangles: number;
  vertices: number;
  materials: THREE.Material[];
}

export interface SceneStats {
  nodes: number;
  meshes: number;
  /** Cada mesh × material es una llamada de dibujo (sin contar instancias). */
  drawCalls: number;
  triangles: number;
  vertices: number;
  materials: THREE.Material[];
  textures: TextureInfo[];
  textureBytes: number;
  geometryBytes: number;
  size: THREE.Vector3;
  skinned: number;
  morphTargets: number;
  lights: number;
  cameras: number;
  meshList: MeshInfo[];
}

/** Nombres de los mapas de un material, en español. */
export const SLOT_LABEL: Record<string, string> = {
  map: 'Color',
  normalMap: 'Normales',
  roughnessMap: 'Rugosidad',
  metalnessMap: 'Metalicidad',
  aoMap: 'Oclusión',
  emissiveMap: 'Emisión',
  alphaMap: 'Transparencia',
  bumpMap: 'Relieve',
  displacementMap: 'Desplazamiento',
  lightMap: 'Luz horneada',
  specularMap: 'Especular',
  clearcoatMap: 'Barniz',
  sheenColorMap: 'Brillo de tela',
  transmissionMap: 'Transmisión',
};

export function textureSize(tex: THREE.Texture): { width: number; height: number } {
  const img = tex.image as { width?: number; height?: number; data?: unknown } | undefined;
  const mip = (tex as THREE.CompressedTexture).mipmaps?.[0] as { width?: number; height?: number } | undefined;
  return { width: img?.width ?? mip?.width ?? 0, height: img?.height ?? mip?.height ?? 0 };
}

/** Memoria en GPU de una textura sin comprimir: 4 bytes por píxel y un tercio más por los mipmaps. */
export function estimateTextureBytes(width: number, height: number, compressed = false, mipmaps = true): number {
  const base = width * height * (compressed ? 1 : 4); // los formatos de GPU comprimidos rondan 1 byte por píxel
  return Math.round(mipmaps ? (base * 4) / 3 : base);
}

/** Triángulos que dibuja una geometría según su índice o, si no tiene, su número de vértices. */
export function triangleCount(geometry: THREE.BufferGeometry): number {
  const count = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
  const drawn = Math.min(count, Number.isFinite(geometry.drawRange.count) ? geometry.drawRange.count : count);
  return Math.floor(drawn / 3);
}

function geometryBytes(geometry: THREE.BufferGeometry): number {
  let bytes = geometry.index ? geometry.index.array.byteLength : 0;
  for (const attr of Object.values(geometry.attributes)) bytes += (attr as THREE.BufferAttribute).array.byteLength;
  return bytes;
}

export function analyzeScene(root: THREE.Object3D): SceneStats {
  const materials = new Set<THREE.Material>();
  const textures = new Map<THREE.Texture, TextureInfo>();
  const geometries = new Set<THREE.BufferGeometry>();
  const meshList: MeshInfo[] = [];
  let nodes = 0;
  let drawCalls = 0;
  let triangles = 0;
  let vertices = 0;
  let skinned = 0;
  let morphTargets = 0;
  let lights = 0;
  let cameras = 0;

  root.updateMatrixWorld(true);
  root.traverse((o) => {
    nodes++;
    if ((o as THREE.Light).isLight) lights++;
    if ((o as THREE.Camera).isCamera) cameras++;
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter(Boolean);
    const instances = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    const tris = triangleCount(mesh.geometry) * instances;
    const verts = (mesh.geometry.attributes.position?.count ?? 0) * instances;
    triangles += tris;
    vertices += verts;
    drawCalls += Math.max(1, mesh.geometry.groups.length || mats.length);
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skinned++;
    morphTargets += Object.values(mesh.geometry.morphAttributes)[0]?.length ?? 0;
    geometries.add(mesh.geometry);
    meshList.push({ mesh, triangles: tris, vertices: verts, materials: mats });

    for (const m of mats) {
      materials.add(m);
      for (const [slot, value] of Object.entries(m)) {
        if (!(value instanceof THREE.Texture)) continue;
        let info = textures.get(value);
        if (!info) {
          const { width, height } = textureSize(value);
          const compressed = (value as THREE.CompressedTexture).isCompressedTexture === true;
          info = { texture: value, name: value.name || `Textura ${textures.size + 1}`, width, height, slots: [], gpuBytes: estimateTextureBytes(width, height, compressed, value.generateMipmaps || compressed), compressed };
          textures.set(value, info);
        }
        const label = SLOT_LABEL[slot] ?? slot;
        if (!info.slots.includes(label)) info.slots.push(label);
      }
    }
  });

  const box = new THREE.Box3().setFromObject(root, true);
  const textureList = [...textures.values()].sort((a, b) => b.gpuBytes - a.gpuBytes);
  return {
    nodes,
    meshes: meshList.length,
    drawCalls,
    triangles,
    vertices,
    materials: [...materials],
    textures: textureList,
    textureBytes: textureList.reduce((n, t) => n + t.gpuBytes, 0),
    geometryBytes: [...geometries].reduce((n, g) => n + geometryBytes(g), 0),
    size: box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3()),
    skinned,
    morphTargets,
    lights,
    cameras,
    meshList: meshList.sort((a, b) => b.triangles - a.triangles),
  };
}
