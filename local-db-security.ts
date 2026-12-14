import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const SCRYPT_PREFIX = 'scrypt$';
const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

export function verifyPassword(
  password: string,
  stored: string | undefined
): { valid: boolean; needsUpgrade: boolean } {
  if (!stored) return { valid: true, needsUpgrade: false };
  if (!password) return { valid: false, needsUpgrade: false };

  if (stored.startsWith(SCRYPT_PREFIX)) {
    const parts = stored.slice(SCRYPT_PREFIX.length).split('$');
    if (parts.length !== 2) return { valid: false, needsUpgrade: false };
    const [salt, expectedHex] = parts;
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = scryptSync(password, salt, expectedBuf.length);
    if (actualBuf.length !== expectedBuf.length) return { valid: false, needsUpgrade: false };
    return { valid: timingSafeEqual(actualBuf, expectedBuf), needsUpgrade: false };
  }

  // Legacy plaintext compatibility: constant-time hash comparison + signal upgrade to scrypt
  const a = createHash('sha256').update(password).digest();
  const b = createHash('sha256').update(stored).digest();
  const valid = timingSafeEqual(a, b);
  return { valid, needsUpgrade: valid };
}

export function trustedApiRequest(req: IncomingMessage): boolean {
  const host = req.headers.host;
  if (!host || !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host)) {
    return false;
  }
  const origin = req.headers.origin;
  if (origin && origin !== `http://${host}`) {
    return false;
  }
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }
  return true;
}
