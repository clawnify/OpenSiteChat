import { describe, expect, it } from "vitest";
import { aiLabel, widgetConfig, widgetScript, type WidgetConfig, type WidgetSource } from "./widget.js";
import { fill, widgetText } from "./widget-text.js";

describe("aiLabel", () => {
  it("says it is an AI in the mascot's own language", () => {
    expect(aiLabel("ai", "en")).toBe("AI assistant");
    expect(aiLabel("ai", "nl")).toBe("AI-assistent");
    expect(aiLabel("ai", "de")).toBe("KI-Assistent");
    expect(aiLabel("ai", "fr")).toBe("Assistant IA");
    expect(aiLabel("ai", "es")).toBe("Asistente de IA");
    expect(aiLabel("ai", "it")).toBe("Assistente IA");
  });

  it("reads a regional tag by its language, and falls back to English", () => {
    expect(aiLabel("ai", "nl-BE")).toBe("AI-assistent");
    expect(aiLabel("ai", "DE_at")).toBe("KI-Assistent");
    expect(aiLabel("ai", "pt")).toBe("AI assistant");
    expect(aiLabel("ai", "")).toBe("AI assistant");
  });

  it("is empty when the AI is never called", () => {
    expect(aiLabel("human", "nl")).toBe("");
  });
});

describe("widgetScript", () => {
  const config: WidgetConfig = {
    origin: "https://example.test",
    key: "k",
    name: "Mo",
    accent: "#4f46e5",
    avatarUrl: null,
    greeting: "Hi",
    tagline: "",
    suggested: [],
    mascotId: "m",
    ink: "#ffffff",
    charLaunch: "",
    charHead: "",
    aiLabel: "AI-assistent",
    launchBg: "#4f46e5",
    launchInk: "#ffffff",
    offsetBottom: 20,
    offsetSide: 20,
    photos: false,
    maxPhotos: 3,
    text: widgetText("nl"),
  };

  it("hands the label to the script", () => {
    expect(widgetScript(config)).toContain('"aiLabel":"AI-assistent"');
  });

  it("survives a dollar sign in any setting", () => {
    // String.replace reads $' in a replacement string as "the rest of the
    // input", which used to splice the script into itself.
    const out = widgetScript({ ...config, greeting: "Plans from $'5 a month $&" });
    expect(out).toContain(`"greeting":"Plans from $'5 a month $&"`);
    expect(out.match(/var CFG = /g)).toHaveLength(1);
    expect(() => new Function(out)).not.toThrow();
  });

  it("carries the page matcher as runnable source", () => {
    const out = widgetScript({ ...config, suggested: [{ text: "Jobs?", pages: ["/jobs"] }] });
    expect(out).not.toContain("__PICK__");
    expect(out).not.toContain("__SHOWN__");
    expect(() => new Function(out)).not.toThrow();
    // Pull the embedded function back out and run it, as a browser would.
    const start = out.indexOf("var pickQuestions = (") + "var pickQuestions = (".length;
    const src = out.slice(start, out.lastIndexOf(");", out.indexOf("var SELF = document.currentScript")));
    const pick = new Function(`return (${src});`)() as (l: unknown[], p: string, n: number) => string[];
    expect(pick([{ text: "Jobs?", pages: ["/jobs"] }, { text: "Hi?", pages: [] }], "/jobs/fitter", 3)).toEqual(["Jobs?", "Hi?"]);
  });
});

describe("widgetConfig", () => {
  const source: WidgetSource = {
    id: "m",
    key: "k",
    name: "Mo",
    accent: "#4f46e5",
    accent2: null,
    avatar_url: null,
    character_shape: "circle",
    character_eyes: true,
    character_svg: "",
    launcher_bg: null,
    offset_bottom: 20,
    offset_side: 20,
    greeting: "",
    tagline: "",
    suggested: "[]",
    mode: "ai",
    locale: "en",
    photos: false,
  };

  it("writes the widget's own words in the mascot's language", () => {
    expect(widgetConfig({ ...source, locale: "nl" }, "https://x.test").text.write).toBe("Typ een bericht");
    expect(widgetConfig({ ...source, locale: "de-AT" }, "https://x.test").text.send).toBe("Nachricht senden");
    expect(widgetConfig({ ...source, locale: "pt" }, "https://x.test").text.write).toBe("Write a message");
  });

  it("offers photos only when the source says so", () => {
    expect(widgetConfig(source, "https://x.test").photos).toBe(false);
    expect(widgetConfig({ ...source, photos: true }, "https://x.test")).toMatchObject({ photos: true, maxPhotos: 3 });
  });

  it("puts a drawn character on white, and a plain launcher on the brand colour", () => {
    expect(widgetConfig(source, "https://x.test").launchBg).toBe("#ffffff");
    expect(widgetConfig({ ...source, character_shape: "" }, "https://x.test").launchBg).toBe("#4f46e5");
  });

  it("uses the launcher colour the owner chose, with ink that reads on it", () => {
    const c = widgetConfig({ ...source, launcher_bg: "#FAB939" }, "https://x.test");
    expect(c.launchBg).toBe("#FAB939");
    expect(c.launchInk).toBe("#1d1d1b");
  });

  it("keeps the launcher on screen whatever offsets were stored", () => {
    const c = widgetConfig({ ...source, offset_bottom: 96, offset_side: -5 }, "https://x.test");
    expect(c.offsetBottom).toBe(96);
    expect(c.offsetSide).toBe(0);
    expect(widgetConfig({ ...source, offset_bottom: 99999 }, "https://x.test").offsetBottom).toBe(600);
  });

  it("draws a generated character, and falls back when there is none", () => {
    const svg = '<g class="om-body"><circle cx="50" cy="50" r="40" fill="#123456"/></g>';
    const c = widgetConfig({ ...source, character_shape: "custom", character_svg: svg }, "https://x.test");
    expect(c.charLaunch).toContain('r="40"');
    expect(c.charLaunch).toContain('class="om-ch"');
    const none = widgetConfig({ ...source, character_shape: "custom", character_svg: "" }, "https://x.test");
    expect(none.charLaunch).toBe("");
    expect(none.launchBg).toBe("#4f46e5");
  });

  it("reads stored and draft starter questions in either shape", () => {
    expect(widgetConfig({ ...source, suggested: '["Prices?"]' }, "https://x.test").suggested).toEqual([
      { text: "Prices?", pages: [] },
    ]);
    expect(widgetConfig({ ...source, suggested: [{ text: "Jobs?", pages: ["/Vacatures/"] }] }, "https://x.test").suggested).toEqual([
      { text: "Jobs?", pages: ["/vacatures"] },
    ]);
    expect(widgetConfig({ ...source, suggested: [] }, "https://x.test").suggested).toHaveLength(3);
  });
});

describe("widgetText", () => {
  const en = widgetText("en");
  const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

  it("has every line in every language, with the same blanks to fill", () => {
    for (const lang of ["nl", "de", "fr", "es", "it"]) {
      const t = widgetText(lang);
      expect(t).not.toBe(en);
      for (const k of Object.keys(en) as Array<keyof typeof en>) {
        expect(t[k], `${lang}.${k}`).toBeTruthy();
        expect(slots(t[k]), `${lang}.${k}`).toEqual(slots(en[k]));
      }
    }
  });

  it("fills the blanks and leaves unknown ones as written", () => {
    expect(fill(en.chatWith, { name: "Aura" })).toBe("Chat with Aura");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
