import { WebIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import type * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { estimateTextureBytes } from '../lib/analyze';
import { countDocument, optimizeDocument, qualityFor, targetSize } from '../lib/optimize';
import type { Counts, OptimizeOptions } from '../lib/optimizeOptions';

export interface ExportResult {
  glb: Uint8Array;
  before: Counts;
  after: Counts;
  textureBytesAfter: number;
}

/**
 * Exporta la escena (tal como se ve: lo oculto no se incluye) y la optimiza.
 * Todo ocurre en el navegador; el resultado se puede descargar o volver a abrir en Malla.
 */
export async function exportOptimized(scene: THREE.Object3D, animations: THREE.AnimationClip[], opts: OptimizeOptions, onStep: (label: string) => void): Promise<ExportResult> {
  onStep('Exportando la escena');
  const raw = (await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: true })) as ArrayBuffer;

  const io = new WebIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.readBinary(new Uint8Array(raw));
  const before = countDocument(doc);

  await optimizeDocument(doc, opts, onStep);
  onStep('Ajustando texturas');
  const textureBytesAfter = await processTextures(doc, opts);

  onStep('Escribiendo el GLB');
  const glb = await io.writeBinary(doc);
  return { glb, before, after: countDocument(doc), textureBytesAfter };
}

async function processTextures(doc: Document, opts: OptimizeOptions): Promise<number> {
  let gpu = 0;
  let usesWebp = false;
  for (const tex of doc.getRoot().listTextures()) {
    const bytes = tex.getImage();
    const mime = tex.getMimeType();
    if (!bytes || !/^image\/(png|jpeg|webp)$/.test(mime)) continue;
    const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }));
    const size = targetSize(bitmap.width, bitmap.height, opts.maxTexture);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const g = canvas.getContext('2d')!;
    g.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();

    // Las texturas con transparencia se quedan en PNG (JPEG no tiene canal alfa).
    const alpha = mime !== 'image/jpeg' && hasTransparency(g, size.width, size.height);
    let out = mime;
    if (!alpha && opts.textureFormat === 'jpeg') out = 'image/jpeg';
    if (opts.textureFormat === 'webp') out = 'image/webp';
    const resized = size.width !== tex.getSize()?.[0];
    if (out !== mime || resized) {
      const blob = await canvas.convertToBlob({ type: out, quality: qualityFor(tex, doc) });
      const encoded = new Uint8Array(await blob.arrayBuffer());
      // Solo se cambia si de verdad pesa menos (o si hubo que reducirla).
      if (blob.type === out && (resized || encoded.byteLength < bytes.byteLength)) {
        tex.setImage(encoded).setMimeType(out);
        tex.setURI(tex.getURI().replace(/\.(png|jpe?g|webp)$/i, '') + (out === 'image/jpeg' ? '.jpg' : out === 'image/webp' ? '.webp' : '.png'));
        if (out === 'image/webp') usesWebp = true;
      }
    }
    gpu += estimateTextureBytes(size.width, size.height);
  }
  if (usesWebp) doc.createExtension(EXTTextureWebP).setRequired(true);
  return gpu;
}

/** Mira una muestra de píxeles: si alguno no es opaco, la textura usa transparencia. */
function hasTransparency(g: OffscreenCanvasRenderingContext2D, w: number, h: number): boolean {
  const data = g.getImageData(0, 0, w, h).data;
  const step = Math.max(4, Math.floor(data.length / 4 / 50_000) * 4);
  for (let i = 3; i < data.length; i += step) if (data[i] < 250) return true;
  return false;
}
