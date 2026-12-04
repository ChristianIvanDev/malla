import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

/**
 * Modelo de ejemplo generado por código: un faro en una isla, con un bote que se mece y la luz
 * girando. Se exporta a GLB y se abre como cualquier archivo, así el ejemplo pasa por el mismo
 * camino que un modelo real.
 *
 * Tiene, a propósito, los problemas típicos de un asset sin optimizar, para que el informe
 * tenga algo que encontrar: una textura de 4K para unas franjas, una esfera con demasiados
 * polígonos, una textura de tamaño no potencia de dos y materiales idénticos duplicados.
 */
export async function makeDemoFile(): Promise<File> {
  const scene = new THREE.Scene();
  scene.name = 'Ejemplo';

  const stripes = canvasTexture(4096, 1024, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#f2efe8' : '#c8372d';
      g.fillRect(0, (h / 8) * i, w, h / 8);
    }
  });
  stripes.name = 'Franjas_4K';

  const waterTex = canvasTexture(1000, 600, (g, w, h) => {
    g.fillStyle = '#2b6f8f';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.08})`;
      g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 2);
    }
  });
  waterTex.name = 'Agua';
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;

  // Isla: un icosaedro aplastado con relieve.
  const rockGeo = new THREE.IcosahedronGeometry(2.2, 4);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const n = 1 + 0.12 * Math.sin(pos.getX(i) * 3.1) * Math.cos(pos.getZ(i) * 2.7);
    pos.setXYZ(i, pos.getX(i) * n, y > 0 ? y * 0.25 : y * 0.15, pos.getZ(i) * n);
  }
  rockGeo.computeVertexNormals();
  const island = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ name: 'Roca', color: 0x6f6a5f, roughness: 0.95, flatShading: true }));
  island.name = 'Isla';

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ name: 'Agua', map: waterTex, roughness: 0.25, metalness: 0.05 }),
  );
  water.name = 'Mar';
  water.position.y = -0.05;

  const lighthouse = new THREE.Group();
  lighthouse.name = 'Faro';
  lighthouse.position.set(-0.3, 0.45, 0.1);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.48, 2.4, 48, 1),
    new THREE.MeshStandardMaterial({ name: 'Torre', map: stripes, roughness: 0.6 }),
  );
  tower.name = 'Torre';
  tower.position.y = 1.2;

  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 48), new THREE.MeshStandardMaterial({ name: 'Metal', color: 0x2b2b30, metalness: 0.8, roughness: 0.4 }));
  balcony.name = 'Balcón';
  balcony.position.y = 2.43;

  // Barandal: 16 barrotes, cada uno con su propio material idéntico (16 llamadas de dibujo).
  const rails = new THREE.Group();
  rails.name = 'Barandal';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), new THREE.MeshStandardMaterial({ name: `Metal.${String(i + 1).padStart(3, '0')}`, color: 0x2b2b30, metalness: 0.8, roughness: 0.4 }));
    bar.name = `Barrote_${i + 1}`;
    bar.position.set(Math.cos(a) * 0.42, 2.57, Math.sin(a) * 0.42);
    rails.add(bar);
  }

  // Lámpara: una esfera con muchísimos más polígonos de los necesarios.
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 256, 192),
    new THREE.MeshStandardMaterial({ name: 'Lámpara', color: 0xfff1b8, emissive: 0xffd76a, emissiveIntensity: 2.2 }),
  );
  lamp.name = 'Lámpara';
  lamp.position.y = 2.68;

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.38, 48), new THREE.MeshStandardMaterial({ name: 'Techo', color: 0xc8372d, roughness: 0.5 }));
  roof.name = 'Techo';
  roof.position.y = 3.04;

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 3.2, 32, 1, true).rotateZ(Math.PI / 2).translate(1.6, 0, 0),
    new THREE.MeshStandardMaterial({ name: 'Haz', color: 0x000000, emissive: 0xfff3c4, emissiveIntensity: 1.5, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.name = 'Haz';
  const beamPivot = new THREE.Group();
  beamPivot.name = 'Giro del haz';
  beamPivot.position.y = 2.68;
  beamPivot.add(beam);

  lighthouse.add(tower, balcony, rails, lamp, roof, beamPivot);

  // Bote.
  const boat = new THREE.Group();
  boat.name = 'Bote';
  boat.position.set(2.9, 0.02, 1.4);
  const hull = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.12, 0.9, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI),
    new THREE.MeshStandardMaterial({ name: 'Madera', color: 0x8a5a36, roughness: 0.8, side: THREE.DoubleSide }),
  );
  hull.name = 'Casco';
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 8), new THREE.MeshStandardMaterial({ name: 'Madera.001', color: 0x8a5a36, roughness: 0.8 }));
  mast.name = 'Mástil';
  mast.position.y = 0.4;
  const sail = new THREE.Mesh(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.02, 0.1, 0), new THREE.Vector3(0.02, 0.78, 0), new THREE.Vector3(0.38, 0.12, 0)]),
    new THREE.MeshStandardMaterial({ name: 'Vela', color: 0xf4f1ea, side: THREE.DoubleSide }),
  );
  sail.geometry.computeVertexNormals();
  sail.name = 'Vela';
  boat.add(hull, mast, sail);

  scene.add(water, island, lighthouse, boat);

  const turn = new THREE.AnimationClip('Haz girando', 6, [
    new THREE.QuaternionKeyframeTrack(
      'Giro del haz.quaternion',
      [0, 1.5, 3, 4.5, 6],
      [0, 0.5, 1, 1.5, 2].flatMap((t) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * Math.PI).toArray()),
    ),
  ]);
  const times = Array.from({ length: 13 }, (_, i) => i * 0.25);
  const bob = new THREE.AnimationClip('Oleaje', 3, [
    new THREE.VectorKeyframeTrack('Bote.position', times, times.flatMap((t) => [2.9, 0.02 + Math.sin((t / 3) * Math.PI * 2) * 0.04, 1.4])),
    new THREE.QuaternionKeyframeTrack(
      'Bote.quaternion',
      times,
      times.flatMap((t) => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin((t / 3) * Math.PI * 2) * 0.08, -0.6, Math.cos((t / 3) * Math.PI * 2) * 0.06)).toArray()),
    ),
  ]);

  const glb = (await new GLTFExporter().parseAsync(scene, { binary: true, animations: [turn, bob] })) as ArrayBuffer;
  [stripes, waterTex].forEach((t) => t.dispose());
  return new File([glb], 'faro-ejemplo.glb', { type: 'model/gltf-binary' });
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
