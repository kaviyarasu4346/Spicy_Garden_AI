import { describe, it, expect } from 'vitest';

describe('sessionReset module', () => {
  it('should export resetCompletedKioskSession function', async () => {
    const mod = await import('../utils/sessionReset.js');
    expect(typeof mod.resetCompletedKioskSession).toBe('function');
  });
});

describe('vectorSearch module', () => {
  it('should export vectorSearch function', async () => {
    const mod = await import('../services/vectorSearch.js');
    expect(typeof mod.vectorSearch).toBe('function');
  });

  it('should export invalidateCache function', async () => {
    const mod = await import('../services/vectorSearch.js');
    expect(typeof mod.invalidateCache).toBe('function');
  });

  it('should export generateEmbeddingsForAll function', async () => {
    const mod = await import('../services/vectorSearch.js');
    expect(typeof mod.generateEmbeddingsForAll).toBe('function');
  });
});

describe('rag module', () => {
  it('should export searchMenu function', async () => {
    const mod = await import('../services/rag.js');
    expect(typeof mod.searchMenu).toBe('function');
  }, 15000);

  it('should export getContextForChat function', async () => {
    const mod = await import('../services/rag.js');
    expect(typeof mod.getContextForChat).toBe('function');
  }, 15000);
});

describe('ai module', () => {
  it('should export handleChat function', async () => {
    const mod = await import('../services/ai.js');
    expect(typeof mod.handleChat).toBe('function');
  }, 15000);
});

describe('kolkataDate module', () => {
  it('should export getKolkataDate function', async () => {
    const mod = await import('../utils/kolkataDate.js');
    expect(typeof mod.getKolkataDate).toBe('function');
  });

  it('should export getKolkataDayRange function', async () => {
    const mod = await import('../utils/kolkataDate.js');
    expect(typeof mod.getKolkataDayRange).toBe('function');
  });

  it('should export getKolkataMonthRange function', async () => {
    const mod = await import('../utils/kolkataDate.js');
    expect(typeof mod.getKolkataMonthRange).toBe('function');
  });

  it('getKolkataDate should return YYYY-MM-DD format', async () => {
    const mod = await import('../utils/kolkataDate.js');
    const date = mod.getKolkataDate(new Date('2026-07-30T12:00:00Z'));
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('billNumber module', () => {
  it('should export assignBillNumber function', async () => {
    const mod = await import('../services/billNumber.js');
    expect(typeof mod.assignBillNumber).toBe('function');
  });
});

describe('orderNumber module', () => {
  it('should export generateOrderNumber function', async () => {
    const mod = await import('../services/orderNumber.js');
    expect(typeof mod.generateOrderNumber).toBe('function');
  });
});
