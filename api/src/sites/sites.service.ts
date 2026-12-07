import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateSiteInput {
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  geofenceMetres?: number;
  instructions?: string;
  clientId?: string;
}

@Injectable()
export class SitesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private ctx(tenant: TenantContext) {
    return { orgId: tenant.organisationId, userId: tenant.userId };
  }

  async createSite(tenant: TenantContext, input: CreateSiteInput) {
    const hasLat = input.latitude !== undefined;
    const hasLon = input.longitude !== undefined;
    if (hasLat !== hasLon) throw new BadRequestException('Provide both latitude and longitude, or neither');

    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      if (input.clientId) {
        const client = await tx.client.findUnique({ where: { id: input.clientId }, select: { id: true } });
        if (!client) throw new BadRequestException('Client not found in this organisation');
      }
      const site = await tx.site.create({
        data: {
          organisationId: tenant.organisationId,
          name: input.name.trim(),
          address: input.address ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          geofenceMetres: input.geofenceMetres ?? 150,
          instructions: input.instructions ?? null,
          clientId: input.clientId ?? null,
        },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'site.created',
        entityType: 'site',
        entityId: site.id,
      });
      return site;
    });
  }

  async listSites(tenant: TenantContext) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.site.findMany({ orderBy: { name: 'asc' }, include: { client: { select: { id: true, name: true } } } }),
    );
  }

  async createClient(tenant: TenantContext, input: { name: string; email?: string }) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.client.create({
        data: { organisationId: tenant.organisationId, name: input.name.trim(), email: input.email ?? null },
      }),
    );
  }

  async assignEmployee(tenant: TenantContext, siteId: string, employeeId: string) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const [site, employee] = await Promise.all([
        tx.site.findUnique({ where: { id: siteId }, select: { id: true } }),
        tx.employee.findUnique({ where: { id: employeeId }, select: { id: true } }),
      ]);
      if (!site || !employee) throw new NotFoundException('Site or employee not found');
      try {
        return await tx.employeeSite.create({
          data: { organisationId: tenant.organisationId, siteId, employeeId },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictException('Employee is already assigned to this site');
        }
        throw err;
      }
    });
  }
}
