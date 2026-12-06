import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { describeClip, formatTime } from './AnimationPlayer';

describe('describeClip', () => {
  it('resume qué hace cada clip', () => {
    const clip = new THREE.AnimationClip('Caminar', 1, [
      new THREE.VectorKeyframeTrack('Cadera.position', [0, 1], [0, 0, 0, 0, 1, 0]),
      new THREE.QuaternionKeyframeTrack('Cadera.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new THREE.QuaternionKeyframeTrack('Pierna.L.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new THREE.NumberKeyframeTrack('Cara.morphTargetInfluences[sonrisa]', [0, 1], [0, 1]),
    ]);
    expect(describeClip(clip)).toEqual({ tracks: 4, targets: 3, kinds: ['mueve', 'gira', 'deforma'] });
  });
});

describe('formatTime', () => {
  it('formatea minutos y segundos con décimas', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(3.25)).toBe('0:03.3');
    expect(formatTime(83.4)).toBe('1:23.4');
  });
});
