const ADMINISTRATIVE_ROLES = ['SUPER_ADMIN', 'RESTAURANT_ADMIN'];

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: 'dashboard', roles: ADMINISTRATIVE_ROLES },
  {
    label: 'Orders',
    path: '/admin/orders',
    icon: 'receipt_long',
    roles: [...ADMINISTRATIVE_ROLES, 'KITCHEN_STAFF', 'CASHIER'],
  },
  { label: 'Kitchen', path: '/admin/kitchen', icon: 'skillet', roles: [...ADMINISTRATIVE_ROLES, 'KITCHEN_STAFF'] },
  { label: 'Menu', path: '/admin/menu', icon: 'menu_book', roles: ADMINISTRATIVE_ROLES },
  { label: 'Categories', path: '/admin/categories', icon: 'category', roles: ADMINISTRATIVE_ROLES },
  { label: 'Payments', path: '/admin/payments', icon: 'payments', roles: [...ADMINISTRATIVE_ROLES, 'CASHIER'] },
];

export function getAdminHome(role) {
  if (role === 'KITCHEN_STAFF') return '/admin/kitchen';
  if (role === 'CASHIER') return '/admin/payments';
  return '/admin/dashboard';
}

export function getAdminNavigation(role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
