export function formatPrice(amount) {
  return `Rs.${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function formatPriceDecimal(amount) {
  return `Rs.${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function maskMobile(mobile) {
  if (!mobile || mobile.length < 4) return mobile;
  return '******' + mobile.slice(-4);
}

export function getSpiceLabel(level) {
  const labels = {
    0: 'Non-spicy',
    1: 'Very Mild',
    2: 'Mild',
    3: 'Medium Spicy',
    4: 'Spicy',
    5: 'Extremely Spicy',
  };
  return labels[level] || 'Mild';
}

export function getSpiceIcons(level) {
  return Math.min(Math.max(level || 0, 0), 5);
}

export function getOrderStatusDisplay(status) {
  const map = {
    PAYMENT_PENDING: 'Awaiting Payment',
    CONFIRMED: 'Order Received',
    ACCEPTED: 'Order Accepted',
    PREPARING: 'Preparing Your Food',
    READY: 'Ready for Collection',
    SERVED: 'Served',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    PAYMENT_FAILED: 'Payment Failed',
  };
  return map[status] || status;
}

export function getCustomerStatusDisplay(status) {
  const map = {
    PAYMENT_PENDING: 'Processing Payment',
    CONFIRMED: 'Order Received',
    ACCEPTED: 'Order Received',
    PREPARING: 'Preparing Your Food',
    READY: 'Ready for Collection',
    SERVED: 'Completed',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    PAYMENT_FAILED: 'Payment Failed',
  };
  return map[status] || status;
}

export function generateSessionId() {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `KS-${dateStr}-${code}`;
}
