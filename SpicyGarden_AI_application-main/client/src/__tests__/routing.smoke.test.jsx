import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../pages/kiosk/WelcomeScreen', () => ({ default: () => <main>welcome</main> }));
vi.mock('../pages/kiosk/OrderType', () => ({ default: () => <main>order-type</main> }));
vi.mock('../pages/kiosk/MenuBrowse', () => ({ default: () => <main>menu</main> }));
vi.mock('../pages/kiosk/ItemCustomize', () => ({ default: () => <main>item-customize</main> }));
vi.mock('../pages/kiosk/Cart', () => ({ default: () => <main>cart</main> }));
vi.mock('../pages/kiosk/Checkout', () => ({ default: () => <main>checkout</main> }));
vi.mock('../pages/kiosk/Payment', () => ({ default: () => <main>payment</main> }));
vi.mock('../pages/kiosk/OrderSuccess', () => ({ default: () => <main>order-success</main> }));
vi.mock('../pages/kiosk/TrackOrder', () => ({ default: () => <main>tracking</main> }));
vi.mock('../components/chat/ChatPanel', () => ({ default: () => <main>chat</main> }));
vi.mock('../pages/admin/Login', () => ({ default: () => <main>admin-login</main> }));
vi.mock('../pages/admin/Dashboard', () => ({ default: () => <main>admin-dashboard</main> }));
vi.mock('../pages/admin/Orders', () => ({ default: () => <main>admin-orders</main> }));
vi.mock('../pages/admin/Kitchen', () => ({ default: () => <main>admin-kitchen</main> }));
vi.mock('../pages/admin/MenuManage', () => ({ default: () => <main>admin-menu</main> }));
vi.mock('../pages/admin/Categories', () => ({ default: () => <main>admin-categories</main> }));
vi.mock('../pages/admin/PaymentHistory', () => ({ default: () => <main>admin-payments</main> }));

import App from '../App';

const routes = [
  ['/', 'welcome'],
  ['/order-type', 'order-type'],
  ['/menu', 'menu'],
  ['/menu/item-123', 'item-customize'],
  ['/cart', 'cart'],
  ['/checkout', 'checkout'],
  ['/payment', 'payment'],
  ['/order-success', 'order-success'],
  ['/track-order', 'tracking'],
  ['/track', 'tracking'],
  ['/chat', 'chat'],
  ['/admin/login', 'admin-login'],
  ['/admin/dashboard', 'admin-dashboard'],
  ['/admin/orders', 'admin-orders'],
  ['/admin/kitchen', 'admin-kitchen'],
  ['/admin/menu', 'admin-menu'],
  ['/admin/categories', 'admin-categories'],
  ['/admin/payments', 'admin-payments'],
];

describe('App route smoke coverage', () => {
  it.each(routes)('renders %s as %s', (path, label) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('currently renders no application page for an unknown route', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/not-a-route']}>
        <App />
      </MemoryRouter>
    );
    expect(container.querySelector('main')).toBeNull();
  });

  it.each([390, 1440])('maps the checkout critical-flow route at %ipx', (width) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    window.dispatchEvent(new Event('resize'));
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText('checkout')).toBeTruthy();
  });
});
