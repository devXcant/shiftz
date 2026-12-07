'use client';

import { AlertTriangle, Building2, CircleDollarSign, MailCheck, RefreshCw, Shield, UsersRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Brand } from '@/components/brand';
import { useSession } from '@/components/session-provider';
import { api, formatDate, initials, jsonBody } from '@/lib/api';
type PlatformOrg = {
  id: string;
  name: string;
  slug: string;
  status: string;
  plan: 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';
  trialEndsAt: string;
  createdAt: string;
  _count: { memberships: number; employees: number };
};
type EmailRow = { id: string; toAddress: string; template: string; subject: string; status: string; attempts: number; lastError?: string | null; createdAt: string };

const PLAN_MONTHLY: Record<string, number> = { STARTER: 49, PROFESSIONAL: 149, BUSINESS: 299 };

export default function PlatformPage() {
  const router = useRouter();
  const { session, loading, signOut } = useSession();
  const [organisations, setOrganisations] = useState<PlatformOrg[]>([]);
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [error, setError] = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const [filter, setFilter] = useState('');
  const [dispatching, setDispatching] = useState(false);

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
    else if (!loading && session && !session.user.platformAdmin) router.replace('/workspace');
  }, [loading, session, router]);

  const load = useCallback(async () => {
    if (!session?.user.platformAdmin) return;
    setLoadingData(true);
    setError('');
    const [orgResult, emailResult] = await Promise.allSettled([
      api<PlatformOrg[]>('platform/organisations'),
      api<EmailRow[]>('platform/email'),
    ]);
    if (orgResult.status === 'fulfilled') setOrganisations(orgResult.value);
    else setError(orgResult.reason instanceof Error ? orgResult.reason.message : 'Could not load organisations.');
    if (emailResult.status === 'fulfilled') setEmails(emailResult.value);
    setLoadingData(false);
  }, [session?.user.platformAdmin]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function updateOrg(id: string, field: 'status' | 'plan', value: string) {
    try {
      await api(`platform/organisations/${id}`, { method: 'PATCH', body: jsonBody({ [field]: value }) });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update organisation.'); }
  }

  async function dispatch() {
    setDispatching(true);
    setError('');
    try {
      await api('platform/email/dispatch', { method: 'POST' });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Email dispatch failed.'); }
    finally { setDispatching(false); }
  }

  if (loading || !session?.user.platformAdmin) {
    return <div className="loading-screen"><div className="loading-card"><span className="spinner" /> Opening platform controls…</div></div>;
  }

  const matched = organisations.filter((org) => `${org.name} ${org.slug}`.toLowerCase().includes(filter.toLowerCase()));
  const paying = organisations.filter((org) => ['ACTIVE', 'PAST_DUE'].includes(org.status));
  const mrr = paying.reduce((sum, org) => sum + (PLAN_MONTHLY[org.plan] ?? 0), 0);

  return (
    <main className="platform-shell">
      <aside className="platform-sidebar">
        <Brand />
        <div className="platform-side-label">PLATFORM</div>
        <div className="platform-nav-item active"><Building2 size={15} /> Organisations</div>
        <div className="platform-nav-item"><MailCheck size={15} /> Email delivery</div>
        <div className="platform-side-spacer" />
        <div className="platform-admin"><span className="user-avatar">{initials(session.user.fullName)}</span><div><strong>{session.user.fullName}</strong><small>Platform administrator</small></div><button className="logout-button" onClick={async () => { await signOut(); router.replace('/login'); }} aria-label="Sign out">↗</button></div>
      </aside>
      <section className="platform-main">
        <header className="platform-topbar"><div><span className="platform-breadcrumb">AYORSHIFTZ / PLATFORM</span><h1>Platform overview</h1></div><button className="button button-quiet button-small" onClick={() => void load()}><RefreshCw size={13} /> Refresh</button></header>
        <div className="platform-content">
          {error && <div className="platform-error"><AlertTriangle size={15} />{error}</div>}
          <div className="metric-grid platform-metrics">
            <div className="metric-card"><div className="metric-label">Organisations <span className="metric-icon"><Building2 size={14} /></span></div><div className="metric-value">{loadingData ? '—' : organisations.length}</div><div className="metric-foot">Registered workspaces</div></div>
            <div className="metric-card"><div className="metric-label">Active customers <span className="metric-icon"><UsersRound size={14} /></span></div><div className="metric-value">{loadingData ? '—' : paying.length}</div><div className="metric-foot">Active or payment grace</div></div>
            <div className="metric-card"><div className="metric-label">Trial workspaces <span className="metric-icon"><Shield size={14} /></span></div><div className="metric-value">{loadingData ? '—' : organisations.filter((org) => org.status === 'TRIAL').length}</div><div className="metric-foot">Data stays preserved</div></div>
            <div className="metric-card"><div className="metric-label">Plan value estimate <span className="metric-icon"><CircleDollarSign size={14} /></span></div><div className="metric-value">£{loadingData ? '—' : mrr}</div><div className="metric-foot">Based on assigned plan, not Stripe invoices</div></div>
          </div>
          <section className="panel platform-panel">
            <div className="panel-head"><div><h2>Customer organisations</h2><p>Platform actions are audited. Employee records and private documents are not exposed here.</p></div><div className="search-field"><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search organisation" aria-label="Search organisations" /></div></div>
            {loadingData ? <div className="loading-rows"><div className="skeleton-row" /><div className="skeleton-row" /></div> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Organisation</th><th>Status</th><th>Plan</th><th>Members</th><th>Employees</th><th>Trial ends</th><th>Created</th></tr></thead>
                  <tbody>{matched.map((org) => (
                    <tr key={org.id}>
                      <td><span className="employee-cell"><span className="employee-bubble">{initials(org.name)}</span><span><strong>{org.name}</strong><br /><span style={{ color: '#89959a', fontSize: 8 }}>{org.slug}</span></span></span></td>
                      <td><select className="select-small" value={org.status} aria-label={`Set status for ${org.name}`} onChange={(event) => void updateOrg(org.id, 'status', event.target.value)}>{['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ').toLowerCase()}</option>)}</select></td>
                      <td><select className="select-small" value={org.plan} aria-label={`Set plan for ${org.name}`} onChange={(event) => void updateOrg(org.id, 'plan', event.target.value)}>{['STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE'].map((plan) => <option key={plan} value={plan}>{plan.toLowerCase()}</option>)}</select></td>
                      <td>{org._count.memberships}</td><td>{org._count.employees}</td>
                      <td>{formatDate(org.trialEndsAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      <td>{formatDate(org.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
          <section className="panel platform-panel platform-email">
            <div className="panel-head"><div><h2>Email delivery</h2><p>Provider result, retry count and failure state—never just an “email sent” claim.</p></div><button className="button button-quiet button-small" onClick={() => void dispatch()} disabled={dispatching}>{dispatching ? 'Dispatching…' : 'Dispatch queued email'}</button></div>
            <div className="table-wrap"><table className="data-table"><thead><tr><th>To</th><th>Template</th><th>Subject</th><th>Status</th><th>Attempts</th></tr></thead><tbody>
              {emails.slice(0, 10).map((email) => <tr key={email.id}><td>{email.toAddress}</td><td>{email.template}</td><td>{email.subject}</td><td><span className={`status-chip ${email.status === 'FAILED' ? 'inactive' : email.status === 'QUEUED' ? 'pending' : ''}`}>{email.status.toLowerCase()}</span></td><td>{email.attempts}</td></tr>)}
              {!emails.length && <tr><td colSpan={5}>No email records yet.</td></tr>}
            </tbody></table></div>
          </section>
        </div>
      </section>
    </main>
  );
}
