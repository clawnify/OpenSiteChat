// Who the mascot is, where it may live, and what it is allowed to spend.

import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  CaretDown,
  ChatCircleDots,
  Code,
  IdentificationCard,
  Layout,
  Question,
  ShieldCheck,
  Smiley,
  type IconProps,
} from "@phosphor-icons/react";
import { api, type Mascot, type MascotWrite } from "./api";
import { Confirm, Field, inputClass, primaryClass, quietClass, Snippet } from "./ui";
import { SitePreview } from "./site-preview";
import { fromRows, QuestionList, toRows, type QuestionRow } from "./questions";

const LOCALES = ["en", "nl", "de", "fr", "es", "it"];

/** Mirrors the silhouettes the server can draw. Paths are duplicated here on
 *  purpose: this is a picker preview, and importing server code into the client
 *  bundle to save six strings would be the worse trade. */
const SHAPES: Array<{ key: string; label: string; d: string; ey: number; eh: number }> = [
  { key: "circle", label: "Round", d: "M50 9A41 41 0 1 1 50 91A41 41 0 1 1 50 9Z", ey: 41, eh: 15 },
  { key: "squircle", label: "Soft square", d: "M36 10H64Q90 10 90 36V64Q90 90 64 90H36Q10 90 10 64V36Q10 10 36 10Z", ey: 41, eh: 15 },
  { key: "pill", label: "Wide", d: "M34 24H66Q92 24 92 50Q92 76 66 76H34Q8 76 8 50Q8 24 34 24Z", ey: 42, eh: 14 },
  { key: "hex", label: "Hexagon", d: "M44.80 11.00Q50.00 8.00 55.20 11.00L81.18 26.00Q86.37 29.00 86.37 35.00L86.37 65.00Q86.37 71.00 81.18 74.00L55.20 89.00Q50.00 92.00 44.80 89.00L18.82 74.00Q13.63 71.00 13.63 65.00L13.63 35.00Q13.63 29.00 18.82 26.00Z", ey: 42, eh: 13 },
  { key: "drop", label: "Drop", d: "M50 6Q46 6 44 10L20 52C10 70 22 92 50 92C78 92 90 70 80 52L56 10Q54 6 50 6Z", ey: 52, eh: 15 },
  { key: "shield", label: "Shield", d: "M38 16Q50 -2 62 16L88 62Q100 80 78 80L22 80Q0 80 12 62Z", ey: 52, eh: 14 },
];

/** Same rule as the server: ink on a light face, white on a dark one. */
function eyeColour(fg: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(fg.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#1d1d1b" : "#ffffff";
}

const CUSTOM = "custom";
const MAX_OFFSET = 600;
/** A logo is sent inline with the request; past this it is not worth the wait. */
const MAX_LOGO_BYTES = 1_500_000;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];

function Preview({
  shape,
  fg,
  fg2,
  eyes,
  size,
  svg,
}: {
  shape: string;
  fg: string;
  fg2: string | null;
  eyes: boolean;
  size: number;
  svg?: string;
}) {
  if (shape === CUSTOM) {
    if (!svg) return <span className="text-sm text-muted">No drawing yet</span>;
    // The server cleaned this to plain shapes before it reached the form.
    const html = svg.split("__U__").join(`pv-${size}`);
    return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  const s = SHAPES.find((x) => x.key === shape);
  if (!s) return <span className="text-sm text-muted">No character</span>;
  const id = `pv-${shape}-${size}`;
  const eye = eyeColour(fg);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <path d={s.d} />
        </clipPath>
      </defs>
      <path d={s.d} fill={fg} />
      {fg2 && (
        <g clipPath={`url(#${id})`}>
          <rect x="0" y="0" width="50" height="100" fill={fg2} />
        </g>
      )}
      {eyes && (
        <g clipPath={`url(#${id})`}>
          <rect x="36.5" y={s.ey} width="7.5" height={s.eh} rx={s.eh / 2} fill={eye} />
          <rect x="56" y={s.ey} width="7.5" height={s.eh} rx={s.eh / 2} fill={eye} />
        </g>
      )}
    </svg>
  );
}

export function Settings({
  mascot,
  origin,
  onSave,
  onDelete,
}: {
  mascot: Mascot;
  origin: string;
  onSave: (body: MascotWrite) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [form, setForm] = useState<MascotWrite>(strip(mascot));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [confirming, setConfirming] = useState(false);
  // The origins list is edited as text and split on save. Splitting on every
  // keystroke drops the empty line Enter just made, so a second entry could
  // never be started. Questions keep their own rows (questions.tsx).
  const [questionRows, setQuestionRows] = useState<QuestionRow[]>(() => toRows(mascot.suggested));
  const [originsText, setOriginsText] = useState(mascot.allowed_origins.join("\n"));

  useEffect(() => {
    setForm(strip(mascot));
    setQuestionRows(toRows(mascot.suggested));
    setOriginsText(mascot.allowed_origins.join("\n"));
  }, [mascot]);

  const set = <K extends keyof MascotWrite>(k: K, v: MascotWrite[K]) => setForm((f) => ({ ...f, [k]: v }));
  const origins = lines(originsText, 20);

  // One section open at a time, so the column stays short beside the preview.
  // It starts on Limits while no website is allowed, because until then the
  // widget refuses every visitor.
  const [openSection, setOpenSection] = useState<string | null>(() =>
    mascot.allowed_origins.length === 0 ? "Limits" : "Who it is",
  );
  const toggleSection = (title: string) => setOpenSection((cur) => (cur === title ? null : title));

  // The open preview follows every edit, before anything is saved. The server
  // builds the configuration, so the preview is the real widget with these
  // settings rather than a guess at it. Debounced: a colour picker fires on
  // every pixel the pointer crosses.
  const draft: MascotWrite = { ...form, suggested: fromRows(questionRows), allowed_origins: origins };
  const draftKey = JSON.stringify(draft);
  const [previewConfig, setPreviewConfig] = useState<Record<string, unknown> | null>(null);
  // Known only from a preview asked for with photos on: the server offers the
  // button only when the install has its file bucket.
  const [noStorage, setNoStorage] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const asked = JSON.parse(draftKey) as MascotWrite;
      api
        .previewWidget(mascot.id, asked)
        .then((config) => {
          setPreviewConfig(config);
          if (asked.photos) setNoStorage(config.photos === false);
        })
        .catch(() => {
          // A half-typed value the server refuses (a colour, a number) leaves
          // the preview on the last good state, which is what it should show.
        });
    }, 250);
    return () => clearTimeout(t);
  }, [draftKey, mascot.id, mascot.key]);


  async function save() {
    setSaving(true);
    setSaveError("");
    try {
      await onSave({ ...form, suggested: fromRows(questionRows), allowed_origins: origins });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "It could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* The preview comes first on a narrow screen, so it is seen before the
          settings that change it; beside them, it stays in view while they scroll. */}
      <aside className="min-w-0 xl:sticky xl:top-6 xl:order-last">
        <SitePreview mascotKey={mascot.key} config={previewConfig} />
      </aside>

      {/* grid-cols-1 is minmax(0, 1fr): without it the column's own track is
          sized by its widest line, and the snippet's one long line pushed every
          section under the preview. */}
      <div className="grid min-w-0 grid-cols-1 gap-3">
      <Section icon={Code} title="Install" open={openSection === "Install"} onToggle={toggleSection} hint="Paste this once, just before the closing body tag of every page it should appear on.">
        <Snippet origin={origin} mascotKey={mascot.key} />
      </Section>

      <Section icon={IdentificationCard} title="Who it is" open={openSection === "Who it is"} onToggle={toggleSection} hint="What a visitor sees before they type anything.">
        <div className="grid gap-4">
          <Field label="Name">
            <input className={inputClass} value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="One line about it" hint="Sits under the name in the header.">
            <input className={inputClass} value={form.tagline} onChange={(e) => set("tagline", e.target.value)} />
          </Field>
          <Field label="Opening line">
            <textarea className={inputClass} rows={2} value={form.greeting} onChange={(e) => set("greeting", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Brand colour">
              <input
                type="color"
                className="h-9 w-full rounded-md bg-surface shadow-[inset_0_0_0_1px_var(--border)]"
                value={form.accent}
                onChange={(e) => set("accent", e.target.value)}
                aria-label="Brand colour"
              />
            </Field>
            <Field label="Language">
              <select className={inputClass} value={form.locale} onChange={(e) => set("locale", e.target.value)}>
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Picture" hint="A square image of your character. Optional.">
            <input
              className={inputClass}
              placeholder="https://…"
              value={form.avatar_url ?? ""}
              onChange={(e) => set("avatar_url", e.target.value || null)}
            />
            {form.avatar_url && form.character_shape !== "" && (
              <p className="mt-2 text-sm text-muted">
                The face below is shown in its place. To use this picture on the button, choose None under Its face.
              </p>
            )}
          </Field>
        </div>
      </Section>

      <Section icon={Question} title="Starter questions" open={openSection === "Starter questions"} onToggle={toggleSection} hint="Buttons a visitor can press instead of typing. Three show at most.">
        <div className="grid gap-3">
          <p className="text-sm text-muted">
            On each page a visitor sees the questions written for that page first, then the ones for every page, in
            this order. Drag to reorder. A page also covers the pages under it: /vacatures includes /vacatures/monteur.
          </p>
          <QuestionList rows={questionRows} onChange={setQuestionRows} />
        </div>
      </Section>

      <Section icon={Smiley} title="Its face" open={openSection === "Its face"} onToggle={toggleSection} hint="Drawn rather than uploaded, because a picture is a smudge at the size a chat button actually is. It moves to show what it is doing.">
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {SHAPES.map((sh) => (
              <button
                key={sh.key}
                type="button"
                aria-pressed={form.character_shape === sh.key}
                aria-label={sh.label}
                onClick={() => set("character_shape", sh.key)}
                className={`rounded-lg p-2 ${
                  form.character_shape === sh.key
                    ? "bg-sunken shadow-[inset_0_0_0_2px_var(--ring)]"
                    : "shadow-[inset_0_0_0_1px_var(--border)] hover:bg-sunken"
                }`}
              >
                <Preview shape={sh.key} fg={form.accent} fg2={form.accent2} eyes={form.character_eyes} size={40} />
              </button>
            ))}
            {form.character_svg && (
              <button
                type="button"
                aria-pressed={form.character_shape === CUSTOM}
                aria-label="Your drawn character"
                onClick={() => set("character_shape", CUSTOM)}
                className={`rounded-lg p-2 ${
                  form.character_shape === CUSTOM
                    ? "bg-sunken shadow-[inset_0_0_0_2px_var(--ring)]"
                    : "shadow-[inset_0_0_0_1px_var(--border)] hover:bg-sunken"
                }`}
              >
                <Preview shape={CUSTOM} svg={form.character_svg} fg={form.accent} fg2={form.accent2} eyes={form.character_eyes} size={40} />
              </button>
            )}
            <button
              type="button"
              aria-pressed={form.character_shape === ""}
              onClick={() => set("character_shape", "")}
              className={`h-14 rounded-lg px-3 text-sm font-medium ${
                form.character_shape === ""
                  ? "bg-sunken text-foreground shadow-[inset_0_0_0_2px_var(--ring)]"
                  : "text-muted shadow-[inset_0_0_0_1px_var(--border)] hover:bg-sunken"
              }`}
            >
              None
            </button>
          </div>

          <DrawFace
            accent={form.accent}
            accent2={form.accent2}
            eyes={form.character_eyes}
            onDrawn={(svg) => setForm((f) => ({ ...f, character_svg: svg, character_shape: CUSTOM }))}
          />

          {form.character_shape !== "" && (
            <>
              <div className="grid grid-cols-2 gap-4">
                {form.character_shape !== CUSTOM && (
                <Field label="Second face" hint="Paints the left half, so a flat mark reads as an object. Leave empty for one colour.">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      className="h-9 w-16 rounded-md bg-surface shadow-[inset_0_0_0_1px_var(--border)]"
                      value={form.accent2 ?? form.accent}
                      onChange={(e) => set("accent2", e.target.value)}
                      aria-label="Second face colour"
                    />
                    {form.accent2 && (
                      <button type="button" className={quietClass} onClick={() => set("accent2", null)}>
                        Clear
                      </button>
                    )}
                  </div>
                </Field>
                )}
                <Field label="Eyes" hint="They are what show whether it is thinking or waiting on you.">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.character_eyes}
                      onChange={(e) => set("character_eyes", e.target.checked)}
                    />
                    Give it eyes
                  </label>
                </Field>
              </div>
              <div className="flex items-end gap-5 rounded-lg bg-sunken p-4">
                <div className="text-center">
                  <Preview shape={form.character_shape} svg={form.character_svg} fg={form.accent} fg2={form.accent2} eyes={form.character_eyes} size={56} />
                  <span className="mt-1 block text-xs text-faint">launcher</span>
                </div>
                <div className="text-center">
                  <Preview shape={form.character_shape} svg={form.character_svg} fg={form.accent} fg2={form.accent2} eyes={form.character_eyes} size={34} />
                  <span className="mt-1 block text-xs text-faint">header</span>
                </div>
                <p className="flex-1 text-sm text-muted">
                  A picture you upload is still used anywhere bigger. Here it is replaced, because these are the
                  two sizes where a silhouette beats an illustration.
                </p>
              </div>
            </>
          )}
        </div>
      </Section>

      <Section icon={Layout} title="On the page" open={openSection === "On the page"} onToggle={toggleSection} hint="Where the button sits on your site, and what colour it is.">
        <div className="grid gap-4">
          <Field label="Button colour" hint="Automatic uses your brand colour, or white behind a drawn face so the face stays visible.">
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-9 w-16 rounded-md bg-surface shadow-[inset_0_0_0_1px_var(--border)]"
                value={form.launcher_bg ?? (form.character_shape !== "" ? "#ffffff" : form.accent)}
                onChange={(e) => set("launcher_bg", e.target.value)}
                aria-label="Button colour"
              />
              {form.launcher_bg ? (
                <button type="button" className={quietClass} onClick={() => set("launcher_bg", null)}>
                  Back to automatic
                </button>
              ) : (
                <span className="text-sm text-muted">Automatic</span>
              )}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="From the bottom" hint="In pixels. Raise it above a cookie bar or another floating button.">
              <input
                type="number"
                min={0}
                max={MAX_OFFSET}
                className={`${inputClass} tnum`}
                value={form.offset_bottom}
                onChange={(e) => set("offset_bottom", clampOffset(e.target.value))}
              />
            </Field>
            <Field label="From the right" hint="In pixels.">
              <input
                type="number"
                min={0}
                max={MAX_OFFSET}
                className={`${inputClass} tnum`}
                value={form.offset_side}
                onChange={(e) => set("offset_side", clampOffset(e.target.value))}
              />
            </Field>
          </div>
        </div>
      </Section>

      <Section icon={ChatCircleDots} title="Who answers" open={openSection === "Who answers"} onToggle={toggleSection} hint="The mascot can answer on its own, or be a way of reaching you and nothing more.">
        <div className="grid gap-4">
          <Field label="Mode">
            <select className={inputClass} value={form.mode} onChange={(e) => set("mode", e.target.value as MascotWrite["mode"])}>
              <option value="ai">Answer questions, and let us take over</option>
              <option value="human">Take messages only, we answer everything</option>
            </select>
          </Field>
          <Field label="What it says when it needs a person" hint="In message-only mode this is the whole reply a visitor gets.">
            <textarea
              className={inputClass}
              rows={2}
              value={form.handoff_message}
              onChange={(e) => set("handoff_message", e.target.value)}
            />
          </Field>
          <Field label="Booking link" hint="Offered to anyone who wants to meet. Optional.">
            <input
              className={inputClass}
              placeholder="https://cal.com/…"
              value={form.booking_url ?? ""}
              onChange={(e) => set("booking_url", e.target.value || null)}
            />
          </Field>
          <Field
            label="Photos"
            hint="A visitor can add up to 3 photos to a message, such as the broken part or the room. The assistant describes what it sees and passes anything that needs a proper look to you. Photos can show people and homes, and each one costs more to answer, so this starts off."
          >
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.photos} onChange={(e) => set("photos", e.target.checked)} />
              Visitors can send photos
            </label>
            {form.photos && noStorage && (
              <p className="mt-2 text-sm text-muted">
                This app has no file storage yet, so the photo button stays hidden until its next update adds it.
              </p>
            )}
          </Field>
          {form.mode === "ai" && (
            <Field label="House rules" hint="Anything it should always or never say. Added to every answer it writes.">
              <textarea
                className={inputClass}
                rows={4}
                value={form.ai_instructions}
                onChange={(e) => set("ai_instructions", e.target.value)}
              />
            </Field>
          )}
        </div>
      </Section>

      <Section icon={ShieldCheck} title="Limits" open={openSection === "Limits"} onToggle={toggleSection} hint="What stops a copied snippet from running up your bill on somebody else's website.">
        <div className="grid gap-4">
          <Field
            label="Websites allowed to use it"
            hint="One per line, as your browser's address bar shows it. www. is covered by the domain itself. Another subdomain, like shop.acme.com, needs its own line, or write *.acme.com for the domain and every subdomain under it. Nothing here means it answers nowhere, which is the safe default, not a bug."
          >
            <textarea
              className={inputClass}
              rows={3}
              placeholder="acme.com"
              value={originsText}
              onChange={(e) => setOriginsText(e.target.value)}
            />
          </Field>
          <Field label="Answers per day" hint="Past this it stops answering and starts taking messages until tomorrow.">
            <input
              type="number"
              min={0}
              className={`${inputClass} tnum`}
              value={form.daily_reply_cap}
              onChange={(e) => set("daily_reply_cap", Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
          {origins.length === 0 && (
            <p className="rounded-md bg-warning-tint px-3 py-2 text-sm text-warning">
              Add the website this belongs on, or the widget will refuse every visitor.
            </p>
          )}
        </div>
      </Section>

      {saveError && (
        <p role="alert" className="rounded-md bg-danger-tint px-3 py-2 text-sm text-danger">
          {saveError}
        </p>
      )}
      <div className="flex items-center gap-3 pt-2">
        <button type="button" className={primaryClass} onClick={save} disabled={saving || !form.name.trim()}>
          {saving ? "Saving" : "Save changes"}
        </button>
        <button type="button" className={quietClass} onClick={() => setConfirming(true)}>
          Delete this mascot
        </button>
      </div>
      </div>

      {confirming && (
        <Confirm
          title={`Delete ${mascot.name}?`}
          body={`Every conversation ${mascot.name} had, and everything it knows, goes with it. The snippet already on your site will stop working. This cannot be undone.`}
          confirmLabel="Delete it"
          onConfirm={() => {
            setConfirming(false);
            void onDelete();
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

/**
 * One group of settings, folded. Opening one closes the others (Settings holds
 * which), so the column stays short enough to keep the preview beside it. The
 * whole header row is a real button with its state announced.
 */
function Section({
  icon: Icon,
  title,
  hint,
  open,
  onToggle,
  children,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  hint: string;
  open: boolean;
  onToggle: (title: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="card">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => onToggle(title)}
          className="flex w-full items-start gap-3 rounded-lg p-4 text-left hover:bg-sunken"
        >
          <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-md bg-sunken text-muted">
            <Icon size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{title}</span>
            <span className="mt-0.5 block text-sm font-normal text-muted">{hint}</span>
          </span>
          <CaretDown
            size={16}
            aria-hidden="true"
            className={`mt-1.5 flex-none text-muted transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      <div id={id} hidden={!open} className="px-4 pb-5">
        {children}
      </div>
    </section>
  );
}

function clampOffset(raw: string): number {
  return Math.min(MAX_OFFSET, Math.max(0, Math.round(Number(raw) || 0)));
}

/**
 * Draw a face from a description, a logo, or both. The result lands in the
 * form as the selected face and is saved with everything else, so drawing again
 * until it looks right costs nothing but the model call.
 */
function DrawFace({
  accent,
  accent2,
  eyes,
  onDrawn,
}: {
  accent: string;
  accent2: string | null;
  eyes: boolean;
  onDrawn: (svg: string) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [logo, setLogo] = useState<{ type: string; data: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function pick(file: File | undefined) {
    setError("");
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setError("Use a PNG, JPEG, WebP, GIF or SVG file.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError("That file is over 1.5 MB. A smaller copy of the logo works just as well.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setLogo({ type: file.type, data: url.slice(url.indexOf(",") + 1), name: file.name });
    };
    reader.readAsDataURL(file);
  }

  async function draw() {
    setBusy(true);
    setError("");
    try {
      const { svg } = await api.drawFace({
        prompt,
        logo: logo ? { type: logo.type, data: logo.data } : null,
        accent,
        accent2,
        eyes,
      });
      onDrawn(svg);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-lg p-4 shadow-[inset_0_0_0_1px_var(--border)]">
      <Field label="Or draw your own" hint="Describe it, add your logo for its shape and colours, or both. It is drawn as a simple mark so it stays clear at button size.">
        <textarea
          className={inputClass}
          rows={2}
          placeholder="A friendly orange fox head, round ears"
          value={prompt}
          maxLength={600}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept={LOGO_TYPES.join(",")}
          className="sr-only"
          aria-label="Logo to draw from"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className={quietClass} onClick={() => fileRef.current?.click()}>
          {logo ? "Change logo" : "Add logo"}
        </button>
        {logo && (
          <>
            <img src={`data:${logo.type};base64,${logo.data}`} alt="" className="h-9 w-9 rounded-md object-contain" />
            <span className="min-w-0 truncate text-sm text-muted">{logo.name}</span>
            <button type="button" className={quietClass} onClick={() => setLogo(null)}>
              Remove
            </button>
          </>
        )}
        <button
          type="button"
          className={`${primaryClass} ml-auto`}
          onClick={() => void draw()}
          disabled={busy || (!prompt.trim() && !logo)}
        >
          {busy ? "Drawing…" : "Draw it"}
        </button>
      </div>
      {error && <p className="rounded-md bg-danger-tint px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function lines(text: string, max: number): string[] {
  return text.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, max);
}

function strip(m: Mascot): MascotWrite {
  const { id: _id, key: _key, created_at: _created, ...rest } = m;
  return rest;
}
