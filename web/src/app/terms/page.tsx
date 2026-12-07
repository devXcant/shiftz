import { DraftNotice, PublicPageShell } from '@/components/public-page';

export default function TermsPage() {
  return (
    <PublicPageShell kicker="Terms" title="Terms for using Ayorshiftz." lead="A commercial SaaS agreement needs your legal entity details, service levels, payment terms and liability positions. This draft is not a binding final agreement.">
      <section className="legal-content">
        <DraftNotice />
        <h2>Service purpose</h2>
        <p>Ayorshiftz provides software for managing organisation workspaces, employees, sites, shifts and attendance records. Each organisation remains responsible for the accuracy and lawful use of information it enters.</p>
        <h2>Access and responsibility</h2>
        <p>Organisation owners manage membership and role access. Users must keep their credentials secure and must not access another organisation’s workspace without authorisation.</p>
        <h2>Operational records</h2>
        <p>Attendance flags and scheduling alerts are operational indicators. They are not determinations of misconduct or legal compliance. Managers must review relevant information and make consequential decisions themselves.</p>
        <h2>Billing</h2>
        <p>The current Stripe integration is in test mode. Prices, taxes, renewal, cancellation, grace periods and payment terms require final commercial approval before live billing is enabled.</p>
      </section>
    </PublicPageShell>
  );
}
