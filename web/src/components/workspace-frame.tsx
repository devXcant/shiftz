'use client';

import {
  Activity, Bot, Building2, CalendarDays, ClipboardCheck, FileClock, LayoutDashboard, LogOut,
  Menu, MapPinned, UsersRound, Link2, Shield,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { useSession } from '@/components/session-provider';
import { initials } from '@/lib/api';
import type { OrgMembership, Role } from '@/lib/types';

type NavItem = { label: string; href: string; icon: typeof LayoutDashboard; roles?: Role[] };

const NAV: NavItem[] = [
  { label: 'Overview', href: '/workspace', icon: LayoutDashboard },
  { label: 'My shifts', href: '/workspace/my-shifts', icon: CalendarDays, roles: ['WORKER', 'SUPERVISOR'] },
  { label: 'Rota', href: '/workspace/rota', icon: CalendarDays, roles: ['OWNER', 'ADMIN', 'HR', 'AREA_MANAGER', 'SUPERVISOR'] },
  { label: 'People', href: '/workspace/people', icon: UsersRound, roles: ['OWNER', 'ADMIN', 'HR', 'AREA_MANAGER', 'SUPERVISOR'] },
  { label: 'Sites', href: '/workspace/sites', icon: MapPinned, roles: ['OWNER', 'ADMIN', 'HR', 'RECRUITER', 'AREA_MANAGER', 'SUPERVISOR'] },
  { label: 'Applicants', href: '/workspace/applicants', icon: ClipboardCheck, roles: ['OWNER', 'ADMIN', 'HR', 'RECRUITER'] },
  { label: 'Join links', href: '/workspace/invitations', icon: Link2, roles: ['OWNER', 'ADMIN', 'HR', 'RECRUITER'] },
  { label: 'Attendance', href: '/workspace/attendance', icon: Activity, roles: ['OWNER', 'ADMIN', 'HR', 'AREA_MANAGER', 'SUPERVISOR'] },
  { label: 'Timesheets', href: '/workspace/timesheets', icon: FileClock, roles: ['OWNER', 'ADMIN', 'HR', 'AREA_MANAGER'] },
  { label: 'Ayorshiftz AI', href: '/workspace/assistant', icon: Bot },
];

const TITLES: Record<string, string> = {
  '/workspace': 'Overview',
  '/workspace/my-shifts': 'My shifts',
  '/workspace/rota': 'Rota',
  '/workspace/people': 'People',
  '/workspace/sites': 'Sites',
  '/workspace/applicants': 'Applicants',
  '/workspace/invitations': 'Join links',
  '/workspace/attendance': 'Attendance',
  '/workspace/timesheets': 'Timesheets',
  '/workspace/assistant': 'Ayorshiftz AI',
  '/workspace/settings': 'Organisation settings',
};

function isAllowed(item: NavItem, roles: Role[]) {
  if (!item.roles) return true;
  return item.roles.some((role) => roles.includes(role));
}

function PendingMembership({ org, signOut }: { org: OrgMembership; signOut: () => void }) {
  return (
    <div className="loading-screen">
      <div className="pending-card">
        <div className="empty-state-icon"><ClipboardCheck size={19} /></div>
        <span className="section-kicker">Application received</span>
        <h1>Waiting for {org.name}</h1>
        <p>Your organisation needs to approve your membership before you can access its workforce workspace. We’ll show your shifts here once you’re approved.</p>
        <button className="button button-quiet" onClick={signOut}>Sign out</button>
      </div>
    </div>
  );
}

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  const { session, activeOrgId, loading, setActiveOrgId, signOut } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeOrg = session?.organisations.find((org) => org.organisationId === activeOrgId);

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
    else if (!loading && session && session.organisations.length === 0) router.replace(session.user.platformAdmin ? '/platform' : '/onboarding');
  }, [loading, session, router]);

  const items = useMemo(
    () => NAV.filter((item) => isAllowed(item, activeOrg?.roles ?? [])),
    [activeOrg?.roles],
  );

  if (loading || !session || !activeOrg) {
    return <div className="loading-screen"><div className="loading-card"><span className="spinner" /> Opening your workspace…</div></div>;
  }
  if (activeOrg.membershipStatus === 'PENDING_APPROVAL') return <PendingMembership org={activeOrg} signOut={signOut} />;
  if (activeOrg.membershipStatus !== 'ACTIVE') {
    return <div className="loading-screen"><div className="pending-card"><h1>Workspace access paused</h1><p>Contact an organisation administrator for help.</p><button className="button button-quiet" onClick={signOut}>Sign out</button></div></div>;
  }

  const currentTitle = TITLES[pathname] ?? 'Workspace';
  const today = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());

  return (
    <div className="workspace">
      <button className={`mobile-overlay ${drawerOpen ? 'show' : ''}`} aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="sidebar-brand"><Brand href="/workspace" /></div>
        <div className="workspace-label">Your workspace</div>
        <div className="side-org">
          <div className="org-avatar">{initials(activeOrg.name)}</div>
          <select aria-label="Switch organisation" value={activeOrg.organisationId} onChange={(event) => { setActiveOrgId(event.target.value); setDrawerOpen(false); }}>
            {session.organisations.filter((org) => org.membershipStatus === 'ACTIVE').map((org) => (
              <option value={org.organisationId} key={org.organisationId}>{org.name}</option>
            ))}
          </select>
        </div>
        <div className="workspace-label">Operations</div>
        <nav className="side-nav" aria-label="Workspace navigation">
          {items.map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href} className={pathname === href ? 'active' : ''} onClick={() => setDrawerOpen(false)}>
              <Icon strokeWidth={1.8} /><span>{label}</span>
            </Link>
          ))}
          {activeOrg.roles.some((role) => role === 'OWNER' || role === 'ADMIN') && (
            <Link href="/workspace/settings" className={pathname === '/workspace/settings' ? 'active' : ''} onClick={() => setDrawerOpen(false)}>
              <Building2 strokeWidth={1.8} /><span>Organisation</span>
            </Link>
          )}
          {session.user.platformAdmin && <Link href="/platform" className={pathname === '/platform' ? 'active' : ''} onClick={() => setDrawerOpen(false)}><Shield strokeWidth={1.8} /><span>Platform admin</span></Link>}
        </nav>
        <div className="sidebar-spacer" />
        <Link className="sidebar-help" href="/workspace/assistant">
          <Bot size={16} /><span>Need a hand?<small>Ask the Ayorshiftz assistant</small></span>
        </Link>
        <div className="sidebar-user">
          <div className="user-avatar">{initials(session.user.fullName)}</div>
          <div className="sidebar-user-info"><strong>{session.user.fullName}</strong><small>{activeOrg.roles.join(' · ').toLowerCase().replaceAll('_', ' ')}</small></div>
          <button className="logout-button" aria-label="Sign out" title="Sign out" onClick={async () => { await signOut(); router.replace('/login'); }}><LogOut size={15} /></button>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}><Menu size={17} /></button>
            <div className="breadcrumb">{activeOrg.name}<strong>/ {currentTitle}</strong></div>
          </div>
          <div className="topbar-actions"><span className="topbar-date">{today}</span><div className="user-avatar" title={session.user.email}>{initials(session.user.fullName)}</div></div>
        </header>
        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}
