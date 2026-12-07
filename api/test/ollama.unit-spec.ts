import { OllamaClient } from '../src/ai/llm';

describe('Ollama provider', () => {
  it('posts a non-streaming chat request and returns the answer text', async () => {
    const calls: { url: string; body: any }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ message: { role: 'assistant', content: ' Two staff are active. ' } }), { status: 200 });
    }) as unknown as typeof fetch;

    const client = new OllamaClient('http://ollama.internal:11434/', 'qwen3.5', fakeFetch);
    const answer = await client.chat([{ role: 'user', content: 'hi' }]);

    expect(answer).toBe('Two staff are active.');
    expect(calls[0].url).toBe('http://ollama.internal:11434/api/chat');
    expect(calls[0].body).toMatchObject({ model: 'qwen3.5', stream: false, think: false });
  });

  it('throws on server errors so the assistant can fall back', async () => {
    const fakeFetch = (async () => new Response('model not found', { status: 404 })) as unknown as typeof fetch;
    const client = new OllamaClient('http://localhost:11434', 'missing', fakeFetch);
    await expect(client.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow(/404/);
  });

  it('throws on an empty answer', async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ message: { content: '  ' } }), { status: 200 })) as unknown as typeof fetch;
    await expect(new OllamaClient('http://x', 'm', fakeFetch).chat([{ role: 'user', content: 'hi' }])).rejects.toThrow(/empty/);
  });
});
