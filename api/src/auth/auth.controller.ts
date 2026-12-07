import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, AuthUser, Public } from '../common/decorators';
import { RateLimit } from '../common/rate-limit';
import { parse } from '../common/validation';
import { AuthService } from './auth.service';

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  fullName: z.string().min(2).max(120),
  phone: z.string().max(32).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @RateLimit(50, 3600)
  @Post('register')
  register(@Body() body: unknown) {
    return this.auth.register(parse(registerSchema, body));
  }

  @Public()
  @RateLimit(10, 900)
  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    const { email, password } = parse(loginSchema, body);
    return this.auth.login(email, password);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
