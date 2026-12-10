import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { summarizeUv } from './uv';

describe('summarizeUv', () => {
  it('un plano ocupa todo el cuadro 0–1', () => {
    const s = summarizeUv(new THREE.PlaneGeometry())!;
    expect(s.triangles).toBe(2);
    expect(s.outside).toBe(false);
    expect(s.coverage).toBeCloseTo(1, 1);
  });

  it('detecta UVs fuera de 0–1 y la cobertura parcial', () => {
    const g = new THREE.PlaneGeometry();
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5); // un cuarto del cuadro
    expect(summarizeUv(g)!.coverage).toBeCloseTo(0.25, 1);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 6); // ahora 0–3: se repite
    const s = summarizeUv(g)!;
    expect(s.outside).toBe(true);
    expect(s.max).toEqual([3, 3]);
  });

  it('devuelve null si no hay UVs', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    expect(summarizeUv(g)).toBeNull();
  });
});
