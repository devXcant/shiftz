import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { hashPassword, verifyPassword } from './password';
import { issueAccessToken } from './tokens';

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailService) {}

  async register(input: RegisterInput) {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await hashPassword(input.password);
    const user = await this.prisma.user.create({
      data: { email, passwordHash, fullName: input.fullName.trim(), phone: input.phone ?? null },
    });
    return { user: publicUser(user), accessToken: issueAccessToken(user.id) };
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const ok = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !ok) throw new UnauthorizedException('Email or password is incorrect');
    return { user: publicUser(user), accessToken: issueAccessToken(user.id) };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const memberships = await this.prisma.withContext({ userId }, (tx) =>
      tx.membership.findMany({
        where: { userId },
        include: { organisation: { select: { id: true, name: true, slug: true, status: true, plan: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return {
      user: publicUser(user),
      organisations: memberships.map((m) => ({
        organisationId: m.organisation.id,
        name: m.organisation.name,
        slug: m.organisation.slug,
        status: m.organisation.status,
        roles: m.roles,
        membershipStatus: m.status,
      })),
    };
  }
}

export function publicUser(user: { id: string; email: string; fullName: string; phone: string | null; platformAdmin: boolean }) {
  return { id: user.id, email: user.email, fullName: user.fullName, phone: user.phone, platformAdmin: user.platformAdmin };
}
