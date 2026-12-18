// Drawing a character from a description, and optionally from the company's
// logo.
//
// The model writes SVG and nothing it writes is trusted: the result goes
// through sanitizeFace before the owner even sees it, and again when it is
// saved. The prompt asks for the animation hooks the widget's CSS targets, and
// the cleaner adds the body hook when the model forgets it, so a generated
// character breathes and blinks like a house one.

import { sanitizeFace } from "./svg.js";

/** Drawing is a harder task than answering a visitor, and it runs once per
 *  click by the owner rather than on every visitor turn, so it gets a stronger
 *  model than the chat. FACE_MODEL overrides it. */
const DEFAULT_FACE_MODEL = "anthropic/claude-sonnet-5.5";

/** Raster logos the model can look at. An SVG logo is passed as its source. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"] as const;
export type LogoType = (typeof LOGO_TYPES)[number];

/** Base64 of about 1.5 MB of image, which is plenty for a logo. */
export const MAX_LOGO_BASE64 = 2_000_000;
/** An SVG logo is read as text, and only its geometry matters. */
const MAX_LOGO_SVG_CHARS = 30_000;

export interface FaceRequest {
  prompt: string;
  logo?: { type: LogoType; data: string } | null;
  accent: string;
  accent2: string | null;
  eyes: boolean;
}

export const FACE_RULES = `You draw a small mascot character for a website chat button.

Return ONE <svg> element and nothing else: no prose, no Markdown fences.

The canvas:
- viewBox="0 0 100 100". The character fills about 80 of the 100 units, centred, with a little room at every edge.
- It is shown at 56px and 34px, so it must read as a bold, simple silhouette at that size: flat colours, at most about 12 shapes, no fine detail, no thin strokes under 3 units, no outline-only drawings.

Allowed elements: g, path, circle, ellipse, rect, polygon, polyline, line, defs, clipPath, linearGradient, radialGradient, stop.
Never use text, image, use, style, script, filter, mask, pattern, foreignObject, a, or any event attribute. Colours as hex.

Animation hooks, required:
- Wrap the whole character in <g class="om-body">.
- If it has eyes, put them in <g class="om-eyes"> inside om-body, and give each eye class="om-eye". Each eye is a simple solid ellipse or rounded rect, so it can blink by squashing vertically.
- Do not put a transform attribute on the om-body, om-eyes or om-eye elements.`;

export function facePrompt(r: FaceRequest): string {
  const colours = r.accent2 ? `${r.accent} and ${r.accent2}` : r.accent;
  return [
    r.prompt.trim() ? `The owner describes it as: ${r.prompt.trim()}` : "The owner gave no description: make a friendly, simple character.",
    r.logo
      ? "Their logo is attached. Take the character's silhouette and colours from the logo, so it reads as the brand's own mark come alive. Do not copy any lettering."
      : `Use the brand colours ${colours}.`,
    r.eyes ? "Give it eyes." : "Give it no eyes: its body alone carries it.",
  ].join("\n");
}

/** What the model is sent, with the logo in the form it can read. */
export function faceMessages(r: FaceRequest): unknown[] {
  const text = facePrompt(r);
  let user: unknown = text;
  if (r.logo?.type === "image/svg+xml") {
    let source = "";
    try {
      source = new TextDecoder().decode(Uint8Array.from(atob(r.logo.data), (ch) => ch.charCodeAt(0)));
    } catch {
      source = "";
    }
    user = `${text}\n\nThe logo, as SVG source:\n${source.slice(0, MAX_LOGO_SVG_CHARS)}`;
  } else if (r.logo) {
    user = [
      { type: "text", text },
      { type: "image_url", image_url: { url: `data:${r.logo.type};base64,${r.logo.data}` } },
    ];
  }
  return [
    { role: "system", content: FACE_RULES },
    { role: "user", content: user },
  ];
}

export async function generateFace(
  env: { OPENROUTER_API_KEY?: string; OPENROUTER_BASE_URL?: string; FACE_MODEL?: string },
  r: FaceRequest,
): Promise<string> {
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("No OPENROUTER_API_KEY on this deployment");

  // The platform sets the base URL to the workspace's data region; the fallback
  // is for running outside Clawnify only.
  const base = (env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://clawnify.com",
      "X-Title": "OpenSiteChat",
    },
    body: JSON.stringify({
      model: env.FACE_MODEL || DEFAULT_FACE_MODEL,
      messages: faceMessages(r),
      temperature: 0.7,
      max_tokens: 4000,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenRouter error ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const svg = sanitizeFace(data.choices?.[0]?.message?.content ?? "");
  if (!svg) throw new Error("The drawing came back empty. Try again, or describe it differently.");
  return svg;
}
