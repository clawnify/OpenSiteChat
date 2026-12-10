// The settings preview: the real widget on a stand-in website, at desktop or
// phone size, repainted as the owner edits.

import { useEffect, useMemo, useRef, useState } from "react";
import { Desktop, DeviceMobile } from "@phosphor-icons/react";
import { sampleSite } from "./sample-site";

/** The handle the widget script registers when it runs as a preview. */
interface PreviewHandle {
  update: (config: Record<string, unknown>) => void;
  destroy: () => void;
}

export function previewWidget(key: string, win: Window | null | undefined = window): PreviewHandle | undefined {
  const registry = (win as unknown as { __openMascot?: Record<string, PreviewHandle | true> } | null)?.__openMascot;
  const handle = registry?.[key];
  return handle && handle !== true ? handle : undefined;
}

type Device = "desktop" | "phone";

/** The page sizes the stand-in site is laid out at before it is scaled down. */
const SIZES: Record<Device, { w: number; h: number }> = {
  desktop: { w: 1200, h: 780 },
  phone: { w: 390, h: 844 },
};
/** Keeps the phone on screen beside the settings rather than a scroll away. */
const MAX_PHONE_HEIGHT = 620;

export function SitePreview({ mascotKey, config }: { mascotKey: string; config: Record<string, unknown> | null }) {
  const [device, setDevice] = useState<Device>("desktop");
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(config);
  latest.current = config;

  // Built once per mascot: the frame keeps its page, and its conversation,
  // while settings change. The timestamp skips the loader's two-minute edge
  // cache, which is right for visitors and wrong for an owner mid-edit.
  const srcDoc = useMemo(() => sampleSite(`${window.location.origin}/w/${mascotKey}.js?t=${Date.now()}`), [mascotKey]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function apply() {
    const h = previewWidget(mascotKey, frame.current?.contentWindow);
    if (h && latest.current) h.update(latest.current);
    return !!h;
  }

  useEffect(() => {
    apply();
  }, [config]); // eslint-disable-line react-hooks/exhaustive-deps

  // The widget script loads after the frame's own load event, so the first
  // configuration waits for it to register.
  function onLoad() {
    let tries = 0;
    const t = setInterval(() => {
      if (apply() || ++tries > 50) clearInterval(t);
    }, 100);
  }

  const size = SIZES[device];
  const scale = width
    ? device === "desktop"
      ? width / size.w
      : Math.min(1, width / size.w, MAX_PHONE_HEIGHT / size.h)
    : 0;

  return (
    <section className="card p-4">
      <header className="mb-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Preview</h2>
          <p className="mt-0.5 text-sm text-muted">On a sample website. It follows your edits before you save, and you can chat with it.</p>
        </div>
        <div role="radiogroup" aria-label="Preview size" className="flex rounded-md p-0.5 shadow-[inset_0_0_0_1px_var(--border)]">
          {(
            [
              { key: "desktop", label: "Desktop", Icon: Desktop },
              { key: "phone", label: "Phone", Icon: DeviceMobile },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={device === key}
              aria-label={label}
              title={label}
              onClick={() => setDevice(key)}
              className={`flex h-7 w-8 items-center justify-center rounded-sm ${
                device === key ? "bg-sunken text-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </header>
      <div ref={box} className="w-full">
        {scale > 0 && (
          <div
            className="mx-auto overflow-hidden rounded-lg bg-sunken shadow-[inset_0_0_0_1px_var(--border)]"
            style={{ width: size.w * scale, height: size.h * scale }}
          >
            <iframe
              ref={frame}
              title="Your widget on a sample website"
              srcDoc={srcDoc}
              onLoad={onLoad}
              style={{
                width: size.w,
                height: size.h,
                border: 0,
                transform: `scale(${scale})`,
                transformOrigin: "0 0",
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
