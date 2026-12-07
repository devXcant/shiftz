import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'ayor_session';
const API_URL = process.env.API_URL?.replace(/\/$/, '');
async function forward(request: NextRequest, path: string[]) {
  if (!API_URL) return NextResponse.json({ message: 'Ayorshiftz API is not configured.' }, { status: 503 });

  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const pathname = path.map((segment) => encodeURIComponent(segment)).join('/');
  const url = `${API_URL}/v1/${pathname}${request.nextUrl.search}`;
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  if (token) headers.set('authorization', `Bearer ${token}`);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const upstream = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    cache: 'no-store',
    redirect: 'manual',
  }).catch(() => null);

  if (!upstream) return NextResponse.json({ message: 'Could not reach Ayorshiftz API.' }, { status: 502 });
  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) responseHeaders.set('content-type', upstreamType);
  responseHeaders.set('Cache-Control', 'no-store');
  const body = await upstream.arrayBuffer();
  return new NextResponse(body, { status: upstream.status, headers: responseHeaders });
}

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  return forward(request, (await params).path);
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return forward(request, (await params).path);
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return forward(request, (await params).path);
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  return forward(request, (await params).path);
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  return forward(request, (await params).path);
}
