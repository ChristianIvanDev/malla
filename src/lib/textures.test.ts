import { describe, expect, it } from 'vitest';
import { floorPowerOfTwo, isPowerOfTwo, sizeLabel, textureWarnings } from './textures';

describe('potencias de dos', () => {
  it('reconoce y redondea', () => {
    expect([1, 2, 512, 4096].every(isPowerOfTwo)).toBe(true);
    expect([0, 3, 1000, 4095].some(isPowerOfTwo)).toBe(false);
    expect(floorPowerOfTwo(3000)).toBe(2048);
    expect(floorPowerOfTwo(1024)).toBe(1024);
  });
});

describe('sizeLabel', () => {
  it('usa la notación habitual', () => {
    expect(sizeLabel(4096, 1024)).toBe('4K');
    expect(sizeLabel(2048, 2048)).toBe('2K');
    expect(sizeLabel(1000, 600)).toBe('1000 px');
  });
});

describe('textureWarnings', () => {
  it('avisa de texturas enormes y no potencia de dos', () => {
    expect(textureWarnings(4096, 1024).map((w) => w.code)).toEqual(['huge']);
    expect(textureWarnings(1000, 600)).toEqual([{ code: 'npot', text: '1000×600 no es potencia de dos (sugerido: 512×512)' }]);
    expect(textureWarnings(1024, 1024)).toEqual([]);
  });
});
