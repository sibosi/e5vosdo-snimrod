import crypto from "node:crypto";
import { SUBGALLERIES, type SubgalleryConfig } from "@/config/subgalleries";

export const SUBGALLERY_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export function generateSubgalleryToken(
  gallery: SubgalleryConfig,
): string | null {
  const secret = process.env[gallery.signingSecretEnv];
  if (!secret) return null;

  const expiresAt = Date.now() + SUBGALLERY_COOKIE_MAX_AGE * 1000;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${gallery.tokenScope}:${expiresAt}`)
    .digest("hex");

  return `${expiresAt}:${signature}`;
}

export function verifySubgalleryToken(
  gallery: SubgalleryConfig,
  token: string | undefined,
): boolean {
  const secret = process.env[gallery.signingSecretEnv];
  if (!secret || !token) return false;

  const [expiresAtString, signature, ...rest] = token.split(":");
  const expiresAt = Number.parseInt(expiresAtString, 10);
  if (
    rest.length > 0 ||
    !signature ||
    !Number.isSafeInteger(expiresAt) ||
    Date.now() > expiresAt
  ) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${gallery.tokenScope}:${expiresAt}`)
    .digest();
  const provided = Buffer.from(signature, "hex");

  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}

export function verifySubgalleryTrustedToken(
  gallery: SubgalleryConfig,
  token: string | null,
): boolean {
  const expectedToken = process.env[gallery.trustedTokenEnv];
  if (!token || !expectedToken) return false;

  const provided = Buffer.from(token);
  const expected = Buffer.from(expectedToken);
  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}

export function getAuthenticatedSubgallery(
  getCookie: (name: string) => string | undefined,
): SubgalleryConfig | undefined {
  return SUBGALLERIES.find((gallery) =>
    verifySubgalleryToken(gallery, getCookie(gallery.cookieName)),
  );
}
