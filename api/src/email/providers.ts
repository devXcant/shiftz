export class EmailNotConfiguredError extends Error {
  constructor() {
    super('Email provider not configured (set RESEND_API_KEY)');
  }
}

export interface OutboundEmail {
  from: string;
  to: string;
  subject: string;
  html: string;
  idempotencyKey: string;
}

export interface EmailProvider {
  send(email: OutboundEmail): Promise<{ providerMessageId: string }>;
}

/**
 * Resend adapter. The message is only treated as sent when the provider returns an id;
 * any non-2xx response or network error is surfaced as a failure for retry.
 */
export class ResendEmailProvider implements EmailProvider {
  constructor(private readonly apiKey: string, private readonly fetchImpl: typeof fetch = fetch) {}

  async send(email: OutboundEmail): Promise<{ providerMessageId: string }> {
    const res = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({ from: email.from, to: [email.to], subject: email.subject, html: email.html }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Resend responded ${res.status}: ${text.slice(0, 300)}`);
    const json = JSON.parse(text) as { id?: string };
    if (!json.id) throw new Error('Resend response did not include a message id');
    return { providerMessageId: json.id };
  }
}

export class UnconfiguredEmailProvider implements EmailProvider {
  async send(): Promise<{ providerMessageId: string }> {
    throw new EmailNotConfiguredError();
  }
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
