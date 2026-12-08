import type * as THREE from 'three';
import { scoreLabel, type Report, type Severity } from '../lib/report';

const SEVERITY: Record<Severity, string> = { alta: 'Importante', media: 'Conviene revisar', baja: 'Detalle' };

interface Props {
  report: Report;
  onSelect: (o: THREE.Object3D) => void;
}

export function ReportView({ report, onSelect }: Props) {
  const { score, findings } = report;
  const tone = score >= 90 ? 'good' : score >= 70 ? 'ok' : score >= 45 ? 'warn' : 'bad';
  const r = 34;
  const c = 2 * Math.PI * r;

  return (
    <div className="report">
      <div className="score-card" data-tone={tone}>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden>
          <circle cx="42" cy="42" r={r} className="score-track" />
          <circle cx="42" cy="42" r={r} className="score-arc" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 42 42)" />
          <text x="42" y="47" textAnchor="middle" className="score-num">
            {score}
          </text>
        </svg>
        <div>
          <strong>{scoreLabel(score)}</strong>
          <p className="hint">
            {findings.length === 0
              ? 'No encontramos nada que mejorar.'
              : `${findings.length} ${findings.length === 1 ? 'sugerencia' : 'sugerencias'}, de la más a la menos importante.`}
          </p>
        </div>
      </div>

      <ul className="findings">
        {findings.map((f) => (
          <li key={f.id} className="finding" data-severity={f.severity}>
            <span className="finding-sev">{SEVERITY[f.severity]}</span>
            <strong className="finding-title">{f.title}</strong>
            <p>{f.detail}</p>
            <p className="finding-fix">{f.fix}</p>
            {f.objects && f.objects.length > 0 && (
              <button className="btn btn-sm" onClick={() => onSelect(f.objects![0])}>
                {f.objects.length === 1 ? 'Ver en el modelo' : `Ver la primera de ${f.objects.length}`}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
