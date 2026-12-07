import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AssistantService } from './assistant.service';
import { createLlmClient, LLM } from './llm';

@Module({
  controllers: [AiController],
  providers: [AssistantService, { provide: LLM, useFactory: createLlmClient }],
})
export class AiModule {}
