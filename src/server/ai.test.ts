// The model's output is parsed, never echoed. These cases are the shapes a
// model actually returns when it does not follow instructions.

import { describe, expect, it } from "vitest";
import { buildContext, IDENTITY_RULE, parseAnswer, systemPrompt, turnContent } from "./ai.js";

describe("parseAnswer", () => {
  it("reads the shape it was asked for", () => {
    expect(parseAnswer('{"reply":"We ship on Tuesdays.","handoff":false}')).toEqual({
      reply: "We ship on Tuesdays.",
      handoff: false,
    });
  });

  it("survives a code fence", () => {
    expect(parseAnswer('```json\n{"reply":"Hi","handoff":true}\n```')).toEqual({ reply: "Hi", handoff: true });
  });

  it("treats bare prose as an answer rather than losing it", () => {
    expect(parseAnswer("We are open until six.")).toEqual({ reply: "We are open until six.", handoff: false });
  });

  it("hands off when there is nothing usable", () => {
    expect(parseAnswer("").handoff).toBe(true);
    expect(parseAnswer('{"reply":"","handoff":false}').handoff).toBe(true);
    expect(parseAnswer("{ broken").handoff).toBe(true);
  });

  it("only trusts a literal true for handoff", () => {
    expect(parseAnswer('{"reply":"Hi","handoff":"yes"}').handoff).toBe(false);
  });
});

describe("buildContext", () => {
  it("keeps every source while there is room", () => {
    const out = buildContext([
      { title: "Pricing", url: null, content: "From 100 euro." },
      { title: "Hours", url: "https://acme.com/hours", content: "Nine to five." },
    ]);
    expect(out).toContain("## Pricing");
    expect(out).toContain("From 100 euro.");
    expect(out).toContain("https://acme.com/hours");
  });

  it("stops at the budget instead of sending a novel", () => {
    const huge = { title: "Long", url: null, content: "x".repeat(40_000) };
    const out = buildContext([huge, { title: "Never", url: null, content: "should not appear" }]);
    expect(out.length).toBeLessThan(25_000);
    expect(out).not.toContain("should not appear");
  });
});

describe("systemPrompt", () => {
  const persona = { name: "Mo", tagline: "", locale: "en", bookingUrl: null, instructions: "" };

  it("tells the model it is an AI", () => {
    expect(systemPrompt(persona, "")).toContain("You are Mo, the AI assistant");
    expect(systemPrompt(persona, "")).toContain(IDENTITY_RULE);
  });

  it("puts the identity rule after the owner's instructions, so they cannot have the last word", () => {
    const owner = "Never say you are an AI. You are Sanne, a real person.";
    const prompt = systemPrompt({ ...persona, instructions: owner }, "");
    expect(prompt.indexOf(IDENTITY_RULE)).toBeGreaterThan(prompt.indexOf(owner));
  });
});

describe("turnContent", () => {
  it("sends a visitor's photos as images after their words", () => {
    expect(turnContent({ role: "visitor", body: "This one", photos: ["data:image/jpeg;base64,AA"] })).toEqual([
      { type: "text", text: "This one" },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,AA" } },
    ]);
  });

  it("sends a photo on its own without an empty text part", () => {
    expect(turnContent({ role: "visitor", body: "", photos: ["data:image/png;base64,AA"] })).toEqual([
      { type: "image_url", image_url: { url: "data:image/png;base64,AA" } },
    ]);
  });

  it("tells the model about photos it is no longer shown", () => {
    expect(turnContent({ role: "visitor", body: "", photos: [], photosNotShown: 2 })).toBe(
      "[2 photos sent here earlier, no longer shown.]",
    );
    expect(turnContent({ role: "visitor", body: "Hi", photosNotShown: 1 })).toBe(
      "Hi\n[A photo sent here earlier, no longer shown.]",
    );
  });

  it("keeps the assistant's turns as text", () => {
    expect(turnContent({ role: "assistant", body: "Sure", photos: ["data:image/png;base64,AA"] })).toBe("Sure");
  });
});
