import { useEffect, useRef, useState } from 'react';
import { Stage } from './components/Stage';
import { toast, Toaster } from './components/Toaster';
import { Sidebar } from './components/Sidebar';
import { Animations } from './components/Animations';
import { SceneTree } from './components/SceneTree';
import { Summary } from './components/Summary';
import { ExportPanel } from './components/ExportPanel';
import { ReportView } from './components/ReportView';
import { Textures } from './components/Textures';
import { analyzeScene, type SceneStats } from './lib/analyze';
import { formatBytes } from './lib/format';
import { buildReport, type Report } from './lib/report';
import { AnimationPlayer } from './viewer/AnimationPlayer';
import type { LoadedModel } from './viewer/loadModel';
import type * as THREE from 'three';
import type { Viewer } from './viewer/Viewer';
import { detectFormat, FORMAT_LABEL, isCompanion, pickMainFile, type ModelFormat } from './lib/formats';

export interface ModelFiles {
  main: File;
  format: ModelFormat;
  /** Todos los archivos soltados, por nombre: el modelo puede referirse a ellos (buffers, texturas). */
  all: Map<string, File>;
}

function readTheme(): 'light' | 'dark' | null {
  try {
    const t = localStorage.getItem('malla:theme');
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

export interface Session {
  loaded: LoadedModel;
  viewer: Viewer;
  stats: SceneStats;
  report: Report;
  player: AnimationPlayer;
}

export default function App() {
  const [model, setModel] = useState<ModelFiles | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [selected, setSelected] = useState<THREE.Object3D | null>(null);

  const openSession = (loaded: LoadedModel, viewer: Viewer) => {
    const player = new AnimationPlayer(loaded.scene, loaded.animations, viewer);
    // Si el modelo trae animaciones, la primera empieza sola: así se ve que el modelo está vivo.
    if (loaded.animations.length) player.select(0);
    setSession((prev) => {
      prev?.player.dispose();
      const stats = analyzeScene(loaded.scene);
      return { loaded, viewer, stats, report: buildReport(stats), player };
    });
  };

  // La selección vive aquí para que el visor y el árbol la compartan.
  useEffect(() => {
    if (!session) return;
    session.viewer.select(selected);
    session.viewer.onPick = setSelected;
  }, [session, selected]);
  const [dragging, setDragging] = useState(false);
  const [theme, setTheme] = useState(readTheme);
  const inputRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try {
      if (theme) localStorage.setItem('malla:theme', theme);
      else localStorage.removeItem('malla:theme');
    } catch {
      /* sin almacenamiento */
    }
  }, [theme]);

  const openFiles = async (list: FileList | File[]) => {
    const files = Array.from(list);
    const checked = await Promise.all(
      files.map(async (file) => ({
        file,
        name: file.name,
        size: file.size,
        format: detectFormat(file.name, new Uint8Array(await file.slice(0, 32).arrayBuffer())),
      })),
    );
    const main = pickMainFile(checked);
    if (!main) {
      toast('No encontré ningún modelo 3D. Formatos admitidos: GLB, glTF, OBJ, FBX y STL.');
      return;
    }
    const ignored = checked.filter((f) => !f.format && !isCompanion(f.name));
    if (ignored.length) toast(`Se ignoraron: ${ignored.map((f) => f.name).join(', ')}`);
    setSession((prev) => {
      prev?.player.dispose();
      return null;
    });
    setSelected(null);
    setModel({ main: main.file, format: main.format!, all: new Map(files.map((f) => [f.name, f])) });
  };

  // Soltar archivos en cualquier parte de la ventana.
  useEffect(() => {
    const has = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!has(e)) return;
      e.preventDefault();
      depth.current++;
      setDragging(true);
    };
    const over = (e: DragEvent) => has(e) && e.preventDefault();
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!has(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) void openFiles(e.dataTransfer.files);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  });

  const [demoBusy, setDemoBusy] = useState(false);
  const openDemo = async () => {
    setDemoBusy(true);
    try {
      // El generador del ejemplo se carga solo si alguien lo pide.
      const { makeDemoFile } = await import('./demo/makeDemo');
      await openFiles([await makeDemoFile()]);
    } catch {
      toast('No se pudo generar el modelo de ejemplo.');
    } finally {
      setDemoBusy(false);
    }
  };

  const toggleTheme = () => {
    const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'light' : 'dark');
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Malla, inicio">
          <Logo />
          <span>Malla</span>
        </a>
        <span className="topbar-file">
          {model && (
            <>
              {model.main.name} · {FORMAT_LABEL[model.format]} · {formatBytes(model.main.size)}
            </>
          )}
        </span>
        <div className="topbar-actions">
          {model && (
            <button className="btn btn-ghost" onClick={() => inputRef.current?.click()}>
              Abrir otro
            </button>
          )}
          <button className="btn btn-ghost icon-btn" aria-label="Cambiar tema" onClick={toggleTheme}>
            <ThemeIcon />
          </button>
          <a className="btn btn-ghost icon-btn" href="https://github.com/ChristianIvanDev/malla" target="_blank" rel="noreferrer" aria-label="Código en GitHub">
            <GitHubIcon />
          </a>
        </div>
      </header>

      <input
        ref={inputRef}
        type="file"
        hidden
        multiple
        accept=".glb,.gltf,.obj,.mtl,.fbx,.stl,.bin,.png,.jpg,.jpeg,.webp,.ktx2,.tga"
        onChange={(e) => {
          if (e.target.files?.length) void openFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="workspace" data-panel={!!session}>
        <main className="stage">
          {!model && (
            <div className="empty">
              <div className="empty-inner">
                <CubeArt />
                <h1>Inspecciona cualquier modelo 3D en tu navegador</h1>
                <p>
                  Suelta un archivo para ver su geometría, materiales, texturas y animaciones, y descubre qué lo hace pesado. Nada se
                  sube a internet.
                </p>
                <div className="btn-row">
                  <button className="btn btn-primary btn-lg" onClick={() => inputRef.current?.click()}>
                    Abrir un modelo
                  </button>
                  <button className="btn btn-lg" onClick={openDemo} disabled={demoBusy}>
                    {demoBusy ? 'Generando el ejemplo…' : 'Probar con un ejemplo'}
                  </button>
                </div>
                <div className="formats" aria-label="Formatos admitidos">
                  {Object.values(FORMAT_LABEL).map((f) => (
                    <span key={f} className="format">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
          {model && <Stage model={model} onLoaded={openSession} />}
        </main>
        {session && model && (
          <Sidebar
            tabs={[
              {
                id: 'informe',
                label: 'Informe',
                badge: session.report.score,
                badgeTone: session.report.score >= 70 ? undefined : session.report.score >= 45 ? 'warn' : 'danger',
                content: (
                  <ReportView
                    report={session.report}
                    onSelect={(o) => {
                      setSelected(o);
                      session.viewer.frame(o);
                    }}
                  />
                ),
              },
              {
                id: 'resumen',
                label: 'Resumen',
                content: <Summary stats={session.stats} animations={session.loaded.animations} fileSize={model.main.size} />,
              },
              {
                id: 'escena',
                label: 'Escena',
                badge: session.stats.nodes,
                content: <SceneTree root={session.loaded.scene} viewer={session.viewer} selected={selected} onSelect={setSelected} />,
              },
              {
                id: 'texturas',
                label: 'Texturas',
                badge: session.stats.textures.length || undefined,
                content: <Textures stats={session.stats} />,
              },
              {
                id: 'animaciones',
                label: 'Animaciones',
                badge: session.loaded.animations.length || undefined,
                content: <Animations player={session.player} />,
              },
              {
                id: 'exportar',
                label: 'Exportar',
                content: <ExportPanel session={session} fileName={model.main.name} fileSize={model.main.size} onOpen={(f) => void openFiles([f])} />,
              },
            ]}
          />
        )}
      </div>

      {dragging && <div className="drop-overlay">Suelta el modelo y sus texturas</div>}
      <Toaster />
    </div>
  );
}

function CubeArt() {
  return (
    <svg width="72" height="72" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke="var(--accent)" strokeWidth="1" strokeLinejoin="round" opacity=".6" />
      <circle cx="12" cy="3" r="0.9" fill="var(--accent)" />
      <circle cx="20" cy="7.5" r="0.9" fill="var(--accent)" />
      <circle cx="4" cy="7.5" r="0.9" fill="var(--accent)" />
      <circle cx="12" cy="12" r="0.9" fill="var(--accent)" />
      <circle cx="12" cy="21" r="0.9" fill="var(--accent)" />
      <circle cx="20" cy="16.5" r="0.9" fill="var(--accent)" />
      <circle cx="4" cy="16.5" r="0.9" fill="var(--accent)" />
    </svg>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" opacity=".35" />
    </svg>
  );
}

function ThemeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
    </svg>
  );
}
