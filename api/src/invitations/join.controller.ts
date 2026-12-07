import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Public } from '../common/decorators';
import { parse } from '../common/validation';
import { RateLimit } from '../common/rate-limit';
import { InvitationsService } from './invitations.service';
import { z } from 'zod';

const joinSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(254),
  password: z.string().min(10).max(128).optional(),
  phone: z.string().max(32).optional(),
});

/** Public company registration links, e.g. /v1/join/ABC123. */
@Controller('join')
export class JoinController {
  constructor(private readonly invitations: InvitationsService) {}

  @Public()
  @Get(':code')
  describe(@Param('code') code: string) {
    return this.invitations.describe(code.toUpperCase());
  }

  @Public()
  @RateLimit(60, 900)
  @Post(':code')
  @HttpCode(201)
  accept(@Param('code') code: string, @Body() body: unknown) {
    return this.invitations.accept(code.toUpperCase(), parse(joinSchema, body));
  }
}
