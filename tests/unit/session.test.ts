import { describe, expect, it } from "vitest";
import { CHARACTER_IDS } from "@/characters/characters";
import { durationOf, scoreOf } from "@/lib/score";

describe("the score", () => {
  it.each(CHARACTER_IDS)("draws %s's voice inside its box and in time with the recording", (id) => {
    const marks = scoreOf(id, 1000, 300);
    expect(marks.length).toBeGreaterThan(30);
    for (const mark of marks) {
      expect(mark.time).toBeLessThan(durationOf(id));
      expect(mark.x).toBeGreaterThan(0);
      expect(mark.x).toBeLessThan(1000);
      expect(mark.y).toBeGreaterThan(0);
      expect(mark.y).toBeLessThan(300);
    }
  });
});
