-- Break tracking for attendance events.
ALTER TYPE "AttendanceType" ADD VALUE IF NOT EXISTS 'BREAK_START';
ALTER TYPE "AttendanceType" ADD VALUE IF NOT EXISTS 'BREAK_END';
