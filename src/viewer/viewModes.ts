import * as THREE from 'three';

export type ViewMode = 'normal' | 'alambre' | 'normales' | 'uv' | 'sinluz';

export const VIEW_MODES: { id: ViewMode; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normal', hint: 'Materiales e iluminación reales' },
  { id: 'alambre', label: 'Alambre', hint: 'Muestra la densidad de la malla' },
  { id: 'normales', label: 'Normales', hint: 'Revela caras invertidas o normales mal calculadas' },
  { id: 'uv', label: 'UV', hint: 'Un patrón de ajedrez: deformado o borroso indica UVs estiradas' },
  { id: 'sinluz', label: 'Sin luz', hint: 'Solo el color base, sin sombras ni reflejos' },
];

/** Patrón de ajedrez con números: si se ve estirado, las UVs están deformadas. */
function makeChecker(): THREE.Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const n = 8;
  const cell = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#3a3a8c' : '#e8e8f4';
      g.fillRect(x * cell, y * cell, cell, cell);
      g.fillStyle = (x + y) % 2 ? '#e8e8f4' : '#3a3a8c';
      g.font = `600 ${cell * 0.32}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`${String.fromCharCode(65 + x)}${n - y}`, x * cell + cell / 2, y * cell + cell / 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Cambia el aspecto del modelo sustituyendo sus materiales y guarda los originales para
 * volver a ellos. Las versiones especiales se crean una vez por material y se reutilizan.
 */
export class ViewModeController {
  private original = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private cache = new Map<string, THREE.Material>();
  private checker: THREE.Texture | null = null;
  mode: ViewMode = 'normal';

  apply(root: THREE.Object3D, mode: ViewMode) {
    this.mode = mode;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!this.original.has(mesh)) this.original.set(mesh, mesh.material);
      const orig = this.original.get(mesh)!;
      mesh.material = Array.isArray(orig) ? orig.map((m) => this.variant(m, mode)) : this.variant(orig, mode);
    });
  }

  private variant(m: THREE.Material, mode: ViewMode): THREE.Material {
    if (mode === 'normal') return m;
    const key = `${mode}:${m.uuid}`;
    let v = this.cache.get(key);
    if (v) return v;
    const src = m as THREE.MeshStandardMaterial;
    const side = m.side;
    if (mode === 'alambre') {
      v = new THREE.MeshBasicMaterial({ color: 0x8b8bff, wireframe: true, side });
    } else if (mode === 'normales') {
      v = new THREE.MeshNormalMaterial({ side, flatShading: src.flatShading ?? false });
    } else if (mode === 'uv') {
      this.checker ??= makeChecker();
      v = new THREE.MeshBasicMaterial({ map: this.checker, side });
    } else {
      v = new THREE.MeshBasicMaterial({
        color: src.color ?? new THREE.Color(0xffffff),
        map: src.map ?? null,
        vertexColors: m.vertexColors,
        transparent: m.transparent,
        opacity: m.opacity,
        alphaTest: m.alphaTest,
        side,
      });
    }
    this.cache.set(key, v);
    return v;
  }

  /** Devuelve los materiales originales (necesario antes de exportar o analizar). */
  restore(root: THREE.Object3D) {
    this.apply(root, 'normal');
  }

  dispose() {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
    this.checker?.dispose();
    this.checker = null;
  }
}
