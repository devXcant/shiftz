import { ArrowRight, CircleAlert, Inbox } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
      {action && <div className="heading-actions">{action}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
      {children}
    </section>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon"><Inbox size={18} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return <div className="error-banner"><CircleAlert size={15} /><span>{message}</span></div>;
}

export function LoadingRows({ count = 4 }: { count?: number }) {
  return <div className="loading-rows" aria-label="Loading">{Array.from({ length: count }, (_, i) => <div key={i} className="skeleton-row" />)}</div>;
}

export function Metric({ label, value, note, icon: Icon, tone = 'default' }: { label: string; value: string | number; note: string; icon: ComponentType<{ size?: number }>; tone?: 'default' | 'warn' }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{label}<span className={`metric-icon ${tone === 'warn' ? 'warn' : ''}`}><Icon size={14} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{note}</div>
    </div>
  );
}

export function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return <a className="panel-link" href={href}>{children} <ArrowRight size={12} /></a>;
}

export function StatusChip({ value }: { value: string }) {
  const clean = value.replaceAll('_', ' ').toLowerCase();
  const kind = /pending|applicant|onboarding/.test(clean) ? 'pending' : /suspend|reject|terminat|cancel/.test(clean) ? 'inactive' : '';
  return <span className={`status-chip ${kind}`}>{clean}</span>;
}
