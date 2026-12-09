import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { walkFrom } from '../components/EnquiryWalk.jsx';
import { useForm } from 'react-hook-form';
import { downloads, enquiries as enquiriesApi } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useDebounced, useRecord, useRecordList } from '../hooks/useRecords.js';
import {
  Badge, EmptyState, ErrorState, Field, Modal, Notice, PageHeader, Pagination, TableSkeleton,
} from '../components/ui.jsx';
import EnquiryForm from '../components/EnquiryForm.jsx';
import EnquiryBoard from '../components/boards/EnquiryBoard.jsx';
import StagePipeline from '../components/StagePipeline.jsx';
import { SortHeader, useSort } from '../components/SortHeader.jsx';
import ViewSwitch from '../components/ViewSwitch.jsx';
import { useViewMode } from '../hooks/useBoard.js';
import { CustomerSelect } from '../components/pickers.jsx';
import ExportButton from '../components/ExportButton.jsx';
import MarketingStatusSelect from '../components/MarketingStatusSelect.jsx';
import { formatDate, formatNumber } from '../utils/format.js';
import {
  CLOSED_STAGES, ENQUIRY_STAGES, MARKETING_STATUSES, SOURCES, buildEnquiryPayload, departmentLabel,
} from '../utils/pipeline.js';
import useOpenFromLink from '../hooks/useOpenFromLink.js';
import { useHandoffCatalogue } from '../hooks/useHandoffCatalogue.js';
import { DeliveryBadge, inDanger } from '../components/DeliveryRisk.jsx';
import { QueuePlace, useQueuePlaces } from '../components/CustomerFilter.jsx';
import CustomerName from '../components/CustomerName.jsx';
import SalesStageBadge from '../components/SalesStageBadge.jsx';

/**
 * What the list hook fetches while the board is showing: nothing.
 *
 * A hook cannot be called conditionally, and the table's request is real work — a query, a
 * count and a twelve-way tally — that nobody is going to look at. Swapping the fetcher rather
 * than the hook keeps the rule and drops the request.
 */
const idle = async () => ({ data: [], pagination: null });

/**
 * `embedded` draws it inside the dashboard [pages/DepartmentDashboard.jsx]: the same list, filters
 * and buttons, without a page title of its own.
 */
export default function Enquiries({ embedded = false }) {
  const { canWrite, opensCustomer } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  /* Back from an enquiry's "Back to list": the list as it was left — search, view, stage, page, sort, scroll [EnquiryWalk]. */
  const restore = location.state?.restore || null;
  const [search, setSearch] = useState(() => restore?.search || '');
  const [status, setStatus] = useState(() => restore?.status || '');
  /* Marketing's own status — the "Current Marketing Status" on each enquiry. Opens on the one a
     link asks for (the dashboard's "New Enquiries — View all"), and on Due now for "Due today". */
  const [marketing, setMarketing] = useState(() => restore?.marketing ?? (searchParams.get('marketingStatus') || ''));
  const [view, setView] = useState(() => restore?.view || (['open', 'due', 'closed', 'all'].includes(searchParams.get('view')) ? searchParams.get('view') : 'open'));
  const [mode, setMode] = useViewMode('enquiries');
  const [page, setPage] = useState(() => restore?.page || 1);
  const { sort, toggle, setSort } = useSort();
  useEffect(() => {
    if (restore?.sort) setSort(restore.sort);
  }, [restore, setSort]);

  /* Back to page one on every sort. Re-ordering a long register while staying on page seven
     lands the reader in the middle of an ordering they have not seen the top of. */
  const sortBy = (field) => {
    toggle(field);
    setPage(1);
  };
  const [creating, setCreating] = useState(false);
  /* The command bar's "New …" arrives as `?new=1` with the form to open. */
  useOpenFromLink(() => setCreating(true));

  const term = useDebounced(search);
  /* Each enquiry's place in the Production, Printing and Assembly queues. */
  const places = useQueuePlaces();

  // "Due" is the morning follow-up list: everything open whose date has arrived.
  const endOfToday = useCallback(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 999);
    return date.toISOString();
  }, []);

  // Arriving from a customer's history: that customer's enquiries, all stages. The whole
  // history is what was asked for, so the open-only default would hide most of the answer.
  const forCustomer = searchParams.get('customer') || undefined;
  /* Arriving from the IndiaMART screen: what that feed raised. */
  const source = searchParams.get('source') || undefined;
  /*
   * Arriving from a department's workspace: the enquiries at its plant stages ("PO & SO").
   * Past PO & SO the sales status reads Won, so the open-only view would hide all of them.
   */
  const plantStage = searchParams.get('stage') || undefined;
  const catalogue = useHandoffCatalogue();
  const plantStageNames = plantStage && plantStage.split(',')
    .map((key) => catalogue?.stages?.find((stage) => stage.key === key)?.label || key).join(' or ');

  /*
   * Whose enquiries. In the address so a manager can send somebody the view they are talking
   * about, and so it survives the trip from another screen.
   */
  const owner = searchParams.get('assignedTo') || '';

  /*
   * The people holding enquiries, scoped exactly as the list is: a marketing person is offered
   * only themselves, so the picker below is simply not drawn for them. No role check needed on
   * the screen — the answer already carries the rule.
   */
  const fetchOwners = useCallback(() => enquiriesApi.owners(), []);
  const { data: owners } = useRecord(fetchOwners, 'enquiry-owners');
  const team = owners || [];

  // One object for both the list and the export, so the file is exactly what is on screen —
  // exporting "due now" and getting every enquiry would be worse than no export at all.
  const filters = {
    search: term || undefined,
    status: status || undefined,
    marketingStatus: marketing || undefined,
    customer: forCustomer,
    source,
    stage: plantStage,
    /* Open: not closed, not lost, not marked Task Closed. Closed: exactly those [server: pipeline.controller]. */
    open: view === 'closed' ? 'false' : !forCustomer && !source && !plantStage && (view === 'open' || view === 'due') ? 'true' : undefined,
    dueBy: view === 'due' ? endOfToday() : undefined,
    assignedTo: owner || undefined,
  };

  const board = mode === 'board';

  const { data, pagination, meta, loading, error, reload } = useRecordList(
    board ? idle : enquiriesApi.list,
    { ...filters, sort: sort || undefined, page, limit: 25 }
  );

  const mayWrite = canWrite('enquiries');

  /* Back at the list: where the reader was on it, once the rows are drawn. */
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || !restore?.scroll || loading || !data?.length) return;
    scrolled.current = true;
    window.scrollTo({ top: restore.scroll });
  }, [restore, loading, data]);

  /*
   * What a row hands its enquiry page: this list's query (so Previous / Next walk the same list),
   * the row's place in it, and the way back to it as it is now.
   */
  const walkTo = (index) => walkFrom({
    params: { ...filters, sort: sort || undefined },
    position: (page - 1) * 25 + index + 1,
    back: {
      path: `${location.pathname}${location.search}`,
      restore: { search, status, marketing, view, page, sort, scroll: window.scrollY },
    },
  });

  const change = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const views = [
    { value: 'open', label: 'Open' },
    { value: 'due', label: 'Due now' },
    { value: 'closed', label: 'Closed' },
    { value: 'all', label: 'All' },
  ];

  /**
   * Picking a closed stage off the funnel also drops the open-only view — otherwise the
   * two filters contradict each other and the tile reports records the table cannot show.
   */
  const selectStage = (value) => {
    change(setStatus)(value);
    if (CLOSED_STAGES.includes(value) && view !== 'all') setView('all');
  };

  return (
    <div className={
      /*
        * A board wants every column it can get. The table's measure is set for reading rows —
        * a line of text stops being comfortable somewhere around here — but a funnel squeezed
        * into it puts two thirds of itself off the right-hand edge, and the shape of the book
        * is the thing a board exists to show. It still scrolls when it has to; it just does not
        * start out having to.
        */
      /* The table too: every column on screen at once, rather than half of them off the right edge. */
      'w-full'
    }>
      {(() => {
        const actions = (
          <div className="flex flex-wrap items-center gap-2">
            <ViewSwitch mode={mode} onChange={setMode} boardLabel="Funnel board" />
            <ExportButton download={downloads.enquiries} params={filters} />
            {mayWrite && (
              <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
                + New enquiry
              </button>
            )}
          </div>
        );
        return embedded ? (
          <div className="mb-4 flex justify-end">{actions}</div>
        ) : (
          <PageHeader
            title="Enquiries"
            subtitle="One enquiry per model, each carrying a next action until it closes"
            actions={actions}
          />
        );
      })()}

      {/*
        * The stage strip, fed by the tally that came back with the rows. It used to fetch its
        * own counts once when the screen mounted: it showed the whole book while the table
        * showed one customer, never moved when a filter did, and still read yesterday's
        * figures after an enquiry was raised.
        */}
      {/* Not on the board, where every column already carries its own count and its own bar —
          two tallies of the same thing on one screen is one of them being doubted. */}
      {!board && (
        <StagePipeline
          stages={ENQUIRY_STAGES}
          counts={meta.stageCounts}
          selected={status}
          onSelect={selectStage}
          loading={loading}
          dense
        />
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <input aria-label="Search customer, number, model or remarks"
          type="search"
          className="input max-w-xs"
          placeholder="Search customer, number, model or remarks…"
          value={search}
          onChange={(event) => change(setSearch)(event.target.value)}
        />
        {/* One buyer's enquiries, every stage [server: `customer`] — the same as arriving from the customer. */}
        <div className="w-full sm:w-64">
          <CustomerSelect
            value={forCustomer || ''}
            allowCreate={false}
            emptyLabel="All customers"
            onChange={(value) => {
              const next = new URLSearchParams(searchParams);
              const id = value?._id || value || '';
              if (id) next.set('customer', id);
              else next.delete('customer');
              setSearchParams(next);
              setPage(1);
            }}
          />
        </div>

        <div role="tablist" aria-label="View" className="tab-track grid-flow-col">
          {views.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={view === option.value}
              onClick={() => change(setView)(option.value)}
              className="tab py-1.5"
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* The columns are the stage filter on a board, so the dropdown would be asking the
            same question twice and could only contradict what is drawn. */}
        {!board && (
          <select
            className="input w-52"
            aria-label="Stage"
            value={status}
            onChange={(event) => change(setStatus)(event.target.value)}
          >
            <option value="">All stages</option>
            {ENQUIRY_STAGES.map((stage) => (
              <option key={stage.value} value={stage.value}>{stage.label}</option>
            ))}
          </select>
        )}

        <select
          className="input w-56"
          aria-label="Marketing status"
          value={marketing}
          onChange={(event) => change(setMarketing)(event.target.value)}
        >
          <option value="">All marketing statuses</option>
          {MARKETING_STATUSES.map((entry) => (
            <option key={entry.value} value={entry.value}>{entry.label}</option>
          ))}
        </select>

        {/*
          * Drawn only when there is a choice to make. A marketing person is offered one name —
          * their own — and a dropdown with a single option can only waste a click.
          */}
        {team.length > 1 && (
          <select
            className="input max-w-[14rem]"
            aria-label="Filter by marketing person"
            value={owner}
            onChange={(event) => {
              const next = new URLSearchParams(searchParams);
              if (event.target.value) next.set('assignedTo', event.target.value);
              else next.delete('assignedTo');
              setSearchParams(next, { replace: true });
              setPage(1);
            }}
          >
            <option value="">Everyone&rsquo;s enquiries</option>
            {team.map((person) => (
              <option key={person._id} value={person._id}>
                {person.name} ({person.count})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* An active filter the reader cannot see is a short list with no explanation. */}
      {plantStage && (
        <div className="mb-3 flex items-center gap-2 text-xs text-steel-400">
          <span>Showing enquiries at {plantStageNames}</span>
          <button
            type="button"
            className="font-semibold text-steel-300 hover:text-accent"
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.delete('stage');
              setSearchParams(next);
              setPage(1);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {forCustomer && (
        <div className="mb-3 flex items-center gap-2 text-xs text-steel-400">
          <span>
            Showing one customer&rsquo;s enquiries
            {data[0]?.customer?.name ? ` — ${data[0].customer.name}` : ''}
          </span>
          <button
            type="button"
            className="font-semibold text-steel-300 hover:text-accent"
            onClick={() => {
              setSearchParams({});
              setPage(1);
            }}
          >
            Clear
          </button>
        </div>
      )}

      {board && <EnquiryBoard filters={filters} canMove={mayWrite} />}

      {!board && loading && <TableSkeleton columns={11} />}
      {!board && error && <ErrorState error={error} onRetry={reload} />}

      {!board && !loading && !error && (data.length === 0 ? (
        <EmptyState
          title={view === 'due' ? 'Nothing due' : 'No enquiries here'}
          description={
            view === 'due'
              ? 'Every open enquiry has its follow-up date still ahead of it.'
              : 'Raise an enquiry against a customer, or save a draft from a WhatsApp chat screenshot.'
          }
        />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-[13px]">
                <thead className="table-head">
                  <tr>
                    {/* By the enquiry's own date rather than its number: they agree today, and
                        the date is the fact somebody means by "newest". */}
                    <SortHeader field="enquiryDate" label="Enquiry" sort={sort} onToggle={sortBy} padding="px-1.5" />
                    <th className="px-1.5 py-3">Customer</th>
                    <th className="px-1.5 py-3">Model</th>
                    <th className="px-1.5 py-3">Colour</th>
                    <th className="px-1.5 py-3">Owner</th>
                    <th className="px-1.5 py-3">Marketing status</th>
                    {/* Where it is with the departments [server: handoff.service `enquiryProgress`]. */}
                    <th className="px-1.5 py-3">Stage</th>
                    <th className="px-1.5 py-3" title="Expected ready date of the mould">ERD</th>
                    <th className="px-1.5 py-3" title="Expected delivery date — marketing’s; under it, the plant’s completion date and whether the order is in danger of missing it">EDD</th>
                    <th className="px-1.5 py-3">Issues</th>
                    <SortHeader field="status" label="Sales stage" sort={sort} onToggle={sortBy} padding="px-1.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/[0.04]">
                  {data.map((enquiry, index) => {
                    return (
                      <tr key={enquiry._id} className="row-hover">
                        <td className="px-1.5 py-3.5">
                          <Link to={`/enquiries/${enquiry._id}`} state={walkTo(index)} className="whitespace-nowrap font-semibold text-steel-100 hover:text-accent">
                            {enquiry.number}
                          </Link>
                          <p className="text-xs text-steel-400">{formatDate(enquiry.enquiryDate)}</p>
                          {/* Where its work stands in the plant's queues [server: queuePlaces.service]. */}
                          <QueuePlace places={places.enquiries?.[enquiry._id]} className="mt-1" />
                        </td>
                        <td className="px-1.5 py-3.5">
                          {enquiry.customer && !opensCustomer(enquiry.customer) ? (
                            /* Delegated to them; the buyer is another salesperson's — named, not linked. */
                            <span className="text-steel-200"><CustomerName name={enquiry.customer.name} fallback="—" /></span>
                          ) : enquiry.customer ? (
                            <Link to={`/customers/${enquiry.customer._id}`} className="text-steel-200 hover:text-accent">
                              <CustomerName name={enquiry.customer.name} fallback="—" />
                            </Link>
                          ) : (
                            /* Not a customer yet: the name taken down on the call, until it is converted. */
                            <>
                              <span className="text-steel-200">{enquiry.prospect?.name || '—'}</span>
                              <span className="ml-1.5 inline-block rounded-full bg-warn-500/15 px-2 py-0.5 text-xs font-semibold text-warn-400">Prospect</span>
                            </>
                          )}
                        </td>
                        <td className="px-1.5 py-3.5">
                          <p className="text-steel-200">
                            {enquiry.requirement?.modelNumber || enquiry.mould?.mouldCode || '—'}
                          </p>
                          {enquiry.isNewDevelopment && <p className="text-xs font-semibold text-flame-400">New development</p>}
                        </td>
                        <td className="px-1.5 py-3.5 text-steel-300">
                          {enquiry.requirement?.colour || '—'}
                        </td>
                        {/* Whose enquiry it is — the question most often asked about
                            somebody else's, and previously answerable only by opening it. */}
                        <td className="px-1.5 py-3.5 text-steel-300">
                          {enquiry.assignedTo?.name || <span className="text-warn-400">Unassigned</span>}
                        </td>
                        {/* Changed right here, without opening the enquiry. */}
                        <td className="px-1.5 py-2.5">
                          <MarketingStatusSelect enquiry={enquiry} canWrite={mayWrite} onChanged={reload} compact />
                        </td>
                        <td className="px-1.5 py-3.5 text-steel-200">
                          {catalogue?.stages?.find((stage) => stage.key === enquiry.stage)?.label || '—'}
                        </td>
                        <td className="min-w-[3.5rem] px-1.5 py-3.5 text-steel-300" aria-label={`ERD of ${enquiry.number}`}>
                          {enquiry.progress?.erd ? formatDate(enquiry.progress.erd.date) : '—'}
                        </td>
                        <td className="min-w-[5.5rem] px-1.5 py-3.5 text-steel-300" aria-label={`EDD of ${enquiry.number}`}>
                          {enquiry.progress?.edd ? formatDate(enquiry.progress.edd.date) : '—'}
                          {/* The plant's completion date beside it, red when after the EDD [server: enquiryProgress]. */}
                          {enquiry.progress?.completion && (
                            <span className={`block text-xs ${enquiry.progress.edd && enquiry.progress.completion.date > enquiry.progress.edd.date ? 'font-semibold text-danger-400' : 'text-steel-500'}`}>
                              Plant {formatDate(enquiry.progress.completion.date)}
                            </span>
                          )}
                          {inDanger(enquiry.progress?.risk) && <DeliveryBadge risk={enquiry.progress.risk} className="mt-1" compact />}
                        </td>
                        <td className="min-w-[6.5rem] px-1.5 py-3.5" aria-label={`Issues on ${enquiry.number}`}>
                          {enquiry.progress?.issues?.length ? (
                            <div className="flex flex-col items-start gap-1">
                              {enquiry.progress.issues.map((issue) => (
                                <span key={`${issue.department}-${issue.label}`} className="rounded-lg bg-danger-500/15 px-2 py-0.5 text-xs font-semibold leading-snug text-danger-400">
                                  {departmentLabel(issue.department)}: {issue.label}
                                </span>
                              ))}
                            </div>
                          ) : <span className="text-steel-500">—</span>}
                        </td>
                        {/* The badge may wrap here, so a long stage does not widen the whole table. */}
                        <td className="px-1.5 py-3.5 [&>span]:whitespace-normal">
                          <SalesStageBadge enquiry={enquiry} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination pagination={pagination} onChange={setPage} />
        </>
      ))}

      <Modal
        open={creating}
        title="New enquiry"
        description="Every model the buyer asked about, each with its own tool and specification"
        size="lg"
        onClose={() => setCreating(false)}
      >
        <EnquiryForm onClose={() => setCreating(false)} onSaved={reload} />
      </Modal>
    </div>
  );
}
