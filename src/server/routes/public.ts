// The half of this app that strangers reach.
//
// None of it is on the OpenAPI surface: these are plain Hono routes because the
// org's agent has no business calling them (it would be chatting with its own
// widget) and because every published route costs the agent context on every
// turn.
//
// `orgId(c)` is null on all of it. The tenant comes from the mascot key in the
// snippet, and a thread is read back only with the token this app issued for
// it, so a guessed conversation id opens nothing. Read perimeter.ts before
// adding anything here.
//
// CORS IS NOT THE GATE, and must never be mistaken for it. The platform serves
// every declared public route with `Access-Control-Allow-Origin: *`, so at the
// browser level any site on the internet may call these three routes. The
// origin allowlist below is what actually refuses them, on the real request, in
// this app. Removing it because "CORS already handles that" would silently open
// every mascot to every website.

import { get, query, run } from "../db.js";
import { now, parseList, uid, type App } from "../env.js";
import { answer, buildContext, MAX_HISTORY, type Turn } from "../ai.js";
import {
  decodePhoto,
  MAX_PHOTO_DATA_URL,
  keepRecentPhotos,
  MAX_PHOTOS_IN_PROMPT,
  MAX_PHOTOS_PER_CONVERSATION,
  MAX_PHOTOS_PER_DAY,
  MAX_PHOTOS_PER_MESSAGE,
  photoKeys,
  photoPrefix,
  sniffPhoto,
  toDataUrl,
  type PhotoType,
} from "../photos.js";
import { fill, widgetText } from "../widget-text.js";
import { handoffLine, mascotByKey, sourcesFor, widgetSource, type ConversationRow, type MascotRow } from "../mascot.js";
import {
  corsHeaders,
  dayStart,
  hashAddress,
  MAX_HISTORY_SHOWN,
  MAX_MESSAGE_CHARS,
  MAX_MESSAGES_PER_CONVERSATION,
  MAX_MESSAGES_PER_MINUTE,
  minuteAgo,
  originAllowed,
} from "../perimeter.js";
import { widgetConfig, widgetScript } from "../widget.js";

/** The loader is read on every page view of the customer's site and changes
 *  only when the owner edits the mascot, so it is worth caching at the edge. */
const SCRIPT_CACHE = "public, max-age=120, stale-while-revalidate=600";

interface PublicMessage {
  id: string;
  role: string;
  body: string;
  author_name: string | null;
  created_at: string;
}

/** Three photos at their largest, and room for the text and the fields. */
const MAX_CHAT_BODY = MAX_PHOTOS_PER_MESSAGE * MAX_PHOTO_DATA_URL + 64_000;

export function registerPublic(app: App) {
  // ── The loader ──────────────────────────────────────────────────────────
  //
  // A <script src> sends no Origin header, so this is not the place to enforce
  // the allowlist — the API calls are. What it serves is public by nature: the
  // mascot's name, colour and greeting, the same things every visitor sees.
  app.get("/w/:file", async (c) => {
    const key = c.req.param("file").replace(/\.js$/, "");
    const m = await mascotByKey(key);
    if (!m) return c.text("// unknown mascot", 404, { "Content-Type": "application/javascript" });

    const origin = new URL(c.req.url).origin;
    return c.body(
      widgetScript(widgetConfig(widgetSource(m, Boolean(c.env.UPLOADS)), origin)),
      200,
      { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": SCRIPT_CACHE },
    );
  });

  // ── Preflight, for local development only ───────────────────────────────
  //
  // On the platform this handler never runs. Declaring a path in
  // `api.public_routes` IS the CORS declaration: the perimeter auto-allows the
  // preflight for any declared route, answers it with a 204 at the edge without
  // dispatching the app at all, and then sets its own CORS headers over
  // whatever the app returned. An app that hand-rolls CORS middleware is
  // writing dead code.
  //
  // It exists because a widget cannot be developed without it. The local dev
  // server runs this Worker with no perimeter in front, and the host page it is
  // embedded on is necessarily a different origin from the API, so without this
  // nothing here is reachable from a browser on a developer's machine.
  //
  // It answers every origin because a preflight decides nothing and carries no
  // body — the mascot key the widget posts is not even available here. The
  // request behind it is what gets checked.
  app.options("/api/public/*", (c) => c.body(null, 204, corsHeaders(c.req.header("Origin") ?? null)));

  // ── A visitor says something ────────────────────────────────────────────
  app.post("/api/public/chat", async (c) => {
    // Refused by its declared size before it is parsed: the largest honest
    // message is three photos and a paragraph.
    if (Number(c.req.header("Content-Length") ?? 0) > MAX_CHAT_BODY) {
      return c.json({ error: "That message is too large." }, 413, corsHeaders(c.req.header("Origin") ?? null));
    }
    const body = await c.req.json().catch(() => null);
    const key = str(body?.key);
    const origin = c.req.header("Origin") ?? null;

    // Refusals carry CORS headers on purpose: without them the browser reports
    // an opaque network error and the visitor is shown nothing, when the app has
    // a perfectly clear sentence to give them. The body is a fixed string that
    // says nothing about whether the key exists.
    const m = key ? await mascotByKey(key) : null;
    if (!m || !originAllowed(parseList(m.allowed_origins), origin)) {
      return c.json({ error: "This assistant is not available on this site." }, 403, corsHeaders(origin));
    }
    const cors = corsHeaders(origin);

    const t = widgetText(m.locale);
    const text = str(body?.message).trim();
    const sent: unknown[] = Array.isArray(body?.photos) ? body.photos : [];
    if (!text && !sent.length) return c.json({ error: t.empty }, 400, cors);
    if (text.length > MAX_MESSAGE_CHARS) {
      return c.json({ error: fill(t.tooLong, { n: MAX_MESSAGE_CHARS }) }, 400, cors);
    }
    const bucket = c.env.UPLOADS;
    if (sent.length && (m.photos !== 1 || !bucket)) return c.json({ error: t.photosOff }, 403, cors);
    if (sent.length > MAX_PHOTOS_PER_MESSAGE) {
      return c.json({ error: fill(t.tooManyPhotos, { n: MAX_PHOTOS_PER_MESSAGE }) }, 400, cors);
    }

    const address = c.req.header("CF-Connecting-IP") ?? "local";
    const ipHash = await hashAddress(address, m.key);

    const burst = await countOne(
      `SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND role = 'visitor' AND created_at > ?`,
      [ipHash, minuteAgo()],
    );
    if (burst >= MAX_MESSAGES_PER_MINUTE) {
      return c.json({ error: t.slowDown }, 429, cors);
    }

    // Checked byte by byte after the cheap refusals, so a flood is turned away
    // before anything is decoded.
    const photos: Array<{ bytes: Uint8Array; type: PhotoType }> = [];
    for (const p of sent) {
      const d = decodePhoto(p);
      if ("error" in d) return c.json({ error: t[d.error] }, 400, cors);
      photos.push(d);
    }
    if (photos.length) {
      const today = await countOne(
        `SELECT COALESCE(SUM(json_array_length(photos)), 0) AS n FROM messages
          WHERE mascot_id = ? AND role = 'visitor' AND created_at >= ?`,
        [m.id, dayStart()],
      );
      if (today + photos.length > MAX_PHOTOS_PER_DAY) return c.json({ error: t.photosFullToday }, 429, cors);
    }

    // Resume or open. A conversation is only resumed when the id and the token
    // this app issued arrive together, so the id on its own is worthless.
    let convo = await resume(m, body);
    const opened = !convo;
    if (!convo) convo = await open(m, str(body?.pageUrl), c.req.header("Referer") ?? null, c.req.header("CF-IPCountry") ?? null);

    const turns = await countOne(`SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ?`, [convo.id]);
    if (turns >= MAX_MESSAGES_PER_CONVERSATION) {
      // `ended` tells the widget this one is not worth retrying, so it offers
      // the new conversation the sentence asks for.
      return c.json({ error: t.longConversation, ended: true }, 429, cors);
    }

    const keys: string[] = [];
    if (photos.length && bucket) {
      const held = await countOne(
        `SELECT COALESCE(SUM(json_array_length(photos)), 0) AS n FROM messages WHERE conversation_id = ?`,
        [convo.id],
      );
      if (held + photos.length > MAX_PHOTOS_PER_CONVERSATION) {
        return c.json({ error: t.photosFullConversation }, 429, cors);
      }
      for (const p of photos) {
        const key = photoPrefix(m.id, convo.id) + uid();
        await bucket.put(key, p.bytes, { httpMetadata: { contentType: p.type } });
        keys.push(key);
      }
    }

    const at = now();
    await addMessage(m, convo.id, "visitor", text, null, ipHash, at, keys);
    await touch(convo.id, text || (keys.length === 1 ? "Photo" : `${keys.length} photos`), 1);

    const out: PublicMessage[] = [];

    // A person is on it, or the owner runs this mascot without AI at all. Either
    // way the model stays out: answering over a colleague mid-conversation is
    // the failure this status exists to prevent.
    if (m.mode !== "ai" || convo.status === "human" || convo.status === "waiting_human") {
      if (opened || convo.status === "ai") {
        const line = handoffLine(m);
        out.push(await addMessage(m, convo.id, "assistant", line, m.name, null, now()));
        await setStatus(convo.id, "waiting_human");
        convo = { ...convo, status: "waiting_human" };
      }
      return c.json(
        { conversationId: convo.id, token: convo.token, status: convo.status === "ai" ? "waiting_human" : convo.status, messages: out },
        200,
        cors,
      );
    }

    // The day's ceiling. Past it the mascot stops spending and starts taking
    // messages — the widget keeps working, the bill does not keep growing.
    const today = await countOne(
      `SELECT COUNT(*) AS n FROM messages WHERE mascot_id = ? AND role = 'assistant' AND created_at >= ?`,
      [m.id, dayStart()],
    );
    if (today >= m.daily_reply_cap) {
      out.push(await addMessage(m, convo.id, "assistant", handoffLine(m), m.name, null, now()));
      await setStatus(convo.id, "waiting_human");
      return c.json({ conversationId: convo.id, token: convo.token, status: "waiting_human", messages: out }, 200, cors);
    }

    const rows = await query<{ role: Turn["role"]; body: string; photos: string }>(
      `SELECT role, body, photos FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 40`,
      [convo.id],
    );
    const history = await withPhotos(rows.slice(-MAX_HISTORY), bucket);

    let reply: string;
    let handoff = false;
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
        history,
      );
      reply = result.reply || handoffLine(m);
      handoff = result.handoff || !result.reply;
    } catch (err) {
      // The visitor is mid-sentence on someone's website; a stack trace is not
      // an answer. Take the message instead and let a person pick it up.
      console.error("mascot reply failed", err);
      reply = handoffLine(m);
      handoff = true;
    }

    out.push(await addMessage(m, convo.id, "assistant", reply, m.name, null, now()));
    await touch(convo.id, reply, 0);
    if (handoff) await setStatus(convo.id, "waiting_human");

    return c.json(
      { conversationId: convo.id, token: convo.token, status: handoff ? "waiting_human" : "ai", messages: out },
      200,
      cors,
    );
  });

  // ── Anything said since the visitor last looked ─────────────────────────
  //
  // How a reply typed by a person reaches a browser that is still open. Polled
  // by the widget while the panel is open, so it is a single indexed read.
  //
  // With history=1 it is the thread itself, the visitor's own messages
  // included, asked for once when the panel opens on a new page: the browser
  // keeps the conversation's id and token, never its words.
  app.get("/api/public/messages", async (c) => {
    const origin = c.req.header("Origin") ?? null;
    const m = await mascotByKey(c.req.query("key") ?? "");
    if (!m || !originAllowed(parseList(m.allowed_origins), origin)) {
      return c.json({ error: "This assistant is not available on this site." }, 403, corsHeaders(origin));
    }
    const cors = corsHeaders(origin);

    const convo = await byToken(m, c.req.query("conversation"), c.req.query("token"));
    if (!convo) return c.json({ error: "Unknown conversation." }, 404, cors);

    if (c.req.query("history") === "1") {
      // rowid settles two messages written in the same millisecond.
      const rows = await query<PublicMessage & { photos: string }>(
        `SELECT id, role, body, photos, author_name, created_at
           FROM messages
          WHERE conversation_id = ?
          ORDER BY created_at DESC, rowid DESC LIMIT ?`,
        [convo.id, MAX_HISTORY_SHOWN],
      );
      const left = await countOne(
        `SELECT COUNT(*) AS n FROM conversations WHERE id = ? AND visitor_email IS NOT NULL`,
        [convo.id],
      );
      return c.json(
        {
          status: convo.status,
          has_email: left > 0,
          // How many photos, not the photos: those are served to the team only.
          messages: rows.reverse().map(({ photos, ...m }) => ({ ...m, photo_count: photoKeys(photos).length })),
        },
        200,
        cors,
      );
    }

    const after = c.req.query("after") ?? "1970-01-01T00:00:00.000Z";
    const messages = await query<PublicMessage>(
      `SELECT id, role, body, author_name, created_at
         FROM messages
        WHERE conversation_id = ? AND created_at > ? AND role != 'visitor'
        ORDER BY created_at ASC LIMIT 50`,
      [convo.id, after],
    );
    return c.json({ status: convo.status, messages }, 200, cors);
  });

  // ── Who was asking ──────────────────────────────────────────────────────
  app.post("/api/public/contact", async (c) => {
    const body = await c.req.json().catch(() => null);
    const origin = c.req.header("Origin") ?? null;
    const m = await mascotByKey(str(body?.key));
    if (!m || !originAllowed(parseList(m.allowed_origins), origin)) {
      return c.json({ error: "This assistant is not available on this site." }, 403, corsHeaders(origin));
    }
    const cors = corsHeaders(origin);

    const convo = await byToken(m, str(body?.conversation), str(body?.token));
    if (!convo) return c.json({ error: "Unknown conversation." }, 404, cors);

    const email = str(body?.email).trim().slice(0, 254);
    const name = str(body?.name).trim().slice(0, 120);
    if (email && !/^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$/.test(email)) {
      return c.json({ error: "That email does not look right." }, 400, cors);
    }
    if (!email && !name) return c.json({ error: "Nothing to save." }, 400, cors);

    await run(
      `UPDATE conversations
          SET visitor_name = COALESCE(NULLIF(?, ''), visitor_name),
              visitor_email = COALESCE(NULLIF(?, ''), visitor_email),
              unread = 1
        WHERE id = ?`,
      [name, email, convo.id],
    );
    return c.json({ ok: true }, 200, cors);
  });
}

/* ------------------------------- helpers -------------------------------- */

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

async function countOne(sql: string, args: unknown[]): Promise<number> {
  const row = await get<{ n: number }>(sql, args);
  return Number(row?.n ?? 0);
}

async function byToken(m: MascotRow, id: string | undefined, token: string | undefined): Promise<ConversationRow | null> {
  if (!id || !token) return null;
  return (await get<ConversationRow>(
    `SELECT id, org_id, mascot_id, token, status FROM conversations WHERE id = ? AND token = ? AND mascot_id = ?`,
    [id, token, m.id],
  )) as ConversationRow | null;
}

function resume(m: MascotRow, body: unknown): Promise<ConversationRow | null> {
  const b = body as { conversationId?: unknown; token?: unknown } | null;
  return byToken(m, str(b?.conversationId) || undefined, str(b?.token) || undefined);
}

async function open(m: MascotRow, pageUrl: string, referrer: string | null, country: string | null): Promise<ConversationRow> {
  const id = uid();
  const token = uid().replace(/-/g, "") + uid().replace(/-/g, "");
  const at = now();
  await run(
    `INSERT INTO conversations (id, org_id, mascot_id, token, status, unread, page_url, referrer, country,
                                last_message_at, last_message_preview, created_at)
     VALUES (?, ?, ?, ?, 'ai', 0, ?, ?, ?, ?, '', ?)`,
    [id, m.org_id, m.id, token, pageUrl.slice(0, 500), (referrer ?? "").slice(0, 300), (country ?? "").slice(0, 2), at, at],
  );
  return { id, org_id: m.org_id, mascot_id: m.id, token, status: "ai" };
}

async function addMessage(
  m: MascotRow,
  conversationId: string,
  role: string,
  body: string,
  authorName: string | null,
  ipHash: string | null,
  at: string,
  photos: string[] = [],
): Promise<PublicMessage> {
  const id = uid();
  await run(
    `INSERT INTO messages (id, org_id, mascot_id, conversation_id, role, body, photos, author_name, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, m.org_id, m.id, conversationId, role, body, JSON.stringify(photos), authorName, ipHash, at],
  );
  return { id, role, body, author_name: authorName, created_at: at };
}

/** `unread` is set by the visitor's side only: a reply the team wrote is
 *  already read by definition. */
function touch(conversationId: string, preview: string, unread: 0 | 1): Promise<unknown> {
  return run(
    `UPDATE conversations
        SET last_message_at = ?, last_message_preview = ?, unread = MAX(unread, ?)
      WHERE id = ?`,
    [now(), preview.slice(0, 160), unread, conversationId],
  );
}

/** Never downgrades a conversation a person already took: the model losing a
 *  race with a colleague must not hand the thread back to itself. */
/**
 * The turns the model reads, with the most recent photos loaded from the
 * bucket as images. Older ones are only counted, so the model knows they were
 * sent without every answer paying to look at them again.
 */
async function withPhotos(
  rows: Array<{ role: Turn["role"]; body: string; photos: string }>,
  bucket: R2Bucket | undefined,
): Promise<Turn[]> {
  const kept = keepRecentPhotos(
    rows.map((r) => ({ role: r.role, body: r.body, photos: photoKeys(r.photos) })),
    bucket ? MAX_PHOTOS_IN_PROMPT : 0,
  );
  return Promise.all(
    kept.map(async (turn) => {
      const urls: string[] = [];
      let missing = 0;
      for (const key of turn.photos ?? []) {
        const obj = bucket ? await bucket.get(key) : null;
        if (!obj) {
          missing++;
          continue;
        }
        const bytes = new Uint8Array(await obj.arrayBuffer());
        urls.push(toDataUrl(bytes, sniffPhoto(bytes) ?? obj.httpMetadata?.contentType ?? "image/jpeg"));
      }
      return { ...turn, photos: urls, photosNotShown: (turn.photosNotShown ?? 0) + missing };
    }),
  );
}

function setStatus(conversationId: string, status: string): Promise<unknown> {
  return run(`UPDATE conversations SET status = ? WHERE id = ? AND status != 'human'`, [status, conversationId]);
}
