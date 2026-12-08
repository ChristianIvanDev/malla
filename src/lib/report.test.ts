import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { analyzeScene } from './analyze';
import { buildReport, duplicateMaterials, materialSignature } from './report';

const tex = (w: number, h: number, name: string) => {
  const t = new THREE.Texture({ width: w, height: h } as unknown as HTMLImageElement);
  t.name = name;
  return t;
};

describe('materiales duplicados', () => {
  it('agrupa los que se ven idénticos aunque tengan otro nombre', () => {
    const a = new THREE.MeshStandardMaterial({ name: 'Metal', color: 0x333333, metalness: 0.8 });
    const b = new THREE.MeshStandardMaterial({ name: 'Metal.001', color: 0x333333, metalness: 0.8 });
    const c = new THREE.MeshStandardMaterial({ name: 'Rojo', color: 0xff0000 });
    expect(materialSignature(a)).toBe(materialSignature(b));
    expect(duplicateMaterials([a, b, c])).toEqual([[a, b]]);
  });
});

describe('buildReport', () => {
  it('un modelo limpio saca 100', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex(1024, 1024, 'Color') })));
    const r = buildReport(analyzeScene(root));
    expect(r.findings).toEqual([]);
    expect(r.score).toBe(100);
  });

  it('detecta los problemas del modelo de ejemplo', () => {
    const root = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 20), new THREE.MeshStandardMaterial({ name: 'Suelo', map: tex(4096, 1024, 'Franjas_4K') }));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 256, 192), new THREE.MeshStandardMaterial({ name: 'Lámpara' }));
    lamp.name = 'Lámpara';
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ map: tex(1000, 600, 'Agua') }));
    root.add(floor, lamp, water);
    for (let i = 0; i < 10; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2), new THREE.MeshStandardMaterial({ name: `Metal.${i}`, color: 0x2b2b30, metalness: 0.8 }));
      bar.position.x = i * 0.1;
      root.add(bar);
    }
    const r = buildReport(analyzeScene(root));
    const ids = r.findings.map((x) => x.id.replace(/-.*/, ''));
    expect(ids).toEqual(expect.arrayContaining(['dense', 'texbig', 'npot', 'dupmat', 'merge']));
    expect(r.findings[0].severity).toBe('alta'); // la lámpara (97 mil triángulos) va primero
    expect(r.findings.find((x) => x.id.startsWith('dense'))!.objects).toEqual([lamp]);
    expect(r.findings.find((x) => x.id === 'dupmat')!.title).toBe('9 materiales repetidos');
    expect(r.score).toBeLessThan(60);
  });

  it('avisa de texturas sin UVs y meshes sin normales', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    const root = new THREE.Group();
    root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex(512, 512, 'X') })));
    const ids = buildReport(analyzeScene(root)).findings.map((x) => x.id);
    expect(ids).toEqual(['uv', 'normals']);
  });
});
