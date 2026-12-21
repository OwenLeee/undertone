import { connection } from "next/server";
import { Undertone } from "@/components/Undertone";

export default async function Page() {
  // Rendered per visit, so each page carries its own script nonce (see proxy.ts).
  await connection();
  return <Undertone />;
}
