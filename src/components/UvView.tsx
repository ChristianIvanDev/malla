import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { forEachUvTriangle, summarizeUv } from '../lib/uv';

const SIZE = 280;
const MAX_TRIANGLES = 60_000;

/** Despliegue de UVs de un mesh dibujado sobre su textura de color (si tiene). */
export function UvView({ mesh }: { mesh: THREE.Mesh }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const summary = useMemo(() => summarizeUv(mesh.geometry), [mesh]);
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const map = material?.map ?? null;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !summary) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = canvas.height = SIZE * dpr;
    const g = canvas.getContext('2d')!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, SIZE, SIZE);

    const img = map?.image as CanvasImageSource & { width?: number } | undefined;
    if (img && img.width) {
      g.globalAlpha = 0.55;
      g.drawImage(img, 0, 0, SIZE, SIZE);
      g.globalAlpha = 1;
    }

    // En glTF la V crece hacia abajo (flipY = false); en el resto de formatos, hacia arriba.
    const flip = map ? map.flipY : true;
    const y = (v: number) => (flip ? 1 - v : v) * SIZE;
    const style = getComputedStyle(canvas);
    g.strokeStyle = style.getPropertyValue('--accent').trim() || '#8b8bff';
    g.lineWidth = 0.6;
    g.beginPath();
    forEachUvTriangle(
      mesh.geometry,
      (a, b, c) => {
        g.moveTo(a[0] * SIZE, y(a[1]));
        g.lineTo(b[0] * SIZE, y(b[1]));
        g.lineTo(c[0] * SIZE, y(c[1]));
        g.closePath();
      },
      MAX_TRIANGLES,
    );
    g.stroke();
  }, [mesh, map, summary]);

  if (!summary) return <p className="hint">Este mesh no tiene coordenadas UV: no puede llevar texturas.</p>;

  return (
    <figure className="uv">
      <canvas ref={ref} style={{ width: SIZE, height: SIZE }} aria-label="Despliegue de UVs" />
      <figcaption>
        <span>
          Ocupa <strong className="mono">{Math.round(summary.coverage * 100)} %</strong> del espacio de la textura
        </span>
        {summary.outside && (
          <span className="tex-warn">
            Hay UVs fuera del cuadro 0–1 (de {summary.min.map((v) => v.toFixed(2)).join(', ')} a {summary.max.map((v) => v.toFixed(2)).join(', ')}): la textura se repite
          </span>
        )}
        {summary.triangles > MAX_TRIANGLES && <span className="muted">Se dibujan los primeros {MAX_TRIANGLES.toLocaleString('en-US')} triángulos.</span>}
      </figcaption>
    </figure>
  );
}
