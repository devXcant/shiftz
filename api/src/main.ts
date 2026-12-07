import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { initSentry } from './observability/sentry';

async function bootstrap(): Promise<void> {
  initSentry();
  // rawBody keeps the unparsed payload for Stripe webhook signature verification.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 4000));
}

bootstrap();
