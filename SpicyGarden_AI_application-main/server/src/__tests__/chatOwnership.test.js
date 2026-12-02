import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  kioskFindOne: vi.fn(),
  kioskFindOneAndUpdate: vi.fn(),
  kioskFindById: vi.fn(),
  chatFindOne: vi.fn(),
  chatCreate: vi.fn(),
  pendingFindOne: vi.fn(),
  pendingUpdateMany: vi.fn(),
  pendingCreate: vi.fn(),
  menuFind: vi.fn(),
  menuFindOne: vi.fn(),
  menuFindById: vi.fn(),
}));

vi.mock('../models/KioskSession.js', () => ({
  default: {
    findOne: mocks.kioskFindOne,
    findOneAndUpdate: mocks.kioskFindOneAndUpdate,
    findById: mocks.kioskFindById,
  },
}));
vi.mock('../models/ChatSession.js', () => ({
  default: { findOne: mocks.chatFindOne, create: mocks.chatCreate },
}));
vi.mock('../models/PendingChatAction.js', () => ({
  default: {
    findOne: mocks.pendingFindOne,
    create: mocks.pendingCreate,
    updateMany: mocks.pendingUpdateMany,
    updateOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
  },
}));
vi.mock('../models/MenuItem.js', () => ({
  default: {
    find: mocks.menuFind,
    findOne: mocks.menuFindOne,
    findById: mocks.menuFindById,
    aggregate: vi.fn(),
  },
}));
vi.mock('../models/Category.js', () => ({ default: { findOne: vi.fn() } }));
vi.mock('../services/metrics.js', () => ({ trackEvent: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../services/quotaGuard.js', () => ({
  checkQuota: vi.fn().mockResolvedValue({ allowed: true, softLimited: false }),
  recordUsage: vi.fn().mockResolvedValue(undefined),
}));

import {
  CHAT_OWNERSHIP_COOKIE,
  bindKioskChatOwnership,
  chatOwnershipIsValid,
  claimKioskChatOwnership,
  hashChatCapability,
} from '../services/chatOwnership.js';
import chatRouter from '../routes/chat.js';

function makeResponse() {
  return { cookie: vi.fn(), clearCookie: vi.fn() };
}

function requestWithCapability(capability) {
  return { cookies: capability ? { [CHAT_OWNERSHIP_COOKIE]: capability } : {} };
}

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/chat', chatRouter);
  return app;
}

function query(value) {
  return {
    sort: vi.fn().mockResolvedValue(value),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

describe('chat ownership capability primitives', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NODE_ENV;
  });

  it('binds an active kiosk with a random HttpOnly cookie and stores only its hash', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const kiosk = {
      _id: 'kiosk-db-1',
      sessionId: 'KS-OWNER',
      status: 'active',
      expiresAt,
      chatOwnershipCapabilityHash: null,
      save: vi.fn().mockResolvedValue(undefined),
    };
    const res = makeResponse();

    const result = await bindKioskChatOwnership(kiosk, res);

    expect(result.capability).toEqual(expect.any(String));
    expect(result.capability).not.toBe(result.capabilityHash);
    expect(result.capabilityHash).toBe(hashChatCapability(result.capability));
    expect(kiosk.chatOwnershipCapabilityHash).toBe(result.capabilityHash);
    expect(kiosk.chatOwnershipExpiresAt).toBe(expiresAt);
    expect(kiosk.save).toHaveBeenCalledTimes(1);
    expect(res.cookie).toHaveBeenCalledWith(
      CHAT_OWNERSHIP_COOKIE,
      result.capability,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: false, path: '/api' }),
    );
  });

  it('uses Secure first-party ownership cookies for production same-origin API traffic', async () => {
    process.env.NODE_ENV = 'production';
    const expiresAt = new Date(Date.now() + 60_000);
    const kiosk = {
      _id: 'kiosk-db-1',
      sessionId: 'KS-OWNER',
      status: 'active',
      expiresAt,
      chatOwnershipCapabilityHash: null,
      save: vi.fn().mockResolvedValue(undefined),
    };
    const res = makeResponse();

    await bindKioskChatOwnership(kiosk, res);

    expect(res.cookie).toHaveBeenCalledWith(
      CHAT_OWNERSHIP_COOKIE,
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: true, path: '/api' }),
    );
  });

  it('reuses a pre-bound kiosk capability only for the owning browser', async () => {
    const res = makeResponse();
    mocks.kioskFindOne.mockResolvedValue({
      _id: 'kiosk-db-1',
      sessionId: 'KS-OWNER',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      chatOwnershipCapabilityHash: hashChatCapability('owner-secret'),
      chatOwnershipExpiresAt: new Date(Date.now() + 60_000),
    });

    const result = await claimKioskChatOwnership(
      requestWithCapability('owner-secret'),
      res,
      'KS-OWNER',
    );

    expect(result).toMatchObject({
      capability: 'owner-secret',
      capabilityHash: hashChatCapability('owner-secret'),
    });
    expect(res.cookie).toHaveBeenCalled();
  });

  it('does not let a different browser reuse an already-owned kiosk', async () => {
    mocks.kioskFindOne.mockResolvedValue({
      _id: 'kiosk-db-1',
      sessionId: 'KS-OWNER',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      chatOwnershipCapabilityHash: hashChatCapability('owner-secret'),
      chatOwnershipExpiresAt: new Date(Date.now() + 60_000),
    });

    await expect(claimKioskChatOwnership(
      requestWithCapability('foreign-secret'),
      makeResponse(),
      'KS-OWNER',
    )).resolves.toBeNull();
    expect(mocks.kioskFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('does not perform first-claim inside chat when a kiosk was not bound at creation time', async () => {
    mocks.kioskFindOne.mockResolvedValue({
      _id: 'kiosk-db-1',
      sessionId: 'KS-OWNER',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      chatOwnershipCapabilityHash: null,
      chatOwnershipExpiresAt: null,
    });

    await expect(claimKioskChatOwnership(
      requestWithCapability(null),
      makeResponse(),
      'KS-OWNER',
    )).resolves.toBeNull();
  });

  it.each([
    ['missing proof', null, {}],
    ['foreign proof', 'foreign-secret', {}],
    ['foreign kiosk', 'owner-secret', { ownerKioskPublicId: 'KS-FOREIGN' }],
    ['expired proof', 'owner-secret', { ownershipExpiresAt: new Date(Date.now() - 1) }],
    ['revoked proof', 'owner-secret', { ownershipRevokedAt: new Date() }],
  ])('rejects %s', (_label, supplied, overrides) => {
    const chat = {
      ownerKioskPublicId: 'KS-OWNER',
      ownershipCapabilityHash: hashChatCapability('owner-secret'),
      ownershipExpiresAt: new Date(Date.now() + 60_000),
      ownershipRevokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      ...overrides,
    };

    expect(chatOwnershipIsValid(
      chat,
      requestWithCapability(supplied),
      'KS-OWNER',
    )).toBe(false);
  });

  it('accepts only the matching capability for the owning kiosk session', () => {
    const chat = {
      ownerKioskPublicId: 'KS-OWNER',
      ownershipCapabilityHash: hashChatCapability('owner-secret'),
      ownershipExpiresAt: new Date(Date.now() + 60_000),
      ownershipRevokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };

    expect(chatOwnershipIsValid(
      chat,
      requestWithCapability('owner-secret'),
      'KS-OWNER',
    )).toBe(true);
  });
});

describe('chat history, continuation, and clear ownership', () => {
  let chatSession;

  beforeEach(() => {
    vi.clearAllMocks();
    chatSession = {
      _id: 'chat-db-1',
      sessionId: 'CHAT-OWNER',
      ownerKioskSessionId: 'kiosk-db-1',
      ownerKioskPublicId: 'KS-OWNER',
      cartId: 'kiosk-db-1',
      ownershipCapabilityHash: hashChatCapability('owner-secret'),
      ownershipExpiresAt: new Date(Date.now() + 60_000),
      ownershipRevokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      messages: [{ role: 'user', content: 'private preference' }],
      customerPreferences: { diabetes: true },
      conversationState: {},
      createdAt: new Date('2026-07-31T10:00:00Z'),
      lastActivityAt: new Date('2026-07-31T10:01:00Z'),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mocks.chatFindOne.mockResolvedValue(chatSession);
    mocks.pendingFindOne.mockImplementation(() => query(null));
    mocks.pendingUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mocks.pendingCreate.mockResolvedValue({ _id: 'pending-1' });
    mocks.menuFind.mockReturnValue({ lean: vi.fn().mockResolvedValue([]) });
    mocks.menuFindOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });
  });

  it.each([
    ['without ownership proof', null],
    ['with foreign ownership proof', 'foreign-secret'],
  ])('rejects history %s with a generic response containing no customer data', async (_label, capability) => {
    let req = request(makeApp()).get('/api/chat/CHAT-OWNER/history');
    if (capability) req = req.set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=${capability}`);
    const response = await req;

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Chat session unavailable.' });
    expect(JSON.stringify(response.body)).not.toContain('private preference');
    expect(JSON.stringify(response.body)).not.toContain('diabetes');
  });

  it('lets the owning kiosk session read and continue its chat', async () => {
    const app = makeApp();
    const cookie = `${CHAT_OWNERSHIP_COOKIE}=owner-secret`;

    const history = await request(app)
      .get('/api/chat/CHAT-OWNER/history')
      .set('Cookie', cookie);
    const continued = await request(app)
      .post('/api/chat')
      .set('Cookie', cookie)
      .send({ sessionId: 'CHAT-OWNER', kioskSessionId: 'KS-OWNER', message: 'hello' });

    expect(history.status).toBe(200);
    expect(history.body).toMatchObject({
      sessionId: 'CHAT-OWNER',
      customerPreferences: { diabetes: true },
    });
    expect(continued.status).toBe(200);
    expect(continued.body).toMatchObject({
      sessionId: 'CHAT-OWNER',
      message: expect.any(String),
      source: 'local',
      modelCalled: false,
      tokensUsed: 0,
    });
    expect(chatSession.save).toHaveBeenCalled();
  });

  it('turns a direct chat add request into a pending action without cart mutation', async () => {
    const item = {
      _id: 'menu-1',
      name: 'Chicken 65',
      price: 220,
      discountPrice: 180,
      isActive: true,
      isAvailable: true,
      stockStatus: 'in_stock',
      customisationOptions: [],
    };
    const kiosk = {
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [],
      save: vi.fn().mockResolvedValue(undefined),
    };
    chatSession.conversationState.lastRecommendedItems = [item];
    mocks.menuFind.mockReturnValue({ lean: vi.fn().mockResolvedValue([item]) });
    mocks.menuFindOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(item) });
    mocks.menuFindById.mockResolvedValue(item);
    mocks.kioskFindById.mockResolvedValue(kiosk);

    const response = await request(makeApp())
      .post('/api/chat')
      .set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=owner-secret`)
      .send({
        sessionId: 'CHAT-OWNER',
        kioskSessionId: 'KS-OWNER',
        message: 'add Chicken 65 to my cart',
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      sessionId: 'CHAT-OWNER',
      message: expect.stringMatching(/confirm or cancel/i),
      source: 'context',
      modelCalled: false,
      tokensUsed: 0,
    });
    expect(response.body).not.toHaveProperty('cartAction');
    expect(kiosk.cart).toEqual([]);
    expect(kiosk.save).not.toHaveBeenCalled();
    expect(mocks.pendingCreate).toHaveBeenCalledWith(expect.objectContaining({
      actionType: 'addToCart',
      arguments: expect.objectContaining({ itemId: 'menu-1', quantity: 1 }),
    }));
  });

  it('prevents a foreign browser from clearing chat history', async () => {
    const response = await request(makeApp())
      .delete('/api/chat/CHAT-OWNER/history')
      .set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=foreign-secret`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Chat session unavailable.' });
    expect(chatSession.messages).toHaveLength(1);
    expect(chatSession.save).not.toHaveBeenCalled();
  });

  it('lets the owner clear history, cancels pending actions, and revokes the proof', async () => {
    const response = await request(makeApp())
      .delete('/api/chat/CHAT-OWNER/history')
      .set('Cookie', `${CHAT_OWNERSHIP_COOKIE}=owner-secret`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: 'Chat history cleared.',
      sessionId: 'CHAT-OWNER',
    });
    expect(chatSession.messages).toEqual([]);
    expect(chatSession.conversationState).toEqual({});
    expect(chatSession.ownershipRevokedAt).toEqual(expect.any(Date));
    expect(mocks.pendingUpdateMany).toHaveBeenCalledWith(
      { chatSessionId: 'chat-db-1', status: 'pending' },
      { $set: { status: 'cancelled', cancelledAt: expect.any(Date) } },
    );
  });
});
