import db from './db';
import { getSettings } from './store';
import { isWatcherDevice } from './deviceSync';
import { Logger } from './logger';

// ============================================================
// Lightweight Catalog Stock Exporter (catalog_stock.json)
// Sends a full JSON snapshot to a dedicated Telegram channel
// (catalogStockChatId) and pins it for the external WhatsApp
// Catalog sync app. Runs on Device 1 only, non-blocking.
// ============================================================

const DEBOUNCE_MS = 6000;
let exportTimer = null;
let isExporting = false;
let needsAnotherRun = false;

/**
 * Build the complete catalog_stock.json payload (schema_version: 1).
 * Always includes ALL models and ALL their colors (including qty === 0).
 */
export async function buildCatalogStockPayload() {
  const [catalogList, modelColors, colorDefs, sizeSeriesList] = await Promise.all([
    db.catalog.toArray(),
    db.modelColors.toArray(),
    db.colors.toArray(),
    db.sizeSeries.toArray(),
  ]);

  const catalogMap = Object.fromEntries(catalogList.map(c => [c.id, c]));
  const colorMap = Object.fromEntries(colorDefs.map(c => [c.id, c]));
  const seriesMap = Object.fromEntries(sizeSeriesList.map(s => [s.id, s]));

  const usedSkus = new Set();
  const items = [];

  for (const mc of modelColors) {
    const model = catalogMap[mc.catalogId];
    if (!model) continue;

    const col = mc.colorId ? colorMap[mc.colorId] : null;
    const series = model.sizeSeriesId ? seriesMap[model.sizeSeriesId] : null;

    const code = String(model.code || '').trim().toUpperCase();
    const color = String(col?.name || mc.colorName || mc.colorCode || '').trim().toUpperCase();
    const color_code = String(col?.code || mc.colorCode || '').trim().toUpperCase();

    // Deterministic unique SKU
    const baseSku = `${code}-${color}`.replace(/\s+/g, '-');
    let sku = baseSku || `ITEM-${mc.id}`;
    if (usedSkus.has(sku)) {
      let suffix = 2;
      while (usedSkus.has(`${sku}-${suffix}`)) suffix++;
      sku = `${sku}-${suffix}`;
    }
    usedSkus.add(sku);

    // Sizes array (clamped >= 0)
    const rawStock = Array.isArray(mc.stock) ? mc.stock : [];
    const seriesSizes = Array.isArray(series?.sizes)
      ? series.sizes.map(s => String(s).trim()).filter(Boolean)
      : [];

    let sizes;
    if (rawStock.length > 0) {
      sizes = rawStock.map(s => ({
        size: String(s.size),
        qty: Math.max(0, Math.floor(Number(s.qty) || 0)),
      }));
    } else if (seriesSizes.length > 0) {
      sizes = seriesSizes.map(sz => ({ size: sz, qty: 0 }));
    } else {
      sizes = [];
    }

    const qty = sizes.reduce((sum, s) => sum + s.qty, 0);

    // Full series count — matches buildLiveStockCaption logic
    let full_series_count = 0;
    if (seriesSizes.length > 0) {
      const perSizeQtys = seriesSizes.map(sz => {
        const sObj = sizes.find(x => x.size === sz);
        return sObj ? sObj.qty : 0;
      });
      full_series_count = Math.max(0, Math.min(...perSizeQtys));
    }

    const stock_status =
      qty === 0
        ? 'out_of_stock'
        : full_series_count > 0
          ? 'full'
          : 'broken';

    // Collect image Telegram file_ids only (no videos, no blobs/base64)
    const assetsArr = Array.isArray(mc.assets)
      ? mc.assets
      : (mc.assets && typeof mc.assets === 'object' ? Object.values(mc.assets) : []);

    const imageAssets = assetsArr.filter(a => a && a.type !== 'video');
    const photo_file_ids = imageAssets
      .map(a => a.fileId)
      .filter(fid => typeof fid === 'string' && fid.trim().length > 0);

    const firstWithMsgId = imageAssets.find(a => a && a.messageId) || assetsArr.find(a => a && a.messageId);
    const archive_message_id = mc.messageId || firstWithMsgId?.messageId || null;

    items.push({
      sku,
      catalog_id: model.id,
      model_color_id: mc.id,
      code,
      color_code,
      color,
      qty,
      full_series_count,
      stock_status,
      sizes,
      wholesale_price: Number(model.wholesalePrice) || 0,
      retail_price: Number(model.retailPrice) || 0,
      discount: Number(model.discount) || 0,
      on_sale: Boolean(model.onSale),
      photo_file_ids,
      archive_message_id,
    });
  }

  // Deterministic ordering: descending numeric by model code, then by color
  items.sort((a, b) => {
    const codeCmp = b.code.localeCompare(a.code, undefined, { numeric: true, sensitivity: 'base' });
    if (codeCmp !== 0) return codeCmp;
    return a.color.localeCompare(b.color);
  });

  return {
    schema_version: 1,
    source: 'systemorta',
    updated_at: new Date().toISOString(),
    items,
  };
}

/**
 * Build and upload catalog_stock.json to settings.catalogStockChatId, then pin it.
 * @param {{ manual?: boolean }} opts
 */
export async function pushCatalogStockNow({ manual = false } = {}) {
  if (isWatcherDevice()) {
    return { ok: false, skipped: true, reason: 'Watcher device (Device 2)' };
  }

  const settings = getSettings();
  const botToken = String(settings?.botToken || '').trim();
  const chatId = String(settings?.catalogStockChatId || '').trim();

  if (!botToken || !chatId) {
    if (manual) {
      return { ok: false, error: 'Configure Bot Token & Catalog Stock Channel ID in Settings first' };
    }
    return { ok: false, skipped: true, reason: 'Not configured' };
  }

  if (isExporting) {
    needsAnotherRun = true;
    return { ok: false, skipped: true, reason: 'Export already in progress' };
  }

  isExporting = true;
  try {
    const payload = await buildCatalogStockPayload();
    const jsonStr = JSON.stringify(payload);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const sizeKb = Math.max(1, Math.round(blob.size / 1024));

    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('document', blob, 'catalog_stock.json');
    formData.append('caption', `📦 catalog_stock.json — ${payload.items.length} items (${sizeKb}KB)\n🕒 ${payload.updated_at}`);
    formData.append('disable_notification', 'true');

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.description || 'sendDocument failed');
    }

    const messageId = data.result?.message_id;
    if (messageId) {
      await fetch(`https://api.telegram.org/bot${botToken}/pinChatMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: messageId,
          disable_notification: true,
        }),
      }).catch(() => {});
    }

    Logger.info('telegram', 'catalogStockExport', `Pushed catalog_stock.json (${payload.items.length} items, ${sizeKb}KB, msg ${messageId})`);
    return { ok: true, count: payload.items.length, sizeKb, messageId };
  } catch (e) {
    Logger.warn('telegram', 'catalogStockExport', `Failed to push catalog_stock.json: ${e.message}`);
    return { ok: false, error: e.message };
  } finally {
    isExporting = false;
    if (needsAnotherRun) {
      needsAnotherRun = false;
      triggerCatalogStockExport();
    }
  }
}

/**
 * Debounced background trigger called on catalog / modelColors / sizeSeries / colors changes.
 */
export function triggerCatalogStockExport() {
  if (typeof window !== 'undefined' && window.isPulling) return;
  if (isWatcherDevice()) return;

  const settings = getSettings();
  if (!settings?.botToken || !settings?.catalogStockChatId) return;

  if (exportTimer) clearTimeout(exportTimer);
  exportTimer = setTimeout(() => {
    exportTimer = null;
    pushCatalogStockNow({ manual: false }).catch(() => {});
  }, DEBOUNCE_MS);
}
