import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand, SiteFooter } from '@/components/brand';

export function PublicPageShell({ kicker, title, lead, children }: { kicker: string; title: string; lead: string; children: ReactNode }) {
  return (
    <main className="public-shell">
      <header className="public-nav">
        <Brand />
        <nav className="public-links" aria-label="Main navigation">
          <Link href="/features">Features</Link>
          <Link href="/industries">Industries</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/about">About</Link>
          <Link href="/faq">FAQs</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="nav-actions"><Link className="nav-login" href="/login">Sign in</Link><Link className="button button-primary button-small" href="/register">Get started <ArrowRight size={13} /></Link></div>
      </header>
      <section className="subpage-hero">
        <div className="subpage-hero-inner">
          <span className="section-kicker">{kicker}</span>
          <h1>{title}</h1>
          <p>{lead}</p>
        </div>
      </section>
      <div className="subpage-body">{children}</div>
      <SiteFooter />
    </main>
  );
}

export function FeatureRows({ items }: { items: { title: string; body: string; icon: ReactNode }[] }) {
  return <div className="subpage-feature-grid">{items.map((item) => <article className="subpage-feature" key={item.title}><div className="feature-icon">{item.icon}</div><h2>{item.title}</h2><p>{item.body}</p></article>)}</div>;
}

export function CTA({ title = 'Bring your workforce into one view.', body = 'Create an organisation workspace and start with the teams and sites you manage today.' }: { title?: string; body?: string }) {
  return <section className="quiet-callout subpage-cta"><div><h2>{title}</h2><p>{body}</p></div><Link className="button button-primary" href="/register">Create a workspace <ArrowRight size={14} /></Link></section>;
}

export function CheckList({ items }: { items: string[] }) {
  return <ul className="check-list">{items.map((item) => <li key={item}><Check size={14} />{item}</li>)}</ul>;
}

export function DraftNotice() {
  return <div className="draft-notice"><strong>Draft for review.</strong> This page is product information, not legal advice. Ayorshiftz’s business contact details, retention schedules and legal terms must be confirmed and reviewed before commercial launch.</div>;
}

export function SimpleLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="panel-link" href={href}>{children} <ChevronRight size={13} /></Link>;
}
