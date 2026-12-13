import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { baseName, parseObj, parseStl, requiredExtensions } from './loadModel';

describe('baseName', () => {
  it('resuelve rutas relativas, codificadas y de Windows al nombre del archivo', () => {
    expect(baseName('./texturas/Madera%20Base.png')).toBe('madera base.png');
    expect(baseName('C:\\Usuarios\\ana\\escena.bin')).toBe('escena.bin');
    expect(baseName('escena.bin?v=2#x')).toBe('escena.bin');
    expect(baseName('MAPA.JPG')).toBe('mapa.jpg');
  });
});

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => (x as THREE.Mesh).isMesh && out.push(x as THREE.Mesh));
  return out;
};

describe('parseObj', () => {
  it('lee objetos, caras y grupos', () => {
    const obj = `# cubo partido en dos objetos
o Cara_A
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
f 1 2 3 4
o Cara_B
v 0 0 1
v 1 0 1
v 1 1 1
f 5 6 7
`;
    const list = meshes(parseObj(obj));
    expect(list.map((m) => m.name)).toEqual(['Cara_A', 'Cara_B']);
    // El cuadrado se triangula en 2 triángulos (6 vértices); el triángulo, en 3.
    expect(list.map((m) => m.geometry.attributes.position.count)).toEqual([6, 3]);
  });
});

describe('parseStl', () => {
  const ascii = `solid pieza
facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 10 0 0
    vertex 0 10 5
  endloop
endfacet
endsolid pieza`;

  it('lee STL de texto y lo pone de pie (Z arriba → Y arriba)', () => {
    const data = new TextEncoder().encode(ascii).buffer;
    const [mesh] = meshes(parseStl(data, 'pieza.stl'));
    expect(mesh.name).toBe('pieza');
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    expect(box.max.y).toBeCloseTo(5); // la Z original pasó a ser la altura
  });

  it('lee STL binario', () => {
    const buf = new ArrayBuffer(84 + 50);
    const v = new DataView(buf);
    v.setUint32(80, 1, true); // un triángulo
    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((n, i) => v.setFloat32(84 + i * 4, n, true));
    const [mesh] = meshes(parseStl(buf, 'binario.stl'));
    expect(mesh.geometry.attributes.position.count).toBe(3);
  });
});

describe('requiredExtensions', () => {
  it('lee las extensiones de un glTF de texto', () => {
    const json = JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_draco_mesh_compression'] });
    expect(requiredExtensions(new TextEncoder().encode(json).buffer)).toEqual(['KHR_draco_mesh_compression']);
  });

  it('lee las extensiones del bloque JSON de un GLB', () => {
    const json = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_texture_basisu'] }) + '  ');
    const glb = new Uint8Array(20 + json.length);
    const v = new DataView(glb.buffer);
    glb.set([0x67, 0x6c, 0x54, 0x46]); // «glTF»
    v.setUint32(4, 2, true);
    v.setUint32(8, glb.length, true);
    v.setUint32(12, json.length, true);
    v.setUint32(16, 0x4e4f534a, true); // «JSON»
    glb.set(json, 20);
    expect(requiredExtensions(glb.buffer)).toEqual(['KHR_texture_basisu']);
  });

  it('no falla con datos que no son glTF', () => {
    expect(requiredExtensions(new TextEncoder().encode('basura').buffer)).toEqual([]);
  });
});
