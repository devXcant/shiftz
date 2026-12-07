import { Building2, CalendarDays, ShieldCheck, UsersRound } from 'lucide-react';
import { CTA, FeatureRows, PublicPageShell } from '@/components/public-page';

export default function IndustriesPage() {
  return (
    <PublicPageShell kicker="Who it serves" title="Different teams. Shared operational pressure." lead="Ayorshiftz is shaped for organisations coordinating people whose work happens across client sites, changing schedules and handovers.">
      <section className="subpage-section">
        <FeatureRows items={[
          { icon: <ShieldCheck size={17} />, title: 'Security companies', body: 'Coordinate officers across sites, keep licence expiry dates visible and check coverage as shifts are assigned.' },
          { icon: <CalendarDays size={17} />, title: 'Event staffing', body: 'Organise teams around scheduled events and changing coverage requirements. Keep the assigned site and shift in one view.' },
          { icon: <Building2 size={17} />, title: 'Facilities management', body: 'Connect clients, locations, arrival details and shift records for service teams working across multiple buildings.' },
          { icon: <UsersRound size={17} />, title: 'Recruitment agencies', body: 'Collect applicant details through a company link, review registrations and move approved people into onboarding.' },
        ]} />
      </section>
      <section className="subpage-note"><h2>One person can belong to more than one company.</h2><p>Ayorshiftz accounts can join multiple organisations. Each employer keeps its own employment record, permissions, shifts and attendance history.</p></section>
      <CTA />
    </PublicPageShell>
  );
}
