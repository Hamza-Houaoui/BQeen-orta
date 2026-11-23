# 👑 BQeen Orta

**BQeen Orta** is an offline-first wholesale & retail fashion operations system built for Android tablets (Capacitor + React + Dexie IndexedDB) with automated multi-channel Telegram publishing, live inventory tracking, factory accounting, treasury (Casa) management, and PDF/WhatsApp invoicing.

---

## 📸 Screenshots

### Home & Quick Customer Search
![Home Screen](docs/screenshots/home.png)

### New Order POS (Retail/Wholesale Toggle, Per-Line Discount & Live Summary)
![New Order Screen](docs/screenshots/new_order.png)

### Models Catalog (Descending Numeric Sort & Multi-Price Tiers)
![Models Screen](docs/screenshots/models.png)

### Live Stock Matrix (Full Series & Broken Sizes Tracking)
![Stock Screen](docs/screenshots/stock.png)

---

## ✨ Key Features

- **🛍️ New Order & Invoicing (`NewOrderScreen` + `invoicePdf.js`)**
  - Fast barcode/code model search with automatic **Complete Series** vs **Broken Series** detection.
  - One-tap **Retail / Wholesale** price toggle on broken series items.
  - Per-line **Discount** + overall order discount with clear `Qty`, `Price`, `Gross`, `Disc`, `Total`, **Total Models**, and **Total Pieces** breakdown on PDF invoices.
  - Discreet press-and-hold **👁️** button to preview factory cost and live net profit.
  - Unified return policy across PDF invoices and WhatsApp messages.
  - Supports **Paid**, **Deposit**, **Preforma**, and **Return** workflows with commission tracking.

- **📦 Models & Stock Management**
  - Natural descending numeric sorting (largest model code on top) across **Models**, **Stock**, **Excel Exports**, and **Telegram Reports**.
  - Per-color, per-size inventory tracking with automatic full-series vs. broken-series calculation.
  - Full audit trail via **Stock Log** (`factory_in`, `factory_return`, `sale`, `customer_return`, `manual`).

- **🏭 Factory Accounting**
  - Factory imports, returns, payments, and balance confirmations with receipt photo verification.
  - Automatic background **Telegram Backup** (`ZIP` uploaded & pinned) after every factory invoice, return, payment, or balance confirmation.

- **💰 Treasury (`Casa`) & Customer Credit**
  - Complete IN/OUT cash ledger with running balance, daily/weekly/monthly reports, and balance confirmations.
  - Commission-safe refund calculations on returns.

- **✈️ Automated Telegram Publishing Engine**
  - **Archive Channel**: Permanent photo/video vault with cloud `fileId` caching.
  - **Wholesale Channel**: Auto-publishes full-series colors as silent media albums.
  - **Retail Channel**: Auto-publishes broken sizes and updates captions **in place (`Edit`)** as pieces sell.
  - **Sales Channel**: Auto-publishes discounted models with strikethrough pricing.
  - **Live Stock Channel**: Single live-edited summary post per model across all colors and sizes.
  - **Smart >48h Fallback**: If Telegram blocks deleting a post older than 48 hours, the bot automatically marks it as **`🔴 SOLD OUT — FINISH 🔴`** instead of leaving stale availability.
  - **Human-Readable Error Reporting**: Clear bottom-right alerts and Telegram Queue error cards specifying channel, model, color, and root cause (Internet, Bot, Media, 48h Limit, Settings).

---

## 🛠️ Tech Stack

- **Frontend:** React + Vite + Lucide Icons
- **Mobile Runtime:** Capacitor (Android Tablet)
- **Database:** Dexie.js (IndexedDB — 100% offline-first)
- **Documents & Media:** jsPDF + jsPDF-AutoTable + JsBarcode + QRCode + JSZip + SheetJS (Excel)
- **Architecture Guide:** See [`SYSTEM_ORTA_AI_GUIDE.md`](SYSTEM_ORTA_AI_GUIDE.md)

---

## 🚀 Build & Run

```bash
# Install dependencies
npm install

# Build web bundle
npm run build

# Sync to Android & build debug APK
cp -r dist/* android/app/src/main/assets/public/
cd android && ./gradlew assembleDebug
```

> **Note:** Configure your Telegram Bot Token and Channel IDs inside the app's **Settings** screen. No tokens or chat IDs are stored in this repository.
