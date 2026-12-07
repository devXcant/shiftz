import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { Sentry, isSentryEnabled } from '../observability/sentry';

/**
 * Expected HTTP errors keep their normal response. Anything unexpected is reported to Sentry
 * (when configured) and returned to the client as a generic 500 with no internal details.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const payload = typeof body === 'string' ? { statusCode: exception.getStatus(), message: body } : body;
      res.status(exception.getStatus()).json(payload);
      return;
    }
    this.logger.error((exception as Error)?.message ?? 'Unknown error', (exception as Error)?.stack);
    if (isSentryEnabled()) Sentry.captureException(exception);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, message: 'Internal server error' });
  }
}
