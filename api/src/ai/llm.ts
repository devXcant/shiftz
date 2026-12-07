export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmClient {
  readonly model: string;
  chat(messages: ChatMessage[]): Promise<string>;
}

export const LLM = Symbol('LLM');

/** Ollama adapter (local or self-hosted model server). Uses the non-streaming /api/chat endpoint. */
export class OllamaClient implements LlmClient {
  constructor(
    private readonly baseUrl: string,
    readonly model: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 60_000,
  ) {}

  async chat(messages: ChatMessage[]): Promise<string> {
    const res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: false,
        think: false,
        options: { temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Ollama responded ${res.status}: ${text.slice(0, 200)}`);
    const json = JSON.parse(text) as { message?: { content?: string } };
    const content = json.message?.content?.trim();
    if (!content) throw new Error('Ollama returned an empty answer');
    return content;
  }
}

export function createLlmClient(): LlmClient | null {
  const baseUrl = process.env.OLLAMA_BASE_URL;
  const model = process.env.OLLAMA_MODEL;
  return baseUrl && model ? new OllamaClient(baseUrl, model) : null;
}
