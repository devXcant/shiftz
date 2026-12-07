import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Tenant, TenantContext } from '../common/decorators';
import { parse } from '../common/validation';
import { AssistantService } from './assistant.service';

const querySchema = z.object({ question: z.string().trim().min(3).max(500) });

/** Read-only assistant. Each answer is limited to what the caller's role may see. */
@Controller('orgs/:orgId/assistant')
export class AiController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('query')
  @HttpCode(200)
  query(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    const { question } = parse(querySchema, body);
    return this.assistant.ask(tenant, question);
  }
}
