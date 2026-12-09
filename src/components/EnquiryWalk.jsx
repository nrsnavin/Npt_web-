import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { enquiries as enquiriesApi } from '../api/endpoints.js';

/**
 * Previous / Next on an enquiry, through the list it was opened from — the same search, view
 * (Open / Due now / Closed), filters and sort as the Enquiries list or the dashboard's copy of it
 * [pages/Enquiries.jsx passes them as the link's `walk`] — so the next enquiry is one click away
 * instead of a trip back through the dashboard and the list. Opened from anywhere else (a
 * notification, an order, a customer), it walks the open enquiries list as the Enquiries page
 * opens it. Back to list returns to the same list, filters and scroll.
 *
 * J / K step to the next and previous one when nobody is typing; anything typed and not saved
 * is asked about before the page is left.
 */

/** The Enquiries page's own opening view: open enquiries, newest first. */
export const DEFAULT_WALK = { params: { open: 'true' } };

/** What a list row hands the enquiry page: the list's query, the row's place, and how to get back. */
export function walkFrom({ params, position, back }) {
  return { walk: { params, at: position, back } };
}

const TYPED = 'textarea, input:not([type]), input[type=text], input[type=number], input[type=email], input[type=tel], input[type=date], input[type=url], input[type=search]';

/**
 * Typing on the page (or in one of its dialogs) that has not been saved: a field whose value
 * moved since it was focused and still holds something. A form's submit clears its fields; a
 * field that is gone (a dialog closed, a form saved and redrawn) no longer counts.
 */
export function useUnsavedTyping(pageRef) {
  const typed = useRef(new Map());
  useEffect(() => {
    const mine = (target) => target instanceof HTMLElement && target.matches(TYPED) && target.getAttribute('role') !== 'combobox'
      && (pageRef.current?.contains(target) || target.closest('[role=dialog]'));
    const onFocus = (event) => {
      if (mine(event.target) && !typed.current.has(event.target)) typed.current.set(event.target, event.target.value);
    };
    const onSubmit = (event) => {
      for (const field of [...typed.current.keys()]) if (event.target.contains(field)) typed.current.delete(field);
    };
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('submit', onSubmit, true);
    const fields = typed.current;
    return () => {
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('submit', onSubmit, true);
      fields.clear();
    };
  }, [pageRef]);
  return useCallback(() => [...typed.current.entries()].some(([field, before]) => (
    field.isConnected && field.value !== before && String(field.value || '').trim() !== ''
  )), []);
}

const LEAVE = 'You have typed something on this enquiry that is not saved. Leave it anyway?';
const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
const said = (row) => (row ? `${row.number}${row.customer ? ` · ${row.customer}` : ''}` : '');

export default function EnquiryWalk({ id, unsaved = () => false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const walk = location.state?.walk || DEFAULT_WALK;
  const query = JSON.stringify(walk.params || {});
  const [near, setNear] = useState(null);

  useEffect(() => {
    let live = true;
    setNear(null);
    enquiriesApi.neighbours(id, { ...JSON.parse(query), at: walk.at || undefined })
      .then((data) => live && setNear(data))
      .catch(() => live && setNear(false));
    return () => { live = false; };
  }, [id, query, walk.at]);

  const leave = useCallback(() => !unsaved() || window.confirm(LEAVE), [unsaved]);
  /* Where it stands now, or the place it had if it has just left the list. */
  const here = near?.position || null;
  const go = useCallback((row, position) => {
    if (!row || !leave()) return;
    navigate(`/enquiries/${row._id}`, { state: { walk: { ...walk, at: position } } });
  }, [leave, navigate, walk]);
  const previous = () => go(near?.previous, here ? here - 1 : walk.at ? walk.at - 1 : undefined);
  const next = () => go(near?.next, here ? here + 1 : walk.at || undefined);
  const back = () => {
    if (!leave()) return;
    if (walk.back?.path) navigate(walk.back.path, { state: { restore: walk.back.restore } });
    else navigate('/enquiries');
  };

  /* J / K, as in a mail list — never while typing, never with a dialog open. */
  const keys = useRef({});
  keys.current = { previous, next };
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || document.querySelector('[role=dialog]')) return;
      if (event.key === 'j' || event.key === 'J') keys.current.next();
      if (event.key === 'k' || event.key === 'K') keys.current.previous();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const step = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line/[0.12] px-2.5 py-1 text-sm font-semibold text-steel-200 transition hover:border-accent/50 hover:text-steel-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line/[0.12]';
  return (
    <nav className="mb-3 flex flex-wrap items-center justify-between gap-2" aria-label="Move between enquiries">
      <button type="button" className="text-sm font-semibold text-steel-300 hover:text-accent" onClick={back}>
        ← Back to list
      </button>
      {near !== false && (
        <div className="flex items-center gap-2">
          <button type="button" className={step} onClick={previous} disabled={!near?.previous} title={near?.previous ? `Previous: ${said(near.previous)} (K)` : 'This is the first in the list'}>
            <span aria-hidden>‹</span> Previous
            {near?.previous && <span className="hidden max-w-[12rem] truncate text-xs font-normal text-steel-400 lg:inline">{said(near.previous)}</span>}
          </button>
          <span className="whitespace-nowrap text-xs text-steel-400" aria-live="polite">
            {near === null ? '…' : here ? `${here} of ${near.total}` : `${near.total} in the list`}
          </span>
          <button type="button" className={step} onClick={next} disabled={!near?.next} title={near?.next ? `Next: ${said(near.next)} (J)` : 'This is the last in the list'}>
            {near?.next && <span className="hidden max-w-[12rem] truncate text-xs font-normal text-steel-400 lg:inline">{said(near.next)}</span>}
            Next <span aria-hidden>›</span>
          </button>
        </div>
      )}
    </nav>
  );
}
