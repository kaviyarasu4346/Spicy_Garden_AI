import nodemailer from 'nodemailer';
import { config } from '../config/env.js';
import { maskEmail } from '../utils/privacy.js';

let transporter = null;

function getSmtpTransporter() {
  if (transporter) return transporter;

  if (!config.email.user || !config.email.pass) {
    console.warn('EMAIL_CONFIG_MISSING: EMAIL_USER or EMAIL_PASS not set in .env \u2014 emails will fail');
  }

  transporter = nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.secure,
    requireTLS: true,
    auth: {
      user: config.email.user,
      pass: config.email.pass,
    },
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  return transporter;
}

function formatCurrency(amount) {
  return `\u20b9${amount.toFixed(2)}`;
}

function formatDateTime(date) {
  if (!date) return 'N/A';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function buildItemsHtml(items) {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #f0e6d6;font-size:14px;color:#333;">
          ${item.name}${item.customisations?.length ? ` <span style="color:#888;font-size:12px;">(${item.customisations.join(', ')})</span>` : ''}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0e6d6;font-size:14px;color:#333;text-align:center;">${item.quantity}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0e6d6;font-size:14px;color:#333;text-align:right;">${formatCurrency(item.price * item.quantity)}</td>
      </tr>`
    )
    .join('');
}

export async function sendOrderReceipt(email, orderData) {
  const {
    orderNumber,
    billNumber,
    businessDate,
    createdAt,
    orderType,
    tableNumber,
    items,
    subtotal,
    tax,
    discount,
    grandTotal,
    paymentStatus,
    paymentMethod,
    estimatedMinutes,
    customerName,
    trackingToken,
  } = orderData;

  const displayNumber = billNumber || orderNumber;

  const isPayAtCounter = paymentMethod === 'PAY_AT_COUNTER';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
</head>
<body style="margin:0;padding:0;background-color:#faf5ef;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#faf5ef;padding:20px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#d4380d,#cf1322);padding:32px 24px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:700;letter-spacing:1px;">\ud83c\udf36\ufe0f SPICY GARDEN</h1>
              <p style="margin:6px 0 0;color:#ffd6c2;font-size:13px;letter-spacing:0.5px;">${isPayAtCounter ? 'Order Receipt \u2014 Pay at Counter' : 'Order Receipt'}</p>
            </td>
          </tr>

          <!-- Order Info -->
          <tr>
            <td style="padding:24px 28px 16px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:13px;color:#888;padding-bottom:4px;">Order Number</td>
                  <td style="font-size:15px;font-weight:600;color:#d4380d;text-align:right;padding-bottom:4px;">${displayNumber}${billNumber && businessDate ? `<span style="font-size:11px;color:#888;display:block;">${businessDate}</span>` : ''}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#888;padding-bottom:4px;">Date & Time</td>
                  <td style="font-size:13px;color:#333;text-align:right;padding-bottom:4px;">${formatDateTime(createdAt)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#888;padding-bottom:4px;">Order Type</td>
                  <td style="font-size:13px;color:#333;text-align:right;padding-bottom:4px;">${orderType === 'dine_in' ? '\ud83c\udf7d\ufe0f Dine-In' : '\ud83d\udce6 Takeaway'}</td>
                </tr>
                ${tableNumber ? `
                <tr>
                  <td style="font-size:13px;color:#888;padding-bottom:4px;">Table Number</td>
                  <td style="font-size:13px;color:#333;text-align:right;padding-bottom:4px;">${tableNumber}</td>
                </tr>` : ''}
                ${customerName ? `
                <tr>
                  <td style="font-size:13px;color:#888;padding-bottom:4px;">Name</td>
                  <td style="font-size:13px;color:#333;text-align:right;padding-bottom:4px;">${customerName}</td>
                </tr>` : ''}
              </table>
            </td>
          </tr>

          <!-- Items -->
          <tr>
            <td style="padding:0 28px 16px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #f0e6d6;border-radius:8px;overflow:hidden;">
                <tr style="background-color:#fff7ed;">
                  <th style="padding:10px 12px;text-align:left;font-size:12px;color:#888;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Item</th>
                  <th style="padding:10px 12px;text-align:center;font-size:12px;color:#888;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Qty</th>
                  <th style="padding:10px 12px;text-align:right;font-size:12px;color:#888;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Amount</th>
                </tr>
                ${buildItemsHtml(items)}
              </table>
            </td>
          </tr>

          <!-- Totals -->
          <tr>
            <td style="padding:0 28px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:14px;color:#666;padding:6px 0;">Subtotal</td>
                  <td style="font-size:14px;color:#333;text-align:right;padding:6px 0;">${formatCurrency(subtotal)}</td>
                </tr>
                <tr>
                  <td style="font-size:14px;color:#666;padding:6px 0;">Tax</td>
                  <td style="font-size:14px;color:#333;text-align:right;padding:6px 0;">${formatCurrency(tax)}</td>
                </tr>
                ${discount > 0 ? `
                <tr>
                  <td style="font-size:14px;color:#52c41a;padding:6px 0;">Discount</td>
                  <td style="font-size:14px;color:#52c41a;text-align:right;padding:6px 0;">-${formatCurrency(discount)}</td>
                </tr>` : ''}
                <tr>
                  <td colspan="2"><hr style="border:none;border-top:1px solid #f0e6d6;margin:8px 0;" /></td>
                </tr>
                <tr>
                  <td style="font-size:16px;font-weight:700;color:#333;padding:6px 0;">Total</td>
                  <td style="font-size:16px;font-weight:700;color:#d4380d;text-align:right;padding:6px 0;">${formatCurrency(grandTotal)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Status & Prep Time -->
          <tr>
            <td style="padding:0 28px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:${paymentStatus === 'PAYMENT_SUCCESS' ? '#f6ffed' : '#fffbe6'};border:1px solid ${paymentStatus === 'PAYMENT_SUCCESS' ? '#b7eb8f' : '#ffe58f'};border-radius:8px;padding:12px 16px;">
                    <span style="font-size:13px;font-weight:600;color:${paymentStatus === 'PAYMENT_SUCCESS' ? '#52c41a' : '#faad14'};">
                      ${paymentStatus === 'PAYMENT_SUCCESS' ? '\u2705 Payment Successful' : paymentStatus === 'PAYMENT_PENDING' ? '\u23f3 Payment Pending' : '\u274c Payment Failed'}
                    </span>
                  </td>
                </tr>
                ${isPayAtCounter ? `
                <tr>
                  <td style="padding:10px 0 0;">
                    <span style="font-size:13px;color:#faad14;">Please complete payment at the counter when collecting your order.</span>
                  </td>
                </tr>` : ''}
                ${estimatedMinutes ? `
                <tr>
                  <td style="padding:10px 0 0;">
                    <span style="font-size:13px;color:#666;">\u23f1\ufe0f Estimated Preparation Time: <strong style="color:#333;">${estimatedMinutes} minutes</strong></span>
                  </td>
                </tr>` : ''}
              </table>
            </td>
          </tr>

          ${trackingToken ? `
          <!-- Track Your Order -->
          <tr>
            <td style="padding:0 28px 24px;text-align:center;">
              <a href="${config.clientUrl}/track#token=${encodeURIComponent(trackingToken)}" style="display:inline-block;background-color:#d4380d;color:#ffffff;padding:14px 32px;border-radius:8px;font-size:15px;font-weight:600;text-decoration:none;box-shadow:0 2px 8px rgba(212,56,13,0.3);">
                Track Your Order
              </a>
              <p style="margin:10px 0 0;font-size:12px;color:#aaa;">Tap the button to view your live order status without entering any details.</p>
            </td>
          </tr>` : ''}

          <!-- Footer -->
          <tr>
            <td style="background-color:#fff7ed;padding:20px 28px;text-align:center;border-top:1px solid #f0e6d6;">
              <p style="margin:0 0 4px;font-size:13px;color:#888;">Thank you for ordering from Spicy Garden!</p>
              <p style="margin:0 0 4px;font-size:12px;color:#aaa;">For support, contact us at <a href="mailto:${config.email.user}" style="color:#d4380d;text-decoration:none;">${config.email.user}</a></p>
              <p style="margin:0;font-size:11px;color:#ccc;">Spicy Garden &copy; ${new Date().getFullYear()}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const mailOptions = {
    from: config.email.from,
    to: email,
    subject: `Spicy Garden - Order ${displayNumber}${isPayAtCounter ? ' (Pay at Counter)' : ' Confirmation'}`,
    html,
  };

  const smtpTransporter = getSmtpTransporter();

  try {
    const info = await smtpTransporter.sendMail(mailOptions);
    console.log('EMAIL_SENT', { provider: 'smtp', email: maskEmail(email), orderNumber, messageId: info.messageId });

    return {
      success: true,
      provider: 'smtp',
      messageId: info.messageId || null,
      error: null,
    };
  } catch (err) {
    console.error('EMAIL_SEND_FAILED', { email: maskEmail(email), orderNumber, message: err.message, code: err.code });

    return {
      success: false,
      provider: 'smtp',
      messageId: null,
      error: err.message,
    };
  }
}
