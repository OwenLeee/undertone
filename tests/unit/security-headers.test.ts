import { expect, it } from "vitest";
import { contentSecurityPolicy } from "@/server/security-headers";

it("allows only this site's own files, and scripts and styles only with the nonce", () => {
  expect(contentSecurityPolicy("abc").split("; ")).toEqual([
    "default-src 'none'",
    "script-src 'self' 'nonce-abc' 'strict-dynamic'",
    "style-src 'self' 'nonce-abc'",
    "img-src 'self'",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ]);
});
