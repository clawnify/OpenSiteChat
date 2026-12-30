// The shell: which mascot you are looking at, and which of its four screens.

import { useEffect, useState } from "react";
import { AppNav, reportLocation, type AppNavItem } from "@clawnify/app/client";
import { api, type Mascot, type MascotWrite, type Overview } from "./api";
import { Card, Empty, Field, inputClass, primaryClass, Pill, Snippet } from "./ui";
import { Inbox } from "./inbox";
import { Knowledge } from "./knowledge";
import { Settings } from "./settings";
import { previewWidget } from "./site-preview";

type View = "overview" | "inbox" | "knowledge" | "settings";

const PATHS: Record<View, string> = {
  overview: "/",
  inbox: "/inbox",
  knowledge: "/knowledge",
  settings: "/settings",
};

/**
 * Which screen an incoming path means.
 *
 * The dashboard deep-links into an app by loading it at a path — `?at=/knowledge`
 * on the host becomes `/knowledge` in the iframe — and it restores that path on
 * reload. An app that always boots to its home screen silently ignores both: the
 * link lands, the URL is right, and the wrong screen renders.
 */
function viewFromPath(): View {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const hit = (Object.keys(PATHS) as View[]).find((v) => PATHS[v] === path);
  return hit ?? "overview";
}

export function App() {
  const [mascots, setMascots] = useState<Mascot[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [view, setView] = useState<View>(viewFromPath);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const [list, counts] = await Promise.all([api.mascots(), api.overview()]);
        setMascots(list.mascots);
        setCurrent(list.mascots[0]?.id ?? null);
        setOverview(counts);
      } catch (e) {
        setError((e as Error).message);
        setMascots([]);
      }
    })();
  }, []);

  // The number beside Conversations moves when one is answered or closed.
  function refreshCounts() {
    void api.overview().then(setOverview, () => {});
  }

  function go(next: View) {
    setView(next);
    reportLocation(PATHS[next]);
  }

  const mascot = mascots?.find((m) => m.id === current) ?? null;

  const nav: AppNavItem[] = [
    { id: "overview", label: "Overview", href: "/", home: true },
    { id: "inbox", label: "Conversations", href: "/inbox", icon: "message-square", color: "blue", count: overview?.waiting },
    { id: "knowledge", label: "What it knows", href: "/knowledge", icon: "book-open", color: "violet" },
    { id: "settings", label: "Settings", href: "/settings", icon: "settings" },
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppNav
        title="OpenSiteChat"
        icon="message-square"
        groups={[{ items: nav }]}
        active={view}
        onNavigate={(item) => go(item.id as View)}
      />

      {/* Settings has its own preview, on a sample website. */}
      {mascot && view === "overview" && <TryIt key={mascot.key} mascotKey={mascot.key} />}

      <main className="min-w-0 flex-1 p-6 md:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.375rem] font-semibold tracking-[-0.01em]">
              {view === "overview" ? "Overview" : view === "inbox" ? "Conversations" : view === "knowledge" ? "What it knows" : "Settings"}
            </h1>
            <p className="mt-1 text-sm text-muted">{SUBTITLE[view]}</p>
          </div>
          {mascots && mascots.length > 1 && (
            <select
              className={`${inputClass} w-auto`}
              value={current ?? ""}
              onChange={(e) => setCurrent(e.target.value)}
              aria-label="Which mascot"
            >
              {mascots.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {error && <div className="mt-6 rounded-lg bg-danger-tint px-4 py-3 text-sm text-danger">{error}</div>}

        <div className="mt-6">
          {mascots === null ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : !mascot ? (
            <FirstMascot
              onCreated={(m) => {
                setMascots([m]);
                setCurrent(m.id);
                go("knowledge");
              }}
              onError={setError}
            />
          ) : view === "overview" ? (
            <OverviewScreen mascot={mascot} counts={overview} origin={window.location.origin} onGo={go} />
          ) : view === "inbox" ? (
            <Inbox mascotId={mascot.id} onError={setError} onChange={refreshCounts} />
          ) : view === "knowledge" ? (
            <Knowledge mascotId={mascot.id} onError={setError} />
          ) : (
            <Settings
              mascot={mascot}
              origin={window.location.origin}
              onSave={async (body) => {
                const saved = await api.updateMascot(mascot.id, body);
                setMascots((list) => (list ?? []).map((m) => (m.id === saved.id ? saved : m)));
              }}
              onDelete={async () => {
                await api.deleteMascot(mascot.id);
                const left = (mascots ?? []).filter((m) => m.id !== mascot.id);
                setMascots(left);
                setCurrent(left[0]?.id ?? null);
                go("overview");
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}

const SUBTITLE: Record<View, string> = {
  overview: "Who is on your site, and what they are asking.",
  inbox: "Every conversation, and the ones waiting on a person.",
  knowledge: "Everything it is allowed to say comes from here.",
  settings: "Who it is, where it lives, and what it may spend.",
};

/**
 * The real widget, loaded on the Overview so the owner can hear what a visitor
 * would hear.
 *
 * It loads the same script a customer's site loads, marked data-preview, which
 * points it at the stateless route. Rendering a lookalike in React instead would
 * drift from the thing it claims to preview within a release or two, and the
 * first person to notice would be a customer.
 */
function TryIt({ mascotKey }: { mascotKey: string }) {
  useEffect(() => {
    const s = document.createElement("script");
    // The widget is cached at the edge for two minutes, which is right for a
    // script fetched on every page view of a customer's site and wrong here:
    // the preview exists to show the current configuration, so an owner who
    // changes a setting and comes back must not be shown the previous one.
    s.src = `/w/${mascotKey}.js?t=${Date.now()}`;
    s.async = true;
    // "open": the owner came to this screen to try it. On a phone the open chat
    // covers the whole screen, so there it waits behind its button.
    s.setAttribute("data-preview", window.matchMedia("(max-width: 640px)").matches ? "" : "open");
    document.body.appendChild(s);
    return () => {
      s.remove();
      previewWidget(mascotKey)?.destroy();
    };
  }, [mascotKey]);
  return null;
}

function OverviewScreen({
  mascot,
  counts,
  origin,
  onGo,
}: {
  mascot: Mascot;
  counts: Overview | null;
  origin: string;
  onGo: (view: View) => void;
}) {
  const allowed = mascot.allowed_origins.length > 0;
  // Only a real visitor's conversation proves the snippet is on a live page.
  // Until counts arrive, assume it is, so the install step never flashes up on
  // a mascot that has been live for months.
  const heard = counts ? counts.heard_from.includes(mascot.id) : true;
  return (
    <div className="grid gap-5">
      {!heard && (
        <Card
          title="Put it on your website"
          hint="Two steps, once. This goes away when the first visitor talks to it."
        >
          <ol className="grid gap-5">
            <li className="grid gap-2">
              <p className="text-sm font-medium">1. Say which website it belongs on</p>
              {allowed ? (
                <p className="text-sm text-muted">
                  Allowed on {mascot.allowed_origins.join(", ")}.{" "}
                  <button type="button" className="font-medium text-foreground underline" onClick={() => onGo("settings")}>
                    Change
                  </button>
                </p>
              ) : (
                <div className="grid gap-2">
                  <p className="text-sm text-muted">Until you do, it refuses every visitor, so a copied snippet is no use to anyone else.</p>
                  <div>
                    <button type="button" className={primaryClass} onClick={() => onGo("settings")}>
                      Add your website
                    </button>
                  </div>
                </div>
              )}
            </li>
            <li className="grid gap-2">
              <p className="text-sm font-medium">2. Paste this on every page, just before the closing body tag</p>
              <p className="text-sm text-muted">
                Or send it to whoever looks after your site. Most site builders have a place for code in the footer.
              </p>
              <Snippet origin={origin} mascotKey={mascot.key} />
            </li>
          </ol>
        </Card>
      )}

      <Card
        title={mascot.name}
        hint={mascot.mode === "ai" ? "Answers on its own, and you can take any conversation over." : "Takes messages. Every reply is yours."}
        action={
          <Pill tone={heard ? "success" : "warning"}>{heard ? "Live" : allowed ? "Not on your site yet" : "Not installed"}</Pill>
        }
      >
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: "Conversations today", value: counts?.conversations_today },
            { label: "Answered today", value: counts?.replies_today },
            { label: "Waiting on a person", value: counts?.waiting },
            { label: "Left an email", value: counts?.leads },
          ].map((s) => (
            <div key={s.label}>
              <dt className="text-sm text-muted">{s.label}</dt>
              {/* data-lg: the KPI value is 32px semibold, per DESIGN.md typography. */}
              <dd className="mt-0.5 text-[2rem] leading-[1.1] font-semibold tnum">{s.value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </Card>


      <Card
        title="Try it"
        hint="It is in the corner, set up as it is on your site. Nothing you say here is kept."
      >
        <ul className="grid gap-2 text-sm text-muted">
          <li>Ask it something a customer would ask, and something it should not know.</li>
          <li>
            It answers from what is in “What it knows” and nothing else, so a wrong answer here is a missing or wrong
            source, not a setting.
          </li>
        </ul>
      </Card>

      <Card title="How it behaves" hint="The rules it follows, whatever a visitor asks.">
        <ul className="grid gap-2 text-sm text-muted">
          <li>It answers only from what you put in “What it knows”. It never fills a gap with a guess.</li>
          <li>When it does not know, or somebody asks for a person, the conversation moves to Conversations and waits for you.</li>
          <li>Once you reply in a conversation, it stays quiet there until you hand it back.</li>
          <li>
            After {mascot.daily_reply_cap} answers in a day it stops answering and takes messages instead, so a copied snippet
            cannot run up your bill.
          </li>
        </ul>
      </Card>
    </div>
  );
}

function FirstMascot({ onCreated, onError }: { onCreated: (m: Mascot) => void; onError: (m: string) => void }) {
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const body: MascotWrite = {
        name: name.trim(),
        tagline: "",
        greeting: `Hi, I'm ${name.trim()}. Ask me anything.`,
        accent: "#4f46e5",
        accent2: null,
        // A new install gets a character by default. The empty shape exists for
        // installs that predate this and already have an avatar, not for new ones.
        character_shape: "circle",
        character_eyes: true,
        character_svg: "",
        launcher_bg: null,
        offset_bottom: 20,
        offset_side: 20,
        avatar_url: null,
        mode: "ai",
        photos: false,
        suggested: [],
        booking_url: null,
        handoff_message: "",
        allowed_origins: domain.trim() ? [domain.trim()] : [],
        ai_instructions: "",
        daily_reply_cap: 200,
        locale: "en",
      };
      onCreated(await api.createMascot(body));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Name your mascot" hint="The character that greets everyone who lands on your site.">
      <Empty
        title="Nothing here yet"
        hint="Give it a name and the website it belongs on. You can change everything afterwards, including which questions it is good at."
      />
      <div className="mt-4 grid max-w-md gap-3">
        <Field label="What is it called">
          <input className={inputClass} placeholder="Pip" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Which website" hint="Only this site may use it.">
          <input className={inputClass} placeholder="acme.com" value={domain} onChange={(e) => setDomain(e.target.value)} />
        </Field>
        <div>
          <button type="button" className={primaryClass} onClick={() => void create()} disabled={busy || !name.trim()}>
            Create it
          </button>
        </div>
      </div>
    </Card>
  );
}
