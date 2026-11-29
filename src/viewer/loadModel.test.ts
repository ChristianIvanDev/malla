import { describe, expect, it } from 'vitest';
import { baseName } from './loadModel';

describe('baseName', () => {
  it('resuelve rutas relativas, codificadas y de Windows al nombre del archivo', () => {
    expect(baseName('./texturas/Madera%20Base.png')).toBe('madera base.png');
    expect(baseName('C:\\Usuarios\\ana\\escena.bin')).toBe('escena.bin');
    expect(baseName('escena.bin?v=2#x')).toBe('escena.bin');
    expect(baseName('MAPA.JPG')).toBe('mapa.jpg');
  });
});
