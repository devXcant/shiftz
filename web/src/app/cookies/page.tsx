import { DraftNotice, PublicPageShell } from '@/components/public-page';

export default function CookiesPage() {
  return (
    <PublicPageShell kicker="Cookies" title="A clear approach to cookies." lead="The browser application uses a first-party session cookie to keep your Ayorshiftz sign-in available during your session.">
      <section className="legal-content">
        <DraftNotice />
        <h2>Authentication cookie</h2>
        <p>The web application stores the API access token in a Secure, HttpOnly, SameSite=Lax cookie. Client-side JavaScript cannot read this cookie. The cookie expires with the current API token; signing out clears it.</p>
        <h2>Analytics and advertising</h2>
        <p>No advertising or analytics cookies are currently configured in this web application. If that changes, the final cookie notice and consent controls must be updated before use.</p>
      </section>
    </PublicPageShell>
  );
}
