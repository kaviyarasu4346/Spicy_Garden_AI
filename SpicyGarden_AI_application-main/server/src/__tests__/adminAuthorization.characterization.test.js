import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  paymentAggregate: vi.fn(),
  adminFindById: vi.fn(),
  users: new Map(),
}));

vi.mock('../config/env.js', () => ({
  config: {
    jwt: { secret: 'characterization-secret', expiresIn: '24h' },
    nodeEnv: 'test',
  },
}));
vi.mock('../models/Payment.js', () => ({
  default: {
    aggregate: mocks.paymentAggregate,
  },
}));
vi.mock('../models/AdminUser.js', () => ({
  default: {
    findById: mocks.adminFindById,
    findOne: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  },
}));

import paymentRouter from '../routes/admin/payments.js';
import authRouter from '../routes/admin/auth.js';

function selectable(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/admin/payments', paymentRouter);
  app.use('/admin/auth', authRouter);
  return app;
}

function cookieFor(role, id = `user-${role}`) {
  const token = jwt.sign({ id, email: `${role.toLowerCase()}@example.com`, role }, 'characterization-secret');
  return `admin_token=${token}`;
}

describe('admin authorization current behaviour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.users.clear();
    mocks.paymentAggregate.mockResolvedValue([{
      payments: [],
      statistics: [],
      metadata: [],
    }]);
    mocks.adminFindById.mockImplementation((id) => selectable(mocks.users.get(id) || null));
  });

  it('rejects anonymous access to a mounted admin route', async () => {
    const res = await request(makeApp()).get('/admin/payments');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Authentication required' });
  });

  it.each(['SUPER_ADMIN', 'RESTAURANT_ADMIN', 'CASHIER'])(
    'grants %s the approved payments access using the current database role',
    async (role) => {
      mocks.users.set(`user-${role}`, {
        _id: `user-${role}`,
        email: `${role.toLowerCase()}@example.com`,
        role,
        isActive: true,
      });
      const res = await request(makeApp())
        .get('/admin/payments')
        .set('Cookie', cookieFor(role));
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ payments: [], pagination: { total: 0 } });
    }
  );

  it('rejects KITCHEN_STAFF from payment reporting', async () => {
    mocks.users.set('user-KITCHEN_STAFF', {
      _id: 'user-KITCHEN_STAFF',
      email: 'kitchen@example.com',
      role: 'KITCHEN_STAFF',
      isActive: true,
    });

    const res = await request(makeApp())
      .get('/admin/payments')
      .set('Cookie', cookieFor('SUPER_ADMIN', 'user-KITCHEN_STAFF'));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'Insufficient permissions' });
  });

  it('rejects a deactivated user from /me when the JWT remains valid', async () => {
    mocks.users.set('user-disabled', {
      _id: 'user-disabled',
      email: 'disabled@example.com',
      role: 'KITCHEN_STAFF',
      isActive: false,
    });

    const res = await request(makeApp())
      .get('/admin/auth/me')
      .set('Cookie', cookieFor('KITCHEN_STAFF', 'user-disabled'));

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid or expired token' });
  });

  it('rejects a deleted user with the same generic 401 response', async () => {
    const res = await request(makeApp())
      .get('/admin/auth/me')
      .set('Cookie', cookieFor('SUPER_ADMIN', 'deleted-user'));

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid or expired token' });
  });

  it('applies a database demotion immediately instead of the JWT role', async () => {
    mocks.users.set('demoted-user', {
      _id: 'demoted-user',
      email: 'demoted@example.com',
      role: 'KITCHEN_STAFF',
      isActive: true,
    });

    const res = await request(makeApp())
      .get('/admin/payments')
      .set('Cookie', cookieFor('SUPER_ADMIN', 'demoted-user'));

    expect(res.status).toBe(403);
  });

  it('applies a database promotion immediately instead of the JWT role', async () => {
    mocks.users.set('promoted-user', {
      _id: 'promoted-user',
      email: 'promoted@example.com',
      role: 'CASHIER',
      isActive: true,
    });

    const res = await request(makeApp())
      .get('/admin/payments')
      .set('Cookie', cookieFor('KITCHEN_STAFF', 'promoted-user'));

    expect(res.status).toBe(200);
  });
});
