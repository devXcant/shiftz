import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL?.replace(/\/$/, '');
const COOKIE_NAME = 'ayor_session';
type Context = { params: Promise<{ code: string }> };

function validCode(value: string) {
  return /^[A-Z0-9]{6,24}$/i.test(value);
}

export async function GET(_request: Request, { params }: Context) {
  if (!API_URL) return NextResponse.json({ message: 'Ayorshiftz API is not configured.' }, { status: 503 });
  const { code } = await params;
  if (!validCode(code)) return NextResponse.json({ message: 'This invitation link is not valid.' }, { status: 404 });
  const upstream = await fetch(`${API_URL}/v1/join/${encodeURIComponent(code)}`, { cache: 'no-store' }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: 'Could not reach Ayorshiftz API.' }, { status: 502 });
  return NextResponse.json(await upstream.json().catch(() => ({})), { status: upstream.status });
}

export async function POST(request: Request, { params }: Context) {
  if (!API_URL) return NextResponse.json({ message: 'Ayorshiftz API is not configured.' }, { status: 503 });
  const { code } = await params;
  if (!validCode(code)) return NextResponse.json({ message: 'This invitation link is not valid.' }, { status: 404 });
  const body = await request.json().catch(() => null);
  const upstream = await fetch(`${API_URL}/v1/join/${encodeURIComponent(code)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: 'Could not reach Ayorshiftz API.' }, { status: 502 });
  const data = (await upstream.json().catch(() => ({}))) as { accessToken?: string; [key: string]: unknown };
  if (!upstream.ok || !data.accessToken) return NextResponse.json(data, { status: upstream.status });
  const jar = await cookies();
  jar.set(COOKIE_NAME, data.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60,
  });
  const safeData = { ...data };
  delete safeData.accessToken;
  return NextResponse.json(safeData, { headers: { 'Cache-Control': 'no-store' } });
}
