import * as THREE from 'three';
import type { Viewer } from './Viewer';

export interface PlayerState {
  clip: number;
  playing: boolean;
  time: number;
  duration: number;
  speed: number;
  loop: boolean;
}

/**
 * Reproductor de animaciones independiente de la interfaz: sigue sonando aunque se cambie de
 * pestaña. Avisa de cada cambio a quien esté escuchando (la barra de tiempo, por ejemplo).
 */
export class AnimationPlayer {
  private mixer: THREE.AnimationMixer;
  private action: THREE.AnimationAction | null = null;
  private listeners = new Set<(s: PlayerState) => void>();
  private stopTicker: () => void;
  state: PlayerState = { clip: -1, playing: false, time: 0, duration: 0, speed: 1, loop: true };

  constructor(
    root: THREE.Object3D,
    readonly clips: THREE.AnimationClip[],
    private viewer: Viewer,
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    this.stopTicker = viewer.addTicker((dt) => {
      if (!this.state.playing || !this.action) return false;
      this.mixer.update(dt * this.state.speed);
      const t = this.action.time;
      if (!this.state.loop && t >= this.state.duration) this.set({ playing: false, time: this.state.duration });
      else this.set({ time: t });
      this.viewer.updateSelection();
      return true;
    });
  }

  private set(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  subscribe(l: (s: PlayerState) => void): () => void {
    this.listeners.add(l);
    l(this.state);
    return () => this.listeners.delete(l);
  }

  select(index: number, autoplay = true) {
    this.mixer.stopAllAction();
    const clip = this.clips[index];
    if (!clip) return;
    this.action = this.mixer.clipAction(clip);
    this.action.setLoop(this.state.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    this.action.clampWhenFinished = true;
    this.action.play();
    this.mixer.update(0);
    this.set({ clip: index, duration: clip.duration, time: 0, playing: autoplay });
    this.viewer.invalidate();
  }

  toggle() {
    if (!this.action) return this.select(0);
    if (!this.state.playing && !this.state.loop && this.state.time >= this.state.duration) this.seek(0);
    this.set({ playing: !this.state.playing });
  }

  seek(time: number) {
    if (!this.action) return;
    this.action.time = Math.min(Math.max(time, 0), this.state.duration);
    this.mixer.update(0);
    this.set({ time: this.action.time });
    this.viewer.updateSelection();
    this.viewer.invalidate();
  }

  setSpeed(speed: number) {
    this.set({ speed });
  }

  setLoop(loop: boolean) {
    this.action?.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    this.set({ loop });
  }

  dispose() {
    this.stopTicker();
    this.mixer.stopAllAction();
    this.listeners.clear();
  }
}

/** Resumen de un clip: cuántas pistas mueven, giran, escalan o deforman. */
export function describeClip(clip: THREE.AnimationClip): { tracks: number; targets: number; kinds: string[] } {
  const targets = new Set<string>();
  const kinds = new Set<string>();
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split(/\.(?=[^.]+$)/);
    targets.add(node);
    if (prop === 'position') kinds.add('mueve');
    else if (prop === 'quaternion' || prop === 'rotation') kinds.add('gira');
    else if (prop === 'scale') kinds.add('escala');
    else if (prop?.startsWith('morphTargetInfluences')) kinds.add('deforma');
    else kinds.add(prop ?? 'otro');
  }
  return { tracks: clip.tracks.length, targets: targets.size, kinds: [...kinds] };
}

/** 83.4 s → «1:23.4». */
export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
