import type * as THREE from 'three';
import type { SceneStats } from '../lib/analyze';
import { formatBytes, formatCount, formatLength } from '../lib/format';

interface Props {
  stats: SceneStats;
  animations: THREE.AnimationClip[];
  fileSize: number;
}

export function Summary({ stats, animations, fileSize }: Props) {
  const big = [
    { label: 'Triángulos', value: formatCount(stats.triangles) },
    { label: 'Vértices', value: formatCount(stats.vertices) },
    { label: 'Llamadas de dibujo', value: formatCount(stats.drawCalls) },
    { label: 'Memoria en GPU', value: formatBytes(stats.textureBytes + stats.geometryBytes) },
  ];
  const rows: [string, string][] = [
    ['Archivo', formatBytes(fileSize)],
    ['Meshes', formatCount(stats.meshes)],
    ['Nodos', formatCount(stats.nodes)],
    ['Materiales', formatCount(stats.materials.length)],
    ['Texturas', `${stats.textures.length} · ${formatBytes(stats.textureBytes)}`],
    ['Geometría', formatBytes(stats.geometryBytes)],
    ['Animaciones', formatCount(animations.length)],
  ];
  if (stats.skinned) rows.push(['Meshes con esqueleto', formatCount(stats.skinned)]);
  if (stats.morphTargets) rows.push(['Morph targets', formatCount(stats.morphTargets)]);
  if (stats.lights) rows.push(['Luces', formatCount(stats.lights)]);
  if (stats.cameras) rows.push(['Cámaras', formatCount(stats.cameras)]);

  const top = stats.meshList.slice(0, 5);
  const maxTris = top[0]?.triangles || 1;

  return (
    <div className="summary">
      <div className="stat-grid">
        {big.map((s) => (
          <div key={s.label} className="stat">
            <span className="stat-value mono">{s.value}</span>
            <span className="stat-label">{s.label}</span>
          </div>
        ))}
      </div>

      <section>
        <h3 className="section-title">Medidas</h3>
        <p className="dims mono">
          {formatLength(stats.size.x)} × {formatLength(stats.size.y)} × {formatLength(stats.size.z)}
        </p>
        <p className="hint">Ancho × alto × fondo, suponiendo que 1 unidad es 1 metro (lo habitual en glTF).</p>
      </section>

      <section>
        <h3 className="section-title">Detalle</h3>
        <dl className="kv">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="mono">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {top.length > 0 && (
        <section>
          <h3 className="section-title">Meshes con más triángulos</h3>
          <ul className="bars">
            {top.map((m) => (
              <li key={m.mesh.uuid}>
                <span className="bar-label">
                  <span className="bar-name">{m.mesh.name || 'Sin nombre'}</span>
                  <span className="mono muted">{formatCount(m.triangles)}</span>
                </span>
                <span className="bar-track">
                  <span className="bar-fill" style={{ width: `${(m.triangles / maxTris) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
