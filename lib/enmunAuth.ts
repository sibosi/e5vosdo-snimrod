import crypto from "node:crypto";

export const ENMUN_COOKIE_NAME = "enmun_auth";
export const ENMUN_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

const SECRET_KEY = process.env.ENMUN_SECRET;
const TRUSTED_URL_TOKEN = process.env.ENMUN_TRUSTED_URL_TOKEN;

export function generateEnmunToken(): string {
  if (!SECRET_KEY) {
    throw new Error("ENMUN_SECRET környezeti változó nincs beállítva");
  }

  const expiresAt = Date.now() + ENMUN_COOKIE_MAX_AGE * 1000;
  const payload = `enmun:${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", SECRET_KEY)
    .update(payload)
    .digest("hex");

  return `${expiresAt}:${signature}`;
}

export function verifyEnmunToken(token: string): boolean {
  if (!token || !SECRET_KEY) return false;

  const [expiresAtString, signature, ...rest] = token.split(":");
  const expiresAt = Number.parseInt(expiresAtString, 10);
  if (
    rest.length > 0 ||
    !signature ||
    Number.isNaN(expiresAt) ||
    Date.now() > expiresAt
  ) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac("sha256", SECRET_KEY)
    .update(`enmun:${expiresAt}`)
    .digest("hex");
  const provided = Buffer.from(signature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");

  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}

export function verifyEnmunTrustedToken(token: string | undefined): boolean {
  if (!token || !TRUSTED_URL_TOKEN) return false;

  const provided = Buffer.from(token);
  const expected = Buffer.from(TRUSTED_URL_TOKEN);
  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}
