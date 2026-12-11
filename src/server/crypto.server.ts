import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

// ---- wachtwoorden (scrypt) ----

const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;

function scryptAsync(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEYLEN,
      { N: n, r, p, maxmem: 256 * n * r },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt" || !n || !r || !p || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scryptAsync(
    password,
    Buffer.from(saltB64, "base64"),
    Number(n),
    Number(r),
    Number(p),
  );
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummyHash: Promise<string> | undefined;
/** Geeft een geldige hash terug om tijd te verbruiken als het e-mailadres onbekend is. */
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword("onbestaand-account");
  return dummyHash;
}

// ---- tokens en vergelijkingen ----

export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

// ---- versleuteling van de 2FA-sleutel in de database (AES-256-GCM) ----

function appKey(): Buffer {
  const secret = process.env["APP_SECRET"];
  if (!secret || secret.length < 16) {
    throw new Error("APP_SECRET ontbreekt of is te kort (minstens 16 tekens).");
  }
  return createHash("sha256").update(secret).digest();
}

export function encryptText(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", appKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ct].map((b) => b.toString("base64")).join(".");
}

export function decryptText(payload: string): string {
  const [ivB64, tagB64, ctB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !ctB64) throw new Error("Ongeldige versleutelde waarde");
  const decipher = createDecipheriv("aes-256-gcm", appKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ctB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

// ---- TOTP (RFC 6238, 6 cijfers, 30 seconden, SHA-1) ----

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32.charAt((value << (5 - bits)) & 31);
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text.toUpperCase().replace(/=+$/, "")) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error("Ongeldige base32-waarde");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
      value &= (1 << bits) - 1;
    }
  }
  return Buffer.from(out);
}

export function totpAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", secret).update(counter).digest();
  const off = (h[h.length - 1] ?? 0) & 0x0f;
  const code =
    (((h[off] ?? 0) & 0x7f) << 24) |
    ((h[off + 1] ?? 0) << 16) |
    ((h[off + 2] ?? 0) << 8) |
    (h[off + 3] ?? 0);
  return String(code % 1_000_000).padStart(6, "0");
}

/**
 * Controleert een code (± 1 stap marge). Geeft de gebruikte stap terug, of null.
 * `lastStep` voorkomt dat dezelfde code twee keer werkt.
 */
export function verifyTotp(
  secret: Buffer,
  code: string,
  lastStep: number | null,
  now: number = Date.now(),
): number | null {
  const current = Math.floor(now / 30_000);
  for (const delta of [0, -1, 1]) {
    const step = current + delta;
    if (lastStep !== null && step <= lastStep) continue;
    if (safeEqual(totpAt(secret, step), code)) return step;
  }
  return null;
}

export function newTotpSecret(): Buffer {
  return randomBytes(20);
}

export function otpauthUri(email: string, secret: Buffer): string {
  const label = encodeURIComponent(`Werktijd:${email}`);
  return `otpauth://totp/${label}?secret=${base32Encode(secret)}&issuer=Werktijd&algorithm=SHA1&digits=6&period=30`;
}
