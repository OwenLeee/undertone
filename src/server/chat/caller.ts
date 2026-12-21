import "server-only";
import { createHmac } from "node:crypto";

/**
 * True when the browser says the request came from this site. It stops other websites using the chat from
 * a visitor's browser. A script can fake the header, so the limits do not depend on it.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = headers.get("host");
  if (!origin || !host) return false;
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** One home usually has a whole /64 of IPv6 addresses, so those count as one visitor. */
export function networkOf(ip: string): string {
  if (!ip.includes(":") || ip.toLowerCase().startsWith("::ffff:")) return ip.toLowerCase().replace("::ffff:", "");
  const [head = "", tail] = ip.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  return [...start, ...Array<string>(zeros).fill("0"), ...end]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * A scrambled id for the visitor's address. Vercel overwrites x-real-ip, so a visitor cannot choose it.
 * Anywhere else the header proves nothing, so everyone shares one allowance.
 */
export function callerId(headers: Headers, secret: string, onVercel: boolean): string {
  const ip = (onVercel && headers.get("x-real-ip")?.trim()) || "unknown";
  return createHmac("sha256", secret).update(`undertone-caller-v1\n${networkOf(ip)}`).digest("base64url").slice(0, 22);
}
