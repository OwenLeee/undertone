/**
 * Fails when anything that must stay on the server is in the files a browser can download.
 * CI builds with throwaway values for every server setting, so a leaked one is caught by value.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SETTINGS = ["ANTHROPIC_API_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "CHAT_SIGNING_SECRET"];

const forbidden = [
  { what: "something shaped like a Claude API key", test: (text) => /sk-ant-[\w-]{8,}/.test(text) },
  { what: "a character's prompt", test: (text) => text.includes("a fictional character on Undertone, a portfolio demo") },
  ...SETTINGS.map((name) => ({ what: `the name ${name}`, test: (text) => text.includes(name) })),
  ...SETTINGS.filter((name) => process.env[name]).map((name) => ({
    what: `the value of ${name}`,
    test: (text) => text.includes(process.env[name]),
  })),
];

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

const shipped = [...files(".next/static"), ...files("public")];
const problems = shipped.flatMap((path) => {
  const text = readFileSync(path, "latin1");
  return forbidden.filter(({ test }) => test(text)).map(({ what }) => `${path} contains ${what}`);
});

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Checked ${shipped.length} public files. Nothing private in them.`);
