import { useMemo, useState } from 'react';
import { workspace } from '../api/endpoints.js';
import { useToast } from '../context/ToastContext.jsx';

/**
 * The quick way on the Production, Printing and Assembly queues [server: handoff.service
 * `readyAllOnTask`]: tick the jobs that are done and press Ready for all. Each moves on in one go —
 * handed to the next team where Production routed a model there, Ready for Dispatch where it ends
 * here. No remark is asked. The detailed statuses stay on each job for whoever wants them.
 */
export function useReadyAll(shown, onDone) {
  const [ticked, setTicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState([]);
  const { toast } = useToast();
  const visible = useMemo(() => new Set(shown.map((row) => String(row.task._id))), [shown]);
  const chosen = [...ticked].filter((id) => visible.has(id));

  const toggle = (id) => setTicked((current) => {
    const next = new Set(current);
    if (next.has(String(id))) next.delete(String(id)); else next.add(String(id));
    return next;
  });
  const allTicked = visible.size > 0 && [...visible].every((id) => ticked.has(id));
  const toggleAll = () => setTicked(allTicked ? new Set() : new Set(visible));

  const readyAll = async () => {
    if (!chosen.length) return;
    setBusy(true);
    setRefused([]);
    try {
      const answer = await workspace.todos.readyAll(chosen);
      const titleOf = (id) => shown.find((row) => String(row.task._id) === id);
      setRefused(answer.results.filter((row) => !row.ok).map((row) => ({ ...row, row: titleOf(row._id) })));
      if (answer.moved) toast(`${answer.moved} job${answer.moved === 1 ? '' : 's'} ready`, 'Handed to the next team where routed, Ready for Dispatch otherwise.');
      setTicked(new Set());
      await onDone?.();
    } finally {
      setBusy(false);
    }
  };
  return { ticked, chosen, toggle, toggleAll, allTicked, readyAll, busy, refused };
}

/** The tick on a job. */
export function ReadyTick({ id, ready }) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-steel-400 md:mb-1">
      <input
        type="checkbox"
        className="h-4 w-4 accent-flame-500"
        checked={ready.ticked.has(String(id))}
        onChange={() => ready.toggle(id)}
        aria-label="Tick for Ready for all"
      />
      Tick
    </label>
  );
}

/** Tick all shown · N ticked · Ready for all — and what could not move, and why. */
export function ReadyAllBar({ ready, count }) {
  if (!count) return null;
  return (
    <div className="space-y-2">
      <div className="card flex flex-wrap items-center gap-3 px-4 py-2.5" aria-label="Ready for all">
        <label className="flex items-center gap-2 text-sm text-steel-200">
          <input type="checkbox" className="h-4 w-4 accent-flame-500" checked={ready.allTicked} onChange={ready.toggleAll} />
          Tick all shown ({count})
        </label>
        <span className="text-xs text-steel-500">{ready.chosen.length ? `${ready.chosen.length} ticked` : 'Tick the jobs that are done'}</span>
        <button type="button" className="btn-primary ml-auto px-4 py-1.5 text-sm" disabled={!ready.chosen.length || ready.busy} onClick={ready.readyAll}>
          {ready.busy ? 'Marking ready…' : `Ready for all${ready.chosen.length ? ` (${ready.chosen.length})` : ''}`}
        </button>
      </div>
      {ready.refused.length > 0 && (
        <ul className="rounded-lg border border-danger-500/30 bg-danger-500/[0.06] px-3 py-2 text-xs text-danger-400" role="alert">
          {ready.refused.map((entry) => (
            <li key={entry._id}><span className="font-semibold">{entry.row?.enquiry?.number || 'A job'}</span>: {entry.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
