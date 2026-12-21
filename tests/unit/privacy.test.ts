import { describe, expect, it, vi } from "vitest";
import { openLimits, says, testChat } from "../support/chat";

const MARKER = "marker-phrase-7f3a";

describe("errors and logs say little", () => {
  it("shows one general error with no cause or stack", async () => {
    const limits = { ...openLimits(), countMessage: () => Promise.reject(new Error(`boom ${MARKER} at /srv/app.js:1`)) };
    const chat = testChat({ limits });
    const response = await chat.post({ character: "tess", messages: [says("Hi")] });
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"failed"}');
    expect(JSON.stringify(chat.logs)).not.toContain(MARKER);
  });

  it("never logs what was written, by the visitor or by Claude", async () => {
    const printed: unknown[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation((...args) => void printed.push(args)),
    );
    const good = testChat({
      claude: async () => ({ text: `Yes, ${MARKER}`, usage: { inputTokens: 12, outputTokens: 3 } }),
    });
    const broken = testChat({ claude: () => Promise.reject(new Error(MARKER)) });
    for (const chat of [good, broken]) {
      await chat.post({ character: "tess", messages: [says(MARKER)] });
      await chat.post({ character: MARKER, messages: [says(MARKER)] });
      await chat.post({ character: "tess", messages: [says(MARKER)], token: MARKER });
    }
    spies.forEach((spy) => spy.mockRestore());
    expect(JSON.stringify([printed, good.logs, broken.logs])).not.toContain(MARKER);
    expect(good.logs[0]).toEqual({
      at: expect.any(String),
      status: 200,
      character: "tess",
      result: "live",
      inputTokens: 12,
      outputTokens: 3,
    });
  });

  it("tells browsers not to store replies and sets no cookies", async () => {
    const response = await testChat().post({ character: "tess", messages: [says("Hi")] });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
