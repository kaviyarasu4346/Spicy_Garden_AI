import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  kioskCreate: vi.fn(),
  kioskFindOne: vi.fn(),
  menuFindOne: vi.fn(),
  menuFindById: vi.fn(),
}));

vi.mock('../models/KioskSession.js', () => ({
  default: {
    create: mocks.kioskCreate,
    findOne: mocks.kioskFindOne,
  },
}));
vi.mock('../models/MenuItem.js', () => ({
  default: { findOne: mocks.menuFindOne, findById: mocks.menuFindById },
}));

import { hashChatCapability, CHAT_OWNERSHIP_COOKIE } from '../services/chatOwnership.js';
import kioskRouter from '../routes/kiosk.js';
import cartRouter from '../routes/cart.js';

function makeSession(overrides = {}) {
  const cart = [];
  cart.id = vi.fn();
  cart.pull = vi.fn();
  return {
    _id: 'kiosk-db-1',
    sessionId: 'KS-OWNER',
    kioskId: null,
    orderType: 'dine_in',
    tableNumber: null,
    mobileNumber: null,
    email: null,
    status: 'active',
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date('2026-08-09T09:00:00.000Z'),
    cart,
    chatOwnershipCapabilityHash: null,
    chatOwnershipExpiresAt: null,
    save: vi.fn().mockResolvedValue(undefined),
    toObject() {
      return {
        _id: this._id,
        sessionId: this.sessionId,
        kioskId: this.kioskId,
        orderType: this.orderType,
        tableNumber: this.tableNumber,
        mobileNumber: this.mobileNumber,
        email: this.email,
        status: this.status,
        expiresAt: this.expiresAt,
        createdAt: this.createdAt,
        cart: this.cart,
        chatOwnershipCapabilityHash: this.chatOwnershipCapabilityHash,
        chatOwnershipExpiresAt: this.chatOwnershipExpiresAt,
      };
    },
    ...overrides,
  };
}

function app() {
  const instance = express();
  instance.use(express.json());
  instance.use(cookieParser());
  instance.use('/api/kiosk', kioskRouter);
  instance.use('/api/cart', cartRouter);
  return instance;
}

describe('kiosk ownership binding', () => {
  let session;

  beforeEach(() => {
    vi.clearAllMocks();
    session = makeSession();
    mocks.kioskCreate.mockImplementation(async () => session);
    mocks.kioskFindOne.mockImplementation(async ({ sessionId }) =>
      sessionId === session.sessionId ? session : null
    );
    mocks.menuFindOne.mockResolvedValue({
      _id: 'menu-1',
      name: 'Paneer Tikka',
      price: 180,
      discountPrice: null,
      image: null,
      customisationOptions: [],
    });
    mocks.menuFindById.mockResolvedValue(null);
  });

  it('binds the ownership cookie during kiosk-session creation and omits secret fields from the response', async () => {
    const response = await request(app())
      .post('/api/kiosk')
      .send({ orderType: 'dine_in' });

    expect(response.status).toBe(201);
    expect(response.headers['set-cookie']?.[0]).toContain(`${CHAT_OWNERSHIP_COOKIE}=`);
    expect(response.headers['set-cookie']?.[0]).toContain('Path=/api');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(session.chatOwnershipCapabilityHash).toMatch(/^[a-f0-9]{64}$/);
    expect(response.body).not.toHaveProperty('chatOwnershipCapabilityHash');
    expect(response.body).not.toHaveProperty('chatOwnershipExpiresAt');
    expect(response.body.sessionId).toBe('KS-OWNER');
  });

  it('lets a fresh kiosk session reuse the issued ownership cookie for cart read and add flows', async () => {
    const createResponse = await request(app())
      .post('/api/kiosk')
      .send({ orderType: 'dine_in' });

    const cookie = createResponse.headers['set-cookie']?.[0];
    expect(cookie).toContain(`${CHAT_OWNERSHIP_COOKIE}=`);

    const cartResponse = await request(app())
      .get(`/api/cart/${createResponse.body.sessionId}`)
      .set('Cookie', cookie);

    expect(cartResponse.status).toBe(200);
    expect(cartResponse.headers['cache-control']).toBe('private, no-store');
    expect(cartResponse.body).toEqual({ sessionId: 'KS-OWNER', cart: [] });

    const addResponse = await request(app())
      .post(`/api/cart/${createResponse.body.sessionId}/items`)
      .set('Cookie', cookie)
      .send({ itemId: 'menu-1', quantity: 1 });

    expect(addResponse.status).toBe(201);
    expect(addResponse.headers['cache-control']).toBe('private, no-store');
    expect(addResponse.body.sessionId).toBe('KS-OWNER');
    expect(addResponse.body.cart).toHaveLength(1);
    expect(addResponse.body.cart[0]).toMatchObject({
      itemId: 'menu-1',
      name: 'Paneer Tikka',
      price: 180,
      quantity: 1,
    });
  });

  it('rejects kiosk and cart access without the bound browser capability', async () => {
    session.chatOwnershipCapabilityHash = hashChatCapability('owner-secret');
    session.chatOwnershipExpiresAt = session.expiresAt;

    const kioskResponse = await request(app()).get('/api/kiosk/KS-OWNER');
    const cartResponse = await request(app()).get('/api/cart/KS-OWNER');

    expect(kioskResponse.status).toBe(404);
    expect(cartResponse.status).toBe(404);
  });

  it('allows the owning browser to reuse kiosk and cart access with the bound capability', async () => {
    session.chatOwnershipCapabilityHash = hashChatCapability('owner-secret');
    session.chatOwnershipExpiresAt = session.expiresAt;

    const kioskResponse = await request(app())
      .get('/api/kiosk/KS-OWNER')
      .set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=owner-secret`);
    const cartResponse = await request(app())
      .get('/api/cart/KS-OWNER')
      .set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=owner-secret`);

    expect(kioskResponse.status).toBe(200);
    expect(kioskResponse.body.sessionId).toBe('KS-OWNER');
    expect(kioskResponse.body).not.toHaveProperty('chatOwnershipCapabilityHash');
    expect(cartResponse.status).toBe(200);
    expect(cartResponse.body).toEqual({ sessionId: 'KS-OWNER', cart: [] });
  });
});
