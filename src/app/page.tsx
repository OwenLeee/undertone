import { connection } from "next/server";

export default async function Page() {
  // Rendered per visit, so each page carries its own script nonce (see proxy.ts).
  await connection();
  return (
    <main className="plain">
      <h1>Undertone</h1>
      <p>Hear someone before you meet them.</p>
    </main>
  );
}
