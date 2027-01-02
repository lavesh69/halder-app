import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
import {
  recordTursoWrite,
  beginTursoTx,
  commitTursoTx,
  rollbackTursoTx,
} from './turso';
import {
  recordSupabaseWrite,
  beginSupabaseTx,
  commitSupabaseTx,
  rollbackSupabaseTx,
} from './supabaseSync';

let dbInstance: DatabaseSync | null = null;

export function getDatabase(): DatabaseSync {
  if (!dbInstance) {
    let dbPath = env.DB_PATH;

    // Support Vercel serverless writable storage (/tmp)
    if (process.env.VERCEL) {
      const tmpPath = path.join('/tmp', 'halder.db');
      if (!fs.existsSync(tmpPath)) {
        const sourcePath = path.resolve(process.cwd(), 'server', 'halder.db');
        if (fs.existsSync(sourcePath)) {
          try {
            fs.copyFileSync(sourcePath, tmpPath);
          } catch {
            // Ignore fallback copy error
          }
        }
      }
      dbPath = tmpPath;
    }

    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    dbInstance = new DatabaseSync(dbPath);
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA synchronous = NORMAL;');
    dbInstance.exec('PRAGMA cache_size = -64000;');
    dbInstance.exec('PRAGMA mmap_size = 268435456;');
    dbInstance.exec('PRAGMA temp_store = MEMORY;');
    dbInstance.exec('PRAGMA busy_timeout = 10000;');
  }
  return dbInstance;
}

type DbParam = string | number | null | boolean | Buffer;

function toSqliteParams(params: DbParam[]): SQLInputValue[] {
  return params.map((p): SQLInputValue => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

// Legacy users.phone is UNIQUE NOT NULL. Missing contacts use a non-dialable
// per-account key on disk, never a randomly assigned person's number.
export function missingPhone(userId: string) {
  return 'unset:' + userId;
}

function normalizeContact(row: Record<string, unknown> | undefined) {
  if (!row) return row;
  for (const key of Object.keys(row)) {
    if ((key === 'phone' || key.endsWith('_phone')) && typeof row[key] === 'string' && row[key].startsWith('unset:')) {
      row[key] = '';
    }
  }
  return row;
}

export class Database {
  static getDB(): DatabaseSync {
    return getDatabase();
  }

  static query<T = any>(sql: string, params: DbParam[] = []): T[] {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    return stmt.all(...toSqliteParams(params)).map(normalizeContact) as T[];
  }

  static get<T = any>(sql: string, params: DbParam[] = []): T | undefined {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    return normalizeContact(stmt.get(...toSqliteParams(params))) as T | undefined;
  }

  static run(
    sql: string,
    params: DbParam[] = []
  ): { changes: number | bigint; lastInsertRowid: number | bigint } {
    const db = getDatabase();
    const stmt = db.prepare(sql);
    const result = stmt.run(...toSqliteParams(params));
    recordSupabaseWrite(sql);
    recordTursoWrite(sql, params);
    return result;
  }

  private static inTransaction = false;

  static transaction<T>(callback: () => T): T {
    if (Database.inTransaction) {
      return callback();
    }
    const db = getDatabase();
    Database.inTransaction = true;
    db.exec('BEGIN IMMEDIATE TRANSACTION;');
    beginSupabaseTx();
    beginTursoTx();
    try {
      const result = callback();
      db.exec('COMMIT;');
      commitSupabaseTx();
      commitTursoTx();
      return result;
    } catch (error) {
      rollbackSupabaseTx();
      rollbackTursoTx();
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure if already rolled back
      }
      throw error;
    } finally {
      Database.inTransaction = false;
    }
  }
}
