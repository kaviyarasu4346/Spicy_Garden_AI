import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  ownedSession: vi.fn(),
  findMenuItem: vi.fn(),
  findMenuItemById: vi.fn(),
}));

vi.mock('../services/chatOwnership.js', () => ({
  loadOwnedActiveKioskSession: mocks.ownedSession,
}));
vi.mock('../models/MenuItem.js', () => ({
  default: {
    findOne: mocks.findMenuItem,
    findById: mocks.findMenuItemById,
  },
}));

import cartRouter from '../routes/cart.js';

function makeSession() {
  const cart = [];
  cart.id = (id) => cart.find((item) => item._id === id);
  cart.pull = (id) => {
    const index = cart.findIndex((item) => item._id === id);
    if (index >= 0) cart.splice(index, 1);
  };
  const originalPush = cart.push.bind(cart);
  cart.push = (value) => originalPush({ _id: `cart-${cart.length + 1}`, ...value });

  return {
    sessionId: 'KS-CART-1',
    status: 'active',
    expiresAt: new Date(Date.now() + 60_000),
    cart,
    save: vi.fn().mockResolvedValue(undefined),
  };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/cart', cartRouter);
  return app;
}

describe('cart route current behaviour', () => {
  let session;

  beforeEach(() => {
    vi.clearAllMocks();
    session = makeSession();
    mocks.ownedSession.mockResolvedValue(session);
    mocks.findMenuItem.mockResolvedValue({
      _id: 'menu-1',
      name: 'Discount Curry',
      price: 150,
      discountPrice: 100,
      image: null,
      customisationOptions: [{ name: 'Special Sauce', price: 10 }],
    });
    mocks.findMenuItemById.mockImplementation(async () => mocks.findMenuItem());
  });

  it('returns the server-mutated cart for add, update, get, and remove', async () => {
    const app = makeApp();

    const added = await request(app)
      .post('/cart/KS-CART-1/items')
      .send({
        itemId: 'menu-1',
        quantity: 2,
        customisations: ['Special Sauce', 'Extra Cheese'],
        spiceLevel: 3,
      });

    expect(added.status).toBe(201);
    expect(added.body.cart[0]).toMatchObject({
      _id: 'cart-1',
      name: 'Discount Curry',
      price: 140,
      quantity: 2,
      customisations: ['Special Sauce', 'Extra Cheese'],
    });

    const updated = await request(app)
      .patch('/cart/KS-CART-1/items/cart-1')
      .send({ quantity: 3, customisations: ['Extra Gravy'] });

    expect(updated.status).toBe(200);
    expect(updated.body.cart[0]).toMatchObject({ price: 120, quantity: 3 });

    const fetched = await request(app).get('/cart/KS-CART-1');
    expect(fetched.status).toBe(200);
    expect(fetched.body.cart).toEqual(updated.body.cart);

    const removed = await request(app).delete('/cart/KS-CART-1/items/cart-1');
    expect(removed.status).toBe(200);
    expect(removed.body.cart).toEqual([]);
    expect(session.save).toHaveBeenCalledTimes(3);
  });
});
