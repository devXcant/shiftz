import type { SQLiteDatabase } from 'expo-sqlite';
import type { AttendancePayload } from './types';

export interface QueuedAttendance {
  id: string;
  organisationId: string;
  event: AttendancePayload;
  createdAt: string;
}

export async function initialiseAttendanceQueue(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS pending_attendance (
      id TEXT PRIMARY KEY NOT NULL,
      organisation_id TEXT NOT NULL,
      event_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pending_attendance_org_idx
      ON pending_attendance (organisation_id, created_at);
  `);
}

/** Queue only the minimum event fields. GPS is deliberately never persisted offline. */
export async function queueAttendance(
  db: SQLiteDatabase,
  organisationId: string,
  event: AttendancePayload,
): Promise<void> {
  const { location: _location, ...minimum } = event;
  await db.runAsync(
    'INSERT OR IGNORE INTO pending_attendance (id, organisation_id, event_json, created_at) VALUES (?, ?, ?, ?)',
    event.clientEventId,
    organisationId,
    JSON.stringify({ ...minimum, offline: true }),
    new Date().toISOString(),
  );
}

export async function readQueuedAttendance(db: SQLiteDatabase, organisationId: string): Promise<QueuedAttendance[]> {
  const rows = await db.getAllAsync<{ id: string; organisation_id: string; event_json: string; created_at: string }>(
    'SELECT id, organisation_id, event_json, created_at FROM pending_attendance WHERE organisation_id = ? ORDER BY created_at ASC',
    organisationId,
  );
  return rows.map((row) => ({
    id: row.id,
    organisationId: row.organisation_id,
    event: JSON.parse(row.event_json) as AttendancePayload,
    createdAt: row.created_at,
  }));
}

export async function removeQueuedAttendance(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM pending_attendance WHERE id = ?', id);
}

export async function queueCount(db: SQLiteDatabase, organisationId: string): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM pending_attendance WHERE organisation_id = ?',
    organisationId,
  );
  return row?.count ?? 0;
}
