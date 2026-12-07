import { activeEmployeeOf, createHarness, createOrg, registerUser, TestHarness, TestUser } from './helpers';
import { ChatMessage, LlmClient } from '../src/ai/llm';

class RecordingLlm implements LlmClient {
  readonly model = 'qwen3.5-test';
  prompts: ChatMessage[][] = [];
  constructor(private readonly reply: string | Error = 'Canned answer.') {}
  async chat(messages: ChatMessage[]): Promise<string> {
    this.prompts.push(messages);
    if (this.reply instanceof Error) throw this.reply;
    return this.reply;
  }
}

describe('AI assistant', () => {
  let h: TestHarness;
  let ownerA: TestUser;
  let ownerB: TestUser;
  let orgA: { id: string };
  let orgB: { id: string };
  let workerA: TestUser;

  beforeAll(async () => {
    h = await createHarness();
    ownerA = await registerUser(h, 'ai-ownerA');
    ownerB = await registerUser(h, 'ai-ownerB');
    orgA = await createOrg(h, ownerA, 'Alpha Guard');
    orgB = await createOrg(h, ownerB, 'Beta Guard');
    workerA = (await activeEmployeeOf(h, orgA.id, ownerA, 'ai-worker')).user;
    await activeEmployeeOf(h, orgA.id, ownerA, 'ai-second');
    await h.prisma.withContext({ orgId: orgA.id }, async (tx) => {
      const emp = await tx.employee.findFirstOrThrow({ where: { organisationId: orgA.id, email: workerA.email } });
      await tx.employee.update({ where: { id: emp.id }, data: { siaExpiresOn: new Date(Date.now() + 10 * 86400_000) } });
    });
  });

  afterAll(() => h.close());

  async function ask(token: string, orgId: string, question: string) {
    return h.call('post', `/orgs/${orgId}/assistant/query`, token, { question });
  }

  it('answers an allowed question from live tenant data, without a model when none is configured', async () => {
    const res = await ask(ownerA.token, orgA.id, 'How many active employees do we have?');
    expect(res.status).toBe(200);
    expect(res.body.intent).toBe('active_employees');
    expect(res.body.aiGenerated).toBe(false);
    expect(res.body.data.activeEmployees).toBe(2);
    expect(res.body.answer).toBe('There are 2 active employees.');
  });

  it('shows each organisation only its own figures', async () => {
    const res = await ask(ownerB.token, orgB.id, 'How many active employees are there?');
    expect(res.body.data.activeEmployees).toBe(0);
  });

  it('denies questions the caller\'s role cannot answer, and returns no data', async () => {
    const res = await ask(workerA.token, orgA.id, 'Which SIA licences are expiring?');
    expect(res.status).toBe(200);
    expect(res.body.intent).toBe('denied');
    expect(res.body.data).toBeNull();
    expect(JSON.stringify(res.body)).not.toMatch(/ai-worker|ai-second/i);
  });

  it('lists the supported questions when it does not recognise the request, without calling the model', async () => {
    const res = await ask(ownerA.token, orgA.id, 'Write me a poem about rivers');
    expect(res.body.intent).toBe('unknown');
    expect(res.body.answer).toContain('active employees');
  });

  it('records each assistant query in the audit log without storing the question text', async () => {
    await ask(ownerA.token, orgA.id, 'How many active employees?');
    const audit = await h.call('get', `/orgs/${orgA.id}/audit?limit=50`, ownerA.token);
    const entries = audit.body.filter((r: { action: string }) => r.action === 'ai.query');
    expect(entries.length).toBeGreaterThan(0);
    expect(JSON.stringify(entries)).not.toContain('How many active');
  });

  it('requires organisation membership to use the assistant', async () => {
    const res = await ask(ownerB.token, orgA.id, 'How many active employees?');
    expect(res.status).toBe(403);
  });
});

describe('AI assistant with a model', () => {
  it('passes only the authorised, already-filtered data to the model and returns its answer', async () => {
    const llm = new RecordingLlm('Two active employees are on the books.');
    const h = await createHarness({ llm });
    try {
      const owner = await registerUser(h, 'llm-owner');
      const org = await createOrg(h, owner, 'Model Guard');
      await activeEmployeeOf(h, org.id, owner, 'llm-one');
      const res = await h.call('post', `/orgs/${org.id}/assistant/query`, owner.token, {
        question: 'How many active staff?',
      });
      expect(res.body.aiGenerated).toBe(true);
      expect(res.body.answer).toBe('Two active employees are on the books.');
      const userMessage = llm.prompts[0].find((m) => m.role === 'user')!.content;
      expect(userMessage).toContain('{"activeEmployees":1}');
      expect(JSON.stringify(llm.prompts[0])).not.toContain('Model Guard');
    } finally {
      await h.close();
    }
  });

  it('falls back to the plain figure, and says so, when the model fails', async () => {
    const h = await createHarness({ llm: new RecordingLlm(new Error('model offline')) });
    try {
      const owner = await registerUser(h, 'llm-down');
      const org = await createOrg(h, owner, 'Down Guard');
      const res = await h.call('post', `/orgs/${org.id}/assistant/query`, owner.token, {
        question: 'How many active employees?',
      });
      expect(res.status).toBe(200);
      expect(res.body.aiGenerated).toBe(false);
      expect(res.body.answer).toContain('unavailable');
      expect(res.body.answer).toContain('There are 0 active employees.');
    } finally {
      await h.close();
    }
  });
});
