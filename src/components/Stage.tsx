import { useEffect, useRef, useState } from 'react';
import type { ModelFiles } from '../App';
import { loadModel, type LoadedModel } from '../viewer/loadModel';
import { Viewer } from '../viewer/Viewer';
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
      if ((e.target as HTMLElement).closest('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f') viewerRef.current?.frame();
      if (e.key === 'g') setGrid((g) => !g);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => viewerRef.current?.setGridVisible(grid), [grid]);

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
