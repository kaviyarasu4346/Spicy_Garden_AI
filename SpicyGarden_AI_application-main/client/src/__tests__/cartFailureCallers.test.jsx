import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  addItem: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  apiGet: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
    useParams: () => ({ itemId: 'menu-item-1' }),
  };
});
vi.mock('react-hot-toast', () => ({
  default: { error: mocks.toastError, success: mocks.toastSuccess },
}));
vi.mock('../lib/api', () => ({
  default: { get: mocks.apiGet },
}));
vi.mock('../hooks/useCart', () => ({
  default: () => ({ addItem: mocks.addItem }),
}));

import DesktopRecommendationRow from '../components/chat/DesktopRecommendationRow';
import ItemCustomize from '../pages/kiosk/ItemCustomize';

const menuItem = {
  _id: 'menu-item-1',
  name: 'Test Curry',
  price: 120,
  effectivePrice: 120,
  image: '',
  isAvailable: true,
};

describe('cart mutation callers', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.apiGet.mockResolvedValue({ data: { item: menuItem } });
  });

  it('does not navigate or show success when customized add fails', async () => {
    mocks.addItem.mockRejectedValue(new Error('Cart service unavailable'));
    render(<ItemCustomize />);

    const addButton = await screen.findByRole('button', { name: /Add to Cart/i });
    fireEvent.click(addButton);

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Cart service unavailable'));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalledWith('/menu');
    expect(addButton.disabled).toBe(false);
  });

  it('retains recommendation success UI only for a successful add', async () => {
    mocks.addItem.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce([]);
    render(<DesktopRecommendationRow item={menuItem} onAdd={mocks.addItem} />);

    const addButton = screen.getByRole('button');
    fireEvent.click(addButton);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to add item to cart'));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();

    fireEvent.click(addButton);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Added Test Curry to cart'));
  });
});
