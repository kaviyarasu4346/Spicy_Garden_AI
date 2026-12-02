import { describe, expect, it } from 'vitest';
import { getAdminHome, getAdminNavigation } from '../lib/adminAccess.js';

describe('admin role navigation', () => {
  it.each([
    ['SUPER_ADMIN', '/admin/dashboard'],
    ['RESTAURANT_ADMIN', '/admin/dashboard'],
    ['KITCHEN_STAFF', '/admin/kitchen'],
    ['CASHIER', '/admin/payments'],
  ])('routes %s to an authorized landing page', (role, expected) => {
    expect(getAdminHome(role)).toBe(expected);
  });

  it('keeps full administrative navigation for approved admin roles', () => {
    expect(getAdminNavigation('RESTAURANT_ADMIN').map(({ path }) => path)).toEqual([
      '/admin/dashboard',
      '/admin/orders',
      '/admin/kitchen',
      '/admin/menu',
      '/admin/categories',
      '/admin/payments',
    ]);
  });

  it('limits kitchen navigation to order preparation work', () => {
    expect(getAdminNavigation('KITCHEN_STAFF').map(({ path }) => path)).toEqual([
      '/admin/orders',
      '/admin/kitchen',
    ]);
  });

  it('limits cashier navigation to order and payment work', () => {
    expect(getAdminNavigation('CASHIER').map(({ path }) => path)).toEqual([
      '/admin/orders',
      '/admin/payments',
    ]);
  });
});
