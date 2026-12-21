import { describe, expect, it } from "vitest";
import { networkOf, callerId } from "@/server/chat/caller";
import { SECRET } from "../support/chat";

describe("telling visitors apart", () => {
  const id = (headers: Record<string, string>, onVercel = true) => callerId(new Headers(headers), SECRET, onVercel);

  it("ignores address headers a visitor can write", () => {
    const real = id({ "x-real-ip": "203.0.113.7" });
    expect(id({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4", "cf-connecting-ip": "1.2.3.4" })).toBe(real);
    expect(id({ "x-real-ip": "203.0.113.8" })).not.toBe(real);
  });

  it("gives everyone one shared allowance when Vercel is not vouching for the address", () => {
    expect(id({ "x-real-ip": "1.1.1.1" }, false)).toBe(id({ "x-real-ip": "2.2.2.2" }, false));
  });

  it("does not keep the address in readable form", () => {
    expect(id({ "x-real-ip": "203.0.113.7" })).toMatch(/^[\w-]{22}$/);
  });

  it("treats one IPv6 network as one visitor", () => {
    expect(id({ "x-real-ip": "2001:db8:1:2:aaaa::1" })).toBe(id({ "x-real-ip": "2001:db8:1:2:bbbb::2" }));
    expect(id({ "x-real-ip": "2001:db8:1:3::1" })).not.toBe(id({ "x-real-ip": "2001:db8:1:2::1" }));
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:0db8:0001:0002:ffff:1:2:3"));
    expect(networkOf("2001:db8:1:3::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("::1")).toBe("0:0:0:0");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
});
