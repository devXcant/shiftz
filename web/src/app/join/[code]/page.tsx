'use client';

import { use, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Brand } from '@/components/brand';
import { useSession } from '@/components/session-provider';

type InviteInfo = { organisationName: string; roles: string[]; state: string; valid: boolean };

export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const { refresh } = useSession();
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/join/${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'This invitation could not be found.');
        setInvite(data);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'This invitation could not be found.'))
      .finally(() => setLoading(false));
  }, [code]);

  async function accept(formData: FormData) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/join/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: formData.get('fullName'),
          email: formData.get('email'),
          password: formData.get('password'),
          phone: formData.get('phone') || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message || 'Could not join this organisation.');
      await refresh();
      router.replace('/workspace');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not accept this invitation.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="auth-shell">
      <section className="auth-side">
        <Brand />
        <div className="auth-promise">
          <div className="eyebrow"><span className="eyebrow-dot" /> JOIN YOUR TEAM</div>
          <h1>Good work starts with a clear handover.</h1>
          <p>Use your organisation’s link to apply or join. Your personal account can belong to more than one company, with each workspace kept separate.</p>
        </div>
        <div className="auth-foot">AYORSHIFTZ · WORKFORCE OPERATIONS</div>
      </section>
      <section className="auth-panel">
        <div className="auth-form">
          <div className="auth-brand-mobile"><Brand /></div>
          <Link className="auth-back" href="/"><ArrowLeft size={13} /> Ayorshiftz</Link>
          {loading ? <div className="loading-card"><span className="spinner" /> Checking invitation…</div> : error && !invite ? <><h2>Invitation unavailable</h2><p className="form-intro">{error}</p></> : invite ? (
            <>
              <span className="section-kicker">Organisation invitation</span>
              <h2 style={{ marginTop: 9 }}>{invite.organisationName}</h2>
              <p className="form-intro">{invite.valid ? `This link is for ${invite.roles.map((role) => role.replaceAll('_', ' ').toLowerCase()).join(', ')} access.` : `This invitation is ${invite.state.toLowerCase()}. Ask the organisation for a new link.`}</p>
              {error && <div className="form-error" role="alert">{error}</div>}
              {invite.valid && <form action={accept}>
                <div className="field"><label htmlFor="fullName">Your name</label><input className="input" id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={120} /></div>
                <div className="field"><label htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" autoComplete="email" required /></div>
                <div className="field"><label htmlFor="phone">Telephone <span className="optional-label">Optional</span></label><input className="input" id="phone" name="phone" type="tel" /></div>
                <div className="field"><label htmlFor="password">Account password</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required placeholder="At least 10 characters" /></div>
                <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? <><span className="spinner" /> Joining…</> : <>Continue <ArrowRight size={14} /></>}</button>
              </form>}
              <div className="auth-assurance" style={{ marginTop: 17 }}><ShieldCheck size={14} /><span>Your organisation may need to approve your application before you can access shifts.</span></div>
              <p className="form-note">Already have an account? <Link href="/login">Sign in</Link>, then return to this link.</p>
            </>
          ) : null}
        </div>
      </section>
    </main>
  );
}
