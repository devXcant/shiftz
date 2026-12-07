export type EmailTemplate =
  | 'account.welcome'
  | 'organisation.registered'
  | 'application.received'
  | 'application.hr_notice'
  | 'application.approved'
  | 'application.rejected'
  | 'shift.assigned'
  | 'attendance.late'
  | 'employee.status_changed'
  | 'billing.activated'
  | 'billing.payment_failed'
  | 'billing.cancelled';

export interface RenderInput {
  subject: string;
  html: string;
}

export interface BrandingInput {
  orgName: string;
  brandColour?: string | null;
}

type Data = Record<string, string>;

interface TemplateDef {
  subject: (d: Data) => string;
  paragraphs: (d: Data) => string[];
}

const TEMPLATES: Record<EmailTemplate, TemplateDef> = {
  'account.welcome': {
    subject: () => 'Welcome to Ayorshiftz',
    paragraphs: (d) => [`Hello ${d.name}, your Ayorshiftz account has been created.`],
  },
  'organisation.registered': {
    subject: (d) => `${d.orgName} is registered on Ayorshiftz`,
    paragraphs: (d) => [
      `Your workspace for ${d.orgName} is ready. Your free trial runs until ${d.trialEndsAt}.`,
      `Next steps: configure your sites, invite HR and recruitment staff, and import your employees.`,
    ],
  },
  'application.received': {
    subject: (d) => `Application received: ${d.orgName}`,
    paragraphs: (d) => [
      `Hello ${d.name}, thank you for registering your interest with ${d.orgName}.`,
      `Your application has been received. The team will review it and contact you if anything else is needed.`,
    ],
  },
  'application.hr_notice': {
    subject: (d) => `New applicant for ${d.orgName}: ${d.name}`,
    paragraphs: (d) => [
      `${d.name} (${d.email}) has registered through a ${d.orgName} invitation link and is awaiting approval.`,
      `Review the applicant in the Ayorshiftz recruitment area.`,
    ],
  },
  'application.approved': {
    subject: (d) => `You have been approved by ${d.orgName}`,
    paragraphs: (d) => [
      `Hello ${d.name}, your application with ${d.orgName} has been approved.`,
      `Sign in to Ayorshiftz to complete your onboarding.`,
    ],
  },
  'application.rejected': {
    subject: (d) => `Update on your application to ${d.orgName}`,
    paragraphs: (d) => [`Hello ${d.name}, unfortunately ${d.orgName} is unable to progress your application at this time.`],
  },
  'shift.assigned': {
    subject: (d) => `New shift assigned: ${d.title}`,
    paragraphs: (d) => [
      `Hello ${d.name}, you have been assigned to ${d.title} at ${d.siteName}.`,
      `Starts: ${d.startsAt}. Ends: ${d.endsAt}.`,
    ],
  },
  'attendance.late': {
    subject: (d) => `Late arrival recorded: ${d.title}`,
    paragraphs: (d) => [
      `Hello ${d.name}, our records show a clock-in for ${d.title} after the scheduled start time (${d.startsAt}).`,
      `If this is incorrect, please contact your supervisor to request a correction.`,
    ],
  },
  'billing.activated': {
    subject: (d) => `Your ${d.plan} subscription is active`,
    paragraphs: (d) => [`Thank you. Your ${d.orgName} subscription to the ${d.plan} plan is active.`],
  },
  'billing.payment_failed': {
    subject: (d) => `Payment failed for ${d.orgName}`,
    paragraphs: (d) => [
      `We could not take the latest subscription payment for ${d.orgName}.`,
      `Your data is safe. Please update your payment details in Ayorshiftz to avoid interruption.`,
    ],
  },
  'billing.cancelled': {
    subject: (d) => `Your Ayorshiftz subscription has ended`,
    paragraphs: (d) => [`The subscription for ${d.orgName} has ended. Your data is kept and can be restored by resubscribing.`],
  },
  'employee.status_changed': {
    subject: (d) => `Your employment status has changed`,
    paragraphs: (d) => [`Hello ${d.name}, your status at ${d.orgName} is now: ${d.status}.`],
  },
};

const DEFAULT_COLOUR = '#0B1F3A';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEmail(template: EmailTemplate, data: Data, branding: BrandingInput): RenderInput {
  const def = TEMPLATES[template];
  const colour = branding.brandColour && /^#[0-9a-fA-F]{6}$/.test(branding.brandColour) ? branding.brandColour : DEFAULT_COLOUR;
  const safe: Data = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, escapeHtml(v)]));
  const subject = def.subject(data);
  const body = def
    .paragraphs(safe)
    .map((p) => `<p style="margin:0 0 16px;line-height:1.5">${p}</p>`)
    .join('');
  const html = `<!doctype html>
<html><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:${colour};color:#ffffff;padding:20px 24px;font-size:18px;font-weight:bold">${escapeHtml(branding.orgName)}</td></tr>
<tr><td style="padding:24px">${body}</td></tr>
<tr><td style="padding:16px 24px;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb">
Sent via Ayorshiftz on behalf of ${escapeHtml(branding.orgName)}.
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html };
}
