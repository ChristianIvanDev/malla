import type * as THREE from 'three';

export interface UvSummary {
  triangles: number;
  min: [number, number];
  max: [number, number];
  /** Hay coordenadas fuera del cuadro 0–1 (la textura se repite o hay un error de exportación). */
  outside: boolean;
  /** Fracción del cuadro 0–1 ocupada por triángulos (aproximada con una rejilla). */
  coverage: number;
}

/** Recorre los triángulos de UV de una geometría (con o sin índice). */
export function forEachUvTriangle(geometry: THREE.BufferGeometry, fn: (a: [number, number], b: [number, number], c: [number, number]) => void, limit = Infinity) {
  const uv = geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  const index = geometry.index;
  const count = Math.min(index ? index.count : uv.count, limit * 3);
  const at = (i: number): [number, number] => {
    const k = index ? index.getX(i) : i;
    return [uv.getX(k), uv.getY(k)];
  };
  for (let i = 0; i + 2 < count; i += 3) fn(at(i), at(i + 1), at(i + 2));
}

/** Resumen de las UVs, con la cobertura medida en una rejilla de `grid`×`grid`. */
export function summarizeUv(geometry: THREE.BufferGeometry, grid = 64): UvSummary | null {
  if (!geometry.attributes.uv) return null;
  const min: [number, number] = [Infinity, Infinity];
  const max: [number, number] = [-Infinity, -Infinity];
  const cells = new Uint8Array(grid * grid);
  let triangles = 0;

  forEachUvTriangle(geometry, (a, b, c) => {
    triangles++;
    for (const p of [a, b, c]) {
      min[0] = Math.min(min[0], p[0]);
      min[1] = Math.min(min[1], p[1]);
      max[0] = Math.max(max[0], p[0]);
      max[1] = Math.max(max[1], p[1]);
    }
    // Marca las celdas cuyo centro cae dentro del triángulo (coordenadas baricéntricas).
    const wrap = (v: number) => (v >= 0 && v <= 1 ? v : v - Math.floor(v));
    const pts = [a, b, c].map(([u, v]) => [wrap(u) * grid, wrap(v) * grid]);
    const [x0, x1] = [Math.floor(Math.min(...pts.map((p) => p[0]))), Math.ceil(Math.max(...pts.map((p) => p[0])))];
    const [y0, y1] = [Math.floor(Math.min(...pts.map((p) => p[1]))), Math.ceil(Math.max(...pts.map((p) => p[1])))];
    if ((x1 - x0) * (y1 - y0) > grid * grid) return;
    const [[ax, ay], [bx, by], [cx, cy]] = pts;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-12) return;
    for (let y = Math.max(0, y0); y < Math.min(grid, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(grid, x1); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
        const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
        if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) cells[y * grid + x] = 1;
      }
    }
  });

  if (!triangles) return null;
  const eps = 1e-4;
  return {
    triangles,
    min,
    max,
    outside: min[0] < -eps || min[1] < -eps || max[0] > 1 + eps || max[1] > 1 + eps,
    coverage: cells.reduce((n, c) => n + c, 0) / cells.length,
  };
}
