import { describe, expect, it } from "vitest";
import * as W from "../../Assets/Scripts/Core/Words";

/** Every sentence the Words module can produce, with sample numbers. */
function allSentences(): string[] {
  const out: string[] = [];
  const visit = (x: unknown) => {
    if (typeof x === "string") out.push(x);
    else if (typeof x === "function") {
      const r = (x as (...a: unknown[]) => unknown)(7.3, "far left corner");
      if (typeof r === "string") out.push(r);
    } else if (x && typeof x === "object") Object.values(x).forEach(visit);
  };
  [W.SETUP, W.MENU, W.DRILL, W.WATCH, W.BUTTONS].forEach(visit);
  return out;
}

describe("words", () => {
  it("never call the water safe or clear", () => {
    const sentences = allSentences();
    expect(sentences.length).toBeGreaterThan(40);
    for (const s of sentences) expect(s).not.toMatch(/\b(safe|safely|clear|all clear|fine|no danger|nobody in trouble)\b/i);
  });

  it("never name a person or an age", () => {
    for (const s of allSentences()) expect(s).not.toMatch(/\b(child|children|kid|kids|adult|parent|she|he|her|his)\b/i);
  });

  it("keep titles short enough to read at a glance", () => {
    for (const s of [W.SETUP.title, W.DRILL.lessonTitle, W.DRILL.revealTitle, W.WATCH.startTitle]) expect(s.length).toBeLessThanOrEqual(32);
  });

  it("format seconds and minutes", () => {
    expect(W.secs(6.44)).toBe("6.4 s");
    expect(W.secs(9.96)).toBe("10 s");
    expect(W.secs(34.4)).toBe("34 s");
    expect(W.minSecs(40.9)).toBe("41 s");
    expect(W.minSecs(26.6)).toBe(W.secs(26.6));
    expect(W.minSecs(380)).toBe("6 min 20 s");
    expect(W.minSecs(119.99999999)).toBe("2 min");
    expect(W.words("a")).toEqual({ title: "a", detail: "", hint: "" });
  });
});
