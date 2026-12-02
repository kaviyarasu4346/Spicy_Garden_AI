import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  apiPost: vi.fn(),
  refreshCart: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  razorpayOptions: null,
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});
vi.mock('react-hot-toast', () => ({
  default: { success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock('../lib/api', () => ({ default: { post: mocks.apiPost } }));
vi.mock('../hooks/useSession', () => ({
  default: () => ({ sessionId: 'KS-PAY-1', orderType: 'takeaway' }),
}));
vi.mock('../hooks/useCart', () => ({
  default: () => ({
    items: [{ _id: 'line-1', name: 'Curry', price: 101, quantity: 1 }],
    subtotal: 101,
    tax: 5,
    grandTotal: 106,
    loading: false,
    refreshCart: mocks.refreshCart,
  }),
}));
vi.mock('../components/common/SafeFoodImage', () => ({
  default: ({ alt }) => <span>{alt}</span>,
}));

import Payment from '../pages/kiosk/Payment';

const customer = {
  customerName: 'Test Customer',
  mobileNumber: '9876543210',
  email: 'customer@example.com',
  orderType: 'takeaway',
  tableNumber: '',
};

describe('Payment frontend contract', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('spicy_garden_customer', JSON.stringify(customer));
    document.body.innerHTML = '<div id="razorpay-script"></div>';
    mocks.navigate.mockReset();
    mocks.apiPost.mockReset();
    mocks.refreshCart.mockReset().mockResolvedValue([]);
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    mocks.razorpayOptions = null;
    window.Razorpay = class Razorpay {
      constructor(options) { mocks.razorpayOptions = options; }
      on() {}
      open() {}
    };
  });

  it('preserves create/verify payloads and stores the server-authoritative online result', async () => {
    mocks.apiPost.mockImplementation(async (url) => {
      if (url === '/payments/create-order') {
        return { data: {
          orderId: 'order-1',
          orderNumber: 'SG-1001',
          razorpayOrderId: 'rzp-order-1',
          amount: 106.05,
          currency: 'INR',
          keyId: 'rzp-key',
        } };
      }
      if (url === '/payments/verify') {
        return { data: {
          billNumber: 'SG-101',
          businessDate: '2026-08-01',
          dailySequence: 1,
          estimatedMinutes: 20,
        } };
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    render(<Payment />);
    fireEvent.click(screen.getByText('Pay Online'));
    await waitFor(() => expect(mocks.razorpayOptions?.order_id).toBe('rzp-order-1'));
    expect(mocks.razorpayOptions.amount).toBe(10605);
    expect(mocks.apiPost).toHaveBeenCalledWith('/payments/create-order', {
      sessionId: 'KS-PAY-1',
      mobileNumber: customer.mobileNumber,
      email: customer.email,
      orderType: 'takeaway',
      tableNumber: '',
      customerName: customer.customerName,
    });

    await mocks.razorpayOptions.handler({
      razorpay_order_id: 'rzp-order-1',
      razorpay_payment_id: 'pay-1',
      razorpay_signature: 'signature',
    });

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/order-success'));
    expect(mocks.apiPost).toHaveBeenCalledWith('/payments/verify', {
      razorpay_order_id: 'rzp-order-1',
      razorpay_payment_id: 'pay-1',
      razorpay_signature: 'signature',
      sessionId: 'KS-PAY-1',
    });
    expect(JSON.parse(localStorage.getItem('spicy_garden_last_order'))).toMatchObject({
      sessionId: 'KS-PAY-1',
      grandTotal: 106.05,
      billNumber: 'SG-101',
      dailySequence: 1,
    });
    expect(localStorage.getItem('spicy_garden_customer')).toBeNull();
  });

  it('keeps customer state and suppresses success navigation after verification fails', async () => {
    mocks.apiPost
      .mockResolvedValueOnce({ data: {
        orderId: 'order-1', orderNumber: 'SG-1001', razorpayOrderId: 'rzp-order-1',
        amount: 106.05, currency: 'INR', keyId: 'rzp-key',
      } })
      .mockRejectedValueOnce({ response: { status: 400 } });

    render(<Payment />);
    fireEvent.click(screen.getByText('Pay Online'));
    await waitFor(() => expect(mocks.razorpayOptions).not.toBeNull());
    await mocks.razorpayOptions.handler({
      razorpay_order_id: 'rzp-order-1',
      razorpay_payment_id: 'pay-1',
      razorpay_signature: 'invalid',
    });

    await waitFor(() => expect(screen.getByText('Payment verification failed. Please contact support.')).toBeTruthy());
    expect(mocks.navigate).not.toHaveBeenCalledWith('/order-success');
    expect(JSON.parse(localStorage.getItem('spicy_garden_customer'))).toEqual(customer);
  });

  it('preserves the pay-at-counter storage and navigation workflow', async () => {
    mocks.apiPost.mockResolvedValue({ data: {
      orderId: 'order-cash',
      orderNumber: 'SG-1002',
      billNumber: 'SG-102',
      businessDate: '2026-08-01',
      dailySequence: 2,
      emailSent: true,
    } });

    render(<Payment />);
    fireEvent.click(screen.getByText('Pay at Counter'));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/order-success'));
    expect(mocks.apiPost).toHaveBeenCalledWith('/payments/pay-at-counter', expect.objectContaining({
      sessionId: 'KS-PAY-1',
      mobileNumber: customer.mobileNumber,
      email: customer.email,
    }));
    expect(JSON.parse(localStorage.getItem('spicy_garden_last_order'))).toMatchObject({
      orderId: 'order-cash',
      sessionId: 'KS-PAY-1',
      paymentMethod: 'PAY_AT_COUNTER',
      billNumber: 'SG-102',
    });
  });
});
