import Link from "next/link";
import { connection } from "next/server";

export default async function NotFound() {
  await connection();
  return (
    <main className="plain">
      <h1>Nobody here</h1>
      <p>There is no page at this address.</p>
      <Link className="btn cream" href="/">
        Go and listen
      </Link>
    </main>
  );
}
