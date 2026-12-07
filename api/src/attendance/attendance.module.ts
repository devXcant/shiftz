import { Module } from '@nestjs/common';
import { AttendanceController, TimesheetsController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  controllers: [AttendanceController, TimesheetsController],
  providers: [AttendanceService],
})
export class AttendanceModule {}
