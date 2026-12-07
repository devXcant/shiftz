'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Building2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Brand } from '@/components/brand';
import { useSession } from '@/components/session-provider';
import { api, jsonBody } from '@/lib/api';

export default function OnboardingPage() {
  const router = useRouter();
  const { session, loading, refresh, setActiveOrgId } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
    else if (!loading && session?.organisations.length) router.replace('/workspace');
  }, [loading, session, router]);

  if (loading) return <div className="loading-screen"><div className="loading-card"><span className="spinner" /> Setting up your workspace…</div></div>;
  if (!session || session.organisations.length) return <div className="loading-screen"><div className="loading-card"><span className="spinner" /> Opening your workspace…</div></div>;

  async function createWorkspace(formData: FormData) {
    setBusy(true);
    setError('');
    try {
      const org = await api<{ id: string }>('/organisations', {
        method: 'POST',
        body: jsonBody({
          name: formData.get('name'),
          email: formData.get('email'),
          tradingName: formData.get('tradingName') || undefined,
          registrationNo: formData.get('registrationNo') || undefined,
          industry: formData.get('industry') || undefined,
          phone: formData.get('phone') || undefined,
          address: formData.get('address') || undefined,
        }),
      });
      await refresh();
      setActiveOrgId(org.id);
      router.replace('/workspace');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create workspace.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="onboarding-shell">
      <header className="onboarding-header"><Brand /></header>
      <section className="onboarding-card">
        <div className="onboarding-icon"><Building2 size={20} /></div>
        <span className="section-kicker">Your Ayorshiftz workspace</span>
        <h1>Tell us about your organisation.</h1>
        <p className="onboarding-copy">This creates a private workspace for your company. Your data stays separate from every other organisation on Ayorshiftz.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form action={createWorkspace}>
          <div className="form-grid">
            <div className="form-section-title">Company details</div>
            <div className="field">
              <label htmlFor="name">Registered or trading name</label>
              <input id="name" name="name" className="input" placeholder="e.g. Northline Security" required minLength={2} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="tradingName">Trading name <span className="optional-label">Optional</span></label>
              <input id="tradingName" name="tradingName" className="input" placeholder="If different from registered name" maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="email">Business email</label>
              <input id="email" name="email" type="email" className="input" placeholder="operations@company.co.uk" required />
            </div>
            <div className="field">
              <label htmlFor="registrationNo">Company number <span className="optional-label">Optional</span></label>
              <input id="registrationNo" name="registrationNo" className="input" placeholder="Companies House number" maxLength={40} />
            </div>
            <div className="field">
              <label htmlFor="industry">Industry</label>
              <select id="industry" name="industry" className="select" defaultValue="">
                <option value="">Choose an industry</option>
                <option>Security</option><option>Event staffing</option><option>Facilities management</option><option>Recruitment</option><option>Other</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="phone">Business phone <span className="optional-label">Optional</span></label>
              <input id="phone" name="phone" className="input" type="tel" placeholder="+44" />
            </div>
            <div className="field form-span">
              <label htmlFor="address">Registered address <span className="optional-label">Optional</span></label>
              <input id="address" name="address" className="input" placeholder="Street, town, postcode" />
            </div>
          </div>
          <div className="onboarding-bottom">
            <p>Your workspace starts with a 14-day trial. You can invite your team after setup.</p>
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? <><span className="spinner" /> Creating…</> : <>Create workspace <ArrowRight size={14} /></>}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
