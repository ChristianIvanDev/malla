import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import type { SceneStats, TextureInfo } from '../lib/analyze';
import { formatBytes } from '../lib/format';
import { sizeLabel, textureWarnings } from '../lib/textures';

/** Dibuja la imagen de una textura en un canvas (si es una imagen que el navegador puede pintar). */
function drawTexture(tex: THREE.Texture, canvas: HTMLCanvasElement, size: number): boolean {
  const img = tex.image as CanvasImageSource & { width: number; height: number };
  if (!img || !img.width || !(img instanceof ImageBitmap || img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas))) return false;
  const scale = Math.min(size / img.width, size / img.height, 1);
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const g = canvas.getContext('2d')!;
  // Las texturas de glTF van «al revés» en Y si flipY es falso: se muestran como se verían en un editor.
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return true;
}

function Thumb({ info, size }: { info: TextureInfo; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    if (ref.current) setOk(drawTexture(info.texture, ref.current, size * Math.min(window.devicePixelRatio, 2)));
  }, [info, size]);
  return ok ? <canvas ref={ref} className="tex-thumb" style={{ width: size, height: size }} /> : <span className="tex-thumb tex-none">{info.compressed ? 'GPU' : '—'}</span>;
}

export function Textures({ stats }: { stats: SceneStats }) {
  const [open, setOpen] = useState<TextureInfo | null>(null);

  if (stats.textures.length === 0) return <p className="hint">Este modelo no usa texturas: todos sus materiales son de color liso.</p>;

  const total = stats.textureBytes;
  return (
    <div>
      <p className="tex-total">
        <span className="mono">{formatBytes(total)}</span> en la GPU con {stats.textures.length} {stats.textures.length === 1 ? 'textura' : 'texturas'}
      </p>
      <p className="hint">Estimado como RGBA de 8 bits con mipmaps, que es como las sube la mayoría de los motores.</p>

      {open && (
        <figure className="tex-preview">
          <Thumb info={open} size={300} />
          <figcaption>
            <strong>{open.name}</strong>
            <span className="muted">
              {open.width}×{open.height} · {open.slots.join(', ')}
            </span>
          </figcaption>
          <button className="btn btn-ghost icon-btn" onClick={() => setOpen(null)} aria-label="Cerrar vista previa">
            ×
          </button>
        </figure>
      )}

      <ul className="tex-list">
        {stats.textures.map((t) => {
          const warnings = textureWarnings(t.width, t.height);
          const share = total ? t.gpuBytes / total : 0;
          return (
            <li key={t.texture.uuid}>
              <button className="tex" onClick={() => setOpen(open === t ? null : t)} aria-pressed={open === t}>
                <Thumb info={t} size={48} />
                <span className="tex-text">
                  <span className="tex-name">{t.name}</span>
                  <span className="muted">
                    {t.width}×{t.height} · {sizeLabel(t.width, t.height)} · {t.slots.join(', ')}
                  </span>
                  <span className="tex-mem">
                    <span className="bar-track">
                      <span className="bar-fill" style={{ width: `${share * 100}%` }} />
                    </span>
                    <span className="mono">{formatBytes(t.gpuBytes)}</span>
                  </span>
                  {warnings.map((w) => (
                    <span key={w.code} className={`tex-warn tex-warn-${w.code}`}>
                      {w.text}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
