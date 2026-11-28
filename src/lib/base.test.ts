import { describe, expect, it } from 'vitest';
import { formatBytes, formatCount, formatLength } from './format';
import { detectFormat, isCompanion, pickMainFile } from './formats';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

describe('formatos de número', () => {
  it('formatea bytes', () => {
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(64 * 1024 * 1024)).toBe('64 MB');
  });

  it('formatea cantidades', () => {
    expect(formatCount(1234)).toBe('1,234');
    expect(formatCount(1_250_000)).toBe('1.25 M');
    expect(formatCount(2_000_000)).toBe('2 M');
  });

  it('formatea longitudes con la unidad adecuada', () => {
    expect(formatLength(1.8)).toBe('1.8 m');
    expect(formatLength(0.254)).toBe('25.4 cm');
    expect(formatLength(0.004)).toBe('4 mm');
    expect(formatLength(1520)).toBe('1.52 km');
    expect(formatLength(0)).toBe('0 m');
  });
});

describe('detectFormat', () => {
  it('reconoce firmas binarias aunque la extensión mienta', () => {
    expect(detectFormat('modelo.bin', bytes('glTF\x02\x00\x00\x00'))).toBe('glb');
    expect(detectFormat('personaje.dat', bytes('Kaydara FBX Binary  \x00'))).toBe('fbx');
  });

  it('usa la extensión en formatos de texto', () => {
    expect(detectFormat('escena.gltf', bytes('{"asset":'))).toBe('gltf');
    expect(detectFormat('Silla.OBJ', bytes('# Blender'))).toBe('obj');
    expect(detectFormat('pieza.stl', bytes('solid pieza'))).toBe('stl');
  });

  it('rechaza lo que no es un modelo', () => {
    expect(detectFormat('foto.jpg', bytes('\xff\xd8\xff'))).toBeNull();
  });
});

describe('archivos sueltos', () => {
  it('reconoce acompañantes', () => {
    expect(isCompanion('escena.bin')).toBe(true);
    expect(isCompanion('Madera_Color.JPG')).toBe(true);
    expect(isCompanion('notas.txt')).toBe(false);
  });

  it('elige el modelo principal', () => {
    const files = [
      { name: 'textura.png', size: 9000, format: null },
      { name: 'malla.obj', size: 5000, format: 'obj' as const },
      { name: 'escena.gltf', size: 300, format: 'gltf' as const },
    ];
    expect(pickMainFile(files)?.name).toBe('escena.gltf');
    expect(pickMainFile([files[0]])).toBeNull();
  });
});
