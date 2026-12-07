'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, CalendarDays, Clock3, MapPinned, Plus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useSession } from '@/components/session-provider';
import { EmptyState, ErrorBanner, Metric, PageHeader, Panel } from '@/components/workspace-ui';
import { api, formatDate, formatTime } from '@/lib/api';
import type { AttendanceEvent, Employee, Shift, Site } from '@/lib/types';
import { can } from '@/lib/web-permissions';

export default function WorkspaceHome() {
  const { activeOrgId, session, activeOrg } = useSession();
  const roles = activeOrg?.roles ?? [];
  const canReadEmployees = can(roles, 'employees.read');
  const canReadShifts = can(roles, 'shifts.read');
  const canReadSites = can(roles, 'sites.read');
  const canReadAttendance = can(roles, 'attendance.read');
  const canReviewApplicants = can(roles, 'applicants.manage');
  const workerOnly = roles.includes('WORKER') && !canReadEmployees && !canReadShifts && !canReadSites;
  const management = canReadEmployees || canReadShifts || canReadSites;
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [pendingApplicants, setPendingApplicants] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const range = useMemo(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    return { from: from.toISOString(), to: to.toISOString() };
  }, []);

  useEffect(() => {
    if (!activeOrgId) return;
    let alive = true;
    const fetchData = async () => {
      await Promise.resolve();
      if (!alive) return;
      setLoading(true);
      setError('');
      if (management) {
        const [employeeResult, shiftResult, siteResult, eventResult] = await Promise.allSettled([
          canReadEmployees ? api<Employee[]>(`orgs/${activeOrgId}/employees`) : Promise.resolve(null),
          canReadShifts ? api<Shift[]>(`orgs/${activeOrgId}/shifts?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`) : Promise.resolve(null),
          canReadSites ? api<Site[]>(`orgs/${activeOrgId}/sites`) : Promise.resolve(null),
          canReadAttendance ? api<AttendanceEvent[]>(`orgs/${activeOrgId}/attendance?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(new Date().toISOString())}`) : Promise.resolve(null),
        ]);
        const applicantResult = canReviewApplicants
          ? await api<unknown[]>(`orgs/${activeOrgId}/memberships/pending`).then((value) => ({ status: 'fulfilled' as const, value }), (reason: unknown) => ({ status: 'rejected' as const, reason }))
          : null;
        if (!alive) return;
        if (employeeResult.status === 'fulfilled' && employeeResult.value) setEmployees(employeeResult.value);
        if (shiftResult.status === 'fulfilled' && shiftResult.value) setShifts(shiftResult.value);
        if (siteResult.status === 'fulfilled' && siteResult.value) setSites(siteResult.value);
        if (eventResult.status === 'fulfilled' && eventResult.value) setEvents(eventResult.value);
        if (applicantResult?.status === 'fulfilled') setPendingApplicants(applicantResult.value.length);
        if ([employeeResult, shiftResult, siteResult, eventResult].some((result) => result.status === 'rejected')) {
          setError('We could not load your organisation data. Please try again.');
        }
      } else if (workerOnly) {
        const result = await api<{ id: string; shift: Shift }[]>(`orgs/${activeOrgId}/me/shifts?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`).then(
          (assignments) => ({ status: 'fulfilled' as const, assignments }),
          (reason: unknown) => ({ status: 'rejected' as const, reason }),
        );
        if (!alive) return;
        if (result.status === 'fulfilled') setShifts(result.assignments.map((assignment) => assignment.shift));
        else setError(result.reason instanceof Error ? result.reason.message : 'Could not load your shifts.');
      } else {
        setError('No operational data is assigned to your organisation role yet.');
      }
      if (alive) setLoading(false);
    };
    void fetchData();
    return () => { alive = false; };
  }, [activeOrgId, management, workerOnly, canReadEmployees, canReadShifts, canReadSites, canReadAttendance, canReviewApplicants, range.from, range.to]);

  const activeEmployees = employees.filter((person) => person.status === 'ACTIVE').length;
  const upcoming = shifts;
  const openSlots = canReadShifts
    ? shifts.reduce((sum, shift) => sum + Math.max(0, shift.requiredHeadcount - shift.assignments.filter((a) => a.status !== 'CANCELLED').length), 0)
    : 0;
  const flagged = events.filter((event) => event.flags.length > 0).length;
  const displayName = session?.user.fullName.split(' ')[0] ?? 'there';
  const nextShift = upcoming[0];

  return (
    <>
      <PageHeader
        title={`Good ${greeting()}, ${displayName}`}
        description={`${activeOrg?.name ?? 'Your workspace'} · Here’s what’s moving this week.`}
        action={can(roles, 'shifts.write') ? <Link className="button button-primary button-small" href="/workspace/rota"><Plus size={14} /> Plan a shift</Link> : workerOnly ? <Link className="button button-primary button-small" href="/workspace/my-shifts">View my shifts <ArrowRight size={14} /></Link> : undefined}
      />
      {error && <ErrorBanner message={error} />}

      <div className="metric-grid">
        {management ? (
          <>
            <Metric label="Active people" value={loading || !canReadEmployees ? '—' : activeEmployees} note={!canReadEmployees ? 'Not in your role scope' : `${employees.length} employee records`} icon={UsersRound} />
            <Metric label="Shifts this week" value={loading || !canReadShifts ? '—' : shifts.length} note={canReadShifts ? 'Published and scheduled' : 'Not in your role scope'} icon={CalendarDays} />
            <Metric label={canReviewApplicants ? 'Applicants to review' : 'Open positions'} value={loading ? '—' : canReviewApplicants ? (pendingApplicants ?? '—') : canReadShifts ? openSlots : '—'} note={canReviewApplicants ? 'Awaiting a decision' : canReadShifts ? (openSlots ? 'Need someone assigned' : 'All listed shifts covered') : 'Not in your role scope'} icon={Clock3} tone={openSlots ? 'warn' : 'default'} />
            <Metric label="Sites" value={loading || !canReadSites ? '—' : sites.length} note="In this workspace" icon={MapPinned} />
          </>
        ) : (
          <>
            <Metric label="My shifts" value={loading ? '—' : upcoming.length} note="Scheduled over the next 7 days" icon={CalendarDays} />
            <Metric label="Next shift" value={nextShift ? formatTime(nextShift.startsAt) : '—'} note={nextShift ? formatDate(nextShift.startsAt, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No upcoming shift'} icon={Clock3} />
            <Metric label="Organisation" value={activeOrg?.status === 'TRIAL' ? 'Trial' : 'Active'} note={activeOrg?.name ?? 'Current workspace'} icon={MapPinned} />
            <Metric label="Updates" value="—" note="Announcements are not enabled yet" icon={Activity} />
          </>
        )}
      </div>

      <div className="dashboard-grid">
        <Panel
          title={management ? 'Coverage coming up' : 'Your upcoming shifts'}
          subtitle={management ? 'The next seven days across your sites' : 'Your confirmed shifts for the coming week'}
          action={<Link className="panel-link" href={canReadShifts ? '/workspace/rota' : '/workspace/my-shifts'}>Open rota <ArrowRight size={12} /></Link>}
        >
          {loading ? <div className="loading-rows"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div> : upcoming.length === 0 ? (
            <EmptyState
              title={management && !canReadShifts ? 'Shift view not available' : management ? 'No shifts scheduled yet' : 'You’re clear this week'}
              description={management && !canReadShifts ? 'Your role does not currently include shift visibility.' : management ? 'Create your first shift and start building coverage by site.' : 'New shifts assigned to you will appear here.'}
              action={can(roles, 'shifts.write') ? <Link className="button button-quiet button-small" href="/workspace/rota">Open the rota</Link> : undefined}
            />
          ) : canReadShifts ? (
            <div className="table-wrap">
              <table className="shift-table">
                <thead><tr><th>Shift</th><th>Site</th><th>Time</th><th>Coverage</th></tr></thead>
                <tbody>
                  {shifts.slice(0, 6).map((shift) => {
                    const assigned = shift.assignments.filter((assignment) => assignment.status !== 'CANCELLED').length;
                    const short = Math.max(0, shift.requiredHeadcount - assigned);
                    return (
                      <tr key={shift.id}>
                        <td><strong>{shift.title}</strong><br /><span style={{ color: '#89959a', fontSize: 8 }}>{formatDate(shift.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })}</span></td>
                        <td><span className="shift-site"><span className="site-glyph"><MapPinned size={12} /></span>{shift.site.name}</span></td>
                        <td>{formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}</td>
                        <td><span className={`cover-pill ${short ? 'warn' : ''}`}><i className="dot" />{short ? `${short} open` : `${assigned} covered`}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="my-shift-list">
              {upcoming.slice(0, 5).map((shift) => (
                <div className="my-shift-card compact" key={shift.id}>
                  <div className="my-shift-date"><strong>{new Date(shift.startsAt).getDate()}</strong><small>{new Date(shift.startsAt).toLocaleDateString('en-GB', { month: 'short' })}</small></div>
                  <div className="my-shift-copy"><strong>{shift.title}</strong><span>{shift.site.name} · {formatTime(shift.startsAt)}</span></div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title={management ? 'Needs attention' : 'Your next step'} subtitle={management ? 'Items from live records' : 'Helpful links for your day'}>
          {management ? (
            <div className="activity-list">
              <div className="activity-row"><div className="activity-mark"><Clock3 size={13} /></div><div className="activity-copy"><strong>{!canReadShifts ? 'Shift coverage is outside your role scope' : openSlots ? `${openSlots} shift position${openSlots === 1 ? '' : 's'} still open` : 'No open positions in the next 7 days'}</strong><small>{canReadShifts ? 'Based on published shifts' : 'Ask an organisation administrator for access'}</small></div></div>
              <div className="activity-row"><div className="activity-mark"><Activity size={13} /></div><div className="activity-copy"><strong>{!canReadAttendance ? 'Attendance detail is outside your role scope' : flagged ? `${flagged} attendance event${flagged === 1 ? '' : 's'} flagged for review` : 'No attendance flags in the current range'}</strong><small>{canReadAttendance ? 'Flags are prompts for human review' : 'Ask an organisation administrator for access'}</small></div></div>
              {rolesCanRecruit(activeOrg?.roles ?? []) && <div className="activity-row"><div className="activity-mark"><UsersRound size={13} /></div><div className="activity-copy"><strong>{pendingApplicants === null ? 'Review your applicant queue' : `${pendingApplicants} applicant${pendingApplicants === 1 ? '' : 's'} waiting for review`}</strong><small>Check new registrations and onboarding status</small><Link className="panel-link" href="/workspace/applicants" style={{ marginTop: 6 }}>Open applicants <ArrowRight size={11} /></Link></div></div>}
            </div>
          ) : (
            <div className="activity-list">
              <div className="activity-row"><div className="activity-mark"><MapPinned size={13} /></div><div className="activity-copy"><strong>Check your site instructions</strong><small>Open a shift for the site address and handover notes.</small></div></div>
              <div className="activity-row"><div className="activity-mark"><Clock3 size={13} /></div><div className="activity-copy"><strong>Clock in only when you arrive</strong><small>Location is requested at clock-in, not tracked continuously.</small></div></div>
              <Link className="button button-quiet button-small" href="/workspace/my-shifts" style={{ marginTop: 12 }}>View my shifts <ArrowRight size={12} /></Link>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

function rolesCanRecruit(roles: string[]) {
  return roles.some((role) => ['OWNER', 'ADMIN', 'HR', 'RECRUITER'].includes(role));
}
