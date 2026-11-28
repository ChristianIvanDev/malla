/**
 * Formatos de modelo 3D admitidos. Se reconoce el archivo principal por su firma de bytes
 * cuando la tiene (GLB, FBX binario, STL binario) y por la extensión en los formatos de texto.
 */
export type ModelFormat = 'glb' | 'gltf' | 'obj' | 'fbx' | 'stl';

export const FORMAT_LABEL: Record<ModelFormat, string> = {
  glb: 'GLB',
  gltf: 'glTF',
  obj: 'OBJ',
  fbx: 'FBX',
  stl: 'STL',
};

const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.subarray(from, from + len));
const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';

/** Detecta el formato de un archivo de modelo, o null si no es un modelo. */
export function detectFormat(name: string, head: Uint8Array): ModelFormat | null {
  if (head.length >= 4 && ascii(head, 0, 4) === 'glTF') return 'glb';
  if (head.length >= 18 && ascii(head, 0, 18) === 'Kaydara FBX Binary') return 'fbx';
  const e = ext(name);
  if (e === 'glb') return 'glb';
  if (e === 'gltf') return 'gltf';
  if (e === 'obj') return 'obj';
  if (e === 'fbx') return 'fbx'; // FBX en texto (ASCII)
  if (e === 'stl') return 'stl';
  return null;
}

/** Archivos que acompañan al modelo: buffers, materiales y texturas. */
export function isCompanion(name: string): boolean {
  return ['bin', 'mtl', 'png', 'jpg', 'jpeg', 'webp', 'ktx2', 'tga', 'bmp', 'gif', 'avif'].includes(ext(name));
}

/**
 * De una lista de archivos soltados juntos, elige el modelo principal. Si hay varios,
 * prefiere glTF/GLB (formato más completo) y luego el más grande.
 */
export function pickMainFile<T extends { name: string; size: number; format: ModelFormat | null }>(files: T[]): T | null {
  const models = files.filter((f) => f.format);
  if (!models.length) return null;
  const rank = (f: T) => ({ glb: 0, gltf: 0, fbx: 1, obj: 2, stl: 3 })[f.format!];
  return models.sort((a, b) => rank(a) - rank(b) || b.size - a.size)[0];
}
