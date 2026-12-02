import { useState, type ReactNode } from 'react';

export interface Tab {
  id: string;
  label: string;
  badge?: string | number;
  badgeTone?: 'warn' | 'danger';
  content: ReactNode;
}

/** Panel lateral con pestañas. En pantallas estrechas pasa a ocupar la parte de abajo. */
export function Sidebar({ tabs }: { tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  return (
    <aside className="sidebar" aria-label="Inspector">
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === current.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
          >
            {t.label}
            {t.badge !== undefined && <span className={`tab-badge ${t.badgeTone ? `tab-badge-${t.badgeTone}` : ''}`}>{t.badge}</span>}
          </button>
        ))}
      </div>
      <div className="panel" role="tabpanel" id={`panel-${current.id}`} aria-labelledby={`tab-${current.id}`}>
        {current.content}
      </div>
    </aside>
  );
}
