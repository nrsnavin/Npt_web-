import { useState } from 'react';
import { Link } from 'react-router-dom';
import { workspace } from '../api/endpoints.js';
import { buttonFor, useHandoffCatalogue } from '../hooks/useHandoffCatalogue.js';
import { departmentLabel } from '../utils/pipeline.js';
import { formatDate } from '../utils/format.js';
import TaskWorkflow from './TaskWorkflow.jsx';
import { Notice } from './ui.jsx';
import CustomerName from './CustomerName.jsx';
import { QueryCard } from './TaskQueries.jsx';
import { EddChangeCard } from './EddChanges.jsx';
import { InSideColumn, SideDrawer } from './SideDrawer.jsx';

/**
 * What needs this person now, highlighted at the top of their dashboard [server: handoff.service
 * `attentionFor`] — so a question or an answer is acted on where it is seen, not found by search.
 *
 *   Queries for you     a question a team asked on a task you raised (the SO team asking
 *                       which GSTIN), or on your enquiry — answered right here; the answer
 *                       goes back onto their task [server: taskQuery.service]
 *   Answers to you      the answer to a query you asked that no task's Replies carries
 *   Questions for you   the old SO Clarification tasks, until the last of them is answered
 *   Replies             an answer that came back on one of this department's tasks — with the
 *                       task's status beside it, and "Got it"; it stays until somebody acts
 *   Updates on enquiries a department moved its task on one of your enquiries (Admin: any) —
 *                       Production to Planning, with its remark and ready date. Mark it read,
 *                       then dismiss it; a read one clears itself a day later anyway
 *                       [server: models/TaskNotice.js]
 */

function Question({ task, onChanged }) {
  const catalogue = useHandoffCatalogue();
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const asking = task.parentTask ? buttonFor(catalogue, task.parentTask.kind) : null;
  const from = task.parentTask ? departmentLabel(task.parentTask.department) : departmentLabel(task.createdBy?.department);
  const send = async (event) => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await workspace.todos.done({ id: task._id, note: reply });
      onChanged();
    } catch (failure) {
      setProblem(failure.message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="rounded-xl border border-warn-500/40 bg-warn-500/[0.07] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-steel-50">
          {from} asks
          {asking && <span className="font-normal text-steel-400"> · {asking.label}</span>}
          {' · '}
          <Link to={`/enquiries/${task.enquiry?._id || task.enquiry}`} className="text-accent hover:underline">{task.enquiry?.number}</Link>
          {task.customer?.name && <span className="font-normal text-steel-300"> · <CustomerName name={task.customer.name} /></span>}
        </p>
        <span className="text-xs text-steel-400">{formatDate(task.createdAt)}</span>
      </div>
      <p className="mt-1 text-sm text-steel-100">“{task.notes}”</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          className="input flex-1"
          placeholder="Your answer — it goes back onto their task"
          aria-label={`Answer ${from}`}
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={busy || reply.trim().length < 2}>{busy ? 'Sending…' : 'Send reply'}</button>
      </div>
      {problem && <div className="mt-2"><Notice tone="danger">{problem}</Notice></div>}
    </form>
  );
}

function Reply({ task, onChanged }) {
  const catalogue = useHandoffCatalogue();
  const button = buttonFor(catalogue, task.kind);
  const [busy, setBusy] = useState(false);
  const gotIt = async () => {
    setBusy(true);
    try {
      await workspace.todos.seen(task._id);
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-accent/40 bg-accent/[0.07] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-steel-50">
          {task.attention.by?.name || 'Marketing'} replied
          <span className="font-normal text-steel-400"> · {button?.label || task.title}</span>
          {' · '}
          <Link to={`/enquiries/${task.enquiry?._id || task.enquiry}`} className="text-accent hover:underline">{task.enquiry?.number}</Link>
          {task.customer?.name && <span className="font-normal text-steel-300"> · <CustomerName name={task.customer.name} /></span>}
        </p>
        <span className="text-xs text-steel-400">{formatDate(task.attention.at)}</span>
      </div>
      <p className="mt-1 text-sm text-steel-100">“{task.attention.note}”</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <TaskWorkflow todo={task} onChanged={onChanged} />
        <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={gotIt}>Got it</button>
      </div>
    </div>
  );
}

/**
 * A task escalated to Admin [server: handoff.service `escalateToAdmin`]: the issue in the
 * department's words, answered right here — the answer goes on the task and back to whoever
 * raised it, and the escalation leaves every Admin's list.
 */
function Escalation({ notice, onChanged }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const resolve = async (event) => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await workspace.todos.resolveEscalation({ id: notice.task?._id || notice.task, note: answer });
      onChanged();
    } catch (failure) {
      setProblem(failure.message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={resolve} aria-label={`Escalation on ${notice.enquiry?.number || 'a team task'}`} className="rounded-xl border border-danger-500/40 bg-danger-500/[0.07] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-steel-50">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-danger-400 align-middle" aria-label="Escalated" />
          {departmentLabel(notice.department)} escalated to you
          {' · '}
          {notice.enquiry ? (
            <Link to={`/enquiries/${notice.enquiry?._id || notice.enquiry}`} className="text-accent hover:underline">{notice.enquiry?.number}</Link>
          ) : (
            <span className="font-normal text-steel-300">Team task</span>
          )}
          {notice.customer?.name && <span className="font-normal text-steel-300"> · <CustomerName name={notice.customer.name} /></span>}
        </p>
        <span className="text-xs text-steel-400">{notice.by?.name ? `${notice.by.name} · ` : ''}{formatDate(notice.at)}</span>
      </div>
      <p className="mt-1 text-sm text-steel-100">“{notice.note}”</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          className="input flex-1"
          placeholder="What you decide — it goes on the task and back to them"
          aria-label="Answer the escalation"
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={busy || answer.trim().length < 2}>{busy ? 'Sending…' : 'Answer'}</button>
      </div>
      {problem && <div className="mt-2"><Notice tone="danger">{problem}</Notice></div>}
    </form>
  );
}

function Update({ notice, onChanged }) {
  const [busy, setBusy] = useState(false);
  const read = Boolean(notice.readAt);
  const act = (call) => async () => {
    setBusy(true);
    try {
      await call(notice._id);
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  /* Opening the enquiry is reading it. */
  const opened = () => { if (!read) workspace.notices.read(notice._id).catch(() => {}); };
  return (
    <div aria-label={`${notice.statusLabel} on ${notice.enquiry?.number || 'a team task'}`} className={`rounded-xl border p-3 ${read ? 'border-line/[0.1] bg-line/[0.02]' : 'border-accent/40 bg-accent/[0.07]'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={`text-sm text-steel-50 ${read ? 'font-semibold' : 'font-bold'}`}>
          {!read && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" aria-label="Unread" />}
          {departmentLabel(notice.department)} · {notice.statusLabel}
          {' · '}
          {notice.enquiry ? (
            <Link to={`/enquiries/${notice.enquiry?._id || notice.enquiry}`} onClick={opened} className="text-accent hover:underline">{notice.enquiry?.number}</Link>
          ) : notice.order ? (
            /* A sales order booked with no enquiry behind it [server: orderNotices.service]. */
            <Link to={`/orders/${notice.order?._id || notice.order}`} onClick={opened} className="text-accent hover:underline">{notice.order?.number || 'Sales order'}</Link>
          ) : notice.link ? (
            /* A notice with a screen of its own — a field day [server: fieldVisit.service `fieldNotice`]. */
            <Link to={notice.link} onClick={opened} className="text-accent hover:underline">Open</Link>
          ) : (
            <span className="font-normal text-steel-300">Team task</span>
          )}
          {notice.enquiry && notice.order && (
            <> · <Link to={`/orders/${notice.order?._id || notice.order}`} onClick={opened} className="text-accent hover:underline">{notice.order?.number || 'Sales order'}</Link></>
          )}
          {notice.customer?.name && <span className="font-normal text-steel-300"> · <CustomerName name={notice.customer.name} /></span>}
        </p>
        <span className="text-xs text-steel-400">{notice.by?.name ? `${notice.by.name} · ` : ''}{formatDate(notice.at)}</span>
      </div>
      {notice.note && <p className="mt-1 text-sm text-steel-100">“{notice.note}”</p>}
      {notice.date && <p className="mt-1 text-xs font-semibold text-steel-200">Ready date {formatDate(notice.date)}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {read ? (
          <>
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={act(workspace.notices.dismiss)}>Dismiss</button>
            <span className="text-xs text-steel-500">Read · clears itself a day after reading</span>
          </>
        ) : (
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={act(workspace.notices.read)}>Mark as read</button>
        )}
      </div>
    </div>
  );
}

/** How many things wait in Needs your action — the count on its side tab and its heading. */
export function attentionCount(attention) {
  const notices = (attention?.notices || []);
  const escalations = notices.filter((notice) => notice.status === 'escalated').length;
  const unread = notices.filter((notice) => notice.status !== 'escalated' && !notice.readAt).length;
  return ['questions', 'replies', 'queries', 'answers', 'eddChanges', 'eddReplies'].reduce((total, key) => total + (attention?.[key]?.length || 0), 0) + unread + escalations;
}

/** Anything at all in it — read notices included, which stay until dismissed. */
const hasAttention = (attention) => ['questions', 'replies', 'queries', 'answers', 'eddChanges', 'eddReplies', 'notices'].some((key) => attention?.[key]?.length);

/**
 * Needs your action in the dashboard's side column [SideDrawer]: a slim tab with the count, shut by
 * default; a click shows it. Off the dashboard (no side column), it shows in the page as before.
 */
export function AttentionSide({ attention, onChanged }) {
  if (!hasAttention(attention)) return null;
  return (
    <InSideColumn fallback={<AttentionPanel attention={attention} onChanged={onChanged} />}>
      <SideDrawer storageKey="needs-your-action-open" label="Needs your action" count={attentionCount(attention)}>
        <div className="p-3"><AttentionPanel attention={attention} onChanged={onChanged} bare /></div>
      </SideDrawer>
    </InSideColumn>
  );
}

export default function AttentionPanel({ attention, onChanged, bare = false }) {
  const questions = attention?.questions || [];
  const replies = attention?.replies || [];
  const queries = attention?.queries || [];
  const answers = attention?.answers || [];
  /* EDD change requests: the office's to answer, and the office's replies for the team [server: eddChange.service]. */
  const eddAsks = attention?.eddChanges || [];
  const eddReplies = attention?.eddReplies || [];
  /* Escalations come to Admin alone, and are answered here rather than read. */
  const escalations = (attention?.notices || []).filter((notice) => notice.status === 'escalated');
  const notices = (attention?.notices || []).filter((notice) => notice.status !== 'escalated');
  const unread = notices.filter((notice) => !notice.readAt).length + escalations.length;
  if (!questions.length && !replies.length && !queries.length && !answers.length && !eddAsks.length && !eddReplies.length && !notices.length && !escalations.length) return null;
  return (
    <section aria-label="Needs your action" className={bare ? 'space-y-3' : 'card space-y-3 border-warn-500/40 p-4'}>
      <h2 className={`flex items-center gap-2 text-base font-bold text-steel-50 ${bare ? 'hidden' : ''}`}>
        <span className="h-2.5 w-2.5 rounded-full bg-warn-400" aria-hidden="true" />
        Needs your action
        <span className="rounded-full bg-warn-500/15 px-2 text-xs font-semibold tabular-nums text-warn-400">{eddAsks.length + eddReplies.length + queries.length + answers.length + questions.length + replies.length + unread}</span>
      </h2>
      {escalations.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Escalated to you</p>
          {escalations.map((notice) => <Escalation key={notice._id} notice={notice} onChanged={onChanged} />)}
        </div>
      )}
      {eddAsks.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">EDD change requests</p>
          {eddAsks.map((change) => <EddChangeCard key={change._id} change={{ ...change, mayAgree: true, mayReply: true }} onChanged={onChanged} showWhere />)}
        </div>
      )}
      {eddReplies.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">EDD changes — replies for your team</p>
          {eddReplies.map((change) => <EddChangeCard key={change._id} change={{ ...change, mayReply: true, mayWithdraw: true }} onChanged={onChanged} showWhere />)}
        </div>
      )}
      {queries.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="eyebrow">Queries for you</p>
            <Link to="/task-queries" className="text-xs text-accent hover:underline">All queries</Link>
          </div>
          {queries.map((query) => <QueryCard key={query._id} query={{ ...query, mayAnswer: true }} onChanged={onChanged} showWhere />)}
        </div>
      )}
      {answers.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Answers to your queries</p>
          {answers.map((query) => <QueryCard key={query._id} query={{ ...query, mayFollowUp: true, mayClose: true }} onChanged={onChanged} showWhere />)}
        </div>
      )}
      {questions.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Questions for you</p>
          {questions.map((task) => <Question key={task._id} task={task} onChanged={onChanged} />)}
        </div>
      )}
      {replies.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Replies to your department</p>
          {replies.map((task) => <Reply key={task._id} task={task} onChanged={onChanged} />)}
        </div>
      )}
      {notices.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow">Updates on your enquiries</p>
          {notices.map((notice) => <Update key={notice._id} notice={notice} onChanged={onChanged} />)}
        </div>
      )}
    </section>
  );
}
