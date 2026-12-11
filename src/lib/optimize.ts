import type { Document, Texture } from '@gltf-transform/core';
import { dedup, flatten, join, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

export interface OptimizeOptions {
  /** Lado máximo de las texturas en píxeles; 0 = sin cambios. */
  maxTexture: number;
  /** Formato de las texturas sin transparencia. */
  textureFormat: 'mantener' | 'jpeg' | 'webp';
  dedupe: boolean;
  weld: boolean;
  /** Quita triángulos que no cambian la forma (error máximo: 0.1 % del tamaño de cada pieza). */
  simplify: boolean;
  join: boolean;
}

export const DEFAULT_OPTIONS: OptimizeOptions = { maxTexture: 2048, textureFormat: 'jpeg', dedupe: true, weld: true, simplify: true, join: true };

export interface Counts {
  meshes: number;
  primitives: number;
  materials: number;
  textures: number;
  vertices: number;
  triangles: number;
}

export function countDocument(doc: Document): Counts {
  const root = doc.getRoot();
  let primitives = 0;
  let vertices = 0;
  let triangles = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      primitives++;
      const count = prim.getAttribute('POSITION')?.getCount() ?? 0;
      vertices += count;
      triangles += Math.floor((prim.getIndices()?.getCount() ?? count) / 3);
    }
  }
  return { meshes: root.listMeshes().length, primitives, materials: root.listMaterials().length, textures: root.listTextures().length, vertices, triangles };
}

/**
 * Transformaciones de geometría y materiales (sin texturas, que necesitan el navegador).
 * El orden importa: primero se unen los materiales iguales, porque `join` solo junta piezas
 * que comparten material; al final se borra lo que quedó sin usar.
 */
export async function optimizeDocument(doc: Document, opts: OptimizeOptions, onStep?: (label: string) => void): Promise<void> {
  if (opts.dedupe) {
    onStep?.('Uniendo materiales y datos repetidos');
    await doc.transform(dedup({ keepUniqueNames: false }));
  }
  if (opts.weld || opts.simplify) {
    onStep?.('Soldando vértices repetidos');
    await doc.transform(weld()); // simplify necesita geometría con índice
  }
  if (opts.simplify) {
    onStep?.('Simplificando geometría');
    await MeshoptSimplifier.ready;
    // ratio 0: quitar todo lo posible mientras la forma no cambie más que el error indicado.
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0, error: 0.001 }));
  }
  if (opts.join) {
    onStep?.('Uniendo piezas con el mismo material');
    // flatten deja de lado los nodos animados o con esqueleto, así que las animaciones siguen funcionando.
    await doc.transform(flatten(), join({ keepNamed: false }));
  }
  onStep?.('Quitando datos sin usar');
  await doc.transform(prune());
}

/** Tamaño final de una textura: el lado mayor no pasa de `max`, conservando la proporción. */
export function targetSize(width: number, height: number, max: number): { width: number; height: number } {
  if (!max || Math.max(width, height) <= max) return { width, height };
  const s = max / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/** Los mapas de normales y similares se ven mal con JPEG muy comprimido: se les da más calidad. */
export function qualityFor(texture: Texture, doc: Document): number {
  const isData = doc
    .getRoot()
    .listMaterials()
    .some((m) => m.getNormalTexture() === texture || m.getMetallicRoughnessTexture() === texture || m.getOcclusionTexture() === texture);
  return isData ? 0.95 : 0.85;
}
