// Password hashing in the browser (PBKDF2-SHA256, Web Crypto).
// Only salted hashes are stored or shipped in the bundle, never the password itself.
// NOTE: this is client-side only. Real authentication must move to the server (Supabase Auth).

export const PBKDF2_ITERATIONS = 210_000;

const toHex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => new Uint8Array(hex.match(/.{2}/g)!.map(h => parseInt(h, 16)));

export function newSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

export async function hashPassword(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations }, key, 256);
  return toHex(bits);
}

/** Constant-time-ish comparison so timing does not leak how many characters matched. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A readable temporary password, e.g. "Kite-7341-Moon". */
export function generatePassword(): string {
  const words = ['Kite', 'Moon', 'Robot', 'Pixel', 'River', 'Orbit', 'Cedar', 'Spark', 'Nile', 'Comet', 'Atlas', 'Lotus'];
  const r = new Uint32Array(3);
  crypto.getRandomValues(r);
  return `${words[r[0] % words.length]}-${1000 + (r[1] % 9000)}-${words[r[2] % words.length]}`;
}

export const PASSWORD_MIN = 8;
