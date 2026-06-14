import { describe, it, expect } from 'vitest';
import { createHmac } from 'crypto';
import { verifyGitHubSignature, signPayload } from '../../../src/utils/crypto.js';

const SECRET = 'test-secret-key-for-unit-tests';
const PAYLOAD = Buffer.from(JSON.stringify({ action: 'opened', number: 1 }));

function makeSignature(body: Buffer, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

describe('verifyGitHubSignature', () => {
  it('returns true for a valid signature', () => {
    const sig = makeSignature(PAYLOAD, SECRET);
    expect(verifyGitHubSignature(PAYLOAD, sig, SECRET)).toBe(true);
  });

  it('returns false when signature is undefined', () => {
    expect(verifyGitHubSignature(PAYLOAD, undefined, SECRET)).toBe(false);
  });

  it('returns false when signature is empty string', () => {
    expect(verifyGitHubSignature(PAYLOAD, '', SECRET)).toBe(false);
  });

  it('returns false when algorithm prefix is wrong', () => {
    const hash = createHmac('sha256', SECRET).update(PAYLOAD).digest('hex');
    expect(verifyGitHubSignature(PAYLOAD, `sha1=${hash}`, SECRET)).toBe(false);
  });

  it('returns false when payload has been tampered', () => {
    const sig = makeSignature(PAYLOAD, SECRET);
    const tampered = Buffer.from(JSON.stringify({ action: 'opened', number: 999 }));
    expect(verifyGitHubSignature(tampered, sig, SECRET)).toBe(false);
  });

  it('returns false when wrong secret is used', () => {
    const sig = makeSignature(PAYLOAD, 'wrong-secret');
    expect(verifyGitHubSignature(PAYLOAD, sig, SECRET)).toBe(false);
  });

  it('returns false when hash has wrong length (prevents length-extension bypass)', () => {
    const shortHash = 'sha256=deadbeef';
    expect(verifyGitHubSignature(PAYLOAD, shortHash, SECRET)).toBe(false);
  });
});

describe('signPayload', () => {
  it('produces a verifiable signature', () => {
    const sig = signPayload(PAYLOAD.toString(), SECRET);
    expect(verifyGitHubSignature(PAYLOAD, sig, SECRET)).toBe(true);
  });

  it('produces sha256= prefixed output', () => {
    const sig = signPayload('hello', SECRET);
    expect(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
  });
});
