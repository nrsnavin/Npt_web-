import { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * The dashboard's side column [pages/DepartmentDashboard.jsx]: Needs your action and the orders at
 * risk, each a slim tab at the right edge — an arrow, the count, the name — shut by default, and a
 * panel when clicked. Open or shut is remembered on this device. On a phone the open panel floats
 * over the page rather than squeezing it.
 *
 * A panel whose data lives deeper in the page (Needs your action, loaded with the desk) reaches the
 * column through `SideSlot` — a place in the column the page renders into.
 */
export const SideSlot = createContext(null);

export function SideDrawer({ storageKey, label, count, chipClass = 'bg-warn-500/15 text-warn-400', showLabel, hideLabel, children, footer }) {
  const [open, setOpen] = useState(() => {
    try { return window.localStorage.getItem(storageKey) === '1'; } catch { return false; }
  });
  const toggle = () => setOpen((value) => {
    try { window.localStorage.setItem(storageKey, value ? '0' : '1'); } catch { /* not remembered */ }
    return !value;
  });

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-expanded="false"
        aria-label={showLabel || `Show ${label.toLowerCase()} (${count})`}
        title={label}
        className="flex w-8 flex-none flex-col items-center gap-2 rounded-l-xl border border-r-0 border-line/[0.1] bg-ink-850 py-3 text-steel-300 transition hover:border-accent hover:text-accent"
      >
        <span aria-hidden className="text-lg leading-none">‹</span>
        <span className={`rounded-full px-1.5 text-xs font-bold tabular-nums ${chipClass}`}>{count}</span>
        <span aria-hidden className="rotate-180 text-xs font-semibold tracking-wide [writing-mode:vertical-rl]">{label}</span>
      </button>
    );
  }
  return (
    <aside aria-label={label} className="fixed right-3 top-20 z-40 w-[21rem] max-w-[88vw] flex-none shadow-modal lg:static lg:z-auto lg:shadow-none">
      <div className="card flex max-h-[calc(100vh-7rem)] flex-col overflow-hidden lg:max-h-[70vh]">
        <header className="flex items-center justify-between gap-2 border-b border-line/[0.08] px-3 py-2.5">
          <h2 className="text-sm font-bold text-steel-100">{label} <span className="font-normal tabular-nums text-steel-500">{count}</span></h2>
          <button type="button" onClick={toggle} aria-expanded="true" aria-label={hideLabel || `Hide ${label.toLowerCase()}`} title="Hide" className="rounded px-1.5 text-lg leading-none text-steel-400 hover:bg-line/[0.06] hover:text-steel-100">›</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <p className="border-t border-line/[0.08] px-3 py-2 text-xs text-steel-500">{footer}</p>}
      </div>
    </aside>
  );
}

/** Renders into the dashboard's side column when there is one; inline (`fallback`) when not. */
export function InSideColumn({ children, fallback = null }) {
  const node = useContext(SideSlot);
  if (!node) return fallback;
  return createPortal(children, node);
}
