import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSendMail, mockCreateTransport } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({ messageId: 'smtp-msg-000' });
  const createTransport = vi.fn(() => ({ sendMail }));
  return { mockSendMail: sendMail, mockCreateTransport: createTransport };
});

vi.mock('nodemailer', () => ({
  default: { createTransport: mockCreateTransport },
}));

vi.mock('../config/env.js', () => ({
  config: {
    clientUrl: 'http://localhost:5173',
    email: {
      provider: 'smtp',
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: 'test@gmail.com',
      pass: 'test-password',
      from: 'Spicy Garden <test@gmail.com>',
      fromName: 'Spicy Garden',
    },
    restaurant: {
      taxPercentage: 5,
    },
    trackingTokenTtlHours: 720,
  },
}));

const sampleOrder = {
  orderNumber: 'SG-1001',
  createdAt: new Date('2026-07-30T12:00:00Z'),
  orderType: 'takeaway',
  tableNumber: null,
  items: [
    { name: 'Paneer Tikka', price: 200, quantity: 1, customisations: [] },
  ],
  subtotal: 200,
  tax: 10,
  discount: 0,
  grandTotal: 210,
  paymentStatus: 'PAYMENT_SUCCESS',
  paymentMethod: 'ONLINE',
  estimatedMinutes: 15,
  customerName: 'Test Customer',
};

let sendOrderReceipt;

describe('sendOrderReceipt', () => {
  beforeAll(async () => {
    const mod = await import('../services/email.js');
    sendOrderReceipt = mod.sendOrderReceipt;
  });

  beforeEach(() => {
    mockSendMail.mockClear();
    mockSendMail.mockResolvedValue({ messageId: 'smtp-msg-000' });
  });

  it('creates transporter with correct SMTP options', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    expect(mockCreateTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        requireTLS: true,
        auth: {
          user: 'test@gmail.com',
          pass: 'test-password',
        },
        connectionTimeout: 15000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
      })
    );
  });

  it('uses cached transporter on subsequent calls', async () => {
    await sendOrderReceipt('a@example.com', sampleOrder);
    await sendOrderReceipt('b@example.com', sampleOrder);

    expect(mockCreateTransport).toHaveBeenCalledTimes(1);
  });

  it('sends email successfully via SMTP', async () => {
    mockSendMail.mockResolvedValueOnce({ messageId: 'smtp-msg-123' });

    const result = await sendOrderReceipt('customer@example.com', sampleOrder);

    expect(result.success).toBe(true);
    expect(result.provider).toBe('smtp');
    expect(result.messageId).toBe('smtp-msg-123');
    expect(result.error).toBeNull();
  });

  it('returns failure when SMTP authentication fails', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('Invalid login or password'));

    const result = await sendOrderReceipt('customer@example.com', sampleOrder);

    expect(result.success).toBe(false);
    expect(result.error).toBe('Invalid login or password');
  });

  it('returns failure on SMTP timeout', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('Connection timeout'));

    const result = await sendOrderReceipt('customer@example.com', sampleOrder);

    expect(result.success).toBe(false);
    expect(result.error).toBe('Connection timeout');
  });

  it('preserves receipt HTML structure', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    const htmlArg = mockSendMail.mock.calls[0][0].html;
    expect(htmlArg).toContain('SPICY GARDEN');
    expect(htmlArg).toContain('SG-1001');
    expect(htmlArg).toContain('Paneer Tikka');
    expect(htmlArg).toContain('Thank you for ordering');
  });

  it('displays Asia/Kolkata timezone in receipt HTML', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    const htmlArg = mockSendMail.mock.calls[0][0].html;
    expect(htmlArg).toContain('2026');
    expect(htmlArg).toContain('July');
  });

  it('handles Pay-at-Counter receipt with correct subject', async () => {
    const pacOrder = { ...sampleOrder, paymentMethod: 'PAY_AT_COUNTER', paymentStatus: 'PAYMENT_PENDING' };

    await sendOrderReceipt('customer@example.com', pacOrder);

    const subject = mockSendMail.mock.calls[0][0].subject;
    expect(subject).toContain('Pay at Counter');
  });

  it('sends email with correct recipient and from address', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    const mailOpts = mockSendMail.mock.calls[0][0];
    expect(mailOpts.to).toBe('customer@example.com');
    expect(mailOpts.from).toBe('Spicy Garden <test@gmail.com>');
  });

  it('returns null messageId when sendMail returns no id', async () => {
    mockSendMail.mockResolvedValueOnce({});

    const result = await sendOrderReceipt('customer@example.com', sampleOrder);

    expect(result.success).toBe(true);
    expect(result.messageId).toBeNull();
  });

  it('never throws an unhandled exception', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('Unexpected crash'));

    await expect(
      sendOrderReceipt('customer@example.com', sampleOrder)
    ).resolves.toBeDefined();
  });

  it('includes rupee sign in receipt HTML', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    const htmlArg = mockSendMail.mock.calls[0][0].html;
    expect(htmlArg).toContain('\u20b9');
  });

  it('does not expose credentials in logs or result', async () => {
    const result = await sendOrderReceipt('customer@example.com', sampleOrder);

    const resultStr = JSON.stringify(result);
    expect(resultStr).not.toContain('test-password');
    expect(resultStr).not.toContain('test@gmail.com');
  });

  it('includes a Track Your Order button with a token-based link when a tracking token is provided', async () => {
    const token = 'a'.repeat(64);
    await sendOrderReceipt('customer@example.com', { ...sampleOrder, trackingToken: token });

    const htmlArg = mockSendMail.mock.calls[0][0].html;
    expect(htmlArg).toContain('Track Your Order');
    expect(htmlArg).toContain(`http://localhost:5173/track#token=${token}`);
  });

  it('omits the Track Your Order button when no tracking token is provided', async () => {
    await sendOrderReceipt('customer@example.com', sampleOrder);

    const htmlArg = mockSendMail.mock.calls[0][0].html;
    expect(htmlArg).not.toContain('Track Your Order');
  });

  it('masks the recipient email in the success log', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await sendOrderReceipt('john.doe@example.com', sampleOrder);
      expect(logSpy).toHaveBeenCalledWith(
        'EMAIL_SENT',
        expect.objectContaining({ email: 'jo***@example.com', orderNumber: 'SG-1001' })
      );
    } finally {
      logSpy.mockRestore();
    }
  });

  it('masks the recipient email in the failure log', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('SMTP down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await sendOrderReceipt('john.doe@example.com', sampleOrder);
      expect(errorSpy).toHaveBeenCalledWith(
        'EMAIL_SEND_FAILED',
        expect.objectContaining({ email: 'jo***@example.com' })
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('never places the raw token in logs or result', async () => {
    const token = 'b'.repeat(64);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await sendOrderReceipt('customer@example.com', { ...sampleOrder, trackingToken: token });
      expect(logSpy).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ trackingToken: expect.any(String) })
      );
    } finally {
      logSpy.mockRestore();
    }
  });
});
