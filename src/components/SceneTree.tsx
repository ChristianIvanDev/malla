import { useEffect, useMemo, useState } from 'react';
import type * as THREE from 'three';
import { triangleCount } from '../lib/analyze';
import { formatCount } from '../lib/format';
import type { Viewer } from '../viewer/Viewer';
import { UvView } from './UvView';

interface Props {
  root: THREE.Object3D;
  viewer: Viewer;
  selected: THREE.Object3D | null;
  onSelect: (o: THREE.Object3D | null) => void;
}

type Kind = 'mesh' | 'skinned' | 'bone' | 'light' | 'camera' | 'group';

function kindOf(o: THREE.Object3D): Kind {
  if ((o as THREE.SkinnedMesh).isSkinnedMesh) return 'skinned';
  if ((o as THREE.Mesh).isMesh) return 'mesh';
  if ((o as THREE.Bone).isBone) return 'bone';
  if ((o as THREE.Light).isLight) return 'light';
  if ((o as THREE.Camera).isCamera) return 'camera';
  return 'group';
}

const KIND_LABEL: Record<Kind, string> = {
  mesh: 'Mesh',
  skinned: 'Mesh con esqueleto',
  bone: 'Hueso',
  light: 'Luz',
  camera: 'Cámara',
  group: 'Grupo',
};

/** Triángulos de un objeto y todos sus hijos. */
function subtreeTriangles(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.isMesh) n += triangleCount(m.geometry);
  });
  return n;
}

export function SceneTree({ root, viewer, selected, onSelect }: Props) {
  const [filter, setFilter] = useState('');
  const [, bump] = useState(0); // para repintar al cambiar la visibilidad
  const [open, setOpen] = useState<Set<string>>(() => {
    // Abiertos los dos primeros niveles; el resto, plegado.
    const s = new Set<string>();
    root.children.forEach((c) => {
      s.add(c.uuid);
    });
    s.add(root.uuid);
    return s;
  });

  // Al elegir algo desde el visor, se despliega su rama para que se vea en el árbol.
  useEffect(() => {
    if (!selected) return;
    setOpen((prev) => {
      const next = new Set(prev);
      for (let p = selected.parent; p; p = p.parent) next.add(p.uuid);
      return next;
    });
    requestAnimationFrame(() => document.querySelector(`[data-node="${selected.uuid}"]`)?.scrollIntoView({ block: 'nearest' }));
  }, [selected]);

  const q = filter.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q) return null;
    const set = new Set<string>();
    root.traverse((o) => {
      if (o.name.toLowerCase().includes(q)) for (let p: THREE.Object3D | null = o; p; p = p.parent) set.add(p.uuid);
    });
    return set;
  }, [root, q]);

  const toggleVisible = (o: THREE.Object3D) => {
    o.visible = !o.visible;
    viewer.updateSelection();
    viewer.invalidate();
    bump((n) => n + 1);
  };

  const renderNode = (o: THREE.Object3D, depth: number) => {
    if (matches && !matches.has(o.uuid)) return null;
    const kids = o.children;
    const expanded = matches ? true : open.has(o.uuid);
    const kind = kindOf(o);
    const tris = kind === 'mesh' || kind === 'skinned' ? triangleCount((o as THREE.Mesh).geometry) : kids.length ? subtreeTriangles(o) : 0;
    return (
      <li key={o.uuid} role="treeitem" aria-expanded={kids.length ? expanded : undefined} aria-selected={selected === o}>
        <div
          className="node"
          data-node={o.uuid}
          data-selected={selected === o}
          data-hidden={!o.visible}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => onSelect(selected === o ? null : o)}
          onDoubleClick={() => viewer.frame(o)}
        >
          <button
            className="node-caret"
            aria-label={expanded ? 'Plegar' : 'Desplegar'}
            style={{ visibility: kids.length ? 'visible' : 'hidden' }}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((prev) => {
                const next = new Set(prev);
                if (next.has(o.uuid)) next.delete(o.uuid);
                else next.add(o.uuid);
                return next;
              });
            }}
          >
            {expanded ? '▾' : '▸'}
          </button>
          <span className={`node-icon node-${kind}`} title={KIND_LABEL[kind]} aria-hidden />
          <span className="node-name">{o.name || <span className="muted">Sin nombre</span>}</span>
          {tris > 0 && <span className="node-tris mono">{formatCount(tris)}</span>}
          <button
            className="node-eye"
            aria-label={o.visible ? `Ocultar ${o.name}` : `Mostrar ${o.name}`}
            aria-pressed={!o.visible}
            onClick={(e) => {
              e.stopPropagation();
              toggleVisible(o);
            }}
          >
            {o.visible ? <EyeIcon /> : <EyeOffIcon />}
          </button>
        </div>
        {kids.length > 0 && expanded && (
          <ul role="group">{kids.map((c) => renderNode(c, depth + 1))}</ul>
        )}
      </li>
    );
  };

  return (
    <div className="tree-wrap">
      <input className="search" placeholder="Buscar por nombre" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Buscar en la escena" />
      <ul className="tree" role="tree" aria-label="Escena">
        {root.children.map((c) => renderNode(c, 0))}
      </ul>
      {matches && matches.size === 0 && <p className="hint">Nada se llama así.</p>}
      <p className="hint">Clic para resaltar, doble clic para encuadrar. También puedes hacer clic sobre el modelo.</p>
      {selected && <Selection object={selected} />}
    </div>
  );
}

function Selection({ object }: { object: THREE.Object3D }) {
  const mesh = object as THREE.Mesh;
  const mats = mesh.isMesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
  const p = object.position;
  return (
    <section className="selection-card">
      <h3 className="section-title">Selección</h3>
      <p className="selection-name">{object.name || 'Sin nombre'}</p>
      <dl className="kv">
        <div>
          <dt>Tipo</dt>
          <dd>{KIND_LABEL[kindOf(object)]}</dd>
        </div>
        <div>
          <dt>Posición</dt>
          <dd className="mono">
            {[p.x, p.y, p.z].map((v) => v.toFixed(2)).join(', ')}
          </dd>
        </div>
        {mesh.isMesh && (
          <>
            <div>
              <dt>Triángulos</dt>
              <dd className="mono">{formatCount(triangleCount(mesh.geometry))}</dd>
            </div>
            <div>
              <dt>Atributos</dt>
              <dd className="mono">{Object.keys(mesh.geometry.attributes).join(', ')}</dd>
            </div>
            <div>
              <dt>{mats.length === 1 ? 'Material' : 'Materiales'}</dt>
              <dd>{mats.map((m) => m.name || m.type).join(', ')}</dd>
            </div>
          </>
        )}
        {!mesh.isMesh && (
          <div>
            <dt>Hijos</dt>
            <dd className="mono">{object.children.length}</dd>
          </div>
        )}
      </dl>
      {mesh.isMesh && (
        <>
          <h3 className="section-title uv-title">UVs</h3>
          <UvView mesh={mesh} />
        </>
      )}
    </section>
  );
}

function EyeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.8 9.8 0 0 0 4.4-1" />
    </svg>
  );
}
