import { useEffect, useState } from 'react';
import { describeClip, formatTime, type AnimationPlayer, type PlayerState } from '../viewer/AnimationPlayer';

const SPEEDS = [0.25, 0.5, 1, 2];

export function Animations({ player }: { player: AnimationPlayer }) {
  const [s, setS] = useState<PlayerState>(player.state);
  useEffect(() => player.subscribe(setS), [player]);

  if (player.clips.length === 0) {
    return <p className="hint">Este modelo no tiene animaciones.</p>;
  }

  return (
    <div className="anims">
      <div className="player">
        <div className="player-row">
          <button className="btn btn-primary icon-btn" onClick={() => player.toggle()} aria-label={s.playing ? 'Pausar' : 'Reproducir'}>
            {s.playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <input
            className="timeline"
            type="range"
            min={0}
            max={s.duration || 1}
            step={0.001}
            value={s.time}
            onChange={(e) => player.seek(Number(e.target.value))}
            aria-label="Posición en la animación"
            aria-valuetext={formatTime(s.time)}
            disabled={s.clip < 0}
          />
        </div>
        <div className="player-row player-meta">
          <span className="mono">
            {formatTime(s.time)} / {formatTime(s.duration)}
          </span>
          <span className="segmented" role="radiogroup" aria-label="Velocidad">
            {SPEEDS.map((v) => (
              <button key={v} role="radio" aria-checked={s.speed === v} onClick={() => player.setSpeed(v)}>
                {v}×
              </button>
            ))}
          </span>
          <label className="check">
            <input type="checkbox" checked={s.loop} onChange={(e) => player.setLoop(e.target.checked)} />
            Repetir
          </label>
        </div>
      </div>

      <h3 className="section-title">Clips</h3>
      <ul className="clips">
        {player.clips.map((clip, i) => {
          const d = describeClip(clip);
          return (
            <li key={clip.uuid}>
              <button className="clip" aria-pressed={s.clip === i} onClick={() => player.select(i)}>
                <span className="clip-name">{clip.name || `Clip ${i + 1}`}</span>
                <span className="clip-meta muted">
                  {clip.duration.toFixed(2)} s · {d.tracks} {d.tracks === 1 ? 'pista' : 'pistas'} en {d.targets} {d.targets === 1 ? 'nodo' : 'nodos'} · {d.kinds.join(', ')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}
