import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const COOKIE_NAME = 'ayor_session';
const API_URL = process.env.API_URL?.replace(/\/$/, '');
const COOKIE_TTL = 60 * 60;

type AuthResponse = {
  accessToken: string;
  user: { id: string; email: string; fullName: string; platformAdmin: boolean };
};

function unavailable() {
  return NextResponse.json({ message: 'Ayorshiftz API is not configured.' }, { status: 503 });
}

export async function GET() {
  if (!API_URL) return unavailable();
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ signedIn: false }, { headers: { 'Cache-Control': 'no-store' } });

  const upstream = await fetch(`${API_URL}/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream) return NextResponse.json({ message: 'Could not reach Ayorshiftz API.' }, { status: 502 });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const response = NextResponse.json(data, { status: upstream.status });
    if (upstream.status === 401) response.cookies.delete(COOKIE_NAME);
    return response;
  }
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!API_URL) return unavailable();
  const input = (await request.json().catch(() => null)) as
    | { mode?: 'login' | 'register'; email?: string; password?: string; fullName?: string; phone?: string }
    | null;
  if (!input || (input.mode !== 'login' && input.mode !== 'register')) {
    return NextResponse.json({ message: 'Choose login or register.' }, { status: 400 });
  }

  const endpoint = input.mode === 'register' ? 'register' : 'login';
  const body =
    input.mode === 'register'
      ? { email: input.email, password: input.password, fullName: input.fullName, phone: input.phone }
      : { email: input.email, password: input.password };

  const upstream = await fetch(`${API_URL}/v1/auth/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream) return NextResponse.json({ message: 'Could not reach Ayorshiftz API.' }, { status: 502 });
  const data = (await upstream.json().catch(() => ({}))) as Partial<AuthResponse> & { message?: string | string[] };
  if (!upstream.ok || !data.accessToken || !data.user) {
    return NextResponse.json(data, { status: upstream.status || 502 });
  }

  const jar = await cookies();
  jar.set(COOKIE_NAME, data.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_TTL,
  });

  return NextResponse.json({ user: data.user }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
