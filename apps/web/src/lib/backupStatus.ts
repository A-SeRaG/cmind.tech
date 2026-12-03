export const LAST_BACKUP_KEY = 'cmind-last-backup';

export function lastBackupAt(): string | null {
  try { return localStorage.getItem(LAST_BACKUP_KEY); } catch { return null; }
}

/** Days since the last downloaded backup (null = never). */
export function daysSinceBackup(now = new Date()): number | null {
  const last = lastBackupAt();
  return last ? Math.floor((now.getTime() - new Date(last).getTime()) / 86400000) : null;
}
