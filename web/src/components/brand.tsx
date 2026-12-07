import { ArrowUpRight, CircleCheck, Command, Building2, CalendarDays, MapPin, ShieldCheck, UsersRound, Zap } from 'lucide-react';
import Link from 'next/link';

export function Brand({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link className="brand" href={href} aria-label="Ayorshiftz home">
      <span className="brand-mark"><Command strokeWidth={2.7} /></span>
      {!compact && <span>Ayorshiftz</span>}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="public-footer">
      <div className="footer-inner">
        <Brand />
        <div className="footer-links">
          <Link href="/features">Features</Link>
          <Link href="/industries">Industries</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/faq">FAQs</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/cookies">Cookies</Link>
          <Link href="/login">Sign in</Link>
          <Link href="/contact">Contact</Link>
        </div>
        <span className="footer-copy">© Ayorshiftz</span>
      </div>
    </footer>
  );
}

export function OperationsPreview() {
  return (
    <div className="hero-visual" aria-label="Illustrative Ayorshiftz operations screen">
      <div className="hero-orbit" />
      <div className="ops-window">
        <div className="ops-top">
          <div className="ops-title">
            <span className="ops-title-mark"><Zap size={13} /></span>
            Operations overview
          </div>
          <span className="ops-date">Illustrative interface</span>
        </div>
        <div className="ops-summary">
          <div className="ops-stat"><label>Scheduled today</label><strong>28</strong><span>Across 6 sites</span></div>
          <div className="ops-stat"><label>Coverage</label><strong>96%</strong><span>27 of 28 positions</span></div>
          <div className="ops-stat"><label>On shift</label><strong>14</strong><span>Live check-ins</span></div>
        </div>
        <div className="ops-shifts-head">Site coverage <span>View rota <ArrowUpRight size={11} /></span></div>
        <div className="ops-row">
          <div className="ops-time">07:00–15:00</div>
          <div className="ops-site"><strong>Riverside House</strong><small>Front of house · London</small></div>
          <div className="ops-coverage"><i /> 4 / 4 covered</div>
          <div className="ops-avatar">AM</div>
        </div>
        <div className="ops-row">
          <div className="ops-time">08:00–16:00</div>
          <div className="ops-site"><strong>Westgate Centre</strong><small>Security team · Reading</small></div>
          <div className="ops-coverage"><i /> 6 / 6 covered</div>
          <div className="ops-avatar">JT</div>
        </div>
        <div className="ops-row">
          <div className="ops-time">12:00–20:00</div>
          <div className="ops-site"><strong>Harbour Exchange</strong><small>Event cover · Bristol</small></div>
          <div className="ops-coverage warn"><i /> 1 open</div>
          <div className="ops-avatar">+2</div>
        </div>
      </div>
      <p className="visual-caption">A connected view of people, places and shifts.</p>
    </div>
  );
}

export const featureIcon = {
  people: UsersRound,
  sites: MapPin,
  rota: CalendarDays,
  compliance: ShieldCheck,
  organisation: Building2,
  check: CircleCheck,
};
