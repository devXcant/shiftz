import { CTA, PublicPageShell } from '@/components/public-page';

const faqs = [
  ['Can one person work for more than one organisation?', 'Yes. One Ayorshiftz account can be a member of multiple organisations. Each company’s employment record, shift history and access are kept separate.'],
  ['Does a worker get access as soon as they use a join link?', 'Not necessarily. Each organisation chooses direct activation or approval-required onboarding. Under the approval policy, a new worker remains a pending applicant until an authorised reviewer acts.'],
  ['Does Ayorshiftz track staff continuously?', 'No. The attendance flow requests a one-time location check when the worker chooses to clock in. It does not run continuous location tracking. If location is unavailable, the event can still be recorded with a review flag.'],
  ['Does the assistant make staffing or employment decisions?', 'No. The assistant can answer a limited set of read-only questions using permission-checked data. It does not assign shifts or make hiring, disciplinary or employment decisions.'],
  ['Does Ayorshiftz run payroll?', 'No. The current timesheet feature calculates hours from attendance events. Payroll processing and approval/export workflows are separate features.'],
  ['Can Ayorshiftz verify SIA licences or right-to-work documents automatically?', 'No external authority verification is connected. The platform can store expiry information and surface reminders, but it does not claim that a licence or right-to-work document has been checked against an authority.'],
  ['Is subscription billing live?', 'Stripe is currently configured in test mode. Test checkouts do not take real payments. Live billing will be enabled after production prices and keys are configured.'],
  ['Where is the current API hosted?', 'The test API is hosted in AWS Europe (Stockholm). It is not currently hosted in the UK. Review the data-region choice before storing live employee information.'],
];

export default function FAQPage() {
  return (
    <PublicPageShell kicker="FAQs" title="Straight answers for workforce teams." lead="What Ayorshiftz does today—and where a human, an integration or a launch decision is still required.">
      <section className="faq-list">{faqs.map(([question, answer]) => <details className="faq-item" key={question}><summary>{question}<span>+</span></summary><p>{answer}</p></details>)}</section>
      <CTA title="Have a question about your setup?" body="Contact details will be added before the public launch. For now, you can create a workspace and explore the test environment." />
    </PublicPageShell>
  );
}
