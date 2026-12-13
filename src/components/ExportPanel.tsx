import { useState } from 'react';
import type { Session } from '../App';
import { formatBytes, formatCount } from '../lib/format';
import { DEFAULT_OPTIONS, type OptimizeOptions } from '../lib/optimizeOptions';
import type { ExportResult } from '../viewer/exportGlb';
import { toast } from './Toaster';

interface Props {
  session: Session;
  fileName: string;
  fileSize: number;
  onOpen: (file: File) => void;
}

const SIZES = [
  { value: 0, label: 'Sin cambios' },
  { value: 2048, label: '2048 px (2K)' },
  { value: 1024, label: '1024 px (1K)' },
  { value: 512, label: '512 px' },
];

export function ExportPanel({ session, fileName, fileSize, onOpen }: Props) {
  const [opts, setOpts] = useState<OptimizeOptions>(DEFAULT_OPTIONS);
  const [step, setStep] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const outName = fileName.replace(/\.[^.]+$/, '') + '-optimizado.glb';

  const run = async () => {
    setResult(null);
    setStep('Preparando');
    try {
      // glTF Transform solo se descarga cuando alguien exporta.
      const { exportOptimized } = await import('../viewer/exportGlb');
      session.viewer.views.restore(session.loaded.scene); // exportar los materiales reales, no el modo de vista
      setResult(await exportOptimized(session.loaded.scene, session.loaded.animations, opts, setStep));
    } catch (err) {
      toast(`No se pudo exportar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      session.viewer.setViewMode(session.viewer.views.mode);
      setStep(null);
    }
  };

  const download = () => {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.glb], { type: 'model/gltf-binary' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const check = (key: 'dedupe' | 'weld' | 'simplify' | 'join', label: string, hint: string) => (
    <label className="opt">
      <input type="checkbox" checked={opts[key]} onChange={(e) => setOpts({ ...opts, [key]: e.target.checked })} />
      <span>
        <strong>{label}</strong>
        <span className="muted">{hint}</span>
      </span>
    </label>
  );

  const rows: [string, string, string][] = result
    ? [
        ['Archivo', formatBytes(fileSize), formatBytes(result.glb.byteLength)],
        ['Texturas en GPU', formatBytes(session.stats.textureBytes), formatBytes(result.textureBytesAfter)],
        ['Llamadas de dibujo', formatCount(result.before.primitives), formatCount(result.after.primitives)],
        ['Materiales', formatCount(result.before.materials), formatCount(result.after.materials)],
        ['Vértices', formatCount(result.before.vertices), formatCount(result.after.vertices)],
        ['Triángulos', formatCount(result.before.triangles), formatCount(result.after.triangles)],
      ]
    : [];

  return (
    <div className="export">
      <p className="hint export-intro">Genera un GLB más ligero a partir de lo que ves. Las piezas ocultas no se incluyen.</p>

      <section>
        <h3 className="section-title">Texturas</h3>
        <div className="opt-grid">
          <label className="field">
            <span>Tamaño máximo</span>
            <select value={opts.maxTexture} onChange={(e) => setOpts({ ...opts, maxTexture: Number(e.target.value) })}>
              {SIZES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Formato</span>
            <select value={opts.textureFormat} onChange={(e) => setOpts({ ...opts, textureFormat: e.target.value as OptimizeOptions['textureFormat'] })}>
              <option value="jpeg">JPEG (o PNG si es transparente)</option>
              <option value="webp">WebP</option>
              <option value="mantener">Mantener</option>
            </select>
          </label>
        </div>
      </section>

      <section>
        <h3 className="section-title">Geometría y materiales</h3>
        {check('dedupe', 'Unir materiales repetidos', 'Los que se ven iguales pasan a ser uno solo')}
        {check('weld', 'Soldar vértices', 'Quita vértices duplicados y añade índices')}
        {check('simplify', 'Simplificar geometría', 'Quita triángulos que no cambian la forma (error máximo de 0.1 %)')}
        {check('join', 'Unir piezas', 'Junta las piezas estáticas que comparten material')}
      </section>

      <button className="btn btn-primary export-go" onClick={run} disabled={!!step}>
        {step ? `${step}…` : 'Generar GLB optimizado'}
      </button>

      {result && (
        <section className="export-result">
          <h3 className="section-title">Resultado</h3>
          <table className="compare">
            <thead>
              <tr>
                <th />
                <th>Antes</th>
                <th>Después</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, a, b]) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td className="mono">{a}</td>
                  <td className="mono">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="export-actions">
            <button className="btn btn-primary" onClick={download}>
              Descargar {outName}
            </button>
            <button className="btn" onClick={() => onOpen(new File([result.glb], outName, { type: 'model/gltf-binary' }))}>
              Abrir el resultado
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
