import { Activity, CalendarDays, ClipboardCheck, FileClock, MapPinned, ShieldCheck, UsersRound } from 'lucide-react';
import { CTA, FeatureRows, PublicPageShell } from '@/components/public-page';

export default function FeaturesPage() {
  return (
    <PublicPageShell
      kicker="Platform"
      title="Workforce operations, connected."
      lead="A practical set of tools for the daily work of recruiting, placing and coordinating teams across shifts and sites."
    >
      <section className="subpage-section">
        <FeatureRows items={[
          { icon: <UsersRound size={17} />, title: 'People & onboarding', body: 'Organisation-scoped employee records, role memberships, applicant approvals and shareable company join links.' },
          { icon: <CalendarDays size={17} />, title: 'Rota & coverage', body: 'Create shifts, assign active employees and review conflicts for overlapping work, rest periods, weekly hours and licence expiry.' },
          { icon: <MapPinned size={17} />, title: 'Sites & clients', body: 'Keep site addresses, client associations, geofence settings and practical arrival instructions alongside the rota.' },
          { icon: <Activity size={17} />, title: 'Attendance', body: 'Record clock-in, clock-out and breaks. Location is requested only at clock-in; unusual events are flagged for a person to review.' },
          { icon: <FileClock size={17} />, title: 'Timesheet summaries', body: 'Turn attendance events into working-hour, break and overtime summaries, with anomalies made visible rather than silently corrected.' },
          { icon: <ShieldCheck size={17} />, title: 'Tenant isolation', body: 'Each organisation has separate data access enforced by API permissions and PostgreSQL row-level security.' },
          { icon: <ClipboardCheck size={17} />, title: 'Recruitment intake', body: 'Invite applicants through organisation-specific links and review pending registrations before activating worker access.' },
        ]} />
      </section>
      <section className="subpage-note"><h2>Designed to assist—not decide.</h2><p>Scheduling rules help surface conflicts. The Ayorshiftz assistant answers a limited set of permission-checked questions. Managers remain responsible for assignments, reviews and employment decisions.</p></section>
      <CTA />
    </PublicPageShell>
  );
}
