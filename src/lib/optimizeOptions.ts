// Opciones de exportación en un módulo aparte y ligero: la interfaz las importa sin arrastrar
// glTF Transform ni meshoptimizer, que solo se descargan al pulsar «Generar».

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
