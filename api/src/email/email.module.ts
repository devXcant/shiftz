import { Global, Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { EMAIL_PROVIDER, ResendEmailProvider, UnconfiguredEmailProvider } from './providers';

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      useFactory: () => {
        const key = process.env.RESEND_API_KEY;
        return key ? new ResendEmailProvider(key) : new UnconfiguredEmailProvider();
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
