// Trying the assistant from inside the dashboard, without leaving a trace.
//
// The owner needs to hear what a visitor would hear, and those turns must not
// become conversations: an inbox full of the owner talking to themselves is
// worse than no preview at all, and a person picking up a real thread should
// never wonder which messages were rehearsal.
//
// So this route is stateless. It writes nothing — no conversation, no message,
// no address hash — and the transcript lives in the caller's tab for as long as
// the panel is open.
//
// It is authenticated, and that is the whole security design. The obvious
// alternative, a `test: true` on the public chat route, would hand anyone on the
// internet free answers AND a way around the daily ceiling, because the ceiling
// counts saved assistant messages and a test turn saves none. Here `orgId(c)` is
// null for a visitor, so the widget on a customer's site cannot reach it however
// its script tag is marked.

import { createRoute, orgId, z } from "@clawnify/app";
import { fail, ok, type App } from "../env.js";
import { answer, buildContext, type Turn } from "../ai.js";
import { handoffLine, mascotById, sourcesFor } from "../mascot.js";
import { clean, WriteSchema } from "./mascots.js";
import { widgetConfig } from "../widget.js";
import { generateFace, LOGO_TYPES, MAX_LOGO_BASE64 } from "../face.js";
import { decodePhoto, MAX_PHOTO_DATA_URL, MAX_PHOTOS_IN_PROMPT, MAX_PHOTOS_PER_MESSAGE } from "../photos.js";

/** The same ceiling the widget imposes on a visitor's turn. */
const MAX_MESSAGE_CHARS = 1000;
/** Enough to rehearse a conversation, not enough to use this as a free API. */
const MAX_TURNS = 30;

export function registerPreview(app: App) {
  const route = createRoute({
    method: "post",
    path: "/api/preview/chat",
    tags: ["Preview"],
    summary: "Ask an assistant a question without recording it",
    description:
      "Answers exactly as the widget would, from the same sources and with the same rules, and stores nothing. The caller holds the transcript and sends it back each turn. Spends the org's credits like any other answer, but does not count against the mascot's daily ceiling, because nothing is written for the ceiling to count.",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              mascot_id: z.string(),
              messages: z
                .array(
                  z.object({
                    role: z.enum(["visitor", "assistant", "human"]),
                    body: z.string().max(MAX_MESSAGE_CHARS),
                    photos: z.array(z.string().max(MAX_PHOTO_DATA_URL)).max(MAX_PHOTOS_PER_MESSAGE).optional(),
                  }),
                )
                .min(1)
                .max(MAX_TURNS)
                // The tab holds the transcript and sends it every turn, so it
                // sends only the photos the model would look at.
                .refine((list) => list.reduce((n, t) => n + (t.photos?.length ?? 0), 0) <= MAX_PHOTOS_IN_PROMPT, {
                  message: `Send at most ${MAX_PHOTOS_IN_PROMPT} photos in a preview transcript.`,
                }),
            }),
          },
        },
      },
    },
    responses: {
      200: ok(
        "The reply",
        z.object({ reply: z.string(), handoff: z.boolean() }).openapi("PreviewReply"),
      ),
      400: fail("A photo that is not a JPEG, PNG or WebP"),
      403: fail("No organisation"),
      404: fail("No such mascot"),
    },
  });

  app.openapi(route, async (c) => {
    const org = orgId(c);
    if (!org) return c.json({ error: "No organisation on this request" }, 403);

    const { mascot_id, messages } = c.req.valid("json");
    const m = await mascotById(org, mascot_id);
    if (!m) return c.json({ error: "No such mascot" }, 404);
    // Checked as the public route checks them, though nothing is stored: the
    // model is not shown a file that is not a photo.
    for (const t of messages) {
      for (const p of t.photos ?? []) {
        const d = decodePhoto(p);
        if ("error" in d) return c.json({ error: "That photo could not be read. Try a JPEG, PNG or WebP." }, 400);
      }
    }

    // A mascot with the model switched off has nothing to preview: every reply
    // on the real thing would be the handoff line, so that is what this says.
    if (m.mode !== "ai") return c.json({ reply: handoffLine(m), handoff: true } as never);

    // Nothing to ask without a key. Said in the owner's words: the thrown error
    // below names an environment variable, which nobody trying this out set.
    if (!c.env.OPENROUTER_API_KEY) {
      return c.json({ reply: "AI answers are not connected here. Once they are, I answer from “What it knows”.", handoff: false } as never);
    }

    try {
      const result = await answer(
        c.env,
        {
          name: m.name,
          tagline: m.tagline,
          locale: m.locale,
          bookingUrl: m.booking_url,
          instructions: m.ai_instructions,
        },
        buildContext(await sourcesFor(m.id)),
        messages as Turn[],
      );
      return c.json({
        reply: result.reply || handoffLine(m),
        handoff: result.handoff || !result.reply,
      } as never);
    } catch (err) {
      // The owner is testing, so the reason is useful to them in a way it never
      // is to a visitor. Surfaced rather than swallowed into the handoff line.
      console.error("preview reply failed", err);
      return c.json({ error: err instanceof Error ? err.message : "Could not answer." }, 403);
    }
  });

  // ── The widget as it would look with unsaved settings ───────────────────
  //
  // The settings screen repaints the preview from this as the owner edits, so
  // the configuration comes from the same widgetConfig the loader uses rather
  // than being rebuilt in the browser, where it would drift.
  const widget = createRoute({
    method: "post",
    path: "/api/preview/widget",
    tags: ["Preview"],
    summary: "Widget configuration for unsaved settings",
    description:
      "Returns what the widget would be configured with if these settings were saved. Saves nothing. Used by the settings screen to update the open preview as it is edited.",
    request: {
      body: {
        content: {
          "application/json": { schema: z.object({ mascot_id: z.string(), draft: WriteSchema }) },
        },
      },
    },
    responses: {
      200: ok("The configuration", z.record(z.string(), z.unknown()).openapi("WidgetConfig")),
      403: fail("No organisation"),
      404: fail("No such mascot"),
    },
  });

  app.openapi(widget, async (c) => {
    const org = orgId(c);
    if (!org) return c.json({ error: "No organisation on this request" }, 403);
    const { mascot_id, draft } = c.req.valid("json");
    const m = await mascotById(org, mascot_id);
    if (!m) return c.json({ error: "No such mascot" }, 404);
    const d = clean(draft);
    const config = widgetConfig(
      {
        ...d,
        id: m.id,
        key: m.key,
        avatar_url: d.avatar_url ?? null,
        accent2: d.accent2 ?? null,
        launcher_bg: d.launcher_bg ?? null,
        // As a visitor would get it: no button until the install has its bucket.
        photos: d.photos && Boolean(c.env.UPLOADS),
      },
      new URL(c.req.url).origin,
    );
    return c.json(config as never);
  });

  // ── Drawing a character ─────────────────────────────────────────────────
  //
  // Returns the cleaned drawing and stores nothing: the owner looks at it, may
  // draw again, and it is saved with the rest of the settings.
  const face = createRoute({
    method: "post",
    path: "/api/preview/face",
    tags: ["Preview"],
    summary: "Draw a character from a description and an optional logo",
    description:
      "Asks the model for an SVG character on a 100x100 canvas and returns it already cleaned to the shapes the widget allows. Stores nothing: put the result in character_svg with character_shape 'custom' and save the mascot to use it. Spends the org's credits.",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              prompt: z.string().max(600).default(""),
              logo: z
                .object({ type: z.enum(LOGO_TYPES), data: z.string().max(MAX_LOGO_BASE64) })
                .nullish(),
              accent: z.string().max(32).default("#4f46e5"),
              accent2: z.string().max(32).nullish(),
              eyes: z.boolean().default(true),
            }),
          },
        },
      },
    },
    responses: {
      200: ok("The drawing", z.object({ svg: z.string() }).openapi("Face")),
      403: fail("No organisation"),
      422: fail("Nothing to draw from"),
      502: fail("The drawing failed"),
    },
  });

  app.openapi(face, async (c) => {
    const org = orgId(c);
    if (!org) return c.json({ error: "No organisation on this request" }, 403);
    const b = c.req.valid("json");
    if (!b.prompt.trim() && !b.logo) {
      return c.json({ error: "Describe the character, or add a logo to draw it from." }, 422);
    }
    try {
      const svg = await generateFace(c.env, { ...b, accent2: b.accent2 ?? null, logo: b.logo ?? null });
      return c.json({ svg } as never);
    } catch (err) {
      console.error("face generation failed", err);
      return c.json({ error: err instanceof Error ? err.message : "Could not draw it." }, 502);
    }
  });
}
