import { describe, expect, it } from 'vitest';
import { parseBoundedPositiveInteger } from '../config/env.js';

describe('provider configuration validation', () => {
  it('uses the existing output-token default when configuration is absent', () => {
    expect(parseBoundedPositiveInteger('AI_MAX_OUTPUT_TOKENS', undefined, 350, 8192)).toBe(350);
    expect(parseBoundedPositiveInteger('AI_MAX_OUTPUT_TOKENS', '', 350, 8192)).toBe(350);
    expect(parseBoundedPositiveInteger(
      'AI_PROVIDER_TIMEOUT_MS', undefined, 15000, 120000, 1000
    )).toBe(15000);
  });

  it('accepts bounded integer output and timeout values', () => {
    expect(parseBoundedPositiveInteger('AI_MAX_OUTPUT_TOKENS', '512', 350, 8192)).toBe(512);
    expect(parseBoundedPositiveInteger('AI_PROVIDER_TIMEOUT_MS', '15000', 15000, 120000, 1000)).toBe(15000);
  });

  it.each(['0', '-1', 'NaN', '12.5', '350tokens', '8193'])(
    'rejects invalid output-token value %s safely',
    (value) => {
      expect(() => parseBoundedPositiveInteger('AI_MAX_OUTPUT_TOKENS', value, 350, 8192))
        .toThrow('Invalid AI_MAX_OUTPUT_TOKENS configuration.');
    }
  );

  it.each(['999', '120001'])(
    'rejects unreasonable timeout value %s safely',
    (value) => {
      expect(() => parseBoundedPositiveInteger(
        'AI_PROVIDER_TIMEOUT_MS', value, 15000, 120000, 1000
      )).toThrow('Invalid AI_PROVIDER_TIMEOUT_MS configuration.');
    }
  );
});
