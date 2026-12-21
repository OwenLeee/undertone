import { expect, it } from "vitest";
import { createMemory } from "@/server/chat/memory";

it("forgets an entry at its time, and drops every ended one when the next is added", () => {
  const memory = createMemory<string>();
  for (let i = 0; i < 20; i++) memory.set(`visitor ${i}`, "blocked", 1000, 0);
  expect(memory.get("visitor 0", 999)).toEqual({ value: "blocked", until: 1000 });
  expect(memory.get("visitor 0", 1000)).toBeUndefined();
  memory.set("someone new", "blocked", 2000, 1000);
  expect(memory.size()).toBe(1);
});
