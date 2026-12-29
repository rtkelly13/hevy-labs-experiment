import { describe, expect, it } from 'vitest';
import { createOAuthState, sealJson, unsealJson } from '@/lib/auth/crypto';

describe('session crypto', () => {
  const secret = 'test-session-secret-with-plenty-of-entropy-1234';

  it('round-trips arbitrary JSON payloads', () => {
    const payload = {
      accessToken: 'tok_abc123',
      refreshToken: 'ref_xyz789',
      expiresAt: 1_900_000_000_000,
      scope: 'read-workout read-routine',
    };

    const sealed = sealJson(payload, secret);
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(unsealJson<typeof payload>(sealed, secret)).toEqual(payload);
  });

  it('rejects wrong secret and tampered ciphertext', () => {
    const sealed = sealJson({ ok: true }, secret);
    expect(unsealJson(sealed, 'different-secret-value-00000000')).toBeNull();

    const parts = sealed.split('.');
    parts[3] = `${parts[3]}A`;
    expect(unsealJson(parts.join('.'), secret)).toBeNull();
    expect(unsealJson('malformed', secret)).toBeNull();
  });

  it('generates unique URL-safe OAuth state tokens', () => {
    const a = createOAuthState();
    const b = createOAuthState();
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
