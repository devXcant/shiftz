'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Brand } from '@/components/brand';
import { useSession } from '@/components/session-provider';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const { authenticate } = useSession();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isRegister = mode === 'register';

  async function submit(formData: FormData) {
    setError('');
    setBusy(true);
    try {
      const signedIn = await authenticate({
        mode,
        fullName: formData.get('fullName'),
        email: formData.get('email'),
        password: formData.get('password'),
      });
      router.replace(
        isRegister
          ? '/onboarding'
          : signedIn?.user.platformAdmin && signedIn.organisations.length === 0
            ? '/platform'
            : '/workspace',
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-side">
        <Brand />
        <div className="auth-promise">
          <div className="eyebrow"><span className="eyebrow-dot" /> PEOPLE. PLACES. PLAN.</div>
          <h1>{isRegister ? 'Make the work run smoother.' : 'Welcome back to the operation.'}</h1>
          <p>
            {isRegister
              ? 'A clear home for your teams, sites and shifts—built around how workforce operations actually work.'
              : 'Your sites, your teams and today’s plan are ready when you are.'}
          </p>
        </div>
        <div className="auth-foot">AYORSHIFTZ · WORKFORCE OPERATIONS</div>
      </section>
      <section className="auth-panel">
        <div className="auth-form">
          <div className="auth-brand-mobile"><Brand /></div>
          <Link className="auth-back" href="/"><ArrowLeft size={13} /> Back to Ayorshiftz</Link>
          <h2>{isRegister ? 'Create your account' : 'Sign in'}</h2>
          <p className="form-intro">
            {isRegister ? 'Start with your own account, then create your organisation workspace.' : 'Use your Ayorshiftz account to continue.'}
          </p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <form action={submit}>
            {isRegister && (
              <div className="field">
                <label htmlFor="fullName">Your name</label>
                <input className="input" id="fullName" name="fullName" placeholder="e.g. Alex Morgan" autoComplete="name" required minLength={2} maxLength={120} />
              </div>
            )}
            <div className="field">
              <label htmlFor="email">Work email</label>
              <input className="input" id="email" name="email" placeholder="you@company.co.uk" type="email" autoComplete="email" required />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  id="password"
                  name="password"
                  placeholder={isRegister ? 'At least 10 characters' : 'Enter your password'}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  minLength={isRegister ? 10 : 1}
                  maxLength={128}
                  style={{ paddingRight: 42 }}
                />
                <button type="button" className="icon-button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} style={{ position: 'absolute', right: 4, top: 5 }}>
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            {isRegister && (
              <div className="auth-assurance"><ShieldCheck size={14} /> Your organisation’s data stays separate from every other workspace.</div>
            )}
            <button className="button button-primary auth-submit" type="submit" disabled={busy}>
              {busy ? <><span className="spinner" /> Working…</> : <>{isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={14} /></>}
            </button>
          </form>
          <p className="form-note">
            {isRegister ? <>Already have an account? <Link href="/login">Sign in</Link></> : <>New to Ayorshiftz? <Link href="/register">Create an account</Link></>}
          </p>
        </div>
      </section>
    </main>
  );
}
