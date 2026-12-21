import { connection } from "next/server";
import { Undertone } from "@/components/Undertone";
import { liveConfig } from "@/server/chat/config";

export default async function Page() {
  // Rendered per visit, so each page carries its own script nonce (see proxy.ts).
  await connection();
  return <Undertone liveChat={liveConfig(process.env) !== null} />;
}
