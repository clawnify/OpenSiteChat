// The cleaner every generated character passes through before it is stored.
//
// A generated face is markup a model wrote, and it ends up inside the widget on
// a customer's website. So nothing of the input survives as written: it is read
// into tags and attributes, every one is checked against an allowlist, and the
// output is built again from what passed. No text, no styles, no scripts, no
// links, no images, no event handlers, and no url() that points anywhere but at
// a gradient or clip path inside the same drawing.
//
// Workers have no DOMParser, which is why this reads tags itself. The grammar it
// accepts is deliberately small: anything it cannot read is dropped, never
// passed through.

/** Element names, as SVG spells them. An element not here is dropped with
 *  everything inside it. */
const TAGS = new Set([
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "polygon",
  "polyline",
  "line",
  "defs",
  "clipPath",
  "linearGradient",
  "radialGradient",
  "stop",
]);

/** The animation hooks the widget's CSS targets. Any other class is dropped. */
const CLASSES = new Set(["om-body", "om-eyes", "om-eye"]);

const NUMBER = /^-?[\d.]+(e-?\d+)?%?$/i;
const NUMBERS = /^[\d\s.,eE+-]*$/;
const PATH = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]*$/;
const TRANSFORM = /^[a-zA-Z\d\s.,()eE+-]*$/;
const COLOUR = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\([\d\s.,%]+\)|url\(#[A-Za-z][\w-]{0,40}\))$/;
const ID = /^[A-Za-z][\w-]{0,40}$/;
const KEYWORD = /^[a-zA-Z-]{1,20}$/;

type Check = (v: string) => boolean;

const ATTRS: Record<string, Check> = {
  d: (v) => PATH.test(v) && v.length <= 8000,
  points: (v) => NUMBERS.test(v) && v.length <= 4000,
  transform: (v) => TRANSFORM.test(v) && v.length <= 200,
  cx: (v) => NUMBER.test(v),
  cy: (v) => NUMBER.test(v),
  r: (v) => NUMBER.test(v),
  rx: (v) => NUMBER.test(v),
  ry: (v) => NUMBER.test(v),
  x: (v) => NUMBER.test(v),
  y: (v) => NUMBER.test(v),
  x1: (v) => NUMBER.test(v),
  y1: (v) => NUMBER.test(v),
  x2: (v) => NUMBER.test(v),
  y2: (v) => NUMBER.test(v),
  fx: (v) => NUMBER.test(v),
  fy: (v) => NUMBER.test(v),
  width: (v) => NUMBER.test(v),
  height: (v) => NUMBER.test(v),
  offset: (v) => NUMBER.test(v),
  opacity: (v) => NUMBER.test(v),
  "fill-opacity": (v) => NUMBER.test(v),
  "stroke-opacity": (v) => NUMBER.test(v),
  "stop-opacity": (v) => NUMBER.test(v),
  "stroke-width": (v) => NUMBER.test(v),
  fill: (v) => COLOUR.test(v),
  stroke: (v) => COLOUR.test(v),
  "stop-color": (v) => COLOUR.test(v) && !v.startsWith("url"),
  "clip-path": (v) => /^url\(#[A-Za-z][\w-]{0,40}\)$/.test(v),
  "fill-rule": (v) => KEYWORD.test(v),
  "clip-rule": (v) => KEYWORD.test(v),
  "stroke-linecap": (v) => KEYWORD.test(v),
  "stroke-linejoin": (v) => KEYWORD.test(v),
  gradientUnits: (v) => KEYWORD.test(v),
  clipPathUnits: (v) => KEYWORD.test(v),
  gradientTransform: (v) => TRANSFORM.test(v) && v.length <= 200,
  id: (v) => ID.test(v),
  class: () => true, // filtered to CLASSES below
};

/**
 * Ids are rewritten with this placeholder in front, and characterSvg swaps it
 * for a per-instance prefix. The launcher and the panel header draw the same
 * character on one page, and two elements with one id would let the second
 * one's url(#…) resolve to the first.
 */
export const ID_SLOT = "__U__";

/** The most a stored character may weigh. A face at 56px needs a few hundred
 *  bytes; anything near this is a model drawing far more than can be seen. */
export const MAX_FACE_BYTES = 30000;

const TAG = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
const ATTR = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;

/**
 * Clean a generated character to markup for a 100x100 canvas, without the
 * outer <svg>. Returns "" when nothing drawable survives.
 *
 * The result always has one `om-body` group at its root, because that is what
 * the widget animates: a drawing without one would sit perfectly still.
 */
export function sanitizeFace(input: string): string {
  // A stored face is cleaned again on every save, so the id prefix this adds
  // comes off first and the result is the same however often it runs.
  let text = String(input ?? "")
    .split(`${ID_SLOT}-`)
    .join("")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "");

  // A drawing on another canvas is fitted onto ours rather than refused.
  let fit = "";
  const outer = /<svg\b([^>]*)>/i.exec(text);
  if (outer) {
    const vb = /viewBox\s*=\s*["']([^"']+)["']/i.exec(outer[1]);
    const n = vb?.[1].trim().split(/[\s,]+/).map(Number);
    if (n && n.length === 4 && n.every(Number.isFinite) && n[2] > 0 && n[3] > 0) {
      const [minX, minY, w, h] = n;
      if (minX !== 0 || minY !== 0 || w !== 100 || h !== 100) {
        const s = 100 / Math.max(w, h);
        const dx = (100 - w * s) / 2 - minX * s;
        const dy = (100 - h * s) / 2 - minY * s;
        fit = `translate(${round(dx)} ${round(dy)}) scale(${round(s)})`;
      }
    }
    const end = text.toLowerCase().lastIndexOf("</svg>");
    text = text.slice(outer.index + outer[0].length, end > outer.index ? end : undefined);
  }

  const out: string[] = [];
  const open: Array<{ name: string; close: string }> = [];
  /** Names of dropped elements we are inside, so their children go too. */
  const skipping: string[] = [];
  let bodies = 0;

  for (const m of text.matchAll(TAG)) {
    const [, closing, name, rawAttrs, selfClosing] = m;
    if (skipping.length) {
      if (closing && name === skipping[skipping.length - 1]) skipping.pop();
      else if (!closing && !selfClosing && name === skipping[skipping.length - 1]) skipping.push(name);
      continue;
    }
    if (!TAGS.has(name)) {
      if (!closing && !selfClosing) skipping.push(name);
      continue;
    }
    if (closing) {
      // Only a close that matches what is open is written; a stray one is noise.
      if (open[open.length - 1]?.name === name) out.push(open.pop()!.close);
      continue;
    }
    const { attrs, transform, animated } = cleanAttrs(rawAttrs);
    if (/class="[^"]*\bom-body\b/.test(attrs)) bodies++;
    // The widget animates om-* elements with a CSS transform, which replaces a
    // transform attribute rather than adding to it. Moving the attribute onto
    // a wrapper keeps the element where the drawing put it.
    const wrap = animated && transform ? `<g transform="${transform}">` : "";
    const own = !animated && transform ? ` transform="${transform}"` : "";
    const close = `</${name}>${wrap ? "</g>" : ""}`;
    if (selfClosing) {
      out.push(`${wrap}<${name}${attrs}${own}/>${wrap ? "</g>" : ""}`);
    } else {
      out.push(`${wrap}<${name}${attrs}${own}>`);
      open.push({ name, close });
    }
  }
  while (open.length) out.push(open.pop()!.close);

  let body = out.join("");
  if (!/<(path|circle|ellipse|rect|polygon|polyline|line)\b/.test(body)) return "";
  if (bodies === 0) body = `<g class="om-body">${body}</g>`;
  if (fit) body = `<g transform="${fit}">${body}</g>`;
  return body.length > MAX_FACE_BYTES ? "" : body;
}

function cleanAttrs(raw: string): { attrs: string; transform: string; animated: boolean } {
  let attrs = "";
  let transform = "";
  let animated = false;
  const seen = new Set<string>();
  for (const a of raw.matchAll(ATTR)) {
    const name = a[1];
    const value = (a[2] ?? a[3] ?? "").trim();
    const check = ATTRS[name];
    if (!check || seen.has(name) || !check(value)) continue;
    seen.add(name);
    if (name === "class") {
      const kept = value.split(/\s+/).filter((c) => CLASSES.has(c));
      if (kept.length) {
        attrs += ` class="${kept.join(" ")}"`;
        animated = true;
      }
    } else if (name === "id") {
      attrs += ` id="${ID_SLOT}-${value}"`;
    } else if (name === "transform") {
      transform = value;
    } else {
      attrs += ` ${name}="${value.replace(/url\(#/g, `url(#${ID_SLOT}-`)}"`;
    }
  }
  return { attrs, transform, animated };
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
