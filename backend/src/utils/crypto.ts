import { createHmac, timingSafeEqual } from 'crypto';

export function verifyGitHubSignature(
  payload: Buffer,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature) return false;

  const [algorithm, hash] = signature.split('=');
  if (algorithm !== 'sha256' || !hash) return false;

  const expected = createHmac('sha256', secret).update(payload).digest('hex');

  // Compare the hex strings as UTF-8 buffers — both are always 64 bytes (SHA-256).
  // This is safer than decoding to binary first, which can silently truncate invalid hex.
  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(hash);

  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

export function signPayload(payload: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(payload).digest('hex')}`;
}
