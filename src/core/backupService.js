import db from './db';
import { getSettings } from './store';
import { isWatcherDevice } from './deviceSync';
import { Logger } from './logger';
import { toast } from '../components/Toaster';

export const BACKUP_TABLES = [
  'settings', 'factories', 'factoryInvoices', 'colors', 'sizeSeries',
  'catalog', 'modelColors', 'customers', 'orders', 'transactions',
  'stockLog', 'telegramMessages', 'backupLog',
];

function stripMediaBlobs(data) {
  const backupData = JSON.parse(JSON.stringify(data, (key, value) => {
    if (value instanceof Blob || value instanceof File) return undefined;
    return value;
  }));

  if (!backupData.modelColors) return backupData;
  for (const mc of backupData.modelColors) {
    if (mc.assets) {
      for (const key in mc.assets) {
        const asset = mc.assets[key];
        if (asset) {
          delete asset.blob;
          delete asset.base64;
        }
      }
    }
  }
  return backupData;
}

export async function buildBackupZipBlob() {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const data = {};

  for (const table of BACKUP_TABLES) {
    try {
      data[table] = await db[table].toArray();
    } catch {
      data[table] = [];
    }
  }

  const serializedData = stripMediaBlobs(data);
  zip.file('system_orta_backup.json', JSON.stringify(serializedData));
  zip.file('manifest.json', JSON.stringify({
    version: '2.0',
    date: new Date().toISOString(),
    tables: Object.keys(data),
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
  }));

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

let isAutoBackupRunning = false;
let pendingReason = null;

/**
 * Automatically upload & pin a fresh ZIP backup to Telegram's Backup Channel
 * in the background (non-blocking, Device 1 only).
 */
export function triggerAutoTelegramBackup(reason = 'Factory Update') {
  if (isWatcherDevice()) return;

  // Delay slightly so the triggering transaction finishes & UI stays instant
  setTimeout(async () => {
    if (isAutoBackupRunning) {
      pendingReason = reason;
      return;
    }

    const settings = getSettings();
    if (!settings.botToken || !settings.backupChatId) {
      Logger.warn('backup', 'autoTelegramBackup', 'Skipped auto-backup: Bot Token or Backup Channel ID not configured');
      return;
    }

    isAutoBackupRunning = true;
    try {
      const blob = await buildBackupZipBlob();
      const filename = `system_orta_backup_${new Date().toISOString().slice(0, 10)}.zip`;
      const formData = new FormData();
      formData.append('chat_id', settings.backupChatId);
      formData.append('document', blob, filename);
      formData.append('caption', `☁️ Auto Backup — ${reason}\n📅 ${new Date().toLocaleString()}`);
      formData.append('disable_notification', 'true');

      const res = await fetch(`https://api.telegram.org/bot${settings.botToken}/sendDocument`, {
        method: 'POST',
        body: formData,
      });
      const result = await res.json();
      if (!result.ok) throw new Error(result.description || 'Upload failed');

      const messageId = result.result.message_id;
      // Pin silently so Restore from Telegram always fetches the latest backup
      await fetch(`https://api.telegram.org/bot${settings.botToken}/pinChatMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: settings.backupChatId,
          message_id: messageId,
          disable_notification: true,
        }),
      }).catch(() => {});

      const size = Math.round(blob.size / 1024);
      await db.backupLog.add({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        timestamp: Date.now(),
        type: 'telegram-auto',
        status: 'success',
        size,
        messageId,
        reason,
      });
      Logger.info('backup', 'autoTelegramBackup', `Auto-backup uploaded & pinned (${size}KB) [${reason}]`);
      toast.info(`☁️ Auto-backup sent to Telegram (${size}KB)`);
    } catch (e) {
      Logger.error('backup', 'autoTelegramBackup', `Auto-backup failed (${reason}): ${e.message}`);
    } finally {
      isAutoBackupRunning = false;
      if (pendingReason) {
        const next = pendingReason;
        pendingReason = null;
        triggerAutoTelegramBackup(next);
      }
    }
  }, 1500);
}
