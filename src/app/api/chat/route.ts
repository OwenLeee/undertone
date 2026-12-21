import { createClaude } from "@/server/chat/claude";
import { liveConfig, signingSecret } from "@/server/chat/config";
import { createChatHandler } from "@/server/chat/handler";
import { createLimits } from "@/server/chat/limits";

export const maxDuration = 30;

let handler: ReturnType<typeof createChatHandler> | undefined;

function getHandler() {
  const config = liveConfig(process.env);
  return createChatHandler({
    secret: signingSecret(process.env),
    live: config && {
      limits: createLimits({ url: config.storeUrl, token: config.storeToken }),
      claude: createClaude(config.anthropicKey),
    },
    onVercel: process.env.VERCEL === "1",
    log: (entry) => console.log(JSON.stringify({ event: "chat", ...entry })),
  });
}

export async function POST(request: Request): Promise<Response> {
  handler ??= getHandler();
  return handler(request);
}
