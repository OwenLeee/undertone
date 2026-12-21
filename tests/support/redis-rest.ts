import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "redis";

/**
 * Speaks Upstash's HTTP protocol in front of a real Redis, so the store tests run the real scripts
 * without an Upstash account.
 */
export async function startRedisRest(redisUrl: string) {
  const redis = createClient({ url: redisUrl, socket: { connectTimeout: 3000, reconnectStrategy: false } });
  redis.on("error", () => {});
  await redis.connect();

  let commands = 0;
  const encode = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(encode);
    return typeof value === "string" && value !== "OK" ? Buffer.from(value).toString("base64") : value;
  };
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    commands++;
    try {
      const command = (JSON.parse(body) as unknown[]).map(String);
      const result = encode(await redis.sendCommand(command));
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ result }));
    } catch (error) {
      response.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: (error as Error).message }));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    redis,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    /** How many requests the store has had. */
    commands: () => commands,
    async stop() {
      server.closeAllConnections();
      server.close();
      await redis.close();
    },
  };
}
