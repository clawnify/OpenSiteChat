import { describe, expect, it } from "vitest";
import { ID_SLOT, sanitizeFace } from "./svg.js";
import { characterSvg } from "./character.js";

const face = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><linearGradient id="g"><stop offset="0" stop-color="#fab939"/><stop offset="1" stop-color="#d7b047"/></linearGradient></defs>
  <g class="om-body"><circle cx="50" cy="52" r="38" fill="url(#g)"/>
    <g class="om-eyes"><ellipse class="om-eye" cx="40" cy="48" rx="4" ry="7" fill="#1d1d1b"/><ellipse class="om-eye" cx="60" cy="48" rx="4" ry="7" fill="#1d1d1b"/></g>
  </g>
</svg>`;

describe("sanitizeFace", () => {
  it("keeps a well-formed character, with its animation hooks", () => {
    const out = sanitizeFace(face);
    expect(out).toContain('<g class="om-body">');
    expect(out).toContain('<g class="om-eyes">');
    expect(out.match(/class="om-eye"/g)).toHaveLength(2);
    expect(out).toContain(`fill="url(#${ID_SLOT}-g)"`);
    expect(out).toContain(`id="${ID_SLOT}-g"`);
    expect(out).not.toContain("<svg");
    expect(out).not.toContain("xmlns");
  });

  it("gives the same result however often it runs", () => {
    const once = sanitizeFace(face);
    expect(sanitizeFace(once)).toBe(once);
  });

  it("drops everything that could run or fetch", () => {
    const evil = `<svg viewBox="0 0 100 100">
      <script>alert(1)</script>
      <style>*{background:url(https://evil.test/x)}</style>
      <foreignObject><div onclick="x()"><rect width="1" height="1"/></div></foreignObject>
      <image href="https://evil.test/p.png"/>
      <use href="#a"/>
      <a href="javascript:alert(1)"><circle r="5"/></a>
      <circle cx="50" cy="50" r="40" onload="alert(1)" fill="url(https://evil.test/x)" style="fill:red" stroke="javascript:x"/>
      <rect x="1" y="1" width="9" height="9" fill="#123"/>
    </svg>`;
    const out = sanitizeFace(evil);
    for (const bad of ["script", "alert", "style", "foreignObject", "image", "href", "use", "onload", "onclick", "evil", "javascript", "<a"]) {
      expect(out).not.toContain(bad);
    }
    // The circle stays, without its hostile attributes, and the rect stays.
    expect(out).toContain('<circle cx="50" cy="50" r="40"/>');
    expect(out).toContain('<rect x="1" y="1" width="9" height="9" fill="#123"/>');
  });

  it("does not let a quote or bracket escape an attribute", () => {
    const out = sanitizeFace(`<path d='M0 0L10 10"/><script>x</script>' fill="#fff"/><rect width="5" height="5"/>`);
    expect(out).not.toContain("script");
    expect(out).not.toMatch(/d="[^"]*"[^ />]/);
  });

  it("adds the body hook a drawing forgot, so it still moves", () => {
    expect(sanitizeFace('<circle cx="50" cy="50" r="30"/>')).toBe('<g class="om-body"><circle cx="50" cy="50" r="30"/></g>');
  });

  it("moves a transform off an animated element onto a wrapper", () => {
    const out = sanitizeFace('<g class="om-body" transform="translate(5 5)"><rect width="10" height="10"/></g>');
    expect(out).toBe('<g transform="translate(5 5)"><g class="om-body"><rect width="10" height="10"/></g></g>');
  });

  it("fits a drawing made on another canvas onto 100x100", () => {
    const out = sanitizeFace('<svg viewBox="0 0 200 100"><rect width="200" height="100"/></svg>');
    expect(out).toMatch(/^<g transform="translate\(0 25\) scale\(0\.5\)">/);
  });

  it("returns nothing when nothing drawable is left", () => {
    expect(sanitizeFace("Sorry, I can't draw that.")).toBe("");
    expect(sanitizeFace("<svg><script>x</script></svg>")).toBe("");
    expect(sanitizeFace("<svg><defs></defs><g></g></svg>")).toBe("");
  });
});

describe("characterSvg with a generated face", () => {
  it("gives each instance its own ids", () => {
    const svg = sanitizeFace(face);
    const launch = characterSvg({ shape: "custom", svg, fg: "#000", fg2: null, eye: "#fff", eyes: true }, 38, "l");
    const head = characterSvg({ shape: "custom", svg, fg: "#000", fg2: null, eye: "#fff", eyes: true }, 26, "h");
    expect(launch).toContain('id="om-l-g"');
    expect(launch).toContain("url(#om-l-g)");
    expect(head).toContain('id="om-h-g"');
    expect(launch).not.toContain(ID_SLOT);
  });
});
