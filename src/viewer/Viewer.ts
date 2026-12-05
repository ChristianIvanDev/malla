import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ViewModeController, type ViewMode } from './viewModes';

/**
 * Escena 3D imperativa: React solo le dice qué mostrar. Separarla de React evita volver a
 * crear el contexto WebGL en cada render y deja la lógica de cámara fácil de seguir.
 *
 * Solo dibuja cuando algo cambia (cámara, animación, modo de vista): con un modelo quieto,
 * la GPU descansa y la batería del portátil lo agradece.
 */
export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
  readonly controls: OrbitControls;
  readonly grid: THREE.GridHelper;
  model: THREE.Object3D | null = null;
  readonly views = new ViewModeController();

  private readonly root = new THREE.Group();
  private readonly resize: ResizeObserver;
  private needsRender = true;
  private readonly tickers = new Set<(dt: number) => boolean>();
  private readonly clock = new THREE.Clock();

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    container.appendChild(this.renderer.domElement);

    // Iluminación de estudio basada en imagen: los materiales PBR se ven como en un motor de juego.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(3, 6, 4);
    this.scene.add(sun, this.root);

    this.grid = new THREE.GridHelper(10, 20, 0x888888, 0x888888);
    (this.grid.material as THREE.Material).opacity = 0.25;
    (this.grid.material as THREE.Material).transparent = true;
    this.scene.add(this.grid);

    this.camera.position.set(3, 2, 4);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.addEventListener('change', () => this.invalidate());

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(container);
    this.fit();

    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);

    // Un clic sin arrastrar elige la pieza que está bajo el cursor.
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => (this.downAt = { x: e.clientX, y: e.clientY }));
    el.addEventListener('pointerup', (e) => {
      if (!this.downAt || Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 4) return;
      this.onPick?.(this.pick(e.clientX, e.clientY));
    });

    this.renderer.setAnimationLoop(() => this.loop());
  }

  /** Se llama al hacer clic sobre el modelo (o en el vacío, con null). */
  onPick: ((object: THREE.Object3D | null) => void) | null = null;
  private downAt: { x: number; y: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly selectionBox = new THREE.Box3Helper(new THREE.Box3(), 0x8b8bff);
  private selected: THREE.Object3D | null = null;

  pick(clientX: number, clientY: number): THREE.Object3D | null {
    if (!this.model) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.model, true).find((h) => isVisible(h.object));
    return hit?.object ?? null;
  }

  /** Resalta un objeto con su caja envolvente. */
  select(object: THREE.Object3D | null) {
    this.selected = object;
    this.updateSelection();
  }

  updateSelection() {
    const box = this.selectionBox.box;
    if (this.selected) box.setFromObject(this.selected, true);
    this.selectionBox.visible = !!this.selected && !box.isEmpty();
    this.invalidate();
  }

  /** Pide un nuevo fotograma. */
  invalidate() {
    this.needsRender = true;
  }

  /** Registra algo que se actualiza cada fotograma (p. ej. una animación). Devuelve true mientras siga activo. */
  addTicker(fn: (dt: number) => boolean): () => void {
    this.tickers.add(fn);
    return () => this.tickers.delete(fn);
  }

  private loop() {
    const dt = this.clock.getDelta();
    // El amortiguado de la cámara sigue moviéndose unos fotogramas después de soltar el ratón.
    const moving = this.controls.update();
    let ticking = false;
    this.tickers.forEach((fn) => {
      if (fn(dt)) ticking = true;
    });
    if (this.needsRender || moving || ticking) {
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;
    }
  }

  private fit() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  setModel(object: THREE.Object3D | null) {
    if (this.model) {
      this.views.restore(this.model);
      this.root.remove(this.model);
      disposeObject(this.model);
    }
    this.model = object;
    this.select(null);
    if (object) {
      this.root.add(object);
      this.frame();
    }
    this.invalidate();
  }

  /** Coloca la cámara para que el modelo llene la vista, y la cuadrícula a sus pies. */
  frame(object: THREE.Object3D | null = this.model) {
    if (!object) return;
    const box = new THREE.Box3().setFromObject(object, true);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 1e-4);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    // Distancia para que la esfera que envuelve al modelo quepa en la vista, con un poco de aire.
    const distance = (radius / Math.tan(fov / 2)) * 1.05;

    const dir = new THREE.Vector3(0.7, 0.45, 1).normalize();
    this.camera.position.copy(center).addScaledVector(dir, distance);
    this.camera.near = distance / 1000;
    this.camera.far = distance * 100;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.update();

    if (object === this.model) {
      const span = Math.max(size.x, size.z) * 2;
      const step = 10 ** Math.floor(Math.log10(span / 2)); // celdas de 1, 10, 100…
      this.grid.scale.setScalar(step);
      this.grid.position.set(center.x, box.min.y, center.z);
    }
    this.invalidate();
  }

  setViewMode(mode: ViewMode) {
    if (this.model) this.views.apply(this.model, mode);
    this.invalidate();
  }

  setGridVisible(visible: boolean) {
    this.grid.visible = visible;
    this.invalidate();
  }

  /** Imagen PNG de lo que se ve ahora mismo. */
  snapshot(): Promise<Blob | null> {
    this.renderer.render(this.scene, this.camera);
    return new Promise((r) => this.renderer.domElement.toBlob(r, 'image/png'));
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resize.disconnect();
    this.controls.dispose();
    this.setModel(null);
    this.views.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Libera geometrías, materiales y texturas de la GPU. */
export function disposeObject(object: THREE.Object3D) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of materials) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
      m.dispose();
    }
  });
}

/** Un objeto se ve solo si él y todos sus padres están visibles. */
export function isVisible(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}
