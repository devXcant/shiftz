import { ShieldCheck, Target, UsersRound } from 'lucide-react';
import { CTA, FeatureRows, PublicPageShell } from '@/components/public-page';

export default function AboutPage() {
  return (
    <PublicPageShell kicker="About Ayorshiftz" title="Built around the shift—not the spreadsheet." lead="Ayorshiftz is being built as a workforce operating system for organisations that coordinate people across sites and changing schedules.">
      <section className="subpage-section">
        <div className="about-statement"><Target size={19} /><div><h2>Make the operational picture easier to trust.</h2><p>When the rota, site notes and attendance live in separate places, teams spend energy reconciling the plan instead of delivering it. Ayorshiftz brings the core records together while keeping company workspaces separate.</p></div></div>
        <FeatureRows items={[
          { icon: <UsersRound size={17} />, title: 'People first', body: 'Interfaces should work for the planner at a desk and the worker arriving at a site.' },
          { icon: <ShieldCheck size={17} />, title: 'Privacy by design', body: 'Use only the access, data and location evidence that the operational action needs.' },
        ]} />
      </section>
      <section className="subpage-note"><h2>No invented customer stories.</h2><p>Ayorshiftz does not publish testimonials, customer logos or adoption claims until they are genuine and approved for use.</p></section>
      <CTA />
    </PublicPageShell>
  );
}
