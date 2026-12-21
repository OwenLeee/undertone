/**
 * Stands in for Claude and for the store during browser tests. Nothing here costs money or leaves the machine.
 * What the visitor writes picks the reply, so tests can run side by side.
 */
import { createServer } from "node:http";
import { HOSTILE_REPLY } from "./hostile-reply.mts";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function claude(body, response) {
  const last = body.messages.at(-1).content;
  if (last.includes("fail please")) {
    response.writeHead(529, { "content-type": "application/json" });
    response.end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "busy" } }));
    return;
  }
  if (last.includes("slow please")) await wait(1500);
  const text = last.includes("attack please") ? HOSTILE_REPLY : `You said: ${last}`;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      usage: { input_tokens: 500, output_tokens: 20 },
    }),
  );
}

/** Enough of the store to say yes: both message limits answer [1, limit], the spending scripts answer 1. */
function store(command, response) {
  const script = String(command[1] ?? "");
  const isLimit = script.includes("dynamicLimitKey"); // only the rate limit library's scripts have this
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ result: isLimit ? [1, Number(command[3 + Number(command[2])])] : 1 }));
}

createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  if (request.method === "GET") return response.end("ok");
  const body = JSON.parse(raw);
  if (request.url.startsWith("/v1/messages")) return claude(body, response);
  return store(body, response);
}).listen(4310, "127.0.0.1");
