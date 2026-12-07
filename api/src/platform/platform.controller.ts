import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { EmailStatus, OrgStatus, Plan } from '@prisma/client';
import { z } from 'zod';
import { AuditService } from '../common/audit';
import { AuthUser, CurrentUser } from '../common/decorators';
import { parse } from '../common/validation';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';

const orgUpdateSchema = z
  .object({
    status: z.nativeEnum(OrgStatus),
    plan: z.nativeEnum(Plan),
  })
  .partial();

/**
 * Ayorshiftz platform administration. These routes run in the system RLS context and
 * return counts and organisation metadata only. They never expose employee documents
 * or tenant communications.
 */
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  private assertPlatformAdmin(user: AuthUser): void {
    if (!user.platformAdmin) throw new ForbiddenException('Platform administrator access required');
  }

  @Get('organisations')
  async organisations(@CurrentUser() user: AuthUser) {
    this.assertPlatformAdmin(user);
    return this.prisma.withContext({ system: true }, (tx) =>
      tx.organisation.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          plan: true,
          trialEndsAt: true,
          createdAt: true,
          _count: { select: { memberships: true, employees: true } },
        },
      }),
    );
  }

  // Path parameter is deliberately not named :orgId: that name marks tenant-scoped routes.
  @Patch('organisations/:id')
  async updateOrganisation(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    this.assertPlatformAdmin(user);
    const input = parse(orgUpdateSchema, body);
    return this.prisma.withContext({ system: true }, async (tx) => {
      const updated = await tx.organisation.update({ where: { id }, data: input });
      await this.audit.record(tx, {
        organisationId: id,
        actorUserId: user.id,
        action: 'platform.organisation_updated',
        entityType: 'organisation',
        entityId: id,
        metadata: input,
      });
      return updated;
    });
  }

  @Get('email')
  async emails(@CurrentUser() user: AuthUser, @Query('status') status?: string) {
    this.assertPlatformAdmin(user);
    const parsed = status ? parse(z.nativeEnum(EmailStatus), status) : undefined;
    return this.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findMany({
        where: parsed ? { status: parsed } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
          id: true,
          organisationId: true,
          toAddress: true,
          template: true,
          subject: true,
          status: true,
          attempts: true,
          lastError: true,
          providerMessageId: true,
          sentAt: true,
          createdAt: true,
        },
      }),
    );
  }

  @Post('email/dispatch')
  dispatch(@CurrentUser() user: AuthUser) {
    this.assertPlatformAdmin(user);
    return this.email.dispatchDue();
  }
}
