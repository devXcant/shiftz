import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { EMAIL_PROVIDER, EmailProvider } from '../src/email/providers';
import { STRIPE } from '../src/billing/stripe.provider';
import { LLM, LlmClient } from '../src/ai/llm';

export const PASSWORD = 'correct-horse-battery-1';

export function uniq(): string {
  return randomBytes(4).toString('hex');
}

export interface TestHarness {
  app: INestApplication;
  prisma: PrismaService;
  call: (method: 'get' | 'post' | 'patch' | 'delete', path: string, token?: string, body?: unknown) => Promise<{ status: number; body: any }>;
  close: () => Promise<void>;
}

export async function createHarness(
  options: { emailProvider?: EmailProvider; stripe?: unknown; llm?: LlmClient | null } = {},
): Promise<TestHarness> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.emailProvider) builder.overrideProvider(EMAIL_PROVIDER).useValue(options.emailProvider);
  if (options.stripe !== undefined) builder.overrideProvider(STRIPE).useValue(options.stripe);
  builder.overrideProvider(LLM).useValue(options.llm ?? null);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: process.env.TEST_LOGS ? ['error'] : false, rawBody: true });
  app.setGlobalPrefix('v1');
  await app.init();
  const server = app.getHttpServer();

  const call: TestHarness['call'] = async (method, path, token, body) => {
    let req = request(server)[method](`/v1${path}`);
    if (token) req = req.set('Authorization', `Bearer ${token}`);
    if (body !== undefined) req = req.send(body as object);
    const res = await req;
    return { status: res.status, body: res.body };
  };

  return {
    app,
    prisma: app.get(PrismaService),
    call,
    close: () => app.close(),
  };
}

export interface TestUser {
  id: string;
  email: string;
  token: string;
}

export async function registerUser(h: TestHarness, label = 'user'): Promise<TestUser> {
  const email = `${label}-${uniq()}@example.test`;
  const res = await h.call('post', '/auth/register', undefined, {
    email,
    password: PASSWORD,
    fullName: `Test ${label}`,
  });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { id: res.body.user.id, email, token: res.body.accessToken };
}

export async function createOrg(h: TestHarness, owner: TestUser, name = 'Test Org') {
  const res = await h.call('post', '/organisations', owner.token, {
    name,
    slug: `${name.toLowerCase().replace(/[^a-z]+/g, '-').slice(0, 20)}-${uniq()}`,
    email: `ops-${uniq()}@example.test`,
    industry: 'Security',
  });
  if (res.status !== 201) throw new Error(`create org failed: ${JSON.stringify(res.body)}`);
  return res.body as { id: string; name: string; slug: string };
}

/** Owner creates an invitation and a new user joins through it. Returns the joined user and membership id. */
export async function joinViaInvitation(
  h: TestHarness,
  orgId: string,
  inviter: TestUser,
  roles: string[],
  label = 'joiner',
  extra: { siteId?: string; maxUses?: number; expiresInHours?: number } = {},
): Promise<{ user: TestUser; membershipId: string; membershipStatus: string; inviteCode: string }> {
  const inv = await h.call('post', `/orgs/${orgId}/invitations`, inviter.token, { roles, ...extra });
  if (inv.status !== 201) throw new Error(`invite failed: ${JSON.stringify(inv.body)}`);
  const email = `${label}-${uniq()}@example.test`;
  const join = await h.call('post', `/join/${inv.body.code}`, undefined, {
    fullName: `Jo ${label}`,
    email,
    password: PASSWORD,
  });
  if (join.status !== 201) throw new Error(`join failed: ${JSON.stringify(join.body)}`);
  return {
    user: { id: '', email, token: join.body.accessToken },
    membershipId: join.body.membershipId,
    membershipStatus: join.body.membershipStatus,
    inviteCode: inv.body.code,
  };
}

export async function activeEmployeeOf(h: TestHarness, orgId: string, owner: TestUser, label: string, roles = ['WORKER']) {
  const { user, membershipId, membershipStatus } = await joinViaInvitation(h, orgId, owner, roles, label);
  if (membershipStatus === 'PENDING_APPROVAL') {
    const approved = await h.call('post', `/orgs/${orgId}/memberships/${membershipId}/approve`, owner.token);
    if (approved.status !== 201 && approved.status !== 200) throw new Error(`approve failed: ${JSON.stringify(approved.body)}`);
  }
  const emp = await h.prisma.withContext({ orgId }, (tx) => tx.employee.findUniqueOrThrow({ where: { membershipId } }));
  await h.call('patch', `/orgs/${orgId}/employees/${emp.id}`, owner.token, { status: 'ACTIVE' });
  return { user, membershipId, employeeId: emp.id };
}
