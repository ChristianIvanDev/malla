import * as THREE from 'three';
import { estimateTextureBytes, type SceneStats } from './analyze';
import { formatBytes, formatCount } from './format';
import { floorPowerOfTwo, isPowerOfTwo } from './textures';

export type Severity = 'alta' | 'media' | 'baja';

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  fix: string;
  /** Objetos afectados, para poder seleccionarlos en el visor. */
  objects?: THREE.Object3D[];
}

export interface Report {
  score: number;
  findings: Finding[];
}

const PENALTY: Record<Severity, number> = { alta: 20, media: 8, baja: 3 };

/** Firma de un material: dos materiales con la misma firma se ven idénticos. */
export function materialSignature(m: THREE.Material): string {
  const s = m as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  const color = (c?: THREE.Color) => (c ? c.getHexString() : '');
  const tex = (t?: THREE.Texture | null) => (t ? t.uuid : '');
  return JSON.stringify([
    m.type,
    color(s.color),
    color(s.emissive),
    s.emissiveIntensity ?? 1,
    s.roughness ?? null,
    s.metalness ?? null,
    m.opacity,
    m.transparent,
    m.side,
    m.alphaTest,
    m.vertexColors,
    s.flatShading ?? false,
    tex(s.map),
    tex(s.normalMap),
    tex(s.roughnessMap),
    tex(s.metalnessMap),
    tex(s.emissiveMap),
    tex(s.aoMap),
  ]);
}

/** Grupos de materiales que se ven idénticos (al menos dos por grupo). */
export function duplicateMaterials(materials: THREE.Material[]): THREE.Material[][] {
  const groups = new Map<string, THREE.Material[]>();
  for (const m of materials) {
    const k = materialSignature(m);
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
}

function meshesUsing(stats: SceneStats, materials: Set<THREE.Material>): THREE.Object3D[] {
  return stats.meshList.filter((m) => m.materials.some((x) => materials.has(x))).map((m) => m.mesh);
}

export function buildReport(stats: SceneStats): Report {
  const f: Finding[] = [];
  const sceneRadius = stats.size.length() / 2 || 1;

  // 1. Triángulos totales: lo que una web o un móvil pueden mover con soltura.
  if (stats.triangles > 1_500_000) {
    f.push({ id: 'tris', severity: 'alta', title: `${formatCount(stats.triangles)} triángulos en total`, detail: 'Es demasiado para la web y para móviles: el modelo tardará en cargar y se moverá a tirones.', fix: 'Reduce la malla (decimate) o usa varios niveles de detalle (LOD).' });
  } else if (stats.triangles > 500_000) {
    f.push({ id: 'tris', severity: 'media', title: `${formatCount(stats.triangles)} triángulos en total`, detail: 'Funciona en computadoras, pero puede ir lento en móviles.', fix: 'Considera reducir la malla de las piezas que más pesan.' });
  }

  // 2. Meshes demasiado densos para lo pequeños que son.
  const dense = stats.meshList.filter((m) => {
    if (m.triangles < 20_000) return false;
    const box = new THREE.Box3().setFromObject(m.mesh, true);
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    return r < sceneRadius * 0.15;
  });
  for (const m of dense.slice(0, 5)) {
    f.push({
      id: `dense-${m.mesh.uuid}`,
      severity: m.triangles > 80_000 ? 'alta' : 'media',
      title: `«${m.mesh.name || 'Sin nombre'}» tiene ${formatCount(m.triangles)} triángulos`,
      detail: 'Es una pieza pequeña comparada con el resto de la escena: casi ningún triángulo se nota en pantalla.',
      fix: `Con ${formatCount(Math.max(500, Math.round(m.triangles / 50)))} se vería igual. Reduce la malla o usa un mapa de normales.`,
      objects: [m.mesh],
    });
  }

  // 3. Memoria de texturas y texturas enormes.
  if (stats.textureBytes > 256 * 1024 * 1024) {
    f.push({ id: 'texmem', severity: 'alta', title: `Las texturas ocupan ${formatBytes(stats.textureBytes)} en la GPU`, detail: 'Muchos móviles no tienen tanta memoria gráfica: la página podría cerrarse.', fix: 'Baja la resolución de las texturas más grandes o usa compresión de GPU (KTX2).' });
  }
  for (const t of stats.textures) {
    if (Math.max(t.width, t.height) > 2048) {
      const w = Math.min(2048, t.width);
      const h = Math.round(t.height * (w / t.width));
      const saved = t.gpuBytes - estimateTextureBytes(w, h, t.compressed);
      f.push({
        id: `texbig-${t.texture.uuid}`,
        severity: 'media',
        title: `«${t.name}» mide ${t.width}×${t.height}`,
        detail: `Ocupa ${formatBytes(t.gpuBytes)} en la GPU. Una textura de 4K solo se aprecia si el objeto llena la pantalla.`,
        fix: `A ${w}×${h} se ahorrarían ${formatBytes(saved)}.`,
      });
    }
    if (!isPowerOfTwo(t.width) || !isPowerOfTwo(t.height)) {
      f.push({
        id: `npot-${t.texture.uuid}`,
        severity: 'baja',
        title: `«${t.name}» no mide una potencia de dos (${t.width}×${t.height})`,
        detail: 'Algunos motores la reescalan al importarla y en WebGL 1 no puede repetirse ni usar mipmaps.',
        fix: `Usa ${floorPowerOfTwo(t.width)}×${floorPowerOfTwo(t.height)} u otra potencia de dos.`,
      });
    }
  }

  // 4. Materiales idénticos duplicados.
  const dups = duplicateMaterials(stats.materials);
  if (dups.length) {
    const extra = dups.reduce((n, g) => n + g.length - 1, 0);
    const names = dups[0].slice(0, 3).map((m) => `«${m.name || m.type}»`).join(', ');
    f.push({
      id: 'dupmat',
      severity: extra >= 5 ? 'media' : 'baja',
      title: `${extra} ${extra === 1 ? 'material repetido' : 'materiales repetidos'}`,
      detail: `Hay materiales que se ven exactamente igual, como ${names}. Cada uno cuenta como un cambio de estado en la GPU.`,
      fix: 'Usa un solo material para todos ellos. Al exportar, Malla los une automáticamente.',
      objects: meshesUsing(stats, new Set(dups.flat())),
    });
  }

  // 5. Llamadas de dibujo.
  if (stats.drawCalls > 300) {
    f.push({ id: 'draws', severity: 'alta', title: `${stats.drawCalls} llamadas de dibujo`, detail: 'Cada pieza con su material es una llamada a la GPU por fotograma. Con tantas, el procesador se convierte en el cuello de botella.', fix: 'Une las piezas estáticas que compartan material.' });
  } else if (stats.drawCalls > 100) {
    f.push({ id: 'draws', severity: 'media', title: `${stats.drawCalls} llamadas de dibujo`, detail: 'Puede ir lento en móviles.', fix: 'Une las piezas estáticas que compartan material.' });
  }

  // 6. Piezas pequeñas sueltas con el mismo material: candidatas a unirse.
  const byMaterial = new Map<string, THREE.Mesh[]>();
  for (const m of stats.meshList) {
    if ((m.mesh as THREE.SkinnedMesh).isSkinnedMesh || m.materials.length !== 1) continue;
    const k = materialSignature(m.materials[0]);
    byMaterial.set(k, [...(byMaterial.get(k) ?? []), m.mesh]);
  }
  const mergeable = [...byMaterial.values()].filter((g) => g.length >= 8).sort((a, b) => b.length - a.length)[0];
  if (mergeable) {
    f.push({ id: 'merge', severity: 'baja', title: `${mergeable.length} piezas se podrían unir en una`, detail: `Comparten material y son pequeñas, como «${mergeable[0].name || 'Sin nombre'}».`, fix: `Unirlas ahorraría ${mergeable.length - 1} llamadas de dibujo.`, objects: mergeable });
  }

  // 7. Geometría: normales, UVs e índices.
  const noNormals = stats.meshList.filter((m) => !m.mesh.geometry.attributes.normal).map((m) => m.mesh);
  if (noNormals.length) f.push({ id: 'normals', severity: 'media', title: `${noNormals.length} ${noNormals.length === 1 ? 'mesh sin normales' : 'meshes sin normales'}`, detail: 'Sin normales, la iluminación se ve plana o negra.', fix: 'Calcula las normales en tu programa 3D antes de exportar.', objects: noNormals });
  const noUv = stats.meshList.filter((m) => !m.mesh.geometry.attributes.uv && m.materials.some((x) => (x as THREE.MeshStandardMaterial).map)).map((m) => m.mesh);
  if (noUv.length) f.push({ id: 'uv', severity: 'alta', title: `${noUv.length} ${noUv.length === 1 ? 'mesh tiene' : 'meshes tienen'} textura pero no UVs`, detail: 'La textura no se puede colocar sobre la superficie: se verá de un solo color.', fix: 'Despliega las UVs (unwrap) en tu programa 3D.', objects: noUv });
  const unindexed = stats.meshList.filter((m) => !m.mesh.geometry.index && m.vertices > 3000);
  if (unindexed.length) f.push({ id: 'index', severity: 'baja', title: `${unindexed.length} ${unindexed.length === 1 ? 'mesh sin índice' : 'meshes sin índice'}`, detail: 'Cada triángulo repite sus vértices: la geometría ocupa hasta seis veces más.', fix: 'Al exportar, Malla suelda los vértices repetidos.', objects: unindexed.map((m) => m.mesh) });

  const order: Record<Severity, number> = { alta: 0, media: 1, baja: 2 };
  f.sort((a, b) => order[a.severity] - order[b.severity]);
  const score = Math.max(0, 100 - f.reduce((n, x) => n + PENALTY[x.severity], 0));
  return { score, findings: f };
}

export function scoreLabel(score: number): string {
  if (score >= 90) return 'Listo para la web';
  if (score >= 70) return 'Bien, con detalles';
  if (score >= 45) return 'Necesita trabajo';
  return 'Pesado para la web';
}
