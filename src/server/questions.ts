// Starter questions: the buttons a visitor can press instead of typing.
//
// The owner keeps a list in their own order. Each question either belongs on
// certain pages of their site, or shows everywhere. A visitor sees at most
// SHOWN of them: first the ones written for the page they are on, then the
// everywhere ones, each in the owner's order. Six buttons stacked under the
// greeting crowd out the one thing the panel is for, which is typing.

export interface Question {
  text: string;
  /** Paths it belongs on, normalised by cleanPage. Empty means every page. */
  pages: string[];
}

/** How many a visitor sees at once. */
export const SHOWN = 3;
/** How many an owner may keep, across all their pages. */
export const MAX_QUESTIONS = 20;
export const MAX_QUESTION_CHARS = 120;
export const MAX_PAGES_PER_QUESTION = 10;

/** Shown when the owner has written none, so the panel is never bare. */
const DEFAULTS = ["What do you do?", "How does it work?", "Can I speak to someone?"];

/**
 * One page the owner typed, as the path the widget compares against: an
 * address or a path, without the domain, query or fragment, in lower case and
 * without a trailing slash. Returns "" when nothing usable is left.
 */
export function cleanPage(raw: string): string {
  let v = String(raw ?? "").trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)) {
    try {
      v = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`).pathname;
    } catch {
      return "";
    }
  }
  v = v.split(/[?#]/)[0];
  if (!v.startsWith("/")) v = `/${v}`;
  v = v.toLowerCase().replace(/\/+$/, "") || "/";
  return v.length > 200 ? "" : v;
}

/**
 * The stored list, in either shape it has had: plain strings (every page) from
 * before questions had pages, or objects. Anything else is skipped.
 */
export function parseQuestions(raw: unknown): Question[] {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  const out: Question[] = [];
  for (const item of v) {
    const text = (typeof item === "string" ? item : typeof item?.text === "string" ? item.text : "").trim();
    if (!text) continue;
    const pages: string[] = Array.isArray(item?.pages)
      ? [...new Set(item.pages.map((p: unknown) => cleanPage(String(p))).filter(Boolean) as string[])]
      : [];
    out.push({ text: text.slice(0, MAX_QUESTION_CHARS), pages: pages.slice(0, MAX_PAGES_PER_QUESTION) });
    if (out.length >= MAX_QUESTIONS) break;
  }
  return out;
}

/** What the widget is given: the owner's list, or the defaults when empty. */
export function questionsFor(raw: unknown): Question[] {
  const list = parseQuestions(raw);
  return list.length ? list : DEFAULTS.map((text) => ({ text, pages: [] }));
}

/**
 * The questions to show on one page. This function's own source is embedded
 * in the widget script (widget.ts), so it must stay self-contained: no
 * imports, no outer names, nothing a browser from 2017 cannot run.
 *
 * A page entry matches that path and everything under it ("/jobs" matches
 * "/jobs/fitter"), except "/", which is the home page alone.
 */
export function pickQuestions(list: Array<{ text: string; pages?: string[] }>, path: string, shown: number): string[] {
  var here = String(path || "/").toLowerCase().replace(/\/+$/, "") || "/";
  var onPage: string[] = [];
  var everywhere: string[] = [];
  for (var i = 0; i < list.length; i++) {
    var q = list[i];
    var pages = q.pages || [];
    if (!pages.length) {
      everywhere.push(q.text);
      continue;
    }
    for (var j = 0; j < pages.length; j++) {
      var p = pages[j];
      if (p === "/" ? here === "/" : here === p || here.indexOf(p + "/") === 0) {
        onPage.push(q.text);
        break;
      }
    }
  }
  return onPage.concat(everywhere).slice(0, shown);
}
