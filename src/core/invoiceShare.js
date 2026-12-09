import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import db from './db';
import { getSettings } from './store';
import { buildInvoicePdf } from './invoicePdf';
import { toast } from '../components/Toaster';

export function buildOrderWhatsAppText(order) {
  const EMOJI_CLIPBOARD = '\uD83D\uDCCB';
  const EMOJI_USER = '\uD83D\uDC64';
  const EMOJI_PHONE = '\uD83D\uDCDE';
  const EMOJI_RECEIPT = '\uD83E\uDDFE';
  const EMOJI_CALENDAR = '\uD83D\uDCC5';
  const EMOJI_DOT = '\u25AB\uFE0F';
  const EMOJI_MONEY = '\uD83D\uDCB0';
  const nl = '\r\n';

  const orderTypeStr = (order.type || '').toUpperCase();
  const customerName = order.customerName || 'Walk-in';
  const customerPhone = order.customerPhone || '';
  const invoiceNum = order.number || 'INVOICE';
  const invoiceDate = new Date(order.date).toLocaleString('en-GB');
  const items = order.items || [];
  const discount = order.discount || 0;
  const depositAmount = order.paidAmount || 0;
  const finalTotal = order.totalPrice || 0;
  const note = order.note || '';

  let text = `${EMOJI_CLIPBOARD} ${orderTypeStr}${nl}`;
  text += `━━━━━━━━━━━━━━━━━━━━━${nl}`;
  text += `${EMOJI_USER} ${customerName}${nl}`;
  if (customerPhone) text += `${EMOJI_PHONE} ${customerPhone}${nl}`;
  text += `---------------------------------------${nl}`;
  text += `${EMOJI_RECEIPT} ${invoiceNum}${nl}`;
  text += `${EMOJI_CALENDAR} ${invoiceDate}${nl}`;
  text += `--------------------------------------${nl}`;

  items.forEach(item => {
    const price = parseFloat(item.unitPrice || 0).toFixed(2);
    const gross = item.totalQty * parseFloat(item.unitPrice || 0);
    const itemDisc = parseFloat(item.discount) || 0;
    const lineTotal = (item.totalPrice != null ? item.totalPrice : Math.max(0, gross - itemDisc)).toFixed(2);
    if (itemDisc > 0) {
      text += `${EMOJI_DOT} ${item.catalogCode} | ${item.colorName || item.colorCode} | ${price} × ${item.totalQty} pcs = ${gross.toFixed(2)} (-${itemDisc.toFixed(2)} disc) = ${lineTotal}${nl}`;
    } else {
      text += `${EMOJI_DOT} ${item.catalogCode} | ${item.colorName || item.colorCode} | ${price} × ${item.totalQty} pcs = ${lineTotal}${nl}`;
    }
  });

  text += `--------------------------------------${nl}`;
  if (parseFloat(discount) > 0) {
    text += `- Discount: ${parseFloat(discount).toFixed(2)}${nl}`;
  }
  text += `${nl}${EMOJI_MONEY} *${finalTotal.toFixed(2)}*${nl}${nl}`;

  if (orderTypeStr === 'DEPOSIT') {
    text += `Deposit: ${parseFloat(depositAmount).toFixed(2)}${nl}`;
  } else if (orderTypeStr === 'PAID') {
    text += `Paid: ${finalTotal.toFixed(2)}${nl}`;
  }
  if (note) text += `Notes: ${note}${nl}`;

  text += `____________________________${nl}`;
  text += `_Returns and exchanges are accepted within 2 weeks of the invoice date. Return shipping costs are covered by the customer, except for manufacturing defects._${nl}`;
  return text;
}

export function shareOrderWhatsApp(order) {
  const text = buildOrderWhatsAppText(order);
  const phone = (order.customerPhone || '').replace(/\D/g, '');
  let url = `https://wa.me/`;
  if (phone) url += `${phone}`;
  url += `?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
}

export async function shareOrderPdf(order) {
  try {
    const settings = await getSettings();
    let customer = null;
    if (order.customerId) {
      customer = await db.customers.get(order.customerId);
    }
    if (!customer) customer = { name: order.customerName, phone: order.customerPhone };
    const doc = await buildInvoicePdf({
      settings,
      items: order.items || [],
      customer,
      orderType: order.type,
      discount: order.discount || 0,
      depositAmount: order.depositAmount || 0,
      note: order.note || order.notes || '',
      invoiceNo: order.number || '',
      when: order.date || Date.now(),
    });

    const pdfBase64 = doc.output('datauristring').split(',')[1];
    const fileName = `Invoice_${(order.customerName || 'Walk-in').replace(/\s+/g, '_')}_${Date.now()}.pdf`;

    const savedFile = await Filesystem.writeFile({
      path: fileName,
      data: pdfBase64,
      directory: Directory.Cache
    });

    try {
      await Share.share({
        title: 'Invoice',
        url: savedFile.uri,
        dialogTitle: 'Share Invoice'
      });
    } catch (shareErr) {
      const blobUrl = URL.createObjectURL(new Blob([doc.output('blob')], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  } catch (e) {
    toast.error('Failed to generate PDF: ' + e.message);
  }
}
