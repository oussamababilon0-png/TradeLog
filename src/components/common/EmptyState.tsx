import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.96rem' }}>
        {title}
      </div>
      <div style={{ maxWidth: 380, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        {description}
      </div>
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  );
}
