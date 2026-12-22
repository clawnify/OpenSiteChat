// The script a customer pastes into their site.
//
// It renders inside a Shadow DOM, so the host page's stylesheet cannot reach
// in and nothing here leaks out. It ships as one file with no dependencies
// because it runs on somebody else's page, where every kilobyte and every
// global is borrowed.
//
// Everything visible is the customer's brand, which is why this file paints raw
// colour values instead of design tokens and is listed in .design-lint-ignore.
// The app's own screens follow the design system; this is their website.

import { pickQuestions, questionsFor, SHOWN, type Question } from "./questions.js";
import { MAX_PHOTOS_PER_MESSAGE } from "./photos.js";
import { widgetText, type WidgetText } from "./widget-text.js";
import { characterSvg, contrastOn, hasCharacter } from "./character.js";

export interface WidgetConfig {
  origin: string;
  key: string;
  name: string;
  accent: string;
  avatarUrl: string | null;
  greeting: string;
  tagline: string;
  /** Every starter question with the pages it belongs on. The widget picks
   *  which to show on the page it is loaded into (pickQuestions). */
  suggested: Question[];
  /** Only used by the preview route, which addresses the mascot directly. */
  mascotId: string;
  /** What reads on the brand colour. Derived, never configured. */
  ink: string;
  /** Pre-rendered character for the launcher and the panel header, or "" for
   *  none. Rendered server-side because the silhouette set lives there and the
   *  widget should not ship a shape library it may never use. */
  charLaunch: string;
  charHead: string;
  /** Marks every message the assistant writes as AI, or "" when no AI ever
   *  answers. From aiLabel, never configured. */
  aiLabel: string;
  /** The launcher button's background, and what reads on it. Derived from
   *  launcher_bg when set, otherwise automatic. */
  launchBg: string;
  launchInk: string;
  /** CSS pixels from the bottom and right edges of the window. */
  offsetBottom: number;
  offsetSide: number;
  /** Whether a visitor can attach photos, and how many to one message. */
  photos: boolean;
  maxPhotos: number;
  /** The widget's own words in the mascot's language (widget-text.ts). */
  text: WidgetText;
}

/** A mascot as the widget needs it, whether saved or a draft being edited. */
export interface WidgetSource {
  id: string;
  key: string;
  name: string;
  accent: string;
  accent2: string | null;
  avatar_url: string | null;
  character_shape: string;
  character_eyes: boolean;
  character_svg: string;
  launcher_bg: string | null;
  offset_bottom: number;
  offset_side: number;
  greeting: string;
  tagline: string;
  /** Raw JSON as stored, or the list a draft carries. */
  suggested: unknown;
  mode: string;
  locale: string;
  /** Photos are on and this install has somewhere to keep them. */
  photos: boolean;
}

/** Keeps a launcher on screen whatever was stored. */
export const MAX_OFFSET = 600;

function offset(n: number): number {
  return Math.min(MAX_OFFSET, Math.max(0, Math.round(Number(n) || 0)));
}

/**
 * The one place a mascot becomes widget configuration. The loader and the
 * live preview both call it, so what the owner sees while editing is exactly
 * what a visitor gets once it is saved.
 */
export function widgetConfig(m: WidgetSource, origin: string): WidgetConfig {
  // Rendered here, at the two sizes the widget actually draws, so the script
  // ships one silhouette rather than the whole set.
  const spec = {
    shape: m.character_shape,
    fg: m.accent,
    fg2: m.accent2,
    eye: contrastOn(m.accent),
    eyes: m.character_eyes,
    svg: m.character_svg,
  };
  const drawn = hasCharacter(spec);
  // A character carries the brand colour itself, so the automatic launcher
  // behind it is white: an accent-coloured character on an accent-coloured
  // button is invisible on every install that took the default.
  const launchBg = m.launcher_bg || (drawn ? "#ffffff" : m.accent);
  return {
    origin,
    key: m.key,
    name: m.name,
    accent: m.accent,
    avatarUrl: m.avatar_url,
    greeting: m.greeting || `Hi, I'm ${m.name}. Ask me anything.`,
    tagline: m.tagline,
    suggested: questionsFor(m.suggested),
    mascotId: m.id,
    ink: contrastOn(m.accent),
    charLaunch: drawn ? characterSvg(spec, 38, "l") : "",
    charHead: drawn ? characterSvg(spec, 26, "h") : "",
    aiLabel: aiLabel(m.mode, m.locale),
    launchBg,
    launchInk: contrastOn(launchBg),
    offsetBottom: offset(m.offset_bottom),
    offsetSide: offset(m.offset_side),
    photos: m.photos,
    maxPhotos: MAX_PHOTOS_PER_MESSAGE,
    text: widgetText(m.locale),
  };
}

// EU AI Act Art. 50(1): a person chatting with an AI must be told so, clearly,
// from the first interaction. The label rides on the speaker line of every
// message the assistant writes, so it is already on the opening line before the
// visitor types anything, and it is absent from a colleague's reply, which a
// person wrote. It lives in code with no setting: the site owner deploys the
// widget but cannot waive the duty, and a greeting or house rule can be edited
// away.
const AI_LABELS: Record<string, string> = {
  en: "AI assistant",
  nl: "AI-assistent",
  de: "KI-Assistent",
  fr: "Assistant IA",
  es: "Asistente de IA",
  it: "Assistente IA",
};

/** The disclosure for a mascot in its own language, or "" in the mode where
 *  the AI is never called and every reply comes from a person. */
export function aiLabel(mode: string, locale: string): string {
  if (mode !== "ai") return "";
  const lang = (locale || "").toLowerCase().split(/[-_]/)[0];
  return AI_LABELS[lang] ?? AI_LABELS.en;
}

/** Injected as JSON rather than interpolated field by field: one escape
 *  boundary to get right instead of eight. */
export function widgetScript(config: WidgetConfig): string {
  // Functions, not strings: String.replace reads $& and $' in a replacement
  // string as patterns, so a "$" in a greeting or an image URL would splice
  // the script into itself and the widget would never load.
  return SCRIPT.replace("__CONFIG__", () => JSON.stringify(config))
    .replace("__PICK__", () => pickQuestions.toString())
    .replace("__SHOWN__", () => String(SHOWN));
}

const SCRIPT = String.raw`(function () {
  var CFG = __CONFIG__;
  // The same function the server's tests run (questions.ts), embedded as source.
  var pickQuestions = (__PICK__);
  var SELF = document.currentScript;
  // The dashboard removes a preview's script tag when the owner leaves the
  // screens it belongs to. One that arrives after that must not mount.
  if (SELF && SELF.hasAttribute("data-preview") && !SELF.isConnected) return;
  if (window.__openMascot && window.__openMascot[CFG.key]) return;
  window.__openMascot = window.__openMascot || {};
  window.__openMascot[CFG.key] = true;

  // Preview: the dashboard loads the same script with data-preview, and the
  // widget then answers from the authenticated, stateless route instead. It is
  // the real widget, not a mock of it, so what the owner hears is what a
  // visitor hears. Marking a script tag proves nothing on its own — the route
  // refuses anyone without an org identity — so this flag is a mode, not a key.
  var PREVIEW = !!(SELF && SELF.hasAttribute("data-preview"));

  var STORE = "openmascot:" + CFG.key;
  var state = { open: false, convo: null, token: null, status: "ai", last: "", busy: false, asked: false };
  /** Preview holds its own transcript, because the server keeps none. */
  var turns = [];
  // A reply can arrive twice: in the answer to the visitor's message, and in a
  // poll that was already on its way when the server wrote it. Both carry the
  // message's id, so the second is the same message and add() skips it.
  var shown = {};
  /** Photos picked for the next message, already shrunk: { url } each. */
  var pending = [];

  try {
    var saved = PREVIEW ? null : JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved && saved.convo && saved.token) { state.convo = saved.convo; state.token = saved.token; state.last = saved.last || ""; }
  } catch (e) {}

  function remember() {
    if (PREVIEW) return;
    try { localStorage.setItem(STORE, JSON.stringify({ convo: state.convo, token: state.token, last: state.last })); } catch (e) {}
  }

  var host = document.createElement("div");
  host.setAttribute("data-openmascot", CFG.key);
  var root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);

  var style = document.createElement("style");
  style.textContent = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}",
    ".wrap{position:fixed;right:var(--side);bottom:var(--bottom);z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:12px}",
    ".launch{width:56px;height:56px;border-radius:9999px;border:0;cursor:pointer;background:var(--launch-bg);color:var(--launch-ink);box-shadow:0 6px 24px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;padding:0;overflow:hidden}",
    ".launch:focus-visible{outline:3px solid var(--accent);outline-offset:3px}",
    ".launch img{width:100%;height:100%;object-fit:cover}",
    ".launch svg{width:26px;height:26px}",
    ".panel{width:360px;max-width:calc(100vw - 32px);height:520px;max-height:calc(100vh - var(--bottom) - 100px);background:#fff;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.22);display:none;flex-direction:column;overflow:hidden}",
    ".panel.on{display:flex}",
    ".head{background:var(--accent);color:var(--ink);padding:14px 16px;display:flex;align-items:center;gap:10px}",
    ".head .av{width:34px;height:34px;border-radius:9999px;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none}",
    ".head .av img{width:100%;height:100%;object-fit:cover}",
    ".head h2{margin:0;font-size:15px;font-weight:600;line-height:1.2}",
    ".head p{margin:2px 0 0;font-size:12px;opacity:.85;line-height:1.2}",
    ".head .id{flex:1;min-width:0}",
    ".head button{flex:none;width:32px;height:32px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;color:var(--ink);cursor:pointer;font-size:20px;line-height:1;padding:0;border-radius:8px}",
    ".head button[hidden]{display:none}",
    ".head button:disabled{opacity:.5;cursor:default}",
    ".head button svg{width:18px;height:18px}",
    ".head button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}",
    ".log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:10px;background:#f7f7f8}",
    ".msg{max-width:84%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}",
    ".them{background:#fff;color:#18181b;border:1px solid #e4e4e7;align-self:flex-start;border-bottom-left-radius:4px}",
    ".me{background:var(--accent);color:var(--ink);align-self:flex-end;border-bottom-right-radius:4px}",
    ".who{font-size:11px;color:#71717a;margin:0 0 -4px 4px;align-self:flex-start}",
    ".chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;background:#f7f7f8}",
    // A button centres its text, but a question that wraps is a sentence and
    // reads from the left. The radius is half a one-line chip's height: a pill
    // on one line, without a two-line chip's ends curving into its text.
    ".chip{background:#fff;border:1px solid #e4e4e7;color:#3f3f46;border-radius:16px;padding:6px 11px;font-size:13px;line-height:1.3;text-align:left;cursor:pointer}",
    ".chip:hover{border-color:var(--accent);color:var(--accent)}",
    ".chip:focus-visible{outline:2px solid var(--accent);outline-offset:2px}",
    ".ask{padding:10px 16px;background:#fffbeb;border-top:1px solid #fde68a;display:flex;gap:6px}",
    // An author-level display:flex beats the UA stylesheet's display:none for
    // [hidden], so without this the email capture shows on every conversation
    // from the first frame, before anyone has asked for a person.
    ".ask[hidden]{display:none}",
    // 16px is the floor on every field a visitor types into: below it, iOS
    // Safari zooms the whole page in on focus and leaves it zoomed.
    ".ask input{flex:1;min-width:0;border:1px solid #e4e4e7;border-radius:9px;padding:6px 10px;font-size:16px}",
    ".ask button{border:0;background:var(--accent);color:var(--ink);border-radius:9px;padding:8px 12px;font-size:13px;cursor:pointer}",
    ".bar{display:flex;gap:8px;padding:12px;border-top:1px solid #e4e4e7;background:#fff}",
    ".bar textarea{flex:1;resize:none;border:1px solid #e4e4e7;border-radius:10px;padding:8px 11px;font-size:16px;line-height:1.25;max-height:96px;min-height:38px}",
    ".bar textarea:focus{outline:2px solid var(--accent);outline-offset:-1px}",
    ".bar button{border:0;background:var(--accent);color:var(--ink);border-radius:10px;width:38px;height:38px;cursor:pointer;flex:none;display:flex;align-items:center;justify-content:center}",
    ".bar button:disabled{opacity:.5;cursor:default}",
    ".bar svg{width:17px;height:17px}",
    // ── photos ──────────────────────────────────────────────────────────
    // The photo button is quieter than Send: an outline, so the one filled
    // button in the bar is still the one that sends.
    ".bar .pic{background:#fff;color:#52525b;border:1px solid #e4e4e7}",
    ".bar .pic:hover{color:var(--accent);border-color:var(--accent)}",
    ".bar .pic:focus-visible,.bar button[type=submit]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}",
    ".bar .pic[hidden],.tray[hidden],.pnote[hidden]{display:none}",
    ".tray{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 0;background:#fff;border-top:1px solid #e4e4e7}",
    ".tray:not([hidden]) + .bar{border-top:0}",
    ".ph{position:relative;width:56px;height:56px;border-radius:10px;overflow:hidden;border:1px solid #e4e4e7;flex:none}",
    ".ph img{width:100%;height:100%;object-fit:cover;display:block}",
    // 24px is the smallest target WCAG 2.2 accepts (2.5.8).
    ".ph button{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:9999px;border:0;background:rgba(0,0,0,.62);color:#fff;font-size:15px;line-height:1;cursor:pointer;padding:0}",
    ".ph button:focus-visible{outline:2px solid #fff;outline-offset:-2px}",
    ".pnote{width:100%;margin:0;font-size:12px;line-height:1.35;color:#b45309}",
    ".msg .pics{display:flex;flex-wrap:wrap;gap:4px}",
    ".msg .pics img{width:80px;height:80px;object-fit:cover;border-radius:10px;display:block}",
    // A photo from an earlier page. The picture itself is the team's to open,
    // so the visitor sees that it was sent, not the photo again.
    ".msg .pics i{width:56px;height:56px;border-radius:10px;border:1px solid currentColor;opacity:.6;display:flex;align-items:center;justify-content:center}",
    ".msg .pics i svg{width:20px;height:20px}",
    ".msg .pics + span{display:block;margin-top:6px}",
    ".msg.pic-only{padding:4px}",
    ".dots{display:flex;gap:3px;align-self:flex-start;padding:10px 12px;background:#fff;border:1px solid #e4e4e7;border-radius:14px}",
    ".dots i{width:5px;height:5px;border-radius:9999px;background:#a1a1aa;animation:b 1.2s infinite}",
    ".dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}",
    "@keyframes b{0%,60%,100%{opacity:.3}30%{opacity:1}}",
    "@media (prefers-reduced-motion:reduce){.dots i{animation:none;opacity:.6}}",
    // ── the character ───────────────────────────────────────────────────
    // Motion carries status, so there is no second badge to read. Amplitudes
    // are deliberately tiny: at 0.6deg it reads as alive rather than as an
    // animation, which is what lets it sit on someone's page all day.
    ".om-ch{display:block;overflow:visible}",
    ".om-body{transform-box:fill-box;transform-origin:50% 50%}",
    ".om-eyes{transform-box:fill-box;transform-origin:50% 50%}",
    "@keyframes om-breathe{0%,100%{transform:rotate(-0.6deg) scaleY(1)}50%{transform:rotate(0.6deg) scaleY(.9937)}}",
    "@keyframes om-blink{0%,92%,100%{transform:scaleY(1)}95%,97%{transform:scaleY(.08)}}",
    "@keyframes om-think{0%,100%{transform:rotate(-1.4deg) scaleY(1)}50%{transform:rotate(1.4deg) scaleY(.985)}}",
    "@keyframes om-scan{0%,100%{transform:translateX(-3px)}50%{transform:translateX(3px)}}",
    "@keyframes om-wait{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}",
    ".st-idle .om-body{animation:om-breathe 4.2s ease-in-out infinite}",
    ".st-idle .om-eyes{animation:om-blink 6.5s linear infinite}",
    ".st-think .om-body{animation:om-think 1.15s ease-in-out infinite}",
    ".st-think .om-eyes{animation:om-scan 1.9s ease-in-out infinite}",
    ".st-wait .om-body{animation:om-wait 3.6s ease-in-out infinite}",
    ".st-wait .om-eyes{animation:om-blink 9s linear infinite}",
    // Blocked has no body animation at all. Stillness is the signal, and it
    // costs nothing to render.
    ".st-block .om-body,.st-block .om-eyes{animation:none}",
    ".st-block .om-eye{transform-box:fill-box;transform-origin:50% 50%;transform:scaleY(.26)}",
    // A character carries the brand colour itself, so the header disc behind
    // it goes near-white. The launcher's own background is configured, with
    // the same rule as its automatic value (widgetConfig).
    ".head .av.om-has{background:rgba(255,255,255,.92)}",
    "@media (prefers-reduced-motion:reduce){.om-body,.om-eyes{animation:none !important}}",
    ".sent{font-size:12px;color:#71717a;text-align:center;padding:2px 4px 0}",
    // margin:0 is load-bearing. This is a <p>, and :host{all:initial} does not
    // reach descendants, so it kept the user-agent's 1em top and bottom margin.
    // That put 23px above the line and 19px below it. The bar's own 12px of
    // bottom padding is the gap above, so the padding below matches it.
    ".foot{font-size:11px;color:#a1a1aa;text-align:center;margin:0;padding:0 0 12px;background:#fff}",
    // On a phone the open chat takes the whole screen, like a messaging app: a
    // 360px card floating over a 390px page leaves slivers of the site to
    // mis-tap, and the keyboard covers half of it anyway. The launcher hides
    // while it is open, because the header's close button does its job. The
    // insets keep the header and footer clear of the notch and the home bar.
    "@media (max-width:640px){" +
      ".panel{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;border-radius:0;box-shadow:none}" +
      ".wrap.open .launch{display:none}" +
      ".head{padding-top:calc(14px + env(safe-area-inset-top))}" +
      ".foot{padding-bottom:calc(12px + env(safe-area-inset-bottom))}" +
    "}",
    ".foot a{color:#a1a1aa}",
  ].join("");
  root.appendChild(style);

  var wrap = document.createElement("div");
  wrap.className = "wrap";
  // Must stay above paint(): a var read before its assignment is undefined,
  // and the launcher would print the word.
  var bubbleSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4.3-.9L3 20l1.3-4.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>';

  var cameraSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>';

  // The frame is built once; everything that comes from the mascot's settings
  // is written by paint(), so the dashboard preview can repaint it while the
  // owner edits without losing the conversation they are rehearsing.
  wrap.innerHTML =
    '<div class="panel" role="dialog">' +
      '<div class="head"><div class="av"></div>' +
        '<div class="id"><h2></h2><p class="tag"></p></div>' +
        '<button type="button" data-new hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg></button>' +
        '<button type="button" data-close>&times;</button></div>' +
      '<div class="log" role="log" aria-live="polite"></div>' +
      '<div class="chips"></div>' +
      '<form class="ask" hidden><input type="email" /><button type="submit"></button></form>' +
      '<div class="tray" hidden><p class="pnote" role="status" hidden></p></div>' +
      '<form class="bar">' +
        '<button type="button" class="pic" hidden>' + cameraSvg + '</button>' +
        '<input type="file" accept="image/*" multiple hidden />' +
        '<textarea rows="1"></textarea>' +
        '<button type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4z"/></svg></button></form>' +
      '<p class="foot">Powered by <a href="https://clawnify.com" target="_blank" rel="noopener">Clawnify</a></p>' +
    "</div>" +
    '<button class="launch" type="button"></button>';
  root.appendChild(wrap);

  var current = "idle";

  function paint() {
    wrap.style.setProperty("--accent", CFG.accent || "#4f46e5");
    wrap.style.setProperty("--ink", CFG.ink || "#ffffff");
    wrap.style.setProperty("--launch-bg", CFG.launchBg || CFG.accent || "#4f46e5");
    wrap.style.setProperty("--launch-ink", CFG.launchInk || CFG.ink || "#ffffff");
    wrap.style.setProperty("--bottom", (CFG.offsetBottom == null ? 20 : CFG.offsetBottom) + "px");
    wrap.style.setProperty("--side", (CFG.offsetSide == null ? 20 : CFG.offsetSide) + "px");
    var avatar = CFG.avatarUrl ? '<img src="' + esc(CFG.avatarUrl) + '" alt="">' : "";
    // Precedence: a drawn character, then an uploaded image, then the fallback
    // glyph. The character is preferred at 34px and 56px because an
    // illustration is a smudge at that size and a silhouette is a mark.
    var av = root.querySelector(".head .av");
    av.innerHTML = CFG.charHead || avatar || bubbleSvg;
    av.className = "av" + (CFG.charHead ? " om-has" : "");
    root.querySelector(".head h2").textContent = CFG.name;
    var tag = root.querySelector(".head .tag");
    tag.textContent = CFG.tagline || "";
    tag.hidden = !CFG.tagline;
    var launch = root.querySelector(".launch");
    launch.innerHTML = CFG.charLaunch || avatar || bubbleSvg;
    launch.setAttribute("aria-label", fill(T("chatWith"), { name: CFG.name }));
    root.querySelector(".panel").setAttribute("aria-label", fill(T("chatWith"), { name: CFG.name }));
    // The widget's own words, in the mascot's language. Written here rather
    // than in the frame so a preview follows a change of language.
    root.querySelector("[data-close]").setAttribute("aria-label", T("close"));
    root.querySelector("[data-new]").setAttribute("aria-label", T("newChat"));
    root.querySelector("[data-new]").title = T("newChat");
    var mail = root.querySelector(".ask input");
    mail.placeholder = T("email");
    mail.setAttribute("aria-label", T("email"));
    root.querySelector(".ask button").textContent = T("emailSend");
    var box = root.querySelector(".bar textarea");
    box.placeholder = T("write");
    box.setAttribute("aria-label", T("write"));
    root.querySelector(".bar button[type=submit]").setAttribute("aria-label", T("send"));
    var pic = root.querySelector(".bar .pic");
    pic.setAttribute("aria-label", T("addPhoto"));
    pic.title = T("addPhoto");
    pic.hidden = !CFG.photos;
    if (!CFG.photos && pending.length) { pending = []; drawTray(); }
    setState(current);
  }

  function T(k) { return (CFG.text && CFG.text[k]) || ""; }
  function fill(text, values) {
    return String(text).replace(/\{(\w+)\}/g, function (all, k) { return k in values ? String(values[k]) : all; });
  }

  // Every character instance moves together: the launcher and the header are
  // the same bot, so they must never disagree about what it is doing.
  function setState(next) {
    current = next;
    root.querySelectorAll(".om-ch").forEach(function (el) {
      el.classList.remove("st-idle", "st-think", "st-wait", "st-block");
      el.classList.add("st-" + next);
    });
  }
  paint();

  /** The status the server reports, mapped to how the character should move. */
  function stateFor(status) {
    return status === "waiting_human" || status === "human" ? "wait" : "idle";
  }

  var panel = root.querySelector(".panel");
  var log = root.querySelector(".log");
  var chips = root.querySelector(".chips");
  var bar = root.querySelector(".bar");
  var field = root.querySelector(".bar textarea");
  var send = root.querySelector(".bar button[type=submit]");
  var pic = root.querySelector(".bar .pic");
  var picker = root.querySelector(".bar input[type=file]");
  var tray = root.querySelector(".tray");
  var pnote = root.querySelector(".pnote");
  var ask = root.querySelector(".ask");
  var askField = root.querySelector(".ask input");
  var fresh = root.querySelector("[data-new]");

  root.querySelector(".launch").addEventListener("click", toggle);
  // Open on arrival in the Overview's preview: the owner came to that screen
  // to try it, and a preview that needs finding is one nobody uses.
  if (PREVIEW) {
    if (SELF.getAttribute("data-preview") === "open") toggle();
    // The dashboard repaints the preview as the owner edits, and takes it off
    // the page when they leave the screens it belongs to. Only the preview gets
    // these: on a customer's site the configuration is what was served.
    window.__openMascot[CFG.key] = {
      update: function (next) {
        CFG = next;
        paint();
        // Until someone has spoken, the opening line and the starter questions
        // are settings too, so they follow the edit.
        if (!turns.length && log.childElementCount) greet();
      },
      destroy: function () {
        state.open = false;
        host.remove();
        delete window.__openMascot[CFG.key];
      },
    };
  }
  root.querySelector("[data-close]").addEventListener("click", toggle);
  fresh.addEventListener("click", startOver);
  bar.addEventListener("submit", function (e) { e.preventDefault(); say(field.value); });
  field.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); say(field.value); }
  });
  pic.addEventListener("click", function () { picker.click(); });
  picker.addEventListener("change", function () {
    takePhotos(picker.files);
    picker.value = "";
  });
  // A screenshot pasted into the message box is a photo too.
  field.addEventListener("paste", function (e) {
    if (!CFG.photos || !e.clipboardData) return;
    var files = [];
    for (var i = 0; i < e.clipboardData.items.length; i++) {
      var it = e.clipboardData.items[i];
      if (it.kind === "file" && /^image\//.test(it.type)) files.push(it.getAsFile());
    }
    if (files.length) { e.preventDefault(); takePhotos(files); }
  });
  ask.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = askField.value.trim();
    if (!email) return;
    if (PREVIEW) { ask.hidden = true; state.asked = true; return; }
    post("/api/public/contact", { key: CFG.key, conversation: state.convo, token: state.token, email: email });
    ask.hidden = true;
    state.asked = true;
    add({ role: "assistant", body: fill(T("thanks"), { email: email }), author_name: CFG.name });
  });

  function toggle() {
    state.open = !state.open;
    panel.classList.toggle("on", state.open);
    wrap.classList.toggle("open", state.open);
    if (state.open) {
      if (!log.childElementCount) greet();
      field.focus();
      if (state.convo && !restored && !turns.length) {
        // Closed and opened again while it loads: that load is still coming.
        if (!state.busy) restore();
      } else startPolling();
    }
  }

  // One request at a time. While one is out there is nothing to send, and
  // nothing to leave: its answer belongs to the conversation on screen.
  function lock(on) {
    state.busy = on;
    send.disabled = on;
    fresh.disabled = on;
    fresh.hidden = !(state.convo || turns.length);
  }

  // The visitor moved to another page, or came back: the browser still has the
  // conversation's id and token, and the server still has its words. Asked for
  // when the panel opens, not on every page view of the site.
  var restored = false;
  function restore() {
    lock(true);
    thinking(true);
    fetch(messagesUrl() + "&history=1", { method: "GET" })
      .then(function (r) { return r.status === 404 ? { gone: true } : r.ok ? r.json() : null; })
      .then(function (data) {
        // Not answered. The conversation is kept, and the next open asks again.
        if (!data) return;
        restored = true;
        if (data.gone) {
          state.convo = null; state.token = null; state.last = "";
          try { localStorage.removeItem(STORE); } catch (e) {}
          greet();
          return;
        }
        // Old lines are not news: a screen reader is not read the whole thread.
        log.setAttribute("aria-live", "off");
        greet();
        data.messages.forEach(add);
        setTimeout(function () { log.setAttribute("aria-live", "polite"); }, 500);
        state.status = data.status;
        state.asked = data.has_email;
        setState(stateFor(data.status));
        if (stateFor(data.status) === "wait") {
          var latest = data.messages[data.messages.length - 1];
          if (latest && latest.role === "visitor") receipt(T("sent"));
          ask.hidden = state.asked;
          log.scrollTop = log.scrollHeight;
        }
      })
      .catch(function () {})
      .then(function () { thinking(false); lock(false); startPolling(); });
  }

  // The browser's copy of the earlier conversation is left alone until the
  // visitor writes in the new one (remember, in say). The button sits beside
  // Close, so a mis-tap has to cost nothing: the next page brings it back.
  function startOver() {
    if (state.busy) return;
    state.convo = null; state.token = null; state.last = "";
    state.status = "ai"; state.asked = false;
    turns = [];
    ask.hidden = true;
    setState("idle");
    greet();
    lock(false);
    field.focus();
  }

  function greet() {
    log.innerHTML = "";
    chips.innerHTML = "";
    shown = {};
    add({ role: "assistant", body: CFG.greeting, author_name: CFG.name });
    // Starter questions start a conversation, so one under way has none.
    if (state.convo) return;
    // A preview has no page of the owner's site under it; it stands in for
    // their home page, which is what the sample site in Settings draws.
    var path = PREVIEW ? "/" : location.pathname;
    pickQuestions(CFG.suggested || [], path, __SHOWN__).forEach(function (q) {
      chip(q, function () { say(q); });
    });
  }

  function chip(text, act) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = text;
    b.addEventListener("click", act);
    chips.appendChild(b);
  }

  function add(m) {
    if (m.id) {
      if (shown[m.id]) return;
      shown[m.id] = true;
    }
    // Only the assistant's own lines carry the AI label; "human" is a colleague.
    var label = m.role === "assistant" && CFG.aiLabel ? CFG.aiLabel : "";
    if (m.role !== "visitor" && (m.author_name || label)) {
      var who = document.createElement("p");
      who.className = "who";
      who.textContent = [m.author_name, label].filter(Boolean).join(" · ");
      log.appendChild(who);
    }
    var el = document.createElement("div");
    el.className = "msg " + (m.role === "visitor" ? "me" : "them");
    if ((m.photos && m.photos.length) || m.photo_count) {
      var pics = document.createElement("div");
      pics.className = "pics";
      (m.photos || []).forEach(function (url) {
        var img = document.createElement("img");
        img.src = url;
        img.alt = T("photo");
        pics.appendChild(img);
      });
      for (var n = 0; n < (m.photo_count || 0); n++) {
        var sent = document.createElement("i");
        sent.setAttribute("role", "img");
        sent.setAttribute("aria-label", T("photo"));
        sent.innerHTML = cameraSvg;
        pics.appendChild(sent);
      }
      el.appendChild(pics);
      if (m.body) {
        var words = document.createElement("span");
        words.textContent = m.body;
        el.appendChild(words);
      } else el.className += " pic-only";
    } else el.textContent = m.body;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    if (m.created_at && m.created_at > state.last) { state.last = m.created_at; remember(); }
  }

  // Once a person has been asked for, the server stops replying: the model must
  // not answer over a colleague. That is correct, but it leaves a visitor who
  // writes again with no acknowledgement at all, which reads as broken. This is
  // a receipt, not a message: it is never stored, so whoever picks the thread up
  // does not find a line they never wrote. One element, moved to the end, so a
  // run of messages does not stack up a column of identical notes.
  function receipt(text) {
    var el = root.querySelector(".sent");
    if (!el) {
      el = document.createElement("p");
      el.className = "sent";
    }
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }

  function thinking(on) {
    var d = root.querySelector(".dots");
    if (on && !d) {
      d = document.createElement("div");
      d.className = "dots";
      d.innerHTML = "<i></i><i></i><i></i>";
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
    } else if (!on && d) d.remove();
  }

  function say(text) {
    text = (text || "").trim();
    if ((!text && !pending.length) || state.busy) return;
    var photos = pending.map(function (p) { return p.url; });
    pending = [];
    notice("");
    drawTray();
    chips.innerHTML = "";
    field.value = "";
    add({ role: "visitor", body: text, photos: photos });
    turns.push({ role: "visitor", body: text, photos: photos });
    lock(true);
    setState("think");
    thinking(true);
    var request = PREVIEW
      ? post("/api/preview/chat", {
          mascot_id: CFG.mascotId,
          // The tab sends the whole transcript every turn, so only the newest
          // message carries its photos; the route refuses more than a few.
          messages: turns.slice(-30).map(function (t, i, all) {
            return i === all.length - 1 || !t.photos ? t : { role: t.role, body: t.body };
          }),
        })
          .then(function (data) {
            // Shaped into the public route's envelope so everything downstream
            // stays one code path.
            if (!data) return null;
            if (data.error) return { error: data.error };
            turns.push({ role: "assistant", body: data.reply });
            return {
              conversationId: null, token: null,
              status: data.handoff ? "waiting_human" : "ai",
              messages: [{ id: "p" + turns.length, role: "assistant", body: data.reply, author_name: CFG.name, created_at: "" }],
            };
          })
      : post("/api/public/chat", {
          key: CFG.key, conversationId: state.convo, token: state.token, message: text, pageUrl: location.href,
          photos: photos,
        });

    request
      .then(function (data) {
        thinking(false);
        if (!data) return;
        if (data.error) {
          // A refusal is a dead end for this visitor, not a pause. Stillness
          // says so without another line of copy.
          setState("block");
          add({ role: "assistant", body: data.error, author_name: CFG.name });
          if (data.ended) {
            chip(T("newChat"), startOver);
            log.scrollTop = log.scrollHeight;
          }
          return;
        }
        state.convo = data.conversationId;
        state.token = data.token;
        state.status = data.status;
        setState(stateFor(data.status));
        remember();
        var replies = data.messages || [];
        replies.forEach(add);
        // The first reply is what creates the conversation, so this is the
        // first moment there is anything to ask for. After add(), so the first
        // poll asks only for what came after these replies.
        startPolling();
        if (!replies.length && data.status !== "ai") {
          receipt(T("sent"));
        }
        if (data.status !== "ai" && !state.asked) {
          ask.hidden = false;
          // Revealing the capture band shortens the log, so the message that
          // triggered it ends up clipped unless we scroll again afterwards.
          log.scrollTop = log.scrollHeight;
        }
      })
      .catch(function () {
        thinking(false);
        setState("block");
        add({ role: "assistant", body: T("failed"), author_name: CFG.name });
      })
      .then(function () { lock(false); field.focus(); });
  }

  // A colleague typing a reply in the dashboard has no way to push it here, so
  // the panel asks while it is open. It stops the moment it is closed: a widget
  // that keeps polling on every page of a site nobody is chatting on is a cost
  // the customer never agreed to.
  //
  // One loop at a time. It starts when the panel opens on a conversation it
  // already has, or when the first reply creates one, and it ends on close.
  var polling = false;
  function startPolling() {
    if (polling || PREVIEW || !state.open || !state.convo) return;
    polling = true;
    poll();
  }

  function messagesUrl() {
    return CFG.origin + "/api/public/messages?key=" + encodeURIComponent(CFG.key) +
      "&conversation=" + encodeURIComponent(state.convo) +
      "&token=" + encodeURIComponent(state.token);
  }

  function poll() {
    if (!state.open || !state.convo) { polling = false; return; }
    var convo = state.convo;
    fetch(messagesUrl() + "&after=" + encodeURIComponent(state.last || ""), { method: "GET" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        // The visitor started a new conversation while this was on its way.
        if (state.convo !== convo) return;
        if (data && data.messages && data.messages.length) {
          var note = root.querySelector(".sent");
          if (note) note.remove();
          data.messages.forEach(add);
        }
        if (data && data.status) { state.status = data.status; setState(stateFor(data.status)); }
      })
      .catch(function () {})
      .then(function () {
        if (state.open) setTimeout(poll, 6000);
        else polling = false;
      });
  }

  // Photos are shrunk here, before they leave the visitor's device: a phone
  // photo is several megabytes and the model reads nothing past this size.
  // Redrawing on a canvas also leaves behind what the file carried besides the
  // picture, such as where it was taken.
  function takePhotos(list) {
    var files = Array.prototype.slice.call(list || []);
    var room = (CFG.maxPhotos || 3) - pending.length;
    notice("");
    if (files.length > room) notice(fill(T("tooManyPhotos"), { n: CFG.maxPhotos || 3 }));
    files.slice(0, Math.max(0, room)).forEach(function (file) {
      shrink(file).then(function (r) {
        if (r.error) { notice(T(r.error)); return; }
        if (pending.length >= (CFG.maxPhotos || 3)) return;
        pending.push({ url: r.url });
        drawTray();
      });
    });
  }

  function shrink(file) {
    return new Promise(function (done) {
      if (file.type && !/^image\//.test(file.type)) return done({ error: "photoType" });
      var src = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(src);
        var scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        var g = c.getContext("2d");
        // White under a transparent PNG, which a JPEG would otherwise fill black.
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        try { done({ url: c.toDataURL("image/jpeg", 0.8) }); } catch (e) { done({ error: "photoUnreadable" }); }
      };
      img.onerror = function () { URL.revokeObjectURL(src); done({ error: "photoUnreadable" }); };
      img.src = src;
    });
  }

  function drawTray() {
    tray.querySelectorAll(".ph").forEach(function (el) { el.remove(); });
    pending.forEach(function (p, i) {
      var el = document.createElement("span");
      el.className = "ph";
      var img = document.createElement("img");
      img.src = p.url;
      img.alt = T("photo");
      var x = document.createElement("button");
      x.type = "button";
      x.innerHTML = "&times;";
      x.setAttribute("aria-label", T("removePhoto"));
      x.addEventListener("click", function () {
        pending.splice(i, 1);
        drawTray();
        field.focus();
      });
      el.appendChild(img);
      el.appendChild(x);
      tray.insertBefore(el, pnote);
    });
    tray.hidden = !pending.length && pnote.hidden;
  }

  function notice(text) {
    pnote.textContent = text;
    pnote.hidden = !text;
    tray.hidden = !pending.length && !text;
  }

  function post(path, body) {
    // Preview always runs inside the app's own page, so it posts relative. The
    // absolute origin is for the embedded case, where the widget is on somebody
    // else's site and has to name where to go. Using it in preview sends the
    // request cross-origin to the API host, which strips the identity the
    // authenticated route needs.
    var url = PREVIEW ? path : CFG.origin + path;
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json().catch(function () { return null; }); });
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
})();
`;
