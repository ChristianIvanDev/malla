import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { analyzeScene, estimateTextureBytes, triangleCount } from './analyze';

const fakeTexture = (w: number, h: number, name = '') => {
  const t = new THREE.Texture({ width: w, height: h } as unknown as HTMLImageElement);
  t.name = name;
  return t;
};

describe('triangleCount', () => {
  it('cuenta con y sin índice', () => {
    expect(triangleCount(new THREE.BoxGeometry())).toBe(12); // 6 caras × 2
    expect(triangleCount(new THREE.BoxGeometry().toNonIndexed())).toBe(12);
  });

  it('respeta el drawRange', () => {
    const g = new THREE.BoxGeometry();
    g.setDrawRange(0, 9);
    expect(triangleCount(g)).toBe(3);
  });
});

describe('estimateTextureBytes', () => {
  it('estima RGBA con mipmaps', () => {
    // 4096² × 4 bytes = 64 MB; con mipmaps, un tercio más.
    expect(estimateTextureBytes(4096, 4096)).toBe(Math.round((4096 * 4096 * 4 * 4) / 3));
    expect(estimateTextureBytes(1024, 1024, false, false)).toBe(4 * 1024 * 1024);
    expect(estimateTextureBytes(1024, 1024, true, false)).toBe(1024 * 1024);
  });
});

describe('analyzeScene', () => {
  const shared = new THREE.MeshStandardMaterial({ name: 'Compartido', map: fakeTexture(2048, 2048, 'Color'), normalMap: fakeTexture(1024, 1024, 'Normal') });
  const root = new THREE.Group();
  const a = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), shared);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), shared);
  b.position.set(5, 0, 0);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: 'Instancias' }), 10);
  root.add(a, b, inst, new THREE.PointLight(), new THREE.PerspectiveCamera());

  const s = analyzeScene(root);

  it('cuenta meshes, triángulos y llamadas de dibujo', () => {
    expect(s.meshes).toBe(3);
    expect(s.triangles).toBe(12 + triangleCount(b.geometry) + 12 * 10);
    expect(s.drawCalls).toBe(6 + 1 + 6); // la caja tiene 6 grupos (uno por cara)
    expect(s.lights).toBe(1);
    expect(s.cameras).toBe(1);
  });

  it('no repite materiales ni texturas compartidos', () => {
    expect(s.materials.map((m) => m.name)).toEqual(['Compartido', 'Instancias']);
    expect(s.textures.map((t) => `${t.name} ${t.width}×${t.height} ${t.slots.join('/')}`)).toEqual(['Color 2048×2048 Color', 'Normal 1024×1024 Normales']);
    expect(s.textureBytes).toBe(estimateTextureBytes(2048, 2048) + estimateTextureBytes(1024, 1024));
  });

  it('mide la escena completa', () => {
    expect(s.size.x).toBeCloseTo(1 + 5 + 0.5, 5); // de -1 (caja) a 5.5 (esfera)
  });

  it('ordena los meshes de más a menos triángulos', () => {
    expect(s.meshList[0].mesh).toBe(inst);
  });
});
