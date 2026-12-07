import { useState } from 'react';
import { Link } from 'react-router-dom';
import { enquiries as enquiriesApi, workspace } from '../api/endpoints.js';
import { MARKETING_STATUSES, marketingStatusLabel } from '../utils/pipeline.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useHandoffCatalogue } from '../hooks/useHandoffCatalogue.js';
import { formatDate } from '../utils/format.js';
import { Modal } from './ui.jsx';
import DepartmentTaskDialog from './DepartmentTaskDialog.jsx';
import { CloseEnquiryDialog } from './CloseEnquiry.jsx';

/**
 * The enquiry's "Current Marketing Status" as a dropdown — on the enquiry's side panel and on
 * each row of the enquiry list. Saves on choosing; the server decides who may [server:
 * pipeline.controller `setEnquiryMarketingStatus`], and says so here when it refuses.
 *
 * A status that belongs to a department — Production, Dispatch, LR Copy, Payment pending… —
 * then asks "Raise a task for …?" [server: config/marketingStatuses.js STATUS_TASK]: Raise task
 * opens that department's own task form; Only change the status leaves it at the label. When the
 * department already has the task open, it says so and offers Open it instead. Task Closed offers
 * Admin the close-out. Nothing is raised by the status alone.
 */
export default function MarketingStatusSelect({ enquiry, canWrite, onChanged, compact = false }) {
  const current = enquiry.currentMarketingStatus || enquiry.marketingStatus || 'enquiry_received';
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [said, setSaid] = useState(null);
  /* The task the status picked offers, then the form or the close-out it opens. */
  const [offer, setOffer] = useState(null);
  const [raising, setRaising] = useState(null);

  /* Follow the record when it is reloaded from elsewhere. */
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    setValue(current);
  }

  if (!canWrite) {
    return <span className="text-sm font-semibold text-steel-200">{marketingStatusLabel(current)}</span>;
  }

  const choose = async (next) => {
    const previous = value;
    setValue(next);
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      const reply = await enquiriesApi.setMarketingStatus({ id: enquiry._id, status: next, asks: true });
      const later = reply?.meta?.later || [];
      if (reply?.meta?.suggest || later.length) setOffer({ ...(reply.meta.suggest || {}), later, status: next });
      else onChanged?.(reply?.data);
    } catch (saveError) {
      setValue(previous);
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  /* Compact: wide enough for the longest status, so "Quotation preparing" is not cut to "Quotation preparin". */
  return (
    <div className={compact ? 'min-w-[13.5rem]' : ''}>
      <select
        aria-label={`Marketing status of ${enquiry.number}`}
        className={`input ${compact ? 'py-1 text-xs' : ''}`}
        value={value}
        disabled={busy}
        onChange={(event) => choose(event.target.value)}
      >
        {MARKETING_STATUSES.map((entry) => (
          <option key={entry.value} value={entry.value}>{entry.label}</option>
        ))}
      </select>
      {!compact && <MarketingStatusHint value={value} />}
      {said && <p className="mt-1 text-xs text-success-400">{said}</p>}
      {error && <p className="mt-1 text-xs text-danger-400">{error}</p>}
      {offer && (
        <TaskOffer
          enquiry={enquiry}
          offer={offer}
          onRaise={() => { setRaising(offer); setOffer(null); }}
          onSkip={() => { setOffer(null); onChanged?.(); }}
        />
      )}
      {raising && (
        <RaiseFromStatus
          enquiry={enquiry}
          offer={raising}
          onClose={() => { setRaising(null); onChanged?.(); }}
          onDone={(words) => { setSaid(words); setRaising(null); onChanged?.(); }}
        />
      )}
    </div>
  );
}

/**
 * "Raise a task for Production?" — or, the task already open, who has it and Open it. Moved back
 * by Admin, the later departments' tasks still open are listed too, ticked, to close with a reason
 * or leave open [server: pipeline.controller `laterOpenTasks`].
 */
function TaskOffer({ enquiry, offer, onRaise, onSkip }) {
  const { isAdmin } = useAuth();
  const later = offer.later || [];
  const [ticked, setTicked] = useState(() => new Set(later.map((task) => String(task._id))));
  const [reason, setReason] = useState(`Enquiry moved back to ${marketingStatusLabel(offer.status)}`);
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState(null);
  const [problem, setProblem] = useState(null);
  const closeOut = offer.kind === 'task_closed';
  const hasTask = Boolean(offer.kind) && !(closeOut && !isAdmin);
  if (!hasTask && !later.length) return null;
  const statusLabel = marketingStatusLabel(offer.status);
  const title = !hasTask ? 'Close the later tasks?'
    : closeOut ? 'Close the enquiry?'
      : offer.open ? `${offer.departmentLabel} already has this task` : `Raise a task for ${offer.departmentLabel}?`;

  const closeTicked = async () => {
    setClosing(true);
    setProblem(null);
    const done = [];
    for (const task of later.filter((entry) => ticked.has(String(entry._id)))) {
      try {
        await workspace.todos.adminClose({ id: task._id, reason });
        done.push(task._id);
      } catch (failure) {
        setProblem(`${task.label}: ${failure.message}`);
      }
    }
    setClosed(done.length);
    setClosing(false);
  };

  return (
    <Modal open title={title} description={`${enquiry.number} is now “${statusLabel}”.`} onClose={onSkip}>
      <div className="space-y-4 text-sm text-steel-200">
        {hasTask && (closeOut ? (
          <p>Record how it ended — dispatched, cancelled, lost after the quote — and close it for every department.</p>
        ) : offer.open ? (
          <p>
            <span className="font-semibold text-steel-100">{offer.open.title}</span> is open since {formatDate(offer.open.since)}
            {offer.open.with ? ` with ${offer.open.with}` : ' — nobody has picked it up yet'}. No second task is needed.
          </p>
        ) : (
          <p>
            {offer.label} goes to {offer.departmentLabel}: the task form opens with the enquiry’s details to check and send.
            Or keep only the status, with no task.
          </p>
        ))}
        {hasTask && (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onSkip}>{offer.open ? 'Close' : 'Only change the status'}</button>
            {offer.open
              ? <Link to={`/enquiries/${enquiry._id}`} className="btn-primary" onClick={onSkip}>Open it</Link>
              : <button type="button" className="btn-primary" onClick={onRaise}>{closeOut ? 'Close the enquiry' : 'Raise task'}</button>}
          </div>
        )}

        {later.length > 0 && (
          <section className="space-y-2 rounded-xl border border-warn-500/30 bg-warn-500/[0.05] p-3" aria-label="Later tasks still open">
            <p className="font-semibold text-steel-100">Moved back — these later tasks are still open</p>
            {closed !== null ? (
              <p className="text-success-400">{closed} task{closed === 1 ? '' : 's'} closed.</p>
            ) : (
              <>
                <ul className="space-y-1">
                  {later.map((task) => (
                    <li key={task._id}>
                      <label className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 accent-flame-500"
                          checked={ticked.has(String(task._id))}
                          onChange={() => setTicked((current) => {
                            const next = new Set(current);
                            if (next.has(String(task._id))) next.delete(String(task._id)); else next.add(String(task._id));
                            return next;
                          })}
                        />
                        <span>{task.label} <span className="text-steel-400">· {task.departmentLabel} · since {formatDate(task.since)}</span></span>
                      </label>
                    </li>
                  ))}
                </ul>
                <label className="block text-xs text-steel-400">
                  Why (saved on each task)
                  <input className="input mt-1" value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Why the later tasks are closed" />
                </label>
                {problem && <p className="text-xs text-danger-400">{problem}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  {!hasTask && <button type="button" className="btn-secondary" onClick={onSkip}>Leave them open</button>}
                  <button type="button" className="btn-primary" disabled={closing || !ticked.size || reason.trim().length < 5} onClick={closeTicked}>
                    {closing ? 'Closing…' : `Close ticked tasks (${ticked.size})`}
                  </button>
                </div>
              </>
            )}
            {closed !== null && !hasTask && <div className="flex justify-end"><button type="button" className="btn-secondary" onClick={onSkip}>Done</button></div>}
          </section>
        )}
      </div>
    </Modal>
  );
}

/** The department's own task form — or the close-out — for the status picked. */
function RaiseFromStatus({ enquiry, offer, onClose, onDone }) {
  const catalogue = useHandoffCatalogue();
  if (offer.kind === 'task_closed') {
    return <CloseEnquiryDialog enquiry={enquiry} onClose={onClose} onClosed={() => onDone('Enquiry closed.')} />;
  }
  if (!catalogue) return null;
  return (
    <DepartmentTaskDialog
      enquiry={enquiry}
      catalogue={catalogue}
      kind={offer.kind}
      onClose={onClose}
      onSent={() => onDone(`${offer.label} sent to ${offer.departmentLabel}.`)}
    />
  );
}

/** What the chosen status also does, when it does something. */
function MarketingStatusHint({ value }) {
  const starts = MARKETING_STATUSES.find((entry) => entry.value === value)?.starts;
  if (!starts) return null;
  return <p className="mt-1 text-xs text-steel-500">{starts}.</p>;
}
