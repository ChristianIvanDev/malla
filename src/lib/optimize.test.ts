import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { countDocument, optimizeDocument, targetSize, DEFAULT_OPTIONS } from './optimize';

/** Documento de prueba: 10 barrotes iguales, cada uno con su propio material idéntico y sin índice. */
function makeDoc() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  // Un cuadrado sin índice: 6 vértices, dos de ellos repetidos.
  const quad = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]);
  for (let i = 0; i < 10; i++) {
    const pos = doc.createAccessor().setType('VEC3').setArray(quad.slice()).setBuffer(buffer);
    const mat = doc.createMaterial(`Metal.${i}`).setBaseColorFactor([0.2, 0.2, 0.2, 1]).setMetallicFactor(0.8);
    const prim = doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(mat);
    const mesh = doc.createMesh(`Barrote_${i}`).addPrimitive(prim);
    scene.addChild(doc.createNode(`Barrote_${i}`).setMesh(mesh).setTranslation([i, 0, 0]));
  }
  doc.createMaterial('Sin usar');
  return doc;
}

describe('optimizeDocument', () => {
  it('une materiales iguales, suelda vértices y junta las piezas', async () => {
    const doc = makeDoc();
    expect(countDocument(doc)).toEqual({ meshes: 10, primitives: 10, materials: 11, textures: 0, vertices: 60, triangles: 20 });
    await optimizeDocument(doc, DEFAULT_OPTIONS);
    const after = countDocument(doc);
    expect(after.materials).toBe(1); // los 10 iguales en uno y el que sobraba, fuera
    expect(after.primitives).toBe(1); // 10 llamadas de dibujo → 1
    expect(after.vertices).toBe(40); // 4 vértices por cuadrado tras soldar
  });

  it('respeta las opciones desactivadas', async () => {
    const doc = makeDoc();
    await optimizeDocument(doc, { ...DEFAULT_OPTIONS, dedupe: false, join: false, weld: false, simplify: false });
    expect(countDocument(doc)).toEqual({ meshes: 10, primitives: 10, materials: 10, textures: 0, vertices: 60, triangles: 20 });
  });
});

describe('simplify', () => {
  it('reduce una malla plana densa sin cambiar su forma', async () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const n = 60; // rejilla de 60×60 celdas: 7200 triángulos en un plano perfecto
    const pos: number[] = [];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const quad = [x, y, x + 1, y, x + 1, y + 1, x, y, x + 1, y + 1, x, y + 1];
        for (let k = 0; k < quad.length; k += 2) pos.push(quad[k] / n, quad[k + 1] / n, 0);
      }
    const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer));
    doc.createScene().addChild(doc.createNode('Plano').setMesh(doc.createMesh('Plano').addPrimitive(prim)));
    await optimizeDocument(doc, { ...DEFAULT_OPTIONS, join: false });
    const out = doc.getRoot().listMeshes()[0].listPrimitives()[0];
    const tris = out.getIndices()!.getCount() / 3;
    expect(tris).toBeLessThan(50); // de 7200 a un puñado: un plano no necesita más
    // La forma se conserva: sigue ocupando el cuadrado de 0 a 1.
    expect(out.getAttribute('POSITION')!.getMin([])).toEqual([0, 0, 0]);
    expect(out.getAttribute('POSITION')!.getMax([])).toEqual([1, 1, 0]);
  });
});

describe('targetSize', () => {
  it('reduce conservando la proporción y nunca amplía', () => {
    expect(targetSize(4096, 1024, 2048)).toEqual({ width: 2048, height: 512 });
    expect(targetSize(1000, 600, 2048)).toEqual({ width: 1000, height: 600 });
    expect(targetSize(4096, 4096, 0)).toEqual({ width: 4096, height: 4096 });
  });
});
