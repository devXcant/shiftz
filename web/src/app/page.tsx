import { ArrowRight, ArrowUpRight, BadgeCheck, Building2, CalendarClock, ChevronRight, ClipboardCheck, MapPinned, Shield, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { Brand, OperationsPreview, SiteFooter } from '@/components/brand';

const features = [
  {
    icon: UsersRound,
    title: 'People, with context',
    copy: 'Keep employee records, qualifications and site assignments together. Give each role only the access it needs.',
  },
  {
    icon: CalendarClock,
    title: 'Rotas that hold up',
    copy: 'Build shifts with coverage and rest checks. Spot overlaps and licence conflicts before an assignment is saved.',
  },
  {
    icon: MapPinned,
    title: 'Every site in view',
    copy: 'Connect clients, locations, instructions and teams. See coverage gaps without losing the detail on the ground.',
  },
  {
    icon: ClipboardCheck,
    title: 'Attendance you can review',
    copy: 'Capture clock events and location at the point of check-in. Flags prompt a human review, never an automatic accusation.',
  },
  {
    icon: BadgeCheck,
    title: 'Recruit through onboarding',
    copy: 'Share company join links, review applicants and move approved people into onboarding without re-entering their details.',
  },
  {
    icon: Shield,
    title: 'Separate by design',
    copy: 'Each organisation has its own workspace. Tenant isolation is enforced in the API and PostgreSQL—not just in the interface.',
  },
];

export default function Home() {
  return (
    <main className="public-shell">
      <header className="public-nav">
        <Brand />
        <nav className="public-links" aria-label="Main navigation">
          <Link href="/features">Features</Link>
          <a href="#how-it-works">How it works</a>
          <Link href="/industries">Who it serves</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="nav-actions">
          <Link className="nav-login" href="/login">Sign in</Link>
          <Link className="button button-primary button-small" href="/register">Get started <ArrowRight size={14} /></Link>
        </div>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> WORKFORCE OPERATIONS, CONNECTED</div>
            <h1>Every shift.<br />Every site.<br /><em>In sync.</em></h1>
            <p>
              Keep people, places and plans connected—from the first application to a covered shift.
              Built for teams who work across locations, not just desks.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary" href="/register">Build your workspace <ArrowRight size={15} /></Link>
              <Link className="button button-hero-secondary" href="/contact">Book a demo <ArrowUpRight size={14} /></Link>
            </div>
            <div className="hero-note"><Shield size={14} /> Separate workspaces. Clear permissions. Human decisions.</div>
          </div>
          <OperationsPreview />
        </div>
      </section>

      <div className="trust-strip">
        <div className="trust-inner">
          <span className="trust-label">Designed for teams in</span>
          <span className="industry-pill"><Shield size={15} /> Security</span>
          <span className="industry-pill"><CalendarClock size={15} /> Event staffing</span>
          <span className="industry-pill"><Building2 size={15} /> Facilities</span>
          <span className="industry-pill"><UsersRound size={15} /> Recruitment</span>
          <span className="industry-pill"><MapPinned size={15} /> Multi-site operations</span>
        </div>
      </div>

      <section className="section" id="platform">
        <div className="section-heading">
          <span className="section-kicker">One operating picture</span>
          <h2>Less chasing. More clarity where the work happens.</h2>
          <p>
            Ayorshiftz brings the moving parts of a distributed workforce into one calm, practical workspace.
            Your people spend less time finding the plan—and more time delivering it.
          </p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, copy }) => (
            <article className="feature-card" key={title}>
              <div className="feature-icon"><Icon size={18} strokeWidth={1.8} /></div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="workflow" id="how-it-works">
        <div className="workflow-inner">
          <div className="section-heading">
            <span className="section-kicker">One connected workflow</span>
            <h2>From “we need someone” to “the shift is covered”.</h2>
            <p>
              Keep the work moving through a clear sequence. Each step has an owner, a record and a next action.
            </p>
          </div>
          <div className="workflow-steps">
            <div className="workflow-step"><span className="step-number">01</span><div><h3>Bring people in</h3><p>Share an organisation-specific link, review applications and collect the information your team needs.</p></div></div>
            <div className="workflow-step"><span className="step-number">02</span><div><h3>Prepare the site</h3><p>Keep client details, location notes, staffing requirements and site instructions in one place.</p></div></div>
            <div className="workflow-step"><span className="step-number">03</span><div><h3>Publish the rota</h3><p>Assign a qualified team, check for conflicts and give workers a clear view of where they need to be.</p></div></div>
            <div className="workflow-step"><span className="step-number">04</span><div><h3>Close the loop</h3><p>Record attendance, surface exceptions for review and turn clock events into a readable timesheet summary.</p></div></div>
          </div>
        </div>
      </section>

      <section className="section industries" id="industries">
        <div className="industry-canvas" aria-label="Industries supported by Ayorshiftz">
          <div className="industry-tile"><Shield size={18} /><div><strong>Security teams</strong><small>Coverage, licences, handovers</small></div></div>
          <div className="industry-tile"><CalendarClock size={18} /><div><strong>Events</strong><small>Changing demand, clear shifts</small></div></div>
          <div className="industry-tile"><Building2 size={18} /><div><strong>Facilities</strong><small>Sites, service teams, attendance</small></div></div>
          <div className="industry-tile"><UsersRound size={18} /><div><strong>Recruitment</strong><small>Applications into onboarding</small></div></div>
        </div>
        <div className="section-heading">
          <span className="section-kicker">Built around operations</span>
          <h2>For the work that happens away from a desk.</h2>
          <p>
            Security companies, event teams and facilities operators share the same pressure: the right people,
            at the right place, at the right time. Ayorshiftz gives every role a clearer view of that plan.
          </p>
          <Link className="panel-link" href="/register" style={{ marginTop: 19 }}>Start with your organisation <ChevronRight size={13} /></Link>
        </div>
      </section>

      <section className="quiet-callout">
        <div>
          <h2>Give your operations one place to come together.</h2>
          <p>Set up an organisation workspace and invite your team when you’re ready.</p>
        </div>
        <Link className="button button-primary" href="/register">Create a workspace <ArrowRight size={14} /></Link>
      </section>

      <SiteFooter />
    </main>
  );
}
