import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { Database } from '../src/db/database';
import { env } from '../src/config/env';

export function runBackup(): string {
  console.log('[Backup] Initiating HALDHAR zero-downtime database snapshot...');

  // Store backups inside the configured persistent disk alongside DB_PATH (or explicit BACKUP_DIR)
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.join(path.dirname(path.resolve(env.DB_PATH)), 'backups');

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  // 1. Force WAL checkpoint to flush all pending transactions from WAL into main database
  const db = Database.getDB();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  console.log('  ✅ WAL checkpoint complete (all pages synchronized)');

  // 2. Generate timestamped target backup file
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const targetFile = path.join(backupDir, `halder_backup_${ts}.db`);

  // 3. Copy database file safely and verify integrity in isolation
  fs.copyFileSync(env.DB_PATH, targetFile);
  const stats = fs.statSync(targetFile);
  if (stats.size === 0) {
    fs.unlinkSync(targetFile);
    throw new Error('Backup snapshot file is empty.');
  }

  const verifyDb = new DatabaseSync(targetFile, { readOnly: true });
  try {
    const check = verifyDb.prepare('PRAGMA integrity_check;').get() as { integrity_check?: string } | undefined;
    if (check?.integrity_check !== 'ok') {
      throw new Error(`Backup integrity check failed: ${JSON.stringify(check)}`);
    }
  } finally {
    verifyDb.close();
  }

  console.log(`  ✅ Backup created & integrity verified: ${targetFile} (${(stats.size / 1024).toFixed(1)} KB)`);

  // 4. Prune old backups (configurable retention, default 10)
  const retention = Math.max(1, Number(process.env.BACKUP_RETENTION_COUNT || 10));
  const existingBackups = fs.readdirSync(backupDir)
    .filter(f => f.startsWith('halder_backup_') && f.endsWith('.db'))
    .map(f => path.join(backupDir, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);

  if (existingBackups.length > retention) {
    const toDelete = existingBackups.slice(retention);
    toDelete.forEach(f => {
      fs.unlinkSync(f);
      console.log(`  🧹 Pruned old backup: ${path.basename(f)}`);
    });
  }

  return targetFile;
}

if (process.argv[1] === import.meta.filename) {
  try {
    runBackup();
    process.exit(0);
  } catch (err) {
    console.error('❌ Backup failed:', err);
    process.exit(1);
  }
}
