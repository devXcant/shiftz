import { ArrowRight, Mail, MessageSquareText } from 'lucide-react';
import Link from 'next/link';
import { PublicPageShell } from '@/components/public-page';

export default function ContactPage() {
  return (
    <PublicPageShell kicker="Contact" title="Let’s talk about the way your team works." lead="The public support inbox and demo-booking process are being configured before launch. We won’t show a form that claims to send a message when delivery isn’t connected.">
      <section className="contact-grid">
        <article className="contact-card"><div className="feature-icon"><MessageSquareText size={17} /></div><h2>Book a demo</h2><p>Demo booking will be available when the sales contact channel is configured.</p><span className="contact-status">Not open yet</span></article>
        <article className="contact-card"><div className="feature-icon"><Mail size={17} /></div><h2>Support</h2><p>Support email details will be published after the Ayorshiftz domain and mailbox are set up.</p><span className="contact-status">Being configured</span></article>
      </section>
      <div className="contact-actions"><Link className="button button-primary" href="/register">Create a test workspace <ArrowRight size={14} /></Link><p>Use the registration flow to explore the current test environment.</p></div>
    </PublicPageShell>
  );
}
