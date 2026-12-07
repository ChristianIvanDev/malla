export const isPowerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0;

/** Siguiente potencia de dos menor o igual (para sugerir un tamaño): 3000 → 2048. */
export const floorPowerOfTwo = (n: number) => (n < 1 ? 1 : 2 ** Math.floor(Math.log2(n)));

/** Etiqueta de tamaño habitual: 4096 → «4K», 2048 → «2K», 1000 → «1000 px». */
export function sizeLabel(width: number, height: number): string {
  const side = Math.max(width, height);
  if (side >= 1024 && isPowerOfTwo(side)) return `${side / 1024}K`;
  return `${side} px`;
}

export interface TextureWarning {
  code: 'huge' | 'npot';
  text: string;
}

/**
 * Avisos por textura. Una de 4K ocupa 85 MB en la GPU con sus mipmaps: rara vez hace falta para
 * un objeto que no llena la pantalla. Las que no son potencia de dos se reescalan en algunos
 * motores (y en WebGL 1 no pueden repetirse ni usar mipmaps).
 */
export function textureWarnings(width: number, height: number): TextureWarning[] {
  const out: TextureWarning[] = [];
  if (Math.max(width, height) > 2048) out.push({ code: 'huge', text: `Mide ${sizeLabel(width, height)}: 2K suele bastar` });
  if (!isPowerOfTwo(width) || !isPowerOfTwo(height)) {
    out.push({ code: 'npot', text: `${width}×${height} no es potencia de dos (sugerido: ${floorPowerOfTwo(width)}×${floorPowerOfTwo(height)})` });
  }
  return out;
}
