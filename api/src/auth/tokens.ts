import jwt from 'jsonwebtoken';

export function issueAccessToken(userId: string): string {
  const secret = requireSecret();
  const expiresIn = Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 3600);
  return jwt.sign({ sub: userId }, secret, { expiresIn, algorithm: 'HS256' });
}

export function verifyAccessToken(token: string): { sub: string } {
  const payload = jwt.verify(token, requireSecret(), { algorithms: ['HS256'] });
  if (typeof payload !== 'object' || typeof payload.sub !== 'string') throw new Error('Invalid token');
  return { sub: payload.sub };
}

function requireSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters');
  return secret;
}
