// ============================================================
// Human-Readable Error Formatter (for Shop Staff & Telegram Log)
// ============================================================

export const CHANNEL_LABELS = {
  wholesaleChatId: 'Wholesale Channel',
  retailChatId: 'Retail Channel',
  salesChatId: 'Sales Channel',
  liveStockChatId: 'Live Stock Channel',
  archiveChatId: 'Archive Channel',
  casaChatId: 'Casa Channel',
  factureChatId: 'Facture Channel',
  factoryInvoiceChatId: 'Factory Channel',
  syncChatId: 'Sync Channel',
  backupChatId: 'Backup Channel',
  catalogStockChatId: 'Catalog Stock Channel',
};

export const ACTION_LABELS = {
  delete: 'Delete Post',
  edit_caption: 'Update Post',
  edit_text: 'Update Message',
  photo: 'Send Photo',
  video: 'Send Video',
  media_group: 'Send Album',
  text: 'Send Message',
};

const ROOM_LABELS = {
  telegram: 'Telegram',
  media: 'Media',
  models: 'Models',
  invoices: 'Orders',
  treasury: 'Casa',
  factories: 'Factory',
  customers: 'Customers',
  sync: 'Sync',
  backup: 'Backup',
  app: 'System',
};

export function getChannelLabel(chatIdKey, fallbackChatId) {
  if (chatIdKey && CHANNEL_LABELS[chatIdKey]) return CHANNEL_LABELS[chatIdKey];
  if (chatIdKey) return chatIdKey.replace(/ChatId$/i, ' Channel');
  if (fallbackChatId) return `Channel ${fallbackChatId}`;
  return 'Unknown Channel';
}

export function getActionLabel(type) {
  return ACTION_LABELS[type] || type || 'Action';
}

/**
 * Classify a raw technical error string into a clear category & plain-English reason.
 */
export function classifyError(rawError, actionType = '') {
  const raw = String(rawError || '').trim();
  const lower = raw.toLowerCase();

  if (!raw) {
    return {
      icon: '⚠️',
      category: 'Unknown Error',
      reason: 'An unexpected error occurred.',
      raw: '',
    };
  }

  // Already formatted? Return cleanly
  if (raw.startsWith('⏰') || raw.startsWith('🌐') || raw.startsWith('🤖') || raw.startsWith('🖼️') || raw.startsWith('⚙️') || raw.startsWith('⏳') || raw.startsWith('📝') || raw.startsWith('💾')) {
    const colonIdx = raw.indexOf(':');
    return {
      icon: '',
      category: colonIdx > 0 ? raw.slice(0, colonIdx).trim() : 'Error',
      reason: colonIdx > 0 ? raw.slice(colonIdx + 1).trim() : raw,
      raw,
    };
  }

  // 1. Telegram 48h delete limit
  if (lower.includes("message can't be deleted") || lower.includes('message cannot be deleted')) {
    return {
      icon: '⏰',
      category: 'Bot / 48h Limit',
      reason: 'Cannot delete old post (Telegram blocks bots from deleting posts older than 48 hours)',
      raw,
    };
  }

  // 2. Internet / Network / Timeout
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_internet') ||
    lower.includes('aborterror') ||
    lower.includes('aborted') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('offline')
  ) {
    return {
      icon: '🌐',
      category: 'Internet / Network',
      reason: 'No internet connection or slow network — Telegram did not respond in time',
      raw,
    };
  }

  // 3. Missing channel config
  if (lower.includes('no chat id configured') || lower.includes('no bot token')) {
    return {
      icon: '⚙️',
      category: 'Settings / Config',
      reason: lower.includes('bot token')
        ? 'Telegram Bot Token is missing in Settings'
        : 'Channel Chat ID is not configured in Settings',
      raw,
    };
  }

  // 4. Bot permissions / invalid chat / unauthorized
  if (
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('chat not found') ||
    lower.includes('not enough rights') ||
    lower.includes('administrator rights') ||
    lower.includes('bot was kicked') ||
    lower.includes('bot is not a member') ||
    lower.includes('have no rights')
  ) {
    return {
      icon: '🤖',
      category: 'Bot / Permissions',
      reason: lower.includes('chat not found')
        ? 'Channel not found — check Chat ID or make sure the Bot is added as Admin'
        : lower.includes('unauthorized')
          ? 'Invalid Bot Token — check Bot Token in Settings'
          : 'Bot does not have Admin permission in this channel',
      raw,
    };
  }

  // 5. Rate limit
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      icon: '⏳',
      category: 'Telegram Rate Limit',
      reason: 'Sending too fast — Telegram paused the bot briefly (will retry automatically)',
      raw,
    };
  }

  // 6. Media / Photo / Video issues
  if (
    lower.includes('file_id') ||
    lower.includes('wrong file identifier') ||
    lower.includes('file is too big') ||
    lower.includes('photo') ||
    lower.includes('video') ||
    lower.includes('media') ||
    lower.includes('failed to get http url') ||
    lower.includes('failed to download file') ||
    lower.includes('failed to get file path')
  ) {
    return {
      icon: '🖼️',
      category: 'Media (Photo/Video)',
      reason: lower.includes('too big')
        ? 'Photo or video file is too large for Telegram'
        : 'Photo or video could not be uploaded/loaded (file missing or invalid)',
      raw,
    };
  }

  // 7. Caption / HTML / Message text issues
  if (
    lower.includes("can't parse entities") ||
    lower.includes('caption is too long') ||
    lower.includes('message is too long') ||
    lower.includes('message text is empty')
  ) {
    return {
      icon: '📝',
      category: 'Message Text',
      reason: lower.includes('too long')
        ? 'Message text is too long for Telegram'
        : 'Message formatting error',
      raw,
    };
  }

  // 8. Database / Storage
  if (lower.includes('indexeddb') || lower.includes('quotaexceeded') || lower.includes('transaction') || lower.includes('constraint')) {
    return {
      icon: '💾',
      category: 'Tablet Storage / DB',
      reason: 'Local database error on the tablet (try reopening the app)',
      raw,
    };
  }

  // Fallback
  const actHint = actionType ? ` (${getActionLabel(actionType)})` : '';
  return {
    icon: '⚠️',
    category: `System Error${actHint}`,
    reason: raw.length > 140 ? raw.slice(0, 140) + '...' : raw,
    raw,
  };
}

/**
 * Format a clear multi-line error for Telegram failures (used in Toast & Logs).
 */
export function formatTelegramError({ chatIdKey, chatId, type, modelCode, colorName, rawError }) {
  const ch = getChannelLabel(chatIdKey, chatId);
  const act = getActionLabel(type);
  const info = classifyError(rawError, type);

  const lines = [`Telegram Error — ${ch} (${act})`];
  if (modelCode || colorName) {
    const target = [modelCode ? `Model ${modelCode}` : '', colorName || ''].filter(Boolean).join(' — ');
    lines.push(`👗 ${target}`);
  }
  const prefix = info.icon ? `${info.icon} ${info.category}` : info.category;
  lines.push(`${prefix}: ${info.reason}`);
  return lines.join('\n');
}

/**
 * Format a compact single-line summary for storing in item.error (Queue table).
 */
export function formatQueueErrorLine(rawError, actionType = '') {
  const info = classifyError(rawError, actionType);
  const prefix = info.icon ? `${info.icon} ${info.category}` : info.category;
  return `${prefix}: ${info.reason}`;
}

/**
 * Format any Logger.error(room, tool, message) event for the bottom-right red Toast.
 */
export function formatLoggerToast(room, tool, message) {
  const msg = String(message || '').trim();
  // If already formatted cleanly by formatTelegramError, return as-is
  if (msg.startsWith('Telegram Error')) return msg;

  const roomLabel = ROOM_LABELS[room] || room || 'System';
  const info = classifyError(msg);
  const prefix = info.icon ? `${info.icon} ${info.category}` : info.category;
  return `${roomLabel} Error\n${prefix}: ${info.reason}`;
}
