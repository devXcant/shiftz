'use client';

import {
  ArrowRight, ArrowUpRight, Bot, CheckCircle2, Copy, FileClock, Filter, MapPin, Plus, Search,
  ShieldCheck, UserPlus, X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '@/components/session-provider';
import { EmptyState, ErrorBanner, LoadingRows, PageHeader, Panel, StatusChip } from '@/components/workspace-ui';
import { api, formatDate, formatTime, initials, jsonBody } from '@/lib/api';
import { can } from '@/lib/web-permissions';
import type { Applicant, AttendanceEvent, Employee, Invitation, Organisation, Shift, Site, Timesheet } from '@/lib/types';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={16} /></button></div>
        {children}
      </section>
    </div>
  );
}

function useOrgId() {
  const { activeOrgId } = useSession();
  return activeOrgId;
}

export function PeopleSection() {
  const orgId = useOrgId();
  const { activeOrg } = useSession();
  const roles = activeOrg?.roles ?? [];
  const canWrite = can(roles, 'employees.write');
  const [rows, setRows] = useState<Employee[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (status) params.set('status', status);
      setRows(await api<Employee[]>(`orgs/${orgId}/employees?${params}`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load employees.');
    } finally { setLoading(false); }
  }, [orgId, query, status]);

  useEffect(() => { const timer = setTimeout(load, 180); return () => clearTimeout(timer); }, [load]);

  async function createEmployee(formData: FormData) {
    try {
      const rate = String(formData.get('hourlyRate') ?? '').trim();
      await api(`orgs/${orgId}/employees`, {
        method: 'POST',
        body: jsonBody({
          firstName: formData.get('firstName'),
          lastName: formData.get('lastName'),
          email: formData.get('email'),
          phone: formData.get('phone') || undefined,
          jobTitle: formData.get('jobTitle') || undefined,
          ...(rate ? { hourlyRatePence: Math.round(Number(rate) * 100) } : {}),
          ...(formData.get('siaLicenceNo') ? { siaLicenceNo: formData.get('siaLicenceNo') } : {}),
          ...(formData.get('siaExpiresOn') ? { siaExpiresOn: formData.get('siaExpiresOn') } : {}),
        }),
      });
      setCreateOpen(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not add employee.'); }
  }

  async function changeStatus(employeeId: string, nextStatus: string) {
    try {
      await api(`orgs/${orgId}/employees/${employeeId}`, { method: 'PATCH', body: jsonBody({ status: nextStatus }) });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update employee status.'); }
  }

  return (
    <>
      <PageHeader title="People" description="Employee records, roles and onboarding status." action={canWrite ? <button className="button button-primary button-small" onClick={() => setCreateOpen(true)}><UserPlus size={14} /> Add employee</button> : undefined} />
      {error && <ErrorBanner message={error} />}
      <Panel title={`${rows.length} ${rows.length === 1 ? 'person' : 'people'}`} subtitle="Visible within this organisation">
        <div className="toolbar">
          <div className="toolbar-left">
            <div className="search-field"><Search size={13} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or employee no." aria-label="Search people" /></div>
          </div>
          <div className="toolbar-right">
            <Filter size={13} color="#849197" />
            <select className="select-small" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {['ACTIVE', 'APPLICANT', 'PENDING_ONBOARDING', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED', 'TERMINATED', 'ARCHIVED'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
        </div>
        {loading ? <LoadingRows /> : rows.length === 0 ? <EmptyState title="No people match this view" description={query || status ? 'Try another search or clear the status filter.' : 'Add an employee record or share a join link with prospective team members.'} action={canWrite ? <button className="button button-quiet button-small" onClick={() => setCreateOpen(true)}>Add employee</button> : undefined} /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Role</th><th>Status</th><th>SIA expiry</th><th>Employee no.</th>{canWrite && <th>Update status</th>}</tr></thead>
              <tbody>{rows.map((employee) => (
                <tr key={employee.id}>
                  <td><span className="employee-cell"><span className="employee-bubble">{initials(`${employee.firstName} ${employee.lastName}`)}</span><span><strong>{employee.firstName} {employee.lastName}</strong><br /><span style={{ color: '#8a969b', fontSize: 8 }}>{employee.email}</span></span></span></td>
                  <td>{employee.jobTitle || '—'}</td>
                  <td><StatusChip value={employee.status} /></td>
                  <td>{employee.siaExpiresOn ? formatDate(employee.siaExpiresOn, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                  <td>{employee.employeeNumber}</td>
                  {canWrite && <td><select className="select-small" value={employee.status} aria-label={`Set status for ${employee.firstName} ${employee.lastName}`} onChange={(event) => void changeStatus(employee.id, event.target.value)}>{['APPLICANT', 'PENDING_ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED', 'TERMINATED', 'ARCHIVED'].map((value) => <option value={value} key={value}>{value.replaceAll('_', ' ').toLowerCase()}</option>)}</select></td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
      {createOpen && <Modal title="Add an employee record" onClose={() => setCreateOpen(false)}>
        <p className="field-help" style={{ marginBottom: 17 }}>This creates an organisation record. To let the employee sign in, invite them with a join link after saving.</p>
        <form action={createEmployee}>
          <div className="form-grid">
            <div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" className="input" required /></div>
            <div className="field"><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" className="input" required /></div>
            <div className="field form-span"><label htmlFor="employeeEmail">Email</label><input id="employeeEmail" name="email" type="email" className="input" required /></div>
            <div className="field"><label htmlFor="jobTitle">Job title</label><input id="jobTitle" name="jobTitle" className="input" placeholder="e.g. Security officer" /></div>
            <div className="field"><label htmlFor="phone">Telephone</label><input id="phone" name="phone" className="input" type="tel" /></div>
            <div className="field"><label htmlFor="hourlyRate">Hourly rate (£) <span className="optional-label">Optional</span></label><input id="hourlyRate" name="hourlyRate" className="input" type="number" step="0.01" min="0" max="1000" /></div>
            <div className="field"><label htmlFor="siaLicenceNo">SIA licence number <span className="optional-label">Optional</span></label><input id="siaLicenceNo" name="siaLicenceNo" className="input" /></div>
            <div className="field"><label htmlFor="siaExpiresOn">SIA expiry <span className="optional-label">Optional</span></label><input id="siaExpiresOn" name="siaExpiresOn" className="input" type="date" /></div>
          </div>
          <button className="button button-primary" type="submit">Save employee <ArrowRight size={13} /></button>
        </form>
      </Modal>}
    </>
  );
}

export function SitesSection() {
  const orgId = useOrgId();
  const { activeOrg } = useSession();
  const canWrite = can(activeOrg?.roles ?? [], 'sites.write');
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try { setSites(await api<Site[]>(`orgs/${orgId}/sites`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load sites.'); }
    finally { setLoading(false); }
  }, [orgId]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function createSite(formData: FormData) {
    setError('');
    try {
      const latitude = String(formData.get('latitude') ?? '').trim();
      const longitude = String(formData.get('longitude') ?? '').trim();
      await api(`orgs/${orgId}/sites`, {
        method: 'POST',
        body: jsonBody({
          name: formData.get('name'),
          address: formData.get('address') || undefined,
          instructions: formData.get('instructions') || undefined,
          geofenceMetres: Number(formData.get('geofenceMetres') || 150),
          ...(latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : {}),
        }),
      });
      setCreateOpen(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create site.'); }
  }

  return (
    <>
      <PageHeader title="Sites" description="Locations, client associations and on-site instructions." action={canWrite ? <button className="button button-primary button-small" onClick={() => setCreateOpen(true)}><Plus size={14} /> Add site</button> : undefined} />
      {error && <ErrorBanner message={error} />}
      {loading ? <Panel title="Sites"><LoadingRows /></Panel> : sites.length === 0 ? <Panel title="Sites"><EmptyState title="No sites yet" description="Create a site to connect client details, shift coverage and practical instructions in one place." action={canWrite ? <button className="button button-primary button-small" onClick={() => setCreateOpen(true)}>Create a site</button> : undefined} /></Panel> : (
        <div className="site-grid">
          {sites.map((site) => (
            <article className="site-card" key={site.id}>
              <div className="site-card-top"><span className="site-card-icon"><MapPin size={16} /></span><span className="status-chip">Active</span></div>
              <h2>{site.name}</h2>
              <p>{site.address || 'Address not added'}</p>
              <div className="site-card-meta"><span>{site.client?.name ?? 'No client linked'}</span><span>{site.geofenceMetres ?? 150}m check-in radius</span></div>
              {site.instructions && <div className="site-instructions"><ShieldCheck size={12} /> {site.instructions}</div>}
            </article>
          ))}
        </div>
      )}
      {createOpen && <Modal title="Create a site" onClose={() => setCreateOpen(false)}>
        <p className="field-help" style={{ marginBottom: 17 }}>Add location details and instructions your team needs when they arrive.</p>
        <form action={createSite}>
          <div className="field"><label htmlFor="siteName">Site name</label><input className="input" id="siteName" name="name" required placeholder="e.g. Westgate Centre" /></div>
          <div className="field"><label htmlFor="siteAddress">Address</label><input className="input" id="siteAddress" name="address" placeholder="Street, town, postcode" /></div>
          <div className="field"><label htmlFor="instructions">Site instructions</label><textarea className="textarea" id="instructions" name="instructions" placeholder="Arrival point, access notes, handover details…" /></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="latitude">Latitude <span className="optional-label">Optional</span></label><input className="input" id="latitude" name="latitude" inputMode="decimal" placeholder="51.5074" /></div>
            <div className="field"><label htmlFor="longitude">Longitude <span className="optional-label">Optional</span></label><input className="input" id="longitude" name="longitude" inputMode="decimal" placeholder="-0.1278" /></div>
          </div>
          <button className="button button-primary" type="submit">Save site <ArrowRight size={13} /></button>
        </form>
      </Modal>}
    </>
  );
}

export function RotaSection() {
  const orgId = useOrgId();
  const { activeOrg } = useSession();
  const roles = activeOrg?.roles ?? [];
  const canWrite = can(roles, 'shifts.write');
  const canSeeTeam = can(roles, 'employees.read');
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [assignTo, setAssignTo] = useState<Shift | null>(null);

  const range = useMemo(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 14);
    return { from: from.toISOString(), to: to.toISOString() };
  }, []);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      api<Shift[]>(`orgs/${orgId}/shifts?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`),
      canWrite ? api<Site[]>(`orgs/${orgId}/sites`) : Promise.resolve([] as Site[]),
      canSeeTeam ? api<Employee[]>(`orgs/${orgId}/employees?status=ACTIVE`) : Promise.resolve([] as Employee[]),
    ]);
    if (results[0].status === 'fulfilled') setShifts(results[0].value);
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Could not load the rota.');
    if (results[1].status === 'fulfilled') setSites(results[1].value);
    if (results[2].status === 'fulfilled') setEmployees(results[2].value);
    setLoading(false);
  }, [orgId, canWrite, canSeeTeam, range.from, range.to]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function createShift(formData: FormData) {
    try {
      await api(`orgs/${orgId}/shifts`, {
        method: 'POST',
        body: jsonBody({
          siteId: formData.get('siteId'),
          title: formData.get('title'),
          startsAt: new Date(String(formData.get('startsAt'))).toISOString(),
          endsAt: new Date(String(formData.get('endsAt'))).toISOString(),
          breakMinutes: Number(formData.get('breakMinutes') || 0),
          requiredHeadcount: Number(formData.get('requiredHeadcount') || 1),
        }),
      });
      setCreateOpen(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create the shift.'); }
  }

  async function assignEmployee(formData: FormData) {
    if (!assignTo) return;
    try {
      await api(`orgs/${orgId}/shifts/${assignTo.id}/assign`, {
        method: 'POST',
        body: jsonBody({ employeeId: formData.get('employeeId') }),
      });
      setAssignTo(null);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Assignment was not saved.'); }
  }

  async function cancelAssignment(shift: Shift, employeeId: string) {
    if (!window.confirm('Remove this person from the shift?')) return;
    try {
      await api(`orgs/${orgId}/shifts/${shift.id}/assignments/${employeeId}`, { method: 'DELETE' });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not remove assignment.'); }
  }

  return (
    <>
      <PageHeader title="Rota" description="Plan coverage across your sites. Scheduling conflicts are checked before an assignment is saved." action={canWrite ? <button className="button button-primary button-small" onClick={() => setCreateOpen(true)}><Plus size={14} /> Create shift</button> : undefined} />
      {error && <ErrorBanner message={error} />}
      <Panel title="Next 14 days" subtitle="Times shown in your device’s local timezone">
        {loading ? <LoadingRows count={5} /> : shifts.length === 0 ? <EmptyState title="No shifts in this period" description={canWrite ? 'Create a shift, select a site and decide how many people are needed.' : 'Shifts assigned to you will appear here.'} action={canWrite ? <button className="button button-primary button-small" onClick={() => setCreateOpen(true)}>Create a shift</button> : undefined} /> : (
          <div className="shift-list">
            {shifts.map((shift) => {
              const assigned = shift.assignments.filter((a) => a.status !== 'CANCELLED');
              const open = Math.max(0, shift.requiredHeadcount - assigned.length);
              return (
                <div className="shift-list-row" key={shift.id}>
                  <div><div className="shift-day">{formatDate(shift.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })}</div><div className="shift-time">{formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}</div></div>
                  <div className="shift-detail"><strong>{shift.title}</strong><small>{shift.site.name} · {shift.breakMinutes} min break</small></div>
                  <div className="shift-meta"><div className={`cover-pill ${open ? 'warn' : ''}`}><i className="dot" />{open ? `${open} position${open === 1 ? '' : 's'} open` : `${assigned.length} assigned`}</div></div>
                  <div className="person-stack" aria-label={`${assigned.length} assigned`}>
                    {assigned.slice(0, 3).map((assignment) => <span className="employee-bubble" title={`${assignment.employee.firstName} ${assignment.employee.lastName}`} key={assignment.id}>{initials(`${assignment.employee.firstName} ${assignment.employee.lastName}`)}</span>)}
                    {assigned.length > 3 && <span className="employee-bubble">+{assigned.length - 3}</span>}
                  </div>
                  {canWrite && <button className="button button-quiet button-small" onClick={() => setAssignTo(shift)}>{open ? 'Assign' : 'Manage'}</button>}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
      {createOpen && <Modal title="Create a shift" onClose={() => setCreateOpen(false)}>
        {sites.length === 0 ? <EmptyState title="Add a site first" description="Every shift needs a site. Create the location before scheduling its coverage." action={<Link className="button button-primary button-small" href="/workspace/sites">Open sites</Link>} /> : (
          <form action={createShift}>
            <div className="field"><label htmlFor="shiftTitle">Shift title</label><input id="shiftTitle" name="title" className="input" placeholder="e.g. Front desk cover" required /></div>
            <div className="field"><label htmlFor="siteId">Site</label><select className="select" name="siteId" id="siteId" required defaultValue=""><option value="" disabled>Select a site</option>{sites.map((site) => <option value={site.id} key={site.id}>{site.name}</option>)}</select></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="startsAt">Starts</label><input className="input" id="startsAt" name="startsAt" type="datetime-local" required /></div>
              <div className="field"><label htmlFor="endsAt">Ends</label><input className="input" id="endsAt" name="endsAt" type="datetime-local" required /></div>
              <div className="field"><label htmlFor="breakMinutes">Break (minutes)</label><input className="input" id="breakMinutes" name="breakMinutes" type="number" min="0" max="240" defaultValue="0" /></div>
              <div className="field"><label htmlFor="headcount">People needed</label><input className="input" id="headcount" name="requiredHeadcount" type="number" min="1" max="500" defaultValue="1" /></div>
            </div>
            <button type="submit" className="button button-primary">Create shift <ArrowRight size={13} /></button>
          </form>
        )}
      </Modal>}
      {assignTo && <Modal title={`Cover · ${assignTo.title}`} onClose={() => setAssignTo(null)}>
        <p className="field-help" style={{ marginBottom: 15 }}>{assignTo.site.name} · {formatDate(assignTo.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatTime(assignTo.startsAt)}–{formatTime(assignTo.endsAt)}. Conflicts block an assignment and explain why.</p>
        {assignTo.assignments.filter((assignment) => assignment.status !== 'CANCELLED').length > 0 && (
          <div className="assigned-list">{assignTo.assignments.filter((assignment) => assignment.status !== 'CANCELLED').map((assignment) => <div className="assigned-person" key={assignment.id}><span>{assignment.employee.firstName} {assignment.employee.lastName}</span><button className="table-action" title="Remove from shift" onClick={() => cancelAssignment(assignTo, assignment.employeeId)}><X size={13} /></button></div>)}</div>
        )}
        {employees.length === 0 ? <EmptyState title="No active people" description="Only active employees can be assigned. Add or activate an employee first." /> : (
          <form action={assignEmployee}>
            <div className="field"><label htmlFor="employeeId">Assign an active employee</label><select className="select" name="employeeId" id="employeeId" required defaultValue=""><option value="" disabled>Choose an employee</option>{employees.filter((employee) => !assignTo.assignments.some((a) => a.employeeId === employee.id && a.status !== 'CANCELLED')).map((employee) => <option key={employee.id} value={employee.id}>{employee.firstName} {employee.lastName} · {employee.employeeNumber}</option>)}</select></div>
            <button className="button button-primary" type="submit">Check and assign <ArrowRight size={13} /></button>
          </form>
        )}
      </Modal>}
    </>
  );
}

export function ApplicantsSection() {
  const orgId = useOrgId();
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    try { setApplicants(await api<Applicant[]>(`orgs/${orgId}/memberships/pending`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load applicants.'); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function decide(id: string, decision: 'approve' | 'reject') {
    setBusyId(id);
    setError('');
    try {
      await api(`orgs/${orgId}/memberships/${id}/${decision}`, { method: 'POST' });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update applicant.'); }
    finally { setBusyId(''); }
  }

  return (
    <>
      <PageHeader title="Applicants" description="Review people waiting for approval before they join your workforce." />
      {error && <ErrorBanner message={error} />}
      <Panel title="Waiting for review" subtitle={`${applicants.length} pending application${applicants.length === 1 ? '' : 's'}`}>
        {loading ? <LoadingRows /> : applicants.length === 0 ? <EmptyState title="Your review queue is clear" description="New applications from your organisation’s join links will appear here." /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Applicant</th><th>Interested as</th><th>Received</th><th>Employee record</th><th>Decision</th></tr></thead>
              <tbody>{applicants.map((applicant) => (
                <tr key={applicant.id}>
                  <td><span className="employee-cell"><span className="employee-bubble">{initials(applicant.user.fullName)}</span><span><strong>{applicant.user.fullName}</strong><br /><span style={{ color: '#89959a', fontSize: 8 }}>{applicant.user.email}</span></span></span></td>
                  <td>{applicant.roles.map((role) => role.replaceAll('_', ' ').toLowerCase()).join(', ')}</td>
                  <td>{formatDate(applicant.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td>{applicant.employee ? <StatusChip value={applicant.employee.status} /> : 'No employee record'}</td>
                  <td><div className="decision-actions"><button className="button button-primary button-small" disabled={busyId === applicant.id} onClick={() => decide(applicant.id, 'approve')}>{busyId === applicant.id ? 'Saving…' : 'Approve'}</button><button className="button button-quiet button-small danger-quiet" disabled={busyId === applicant.id} onClick={() => decide(applicant.id, 'reject')}>Decline</button></div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

export function InvitationsSection() {
  const orgId = useOrgId();
  const { activeOrg } = useSession();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    try { setInvitations(await api<Invitation[]>(`orgs/${orgId}/invitations`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load join links.'); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function createInvitation(formData: FormData) {
    setError('');
    try {
      const maxUsesText = String(formData.get('maxUses') ?? '').trim();
      const expiresHoursText = String(formData.get('expiresInHours') ?? '').trim();
      const selectedRole = String(formData.get('role') || 'WORKER');
      await api(`orgs/${orgId}/invitations`, {
        method: 'POST',
        body: jsonBody({
          roles: selectedRole === 'SUPERVISOR' ? ['WORKER', 'SUPERVISOR'] : [selectedRole],
          ...(maxUsesText ? { maxUses: Number(maxUsesText) } : {}),
          ...(expiresHoursText ? { expiresInHours: Number(expiresHoursText) } : {}),
        }),
      });
      setCreateOpen(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create join link.'); }
  }

  async function revoke(id: string) {
    if (!window.confirm('Deactivate this join link? People can no longer use it.')) return;
    try { await api(`orgs/${orgId}/invitations/${id}/revoke`, { method: 'POST' }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not revoke link.'); }
  }

  async function copy(code: string) {
    const url = `${window.location.origin}/join/${code}`;
    await navigator.clipboard.writeText(url);
    setCopied(code);
    window.setTimeout(() => setCopied(''), 1800);
  }

  return (
    <>
      <PageHeader title="Join links" description="Invite people into this organisation. Links never grant access to another company’s workspace." action={<button className="button button-primary button-small" onClick={() => setCreateOpen(true)}><Plus size={14} /> Create join link</button>} />
      {error && <ErrorBanner message={error} />}
      <Panel title="Organisation invitations" subtitle="Use limits and expiry to control who can apply">
        {loading ? <LoadingRows /> : invitations.length === 0 ? <EmptyState title="No join links yet" description="Create a shareable link for a role, then send it to the people you want to recruit." action={<button className="button button-primary button-small" onClick={() => setCreateOpen(true)}>Create a link</button>} /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Link</th><th>Roles</th><th>Usage</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{invitations.map((invite) => (
                <tr key={invite.id}>
                  <td><strong className="invite-code">{invite.code}</strong></td>
                  <td>{invite.roles.map((role) => role.replaceAll('_', ' ').toLowerCase()).join(', ')}</td>
                  <td>{invite.uses}{invite.maxUses ? ` / ${invite.maxUses}` : ' / unlimited'}</td>
                  <td>{invite.expiresAt ? formatDate(invite.expiresAt, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}</td>
                  <td><StatusChip value={invite.state} /></td>
                  <td><div className="decision-actions"><button className="button button-quiet button-small" onClick={() => copy(invite.code)}><Copy size={12} />{copied === invite.code ? 'Copied' : 'Copy link'}</button>{invite.state === 'VALID' && <button className="table-action" title="Deactivate link" onClick={() => revoke(invite.id)}><X size={14} /></button>}</div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="notice-banner" style={{ marginTop: 13 }}><ShieldCheck size={15} /><span>Applicants stay pending until your onboarding policy or an authorised reviewer activates them. A link does not give automatic access to employee records.</span></div>
      {createOpen && <Modal title="Create an invitation link" onClose={() => setCreateOpen(false)}>
        <form action={createInvitation}>
          <div className="field"><label htmlFor="role">Invite for role</label><select className="select" name="role" id="role" defaultValue="WORKER"><option value="WORKER">Worker</option><option value="SUPERVISOR">Supervisor + worker</option><option value="HR">HR</option><option value="RECRUITER">Recruitment</option><option value="AREA_MANAGER">Area manager</option>{activeOrg?.roles.includes('OWNER') && <option value="ADMIN">Administrator</option>}</select></div>
          <div className="field"><label htmlFor="maxUses">Maximum uses <span className="optional-label">Leave blank for unlimited</span></label><input className="input" type="number" min="1" max="10000" name="maxUses" id="maxUses" placeholder="Unlimited" /></div>
          <div className="field"><label htmlFor="expiresInHours">Expires in (hours) <span className="optional-label">Optional</span></label><input className="input" type="number" min="1" max="2160" name="expiresInHours" id="expiresInHours" placeholder="Never" /></div>
          <button type="submit" className="button button-primary">Create link <ArrowRight size={13} /></button>
        </form>
      </Modal>}
    </>
  );
}

type OwnAttendanceEvent = {
  id: string;
  type: 'CLOCK_IN' | 'CLOCK_OUT' | 'BREAK_START' | 'BREAK_END';
  occurredAt: string;
  shiftId: string | null;
  flags: string[];
  source: string;
  clientEventId: string;
};

export function MyShiftsSection() {
  const orgId = useOrgId();
  const [assignments, setAssignments] = useState<{ id: string; shift: Shift }[]>([]);
  const [events, setEvents] = useState<OwnAttendanceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const bounds = useMemo(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 14);
    return { from: from.toISOString(), to: to.toISOString() };
  }, []);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    const [shiftResult, eventResult] = await Promise.allSettled([
      api<{ id: string; shift: Shift }[]>(`orgs/${orgId}/me/shifts?from=${encodeURIComponent(bounds.from)}&to=${encodeURIComponent(bounds.to)}`),
      api<OwnAttendanceEvent[]>(`orgs/${orgId}/attendance/me?from=${encodeURIComponent(new Date(Date.now() - 3 * 86400000).toISOString())}&to=${encodeURIComponent(new Date(Date.now() + 86400000).toISOString())}`),
    ]);
    if (shiftResult.status === 'fulfilled') setAssignments(shiftResult.value);
    else setError(shiftResult.reason instanceof Error ? shiftResult.reason.message : 'Could not load your shifts.');
    if (eventResult.status === 'fulfilled') setEvents(eventResult.value);
    else if (eventResult.reason instanceof Error && shiftResult.status === 'fulfilled') setError(eventResult.reason.message);
    setLoading(false);
  }, [orgId, bounds.from, bounds.to]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const latest = [...events].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
  const clockState = latest?.type === 'CLOCK_IN' || latest?.type === 'BREAK_END' ? 'working' : latest?.type === 'BREAK_START' ? 'break' : 'off';
  const nextAssignment = assignments[0];
  const currentShift = latest?.shiftId
    ? assignments.find(({ shift }) => shift.id === latest.shiftId)
    : nextAssignment;

  async function getLocation() {
    if (!navigator.geolocation) return undefined;
    return new Promise<{ latitude: number; longitude: number; accuracyMetres: number } | undefined>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracyMetres: coords.accuracy }),
        () => resolve(undefined),
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 },
      );
    });
  }

  async function record(kind: OwnAttendanceEvent['type']) {
    if (!orgId || !currentShift) {
      setError('You need an assigned shift before you can clock in.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const location = kind === 'CLOCK_IN' ? await getLocation() : undefined;
      const result = await api<{ clientEventId: string; status: string; flags?: string[] }[]>(`orgs/${orgId}/attendance/events`, {
        method: 'POST',
        body: jsonBody({
          events: [{
            clientEventId: crypto.randomUUID(),
            kind,
            occurredAt: new Date().toISOString(),
            shiftId: kind === 'CLOCK_IN' ? currentShift.shift.id : latest?.shiftId ?? undefined,
            location,
          }],
        }),
      });
      const response = result[0];
      if (response?.status === 'rejected') throw new Error(`This clock event was not recorded (${response.flags?.join(', ') || 'check your assignment'}).`);
      setNotice(location ? 'Attendance recorded with a one-time location check.' : 'Attendance recorded. Location was unavailable and may be flagged for review.');
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not record attendance. Check your connection and try again.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="My shifts" description="Your schedule and the attendance controls for your assigned work." />
      {error && <ErrorBanner message={error} />}
      {notice && <div className="success-banner"><CheckCircle2 size={14} />{notice}</div>}
      <Panel title="Attendance" subtitle="Ayorshiftz only requests location when you clock in. It does not track you continuously.">
        <div className="clock-panel">
          <div className={`clock-indicator ${clockState}`}><span className="clock-pulse" /><div><strong>{clockState === 'working' ? 'You’re clocked in' : clockState === 'break' ? 'You’re on a break' : 'You’re not clocked in'}</strong><small>{latest ? `Last event ${latest.type.replaceAll('_', ' ').toLowerCase()} at ${formatTime(latest.occurredAt)}` : 'Your latest attendance event will appear here'}</small></div></div>
          <div className="clock-actions">
            {clockState === 'off' && <button className="button button-primary" disabled={busy || loading || !currentShift} onClick={() => record('CLOCK_IN')}>{busy ? 'Recording…' : 'Clock in'} <ArrowRight size={13} /></button>}
            {clockState === 'working' && <><button className="button button-quiet" disabled={busy} onClick={() => record('BREAK_START')}>Start break</button><button className="button button-dark" disabled={busy} onClick={() => record('CLOCK_OUT')}>Clock out</button></>}
            {clockState === 'break' && <><button className="button button-primary" disabled={busy} onClick={() => record('BREAK_END')}>End break</button><button className="button button-dark" disabled={busy} onClick={() => record('CLOCK_OUT')}>Clock out</button></>}
          </div>
        </div>
        {!currentShift && !loading && <div className="clock-footnote">No assigned upcoming shift was found. Ask your manager to add you to a shift before clocking in.</div>}
        {currentShift && <div className="clock-footnote">Current assignment: <strong>{currentShift.shift.title}</strong> at {currentShift.shift.site.name} · {formatDate(currentShift.shift.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })}.</div>}
      </Panel>
      <div style={{ height: 14 }} />
      <Panel title="Upcoming assignments" subtitle="Next 14 days">
        {loading ? <LoadingRows /> : assignments.length === 0 ? <EmptyState title="No upcoming shifts" description="When a manager assigns you to a shift, its time, site and details will appear here." /> : (
          <div className="my-shift-list">
            {assignments.map(({ id, shift }) => (
              <article className="my-shift-card" key={id}>
                <div className="my-shift-date"><strong>{new Date(shift.startsAt).getDate()}</strong><small>{new Date(shift.startsAt).toLocaleDateString('en-GB', { month: 'short' })}</small></div>
                <div className="my-shift-copy"><strong>{shift.title}</strong><span>{shift.site.name} · {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}</span></div>
                <span className="clock-status"><span className="dot" />{shift.status.toLowerCase()}</span>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

export function AttendanceSection() {
  const orgId = useOrgId();
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const to = new Date();
      const from = new Date(to);
      from.setDate(from.getDate() - 7);
      setEvents(await api<AttendanceEvent[]>(`orgs/${orgId}/attendance?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load attendance.'); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  return (
    <>
      <PageHeader title="Attendance" description="Clock events from the past seven days. Flags are review prompts, not findings of misconduct." />
      {error && <ErrorBanner message={error} />}
      <Panel title="Attendance events" subtitle={`${events.length} event${events.length === 1 ? '' : 's'} recorded`}>
        {loading ? <LoadingRows /> : events.length === 0 ? <EmptyState title="No attendance events" description="Clock-ins, breaks and clock-outs will appear here as your team records them." /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Person</th><th>Event</th><th>Time</th><th>Source</th><th>Review flags</th></tr></thead>
              <tbody>{events.map((event) => (
                <tr key={event.id}>
                  <td><span className="employee-cell"><span className="employee-bubble">{initials(`${event.employee.firstName} ${event.employee.lastName}`)}</span><strong>{event.employee.firstName} {event.employee.lastName}</strong></span></td>
                  <td>{event.type.replaceAll('_', ' ').toLowerCase()}</td>
                  <td>{formatDate(event.occurredAt, { day: 'numeric', month: 'short' })} · {formatTime(event.occurredAt)}</td>
                  <td>{event.source.toLowerCase().replaceAll('_', ' ')}</td>
                  <td>{event.flags.length ? <span className="cover-pill warn">{event.flags.join(', ').toLowerCase().replaceAll('_', ' ')}</span> : <span style={{ color: '#809087', fontSize: 9 }}>No flags</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

export function TimesheetsSection() {
  const orgId = useOrgId();
  const [sheets, setSheets] = useState<Timesheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState(7);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - period);
    try {
      setSheets(await api<Timesheet[]>(`orgs/${orgId}/timesheets?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load timesheets.'); }
    finally { setLoading(false); }
  }, [orgId, period]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const totals = sheets.map((sheet) => ({
    ...sheet,
    worked: sheet.days.reduce((sum, day) => sum + day.workedMinutes, 0),
    breaks: sheet.days.reduce((sum, day) => sum + day.breakMinutes, 0),
    overtime: sheet.days.reduce((sum, day) => sum + day.overtimeMinutes, 0),
    anomalies: sheet.days.flatMap((day) => day.anomalies.map((anomaly) => `${day.date}: ${anomaly.replaceAll('_', ' ').toLowerCase()}`)),
  }));
  const totalHours = totals.reduce((sum, row) => sum + row.worked, 0) / 60;
  const totalOvertime = totals.reduce((sum, row) => sum + row.overtime, 0) / 60;

  return (
    <>
      <PageHeader title="Timesheets" description="Attendance-derived hours for payroll review. These summaries are not payroll processing." action={<div className="tabs"><button className={period === 7 ? 'selected' : ''} onClick={() => setPeriod(7)}>7 days</button><button className={period === 30 ? 'selected' : ''} onClick={() => setPeriod(30)}>30 days</button></div>} />
      {error && <ErrorBanner message={error} />}
      <div className="metric-grid">
        <div className="metric-card"><div className="metric-label">Hours recorded</div><div className="metric-value">{loading ? '—' : totalHours.toFixed(1)}</div><div className="metric-foot">Calculated from clock events</div></div>
        <div className="metric-card"><div className="metric-label">Overtime</div><div className="metric-value">{loading ? '—' : totalOvertime.toFixed(1)}</div><div className="metric-foot">Daily hours over 8h</div></div>
        <div className="metric-card"><div className="metric-label">People with attendance</div><div className="metric-value">{loading ? '—' : sheets.length}</div><div className="metric-foot">In selected period</div></div>
        <div className="metric-card"><div className="metric-label">Needs review</div><div className="metric-value">{loading ? '—' : totals.filter((row) => row.anomalies.length).length}</div><div className="metric-foot">Timesheets with anomalies</div></div>
      </div>
      <Panel title="Hours by employee" subtitle="Review the source events before exporting hours to payroll">
        {loading ? <LoadingRows /> : totals.length === 0 ? <EmptyState title="No hours in this period" description="Once attendance events are recorded, worked time and breaks will be summarised here." /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Worked</th><th>Breaks</th><th>Overtime</th><th>Review</th></tr></thead>
              <tbody>{totals.map((row) => (
                <tr key={row.employee.id}>
                  <td><span className="employee-cell"><span className="employee-bubble">{initials(`${row.employee.firstName} ${row.employee.lastName}`)}</span><span><strong>{row.employee.firstName} {row.employee.lastName}</strong><br /><span style={{ color: '#89959a', fontSize: 8 }}>{row.employee.employeeNumber}</span></span></span></td>
                  <td><strong>{(row.worked / 60).toFixed(2)}h</strong></td>
                  <td>{(row.breaks / 60).toFixed(2)}h</td>
                  <td>{(row.overtime / 60).toFixed(2)}h</td>
                  <td>{row.anomalies.length ? <span className="cover-pill warn">{row.anomalies.length} item{row.anomalies.length === 1 ? '' : 's'}</span> : <span className="cover-pill"><i className="dot" />Clear</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="notice-banner" style={{ marginTop: 13 }}><FileClock size={14} /><span>This version computes attendance summaries. Manager approval, corrections and payroll exports are not connected yet.</span></div>
    </>
  );
}

const assistantSuggestions = [
  'How many employees are active?',
  'Which shifts are unfilled tomorrow?',
  'Which SIA licences are expiring?',
  'How many hours did the team work?',
];

type AssistantResponse = { intent: string; answer: string; aiGenerated: boolean; data: unknown };

export function AssistantSection() {
  const orgId = useOrgId();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AssistantResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function ask(value: string) {
    if (!value.trim() || !orgId) return;
    setQuestion(value);
    setBusy(true);
    setError('');
    setAnswer(null);
    try {
      setAnswer(await api<AssistantResponse>(`orgs/${orgId}/assistant/query`, { method: 'POST', body: jsonBody({ question: value }) }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The assistant could not answer right now.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Ayorshiftz AI" description="Ask a workforce question. Answers respect the permissions of your organisation role." />
      {error && <ErrorBanner message={error} />}
      <div className="assistant-layout">
        <Panel title="Workforce assistant" subtitle="Read-only · permission-aware · human decisions stay with your team" className="assistant-chat">
          <div className="assistant-messages">
            {!answer && !busy && <div className="assistant-intro">
              I can answer a focused set of questions from your organisation’s live data. I won’t make staffing or employment decisions.
              <div className="assistant-suggestions">{assistantSuggestions.map((suggestion) => <button key={suggestion} className="suggestion" onClick={() => ask(suggestion)}><ArrowUpRight size={12} />{suggestion}</button>)}</div>
            </div>}
            {question && <div className="chat-bubble user">{question}</div>}
            {busy && <div className="chat-bubble"><span className="loading-inline"><span className="spinner" /> Checking your workspace…</span></div>}
            {answer && <div className="chat-bubble">{answer.answer}<small className="answer-source">{answer.aiGenerated ? 'Answered with your configured AI model' : 'Live figure · plain response'}</small></div>}
          </div>
          <form className="chat-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
            <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about your workforce…" aria-label="Ask the workforce assistant" maxLength={500} />
            <button type="submit" className="button button-primary button-small" disabled={busy || question.trim().length < 3}>Ask <ArrowRight size={12} /></button>
          </form>
        </Panel>
        <aside className="panel chat-aside">
          <div className="assistant-aside-icon"><Bot size={17} /></div>
          <h3>Grounded in your workspace</h3>
          <p>Each question maps to a fixed, permission-checked query. The model receives only the result—not direct access to your database or another company’s records.</p>
          <div className="secure-note"><ShieldCheck size={13} /><span>Questions are audit-logged without saving the question text.</span></div>
          <div className="model-note">If the cloud model is not configured, Ayorshiftz returns the live result in a plain response.</div>
        </aside>
      </div>
    </>
  );
}

type Subscription = {
  plan: 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';
  planName: string;
  monthlyPricePence: number | null;
  status: string;
  trialEndsAt: string;
  writable: boolean;
  usage: { licensedEmployees: number; employeeLimit: number | null; storageLimitGb: number | null };
};

const PLAN_DISPLAY = [
  { plan: 'STARTER', label: 'Starter', price: '£49', description: 'For smaller teams building their operating rhythm.' },
  { plan: 'PROFESSIONAL', label: 'Professional', price: '£149', description: 'For growing operations across multiple sites.' },
  { plan: 'BUSINESS', label: 'Business', price: '£299', description: 'For larger teams that need room to scale.' },
] as const;

export function SettingsSection() {
  const orgId = useOrgId();
  const { activeOrg } = useSession();
  const roles = activeOrg?.roles ?? [];
  const canManage = can(roles, 'org.manage');
  const canBill = can(roles, 'billing.manage');
  const [organisation, setOrganisation] = useState<Organisation | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    const [orgResult, subResult] = await Promise.allSettled([
      api<Organisation>(`orgs/${orgId}`),
      api<Subscription>(`orgs/${orgId}/subscription`),
    ]);
    if (orgResult.status === 'fulfilled') setOrganisation(orgResult.value);
    else setError(orgResult.reason instanceof Error ? orgResult.reason.message : 'Could not load organisation settings.');
    if (subResult.status === 'fulfilled') setSubscription(subResult.value);
    setLoading(false);
  }, [orgId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function save(formData: FormData) {
    if (!canManage) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await api(`orgs/${orgId}/settings`, {
        method: 'PATCH',
        body: jsonBody({
          tradingName: formData.get('tradingName') || null,
          industry: formData.get('industry') || null,
          phone: formData.get('phone') || null,
          address: formData.get('address') || null,
          onboardingPolicy: formData.get('onboardingPolicy'),
          brandColour: formData.get('brandColour') || null,
          welcomeMessage: formData.get('welcomeMessage') || null,
        }),
      });
      setNotice('Organisation settings saved.');
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save settings.'); }
    finally { setSaving(false); }
  }

  async function checkout(plan: string) {
    setError('');
    try {
      const { url } = await api<{ url: string }>(`orgs/${orgId}/billing/checkout`, { method: 'POST', body: jsonBody({ plan }) });
      if (url) window.location.assign(url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open checkout.'); }
  }

  return (
    <>
      <PageHeader title="Organisation" description="Workspace details, onboarding defaults and subscription status." />
      {error && <ErrorBanner message={error} />}
      {notice && <div className="success-banner"><CheckCircle2 size={14} />{notice}</div>}
      {loading ? <Panel title="Loading settings"><LoadingRows count={3} /></Panel> : (
        <div className="settings-grid">
          <div className="panel settings-form-panel">
            <div className="panel-head"><div><h2>Company profile</h2><p>Details shown to your team and on organisation emails.</p></div></div>
            <form className="settings-form" action={save}>
              <div className="form-grid">
                <div className="field"><label>Registered name</label><input className="input" value={organisation?.name ?? ''} readOnly /></div>
                <div className="field"><label htmlFor="tradingName">Trading name</label><input className="input" id="tradingName" name="tradingName" defaultValue={organisation?.tradingName ?? ''} disabled={!canManage} /></div>
                <div className="field"><label htmlFor="industry">Industry</label><select className="select" id="industry" name="industry" defaultValue={organisation?.industry ?? ''} disabled={!canManage}><option value="">Not set</option><option>Security</option><option>Event staffing</option><option>Facilities management</option><option>Recruitment</option><option>Other</option></select></div>
                <div className="field"><label htmlFor="phone">Business phone</label><input className="input" id="phone" name="phone" defaultValue={organisation?.phone ?? ''} disabled={!canManage} /></div>
                <div className="field form-span"><label htmlFor="address">Address</label><input className="input" id="address" name="address" defaultValue={organisation?.address ?? ''} disabled={!canManage} /></div>
                <div className="field"><label htmlFor="onboardingPolicy">Worker onboarding</label><select className="select" id="onboardingPolicy" name="onboardingPolicy" defaultValue={organisation?.onboardingPolicy ?? 'APPROVAL_REQUIRED'} disabled={!canManage}><option value="APPROVAL_REQUIRED">HR approval required</option><option value="DIRECT_ACTIVATION">Activate directly</option></select></div>
                <div className="field"><label htmlFor="brandColour">Brand colour</label><input className="input" id="brandColour" name="brandColour" defaultValue={organisation?.brandColour ?? ''} placeholder="#167c72" disabled={!canManage} /></div>
                <div className="field form-span"><label htmlFor="welcomeMessage">Welcome message</label><textarea className="textarea" id="welcomeMessage" name="welcomeMessage" defaultValue={organisation?.welcomeMessage ?? ''} disabled={!canManage} placeholder="A short message for new team members" /></div>
              </div>
              {canManage && <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'} <ArrowRight size={13} /></button>}
            </form>
          </div>
          <div>
            <div className="plan-card">
              <small>Current subscription</small>
              <h3>{subscription?.planName ?? organisation?.plan ?? 'Starter'}</h3>
              <p>{subscription?.status === 'TRIAL' ? `Trial ends ${subscription.trialEndsAt ? formatDate(subscription.trialEndsAt, { day: 'numeric', month: 'long', year: 'numeric' }) : 'soon'}` : `Status: ${subscription?.status?.toLowerCase().replaceAll('_', ' ') ?? 'unknown'}`}</p>
              <div className="plan-usage"><div><span>Licensed employees</span><strong>{subscription?.usage.licensedEmployees ?? '—'}{subscription?.usage.employeeLimit ? ` / ${subscription.usage.employeeLimit}` : ''}</strong></div><div className="coverage-bar"><span style={{ width: `${Math.min(100, subscription?.usage.employeeLimit ? (subscription.usage.licensedEmployees / subscription.usage.employeeLimit) * 100 : 0)}%` }} /></div></div>
              {subscription?.writable === false && <p className="plan-block-note">Your data remains available. Renew to make changes.</p>}
            </div>
            <div className="panel plan-panel">
              <div className="panel-head"><div><h2>Plans</h2><p>Stripe is currently in test mode.</p></div></div>
              <div className="plan-compare">{PLAN_DISPLAY.map((plan) => (
                <div className={`plan-option ${subscription?.plan === plan.plan ? 'current' : ''}`} key={plan.plan}>
                  <h4>{plan.label}</h4><strong>{plan.price}</strong><small>per month</small>
                  <p>{plan.description}</p>
                  {canBill && <button className={`button ${subscription?.plan === plan.plan ? 'button-quiet' : 'button-primary'} button-small`} onClick={() => checkout(plan.plan)}>{subscription?.plan === plan.plan ? 'Manage' : 'Choose plan'}</button>}
                </div>
              ))}</div>
              {!canBill && <p className="plan-help">Ask an organisation owner to make billing changes.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
