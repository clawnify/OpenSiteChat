// The widget and the server together: the script a visitor's browser runs, in a
// DOM, talking to the real routes over SQLite. A "page load" is a new window
// that shares the browser's storage with the one before it, which is all a
// visitor's browser keeps between two pages of a site.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { Window } from "happy-dom";
import schema from "../../schema.sql?raw";
import app from "./index.js";
import { MAX_MESSAGES_PER_CONVERSATION } from "./perimeter.js";

const SITE = "http://localhost:4000";
const KEY = "test-key";
const GREETING = "Hi, I'm Mo.";

let db: DatabaseSync;
const STORAGE = {
  async query(sql: string, params: unknown[] = []) {
    const stmt = db.prepare(sql);
    if (/^\s*(select|with|pragma)/i.test(sql) || /\breturning\b/i.test(sql)) return { rows: stmt.all(...params) };
    const r = stmt.run(...params);
    return { rows: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  },
};
const rows = <T>(sql: string, ...params: unknown[]) => db.prepare(sql).all(...params) as T[];

/** Every request from a new address, so the burst limit stays out of the way. */
let address = 0;
function request(url: string, init: RequestInit = {}): Promise<Response> {
  return Promise.resolve(
    app.request(
      url,
      {
        ...init,
        headers: { ...(init.headers as Record<string, string>), Origin: SITE, "CF-Connecting-IP": `10.0.0.${++address}` },
      },
      { STORAGE, OPENROUTER_API_KEY: "test" },
    ),
  );
}

/** What the browser keeps between page loads. */
let kept: Record<string, string>;
let page: Window | null = null;

async function load(fetcher: typeof request = request, preview = false) {
  await page?.happyDOM.close();
  const win = new Window({ url: `${SITE}/pricing` });
  page = win;
  for (const [k, v] of Object.entries(kept)) win.localStorage.setItem(k, v);
  if (preview) {
    const tag = win.document.createElement("script");
    tag.setAttribute("data-preview", "");
    win.document.head.appendChild(tag);
    Object.defineProperty(win.document, "currentScript", { value: tag });
  }
  const script = await (await request(`https://chat.test/w/${KEY}.js`)).text();
  new Function("window", "document", "localStorage", "location", "fetch", "setTimeout", script)(
    win, win.document, win.localStorage, win.location, fetcher, win.setTimeout.bind(win),
  );
  const root = win.document.querySelector("[data-openmascot]")!.shadowRoot!;
  const $ = (selector: string) => root.querySelector(selector) as unknown as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
    kept = Object.fromEntries(Object.keys(win.localStorage).map((k) => [k, win.localStorage.getItem(k)!]));
  };
  return {
    $,
    settle,
    toggle: async () => { $(".launch").click(); await settle(); },
    say: async (text: string) => {
      ($(".bar textarea") as HTMLTextAreaElement).value = text;
      $(".bar button[type=submit]").click();
      await settle();
    },
    startNew: async () => { $("[data-new]").click(); await settle(); },
    /** The thread as a visitor reads it, one line per bubble. */
    thread: () =>
      [...root.querySelectorAll(".msg")].map((m) => `${m.classList.contains("me") ? "me" : "them"}: ${m.textContent}`),
    chips: () => [...root.querySelectorAll(".chip")].map((c) => c.textContent),
  };
}

const opened = async (fetcher?: typeof request) => {
  const w = await load(fetcher);
  await w.toggle();
  return w;
};

/** What the model answers next. */
let model: { reply: string; handoff: boolean };

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(schema);
  db.prepare(
    `INSERT INTO mascots (id, org_id, key, name, greeting, suggested, handoff_message, created_at, updated_at)
     VALUES ('m1', 'o1', ?, 'Mo', ?, '["Prices?"]', 'I will pass this on.', '2026-01-01', '2026-01-01')`,
  ).run(KEY, GREETING);
  kept = {};
  model = { reply: "It costs 40 euros.", handoff: false };
  vi.stubGlobal("fetch", async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(model) } }] }),
  );
});

afterEach(async () => {
  await page?.happyDOM.close();
  page = null;
  vi.unstubAllGlobals();
});

const org = { "X-Clawnify-Org-Id": "o1", "X-Clawnify-Caller": "user", "Content-Type": "application/json" };
const replyAsPerson = (id: string, body: string) =>
  app.request(`https://chat.test/api/conversations/${id}/reply`, { method: "POST", headers: org, body: JSON.stringify({ body }) }, { STORAGE });
const conversations = () => rows<{ id: string; status: string }>(`SELECT id, status FROM conversations ORDER BY rowid`);

describe("a conversation after a page load", () => {
  it("is still there, both sides of it, under the greeting", async () => {
    let w = await opened();
    expect(w.chips()).toEqual(["Prices?"]);
    await w.say("What does it cost?");
    const before = w.thread();
    expect(before).toEqual([`them: ${GREETING}`, "me: What does it cost?", "them: It costs 40 euros."]);

    w = await opened();
    expect(w.thread()).toEqual(before);
    expect(w.chips()).toEqual([]);
    // The AI disclosure stays on the opening line and on what the AI wrote.
    expect([...w.$(".log").querySelectorAll(".who")].map((p) => p.textContent)).toEqual([
      "Mo · AI assistant",
      "Mo · AI assistant",
    ]);

    await w.say("And on Sunday?");
    expect(conversations()).toHaveLength(1);
    expect(w.thread()).toHaveLength(5);
  });

  it("shows a person's reply written while the visitor was away, once and in its place", async () => {
    model = { reply: "I will ask a colleague.", handoff: true };
    let w = await opened();
    await w.say("Can I have a refund?");
    await replyAsPerson(conversations()[0].id, "Yes, it is on its way.");

    w = await opened();
    expect(w.thread().slice(1)).toEqual([
      "me: Can I have a refund?",
      "them: I will ask a colleague.",
      "them: Yes, it is on its way.",
    ]);
  });

  it("asks for an email again only when none was left", async () => {
    model = { reply: "I will ask a colleague.", handoff: true };
    let w = await opened();
    await w.say("Can I have a refund?");
    w = await opened();
    expect(w.$(".ask").hidden).toBe(false);

    (w.$(".ask input") as HTMLInputElement).value = "sam@example.com";
    w.$(".ask button").click();
    await w.settle();
    w = await opened();
    expect(w.$(".ask").hidden).toBe(true);
  });

  it("marks a photo the visitor sent without serving the photo", async () => {
    let w = await opened();
    await w.say("Look at this");
    db.prepare(`UPDATE messages SET photos = '["photos/m1/c/a","photos/m1/c/b"]' WHERE role = 'visitor'`).run();
    w = await opened();
    expect(w.$(".log").querySelectorAll(".me [role=img]")).toHaveLength(2);
  });

  it("starts fresh when the conversation no longer exists", async () => {
    let w = await opened();
    await w.say("What does it cost?");
    db.exec("DELETE FROM messages; DELETE FROM conversations;");
    w = await opened();
    expect(w.thread()).toEqual([`them: ${GREETING}`]);
    expect(w.chips()).toEqual(["Prices?"]);
    expect(w.$("[data-new]").hidden).toBe(true);
    expect(kept).toEqual({});
  });

  it("keeps the conversation when it cannot be loaded, and tries again on the next open", async () => {
    let w = await opened();
    await w.say("What does it cost?");
    let down = true;
    w = await opened((url, init) => (down ? Promise.reject(new Error("offline")) : request(url, init)));
    expect(w.thread()).toEqual([`them: ${GREETING}`]);
    down = false;
    await w.toggle();
    await w.toggle();
    expect(w.thread()).toHaveLength(3);
  });
});

describe("a conversation still loading", () => {
  it("is asked for once, however often the panel is closed and opened", async () => {
    let w = await opened();
    await w.say("What does it cost?");
    let asked = 0;
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    w = await opened(async (url, init) => {
      if (url.includes("history=1")) {
        asked++;
        await held;
      }
      return request(url, init);
    });
    await w.toggle();
    await w.toggle();
    release();
    await w.settle();
    expect(asked).toBe(1);
    expect(w.thread()).toHaveLength(3);
  });
});

describe("New conversation", () => {
  it("is offered only once there is one to leave", async () => {
    const w = await opened();
    expect(w.$("[data-new]").hidden).toBe(true);
    await w.say("What does it cost?");
    expect(w.$("[data-new]").hidden).toBe(false);
    expect(w.$("[data-new]").getAttribute("aria-label")).toBe("New conversation");
  });

  it("opens a second conversation, which is the one the next page shows", async () => {
    let w = await opened();
    await w.say("What does it cost?");
    await w.startNew();
    expect(w.thread()).toEqual([`them: ${GREETING}`]);
    expect(w.chips()).toEqual(["Prices?"]);

    await w.say("Something else");
    expect(conversations()).toHaveLength(2);
    w = await opened();
    expect(w.thread()[1]).toBe("me: Something else");
  });

  it("costs nothing by mistake: the earlier one is back until the visitor writes", async () => {
    let w = await opened();
    await w.say("What does it cost?");
    await w.startNew();
    w = await opened();
    expect(w.thread()[1]).toBe("me: What does it cost?");
  });

  it("hands the thread back to the AI after one that waits for a person", async () => {
    model = { reply: "I will ask a colleague.", handoff: true };
    const w = await opened();
    await w.say("Can I have a refund?");
    expect(w.$(".ask").hidden).toBe(false);
    await w.startNew();
    expect(w.$(".ask").hidden).toBe(true);
    model = { reply: "It costs 40 euros.", handoff: false };
    await w.say("What does it cost?");
    expect(w.thread().at(-1)).toBe("them: It costs 40 euros.");
    expect(conversations().map((c) => c.status)).toEqual(["waiting_human", "ai"]);
  });

  it("is the way out of a conversation that reached its limit", async () => {
    const w = await opened();
    await w.say("What does it cost?");
    const { id } = conversations()[0];
    for (let i = 2; i < MAX_MESSAGES_PER_CONVERSATION; i++) {
      db.prepare(
        `INSERT INTO messages (id, org_id, mascot_id, conversation_id, role, body, created_at)
         VALUES (?, 'o1', 'm1', ?, 'assistant', 'x', '2026-01-01T00:00:00.000Z')`,
      ).run(`f${i}`, id);
    }
    await w.say("One more");
    expect(w.thread().at(-1)).toBe("them: This conversation has run long. Please start a new one.");
    expect(w.chips()).toEqual(["New conversation"]);
    w.$(".chip").click();
    await w.settle();
    await w.say("One more");
    expect(w.thread().at(-1)).toBe("them: It costs 40 euros.");
  });

  it("works in the owner's preview, which records nothing", async () => {
    const w = await load(
      async (url, init) =>
        app.request(`https://chat.test${url}`, { ...init, headers: org }, { STORAGE, OPENROUTER_API_KEY: "test" }),
      true,
    );
    await w.toggle();
    await w.say("What does it cost?");
    await w.startNew();
    expect(w.thread()).toEqual([`them: ${GREETING}`]);
    await w.say("What does it cost?");
    expect(w.thread().at(-1)).toBe("them: It costs 40 euros.");
    expect(conversations()).toHaveLength(0);
    expect(kept).toEqual({});
  });

  it("does not take in a late reply to the conversation it left", async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    const w = await opened(async (url, init) => {
      const polled = url.includes("/messages");
      if (polled) await replyAsPerson(conversations()[0].id, "Yes, it is on its way.");
      const res = await request(url, init);
      if (polled) await held;
      return res;
    });
    // The first reply starts the poll, which is now waiting on `held`.
    model = { reply: "I will ask a colleague.", handoff: true };
    await w.say("Can I have a refund?");
    await w.startNew();
    release();
    await w.settle();
    expect(w.thread()).toEqual([`them: ${GREETING}`]);
  });
});

describe("GET /api/public/messages", () => {
  it("gives a thread only to its token, and the visitor's own lines only when asked", async () => {
    const w = await opened();
    await w.say("What does it cost?");
    const { convo, token } = JSON.parse(kept[`openmascot:${KEY}`]);
    const read = async (q: string) => {
      const r = await request(`https://chat.test/api/public/messages?key=${KEY}&conversation=${convo}&${q}`);
      return { status: r.status, body: (await r.json()) as { messages?: Array<Record<string, unknown>> } };
    };
    expect((await read("token=wrong&history=1")).status).toBe(404);
    expect((await read(`token=${token}`)).body.messages!.map((m) => m.role)).toEqual(["assistant"]);
    const { messages } = (await read(`token=${token}&history=1`)).body;
    expect(messages!.map((m) => m.role)).toEqual(["visitor", "assistant"]);
    // Counts, never the storage keys.
    expect(messages![0]).not.toHaveProperty("photos");
    expect(messages![0].photo_count).toBe(0);
  });
});
