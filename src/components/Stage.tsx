import { useEffect, useRef, useState } from 'react';
import type { ModelFiles } from '../App';
import { loadModel, type LoadedModel } from '../viewer/loadModel';
import { Viewer } from '../viewer/Viewer';
import { VIEW_MODES, type ViewMode } from '../viewer/viewModes';
import { toast } from './Toaster';

interface Props {
  model: ModelFiles;
  onLoaded: (loaded: LoadedModel, viewer: Viewer) => void;
}

/** Monta el visor 3D y carga el modelo. */
export function Stage({ model, onLoaded }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [grid, setGrid] = useState(true);
  const [mode, setMode] = useState<ViewMode>('normal');

  useEffect(() => {
    const viewer = new Viewer(ref.current!);
    viewerRef.current = viewer;
    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    setMode('normal');
    loadModel(model, viewerRef.current?.renderer)
      .then((loaded) => {
        if (!alive || !viewerRef.current) return;
        viewerRef.current.setModel(loaded.scene);
        setStatus('ready');
        onLoaded(loaded, viewerRef.current);
        if (loaded.missing.length) toast(`Faltan archivos: ${loaded.missing.join(', ')}. Suéltalos junto al modelo.`);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });
    return () => {
      alive = false;
    };
    // onLoaded cambia en cada render del padre; solo importa el modelo.
  }, [model]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target instanceof Element && e.target.closest('input, select, textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f') viewerRef.current?.frame();
      if (e.key === 'g') setGrid((g) => !g);
      const n = Number(e.key);
      if (n >= 1 && n <= VIEW_MODES.length) setMode(VIEW_MODES[n - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => viewerRef.current?.setGridVisible(grid), [grid]);
  useEffect(() => viewerRef.current?.setViewMode(mode), [mode]);

  return (
    <div className="viewport">
      <div ref={ref} className="canvas-host" />
      {status === 'loading' && (
        <div className="stage-msg">
          <span className="spinner" aria-hidden />
          Cargando {model.main.name}…
        </div>
      )}
      {status === 'error' && (
        <div className="stage-msg stage-error" role="alert">
          <strong>No se pudo abrir el modelo</strong>
          <span className="muted">{error}</span>
        </div>
      )}
      {status === 'ready' && (
        <div className="stage-toolbar" role="toolbar" aria-label="Vista">
          <div className="modes" role="radiogroup" aria-label="Modo de vista">
            {VIEW_MODES.map((m, i) => (
              <button key={m.id} className="tool-btn" role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)} title={`${m.hint} (${i + 1})`}>
                {m.label}
              </button>
            ))}
          </div>
          <span className="toolbar-sep" aria-hidden />
          <button className="tool-btn" onClick={() => viewerRef.current?.frame()} title="Encuadrar (F)">
            Encuadrar <kbd>F</kbd>
          </button>
          <button className="tool-btn" aria-pressed={grid} onClick={() => setGrid(!grid)} title="Cuadrícula (G)">
            Cuadrícula <kbd>G</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
