// The starter-question editor: a list the owner orders by dragging, where each
// question can be given the pages it belongs on.

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { DotsSixVertical, Plus, X } from "@phosphor-icons/react";
import { inputClass, quietClass } from "./ui";

/** One row as edited. Pages stay text until saved, because splitting on every
 *  keystroke would eat the comma and space being typed between two pages. */
export interface QuestionRow {
  id: string;
  text: string;
  pagesText: string;
}

/** Mirrors the server's ceilings (questions.ts). */
export const MAX_QUESTIONS = 20;
const MAX_QUESTION_CHARS = 120;

export function toRows(list: Array<{ text: string; pages: string[] }>): QuestionRow[] {
  return list.map((q) => ({ id: crypto.randomUUID(), text: q.text, pagesText: q.pages.join(", ") }));
}

export function fromRows(rows: QuestionRow[]): Array<{ text: string; pages: string[] }> {
  return rows
    .map((r) => ({
      text: r.text.trim(),
      pages: r.pagesText
        .split(/[,\n]/)
        .map((p) => p.trim())
        .filter(Boolean),
    }))
    .filter((q) => q.text)
    .slice(0, MAX_QUESTIONS);
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function QuestionList({ rows, onChange }: { rows: QuestionRow[]; onChange: (rows: QuestionRow[]) => void }) {
  const list = useRef<HTMLOListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [refocus, setRefocus] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  // Moving a row moves its DOM node, which drops keyboard focus from the
  // handle; put it back so arrow keys can keep moving the same question.
  useEffect(() => {
    if (!refocus) return;
    list.current?.querySelector<HTMLElement>(`[data-handle="${refocus}"]`)?.focus();
    setRefocus(null);
  }, [refocus, rows]);

  const update = (id: string, patch: Partial<QuestionRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  function moveTo(id: string, to: number, viaKeyboard: boolean) {
    const from = rows.findIndex((r) => r.id === id);
    if (from < 0 || to < 0 || to >= rows.length || to === from) return;
    onChange(move(rows, from, to));
    setAnnounce(`Moved to ${to + 1} of ${rows.length}`);
    if (viaKeyboard) setRefocus(id);
  }

  // Pointer events rather than HTML drag and drop, which does nothing on most
  // phones. The row follows the pointer: its new place is how many other rows
  // have their middle above it.
  function onPointerMove(e: PointerEvent, id: string) {
    if (dragging !== id || !list.current) return;
    const from = rows.findIndex((r) => r.id === id);
    let to = 0;
    Array.from(list.current.children).forEach((el, i) => {
      if (i === from) return;
      const box = el.getBoundingClientRect();
      if (e.clientY > box.top + box.height / 2) to++;
    });
    moveTo(id, to, false);
  }

  return (
    <div className="grid gap-2">
      <ol ref={list} className="grid gap-2">
        {rows.map((r, i) => (
          <li
            key={r.id}
            className={`flex items-start gap-2 rounded-md bg-surface p-2 shadow-[inset_0_0_0_1px_var(--border)] ${
              dragging === r.id ? "relative z-10 shadow-[inset_0_0_0_2px_var(--ring)]" : ""
            }`}
          >
            <button
              type="button"
              data-handle={r.id}
              aria-label={`Move question ${i + 1}${r.text ? `, ${r.text}` : ""}. Use the arrow keys.`}
              className={`mt-1 flex h-7 w-6 flex-none touch-none items-center justify-center rounded-sm text-muted hover:text-foreground ${
                dragging === r.id ? "cursor-grabbing" : "cursor-grab"
              }`}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(r.id);
              }}
              onPointerMove={(e) => onPointerMove(e, r.id)}
              onPointerUp={() => setDragging(null)}
              onPointerCancel={() => setDragging(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  moveTo(r.id, i - 1, true);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  moveTo(r.id, i + 1, true);
                }
              }}
            >
              <DotsSixVertical size={16} aria-hidden="true" />
            </button>
            <div className="grid min-w-0 flex-1 gap-1.5">
              <input
                className={inputClass}
                aria-label={`Question ${i + 1}`}
                placeholder="Something a visitor might ask"
                maxLength={MAX_QUESTION_CHARS}
                value={r.text}
                onChange={(e) => update(r.id, { text: e.target.value })}
              />
              <input
                className={`${inputClass} text-muted`}
                aria-label={`Pages for question ${i + 1}`}
                placeholder="Every page, or only on: /vacatures, /contact"
                value={r.pagesText}
                onChange={(e) => update(r.id, { pagesText: e.target.value })}
              />
            </div>
            <button
              type="button"
              aria-label={`Remove question ${i + 1}`}
              className="mt-1 flex h-7 w-7 flex-none items-center justify-center rounded-sm text-muted hover:bg-sunken hover:text-foreground"
              onClick={() => onChange(rows.filter((x) => x.id !== r.id))}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div>
        <button
          type="button"
          className={`${quietClass} inline-flex items-center gap-1.5`}
          disabled={rows.length >= MAX_QUESTIONS}
          onClick={() => onChange([...rows, { id: crypto.randomUUID(), text: "", pagesText: "" }])}
        >
          <Plus size={16} aria-hidden="true" />
          Add a question
        </button>
      </div>
    </div>
  );
}
