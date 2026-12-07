import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { CTA, PublicPageShell } from '@/components/public-page';

const plans = [
  { name: 'Starter', price: '£49', ceiling: 'Up to 25 licensed employees', blurb: 'A clear operating base for a growing team.', items: ['Organisation workspace', 'People and site records', 'Shift scheduling', 'Attendance and timesheet summaries'] },
  { name: 'Professional', price: '£149', ceiling: 'Up to 150 licensed employees', blurb: 'More room for multi-site operations.', items: ['Everything in Starter', 'Recruitment join links', 'Applicant review', 'Expanded employee capacity'] },
  { name: 'Business', price: '£299', ceiling: 'Up to 1,000 licensed employees', blurb: 'Built for larger distributed workforces.', items: ['Everything in Professional', 'Higher employee capacity', 'Operations reporting foundation', 'Priority configuration support'] },
];

export default function PricingPage() {
  return (
    <PublicPageShell kicker="Pricing" title="Straightforward plans. Room to grow." lead="Start with the size of your workforce, not a maze of per-feature add-ons. Annual billing and enterprise terms can be discussed separately.">
      <section className="subpage-section">
        <div className="pricing-grid">
          {plans.map((plan, index) => (
            <article className={`price-card ${index === 1 ? 'price-card-featured' : ''}`} key={plan.name}>
              {index === 1 && <span className="price-ribbon">POPULAR CHOICE</span>}
              <span className="price-plan">{plan.name}</span>
              <div className="price-amount">{plan.price}<small> / month</small></div>
              <p className="price-ceiling">{plan.ceiling}</p>
              <p className="price-blurb">{plan.blurb}</p>
              <Link className={`button ${index === 1 ? 'button-primary' : 'button-quiet'} price-action`} href="/register">Start with {plan.name} <ArrowRight size={13} /></Link>
              <div className="price-divider" />
              <ul>{plan.items.map((item) => <li key={item}><Check size={13} />{item}</li>)}</ul>
            </article>
          ))}
        </div>
        <div className="enterprise-line"><div><strong>Enterprise</strong><span>Custom workforce size, support and configuration.</span></div><Link className="panel-link" href="/contact">Talk to us <ArrowRight size={12} /></Link></div>
        <p className="pricing-footnote">Prices are shown in GBP and are the current proposed monthly plan prices. Taxes, billing terms and plan limits should be confirmed before purchasing. Stripe checkout is currently in test mode.</p>
      </section>
      <CTA title="Not sure which plan fits?" body="Start with the plan that matches your current employee count. You can review your usage from the organisation workspace." />
    </PublicPageShell>
  );
}
