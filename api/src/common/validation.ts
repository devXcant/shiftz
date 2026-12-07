import { BadRequestException } from '@nestjs/common';
import { z, ZodError } from 'zod';

export function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      message: 'Validation failed',
      issues: flattenIssues(result.error),
    });
  }
  return result.data;
}

function flattenIssues(error: ZodError) {
  return error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}
