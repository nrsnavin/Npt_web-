import api from './client.js';

const unwrap = (response) => response.data.data;

/** The bottom-right dock: personal tasks and notes, plus plant-wide announcements. */
/** This device's notifications. The profile switch says what happened itself. */
export const pushApi = {
  key: () => api.get('/workspace/push/key').then(unwrap),
  subscribe: (payload) => api.post('/workspace/push/subscribe', payload, { feedback: false }).then(unwrap),
  unsubscribe: (payload) => api.post('/workspace/push/unsubscribe', payload, { feedback: false }).then(unwrap),
  /** A device whose subscription was replaced: every account's row moves to the new one. */
  renew: (payload) => api.post('/workspace/push/renew', payload, { feedback: false }).then(unwrap),
  /** What is set up — push, email, WhatsApp — and, on a development server, where it is all redirected. */
  status: () => api.get('/workspace/notifications/status').then(unwrap),
  /** A push to my devices and an email to me, by the same path real notifications take. */
  test: () => api.post('/workspace/notifications/test', {}, { feedback: false }).then(unwrap),
};

/** Everything waiting on me — the bell. Read quietly: nobody pressed anything. */
export const inbox = {
  get: () => api.get('/inbox').then(unwrap),
};

/** A person's saved views — named filter sets pinned in their sidebar. */
export const views = {
  list: (page) => api.get('/workspace/views', { params: page ? { page } : undefined }).then(unwrap),
  create: (payload) => api.post('/workspace/views', payload, { feedback: false }).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/workspace/views/${id}`, payload, { feedback: false }).then(unwrap),
  remove: (id) => api.delete(`/workspace/views/${id}`, { feedback: false }).then(unwrap),
};

export const workspace = {
  /** Who is Production in charge — empty when nobody is marked [server: productionInCharge.service]. */
  productionInCharge: () => api.get('/workspace/production-in-charge').then(unwrap),
  /**
   * Tasks [§35]. `scope` picks which question is being asked: `mine` (the default) is what I am
   * holding, `department` is my department's queue, `customers` is marketing's view across every
   * department's work on the buyers they own.
   *
   * `list` keeps the whole envelope rather than unwrapping to `data`, because the reply carries
   * which scope answered and whether this person has a customer view at all — the screen cannot
   * draw the tabs without it.
   */
  /**
   * The PDFs on department tasks for records a page shows [server: taskPdfs.service] —
   * `{ byEnquiry, byTask }`, only what this person may open.
   */
  taskPdfs: ({ enquiries = [], tasks = [], kinds = [] } = {}) => api.get('/workspace/task-pdfs', {
    params: { enquiries: enquiries.join(',') || undefined, tasks: tasks.join(',') || undefined, kinds: kinds.join(',') || undefined },
    feedback: false,
  }).then(unwrap),
  /** A department task for a team with no enquiry behind it — Admin and marketing. */
  teamTasks: {
    prefill: (customer) => api.get('/workspace/team-tasks/prefill', { params: customer ? { customer } : {} }).then(unwrap),
    /* Said by the dialog itself — which team has it. */
    create: (payload) => api.post('/workspace/team-tasks', payload, { feedback: false }).then(unwrap),
    attach: ({ id, file }) => {
      const form = new FormData();
      form.append('file', file);
      return api.post(`/workspace/team-tasks/${id}/attachment`, form).then(unwrap);
    },
  },
  /** What departments did on my enquiries — read, then dismissed; read ones clear in a day. */
  notices: {
    list: () => api.get('/workspace/notices').then(unwrap),
    read: (id) => api.post(`/workspace/notices/${id}/read`, {}, { feedback: false }).then(unwrap),
    dismiss: (id) => api.delete(`/workspace/notices/${id}`, { feedback: false }).then(unwrap),
  },
  todos: {
    list: (params) => api.get('/workspace/todos', { params }).then((response) => response.data),
    /** Ready for all: the ticked Production / Printing / Assembly jobs move on in one press. */
    readyAll: (tasks) => api.post('/workspace/todos/ready-all', { tasks }).then(unwrap),
    reminders: () => api.get('/workspace/todos/reminders').then(unwrap),
    /** Tasks raised for my departments since a moment — the app's own poll between pushes [components/LiveAlerts.jsx]. */
    fresh: (since) => api.get('/workspace/todos/fresh', { params: { since } }).then((response) => response.data),
    /**
     * What needs somebody in this department today: `{ handedOver, urgent }`.
     *
     * Two groups from one call, because they are drawn in one card and a second request would
     * let the halves of one block arrive at different times.
     */
    needsMe: () => api.get('/workspace/todos/needs-me').then((response) => response.data),
    /**
     * Whose job this looks like, and whether anything is waiting on it.
     *
     * A GET, because it proposes and moves nothing — the escalation below still needs its own
     * press. Being a GET is also what keeps it quiet: the toast layer only announces writes, so
     * a dropdown filling itself in does not raise "Record updated" at somebody.
     */
    suggest: (id) => api.get(`/workspace/todos/${id}/suggest`).then(unwrap),
    /** The payments behind a Payment Collection, PRT or A/C Clarify task — by RCV number, where each stands [web: TaskReceipts]. */
    receipts: (id) => api.get(`/workspace/todos/${id}/receipts`).then(unwrap),
    create: (payload) => api.post('/workspace/todos', payload).then(unwrap),
    update: ({ id, ...payload }) => api.patch(`/workspace/todos/${id}`, payload).then(unwrap),
    escalate: ({ id, ...payload }) =>
      api.post(`/workspace/todos/${id}/escalate`, payload).then(unwrap),
    /* A department task about an enquiry: done with what was recorded, sent back, re-dated. */
    done: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/done`, payload).then(unwrap),
    /** Progress on the enquiry's task without moving it on. */
    progress: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/update`, payload).then(unwrap),
    sendBack: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/send-back`, payload).then(unwrap),
    /* Admin only: ends the task where it stands, with a reason; nothing follows from it. */
    adminClose: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/admin-close`, payload).then(unwrap),
    /** An issue on the task, to Admin alone — under Admin's "Needs your action" until answered. */
    escalateToAdmin: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/escalate-admin`, payload).then(unwrap),
    /** Admin's answer: on the task, back to whoever raised it. */
    resolveEscalation: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/escalate-admin/resolve`, payload).then(unwrap),
    /* Marketing or Admin: how soon the buyer needs a Dispatch request's goods. */
    setDelivery: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/delivery`, payload).then(unwrap),
    reschedule: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/reschedule`, payload).then(unwrap),
    /** The department's own status on its task — SO Waiting, Preparing, Needs Clarification. */
    /* Production's move also says what the floor did [server: productionStep.service] — kept on the task as `floorDone`. */
    status: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/status`, payload).then((response) => (response.data.floor?.length ? { ...response.data.data, floorDone: response.data.floor } : response.data.data)),
    /** Before a Production status move: the press, the run and the presses to choose from. */
    pressStep: ({ id, status, models }) => api.get(`/workspace/todos/${id}/press-step`, { params: { status, ...(models?.length ? { models: models.join(',') } : {}) } }).then(unwrap),
    /** The EDD from the Production / Assembly / Printing task, without a status move; said by the screen. */
    edd: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/edd`, payload, { feedback: false }).then(unwrap),
    /** A job raised from the customer: its EDD, marketing's, set from any of its tasks [server: eddAsk.service `setJobEdd`]. */
    jobEdd: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/job-edd`, payload, { feedback: false }).then(unwrap),
    /* Production's call, model by model: printing, assembly, both or neither [server: `decideRouting`]. */
    routing: (id) => api.get(`/workspace/todos/${id}/routing`).then(unwrap),
    route: ({ id, models }) => api.post(`/workspace/todos/${id}/routing`, { models }, { feedback: false }).then(unwrap),
    /** Printing or Assembly takes the goods that came into its work queue — every model in hand, or those named [server: handoff.service `addToWorkQueue`]. */
    workQueue: ({ id, models, note }) => api.post(`/workspace/todos/${id}/work-queue`, { ...(models?.length ? { models } : {}), ...(note ? { note } : {}) }).then(unwrap),
    /** Production adds its task to the production queue: printing and assembly per model, the EDD, a remark. */
    addToQueue: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/production-queue`, payload, { feedback: false }).then(unwrap),
    /** "Got it" on an answer that came back to the department — it leaves the top of the dashboard. */
    seen: (id) => api.post(`/workspace/todos/${id}/seen`, {}, { feedback: false }).then(unwrap),
    /** Another department asked from this task — Dispatch's "Ask Production"; keeps `raised` / `addedTo`. */
    ask: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/ask`, payload, { feedback: false }).then((response) => response.data),
    /** Correcting the contact details the task was given. */
    brief: ({ id, brief }) => api.post(`/workspace/todos/${id}/brief`, { brief }).then(unwrap),
    /** The registers a task's hanger details are picked from — anyone working tasks may read them. */
    registers: () => api.get('/workspace/registers').then(unwrap),
    /** The work as a PDF — the sales order — which finishes the task; keeps `next` / `nextProblem`. */
    result: ({ id, file, note, loadId }) => {
      const form = new FormData();
      form.append('file', file);
      if (note) form.append('note', note);
      /* Reception's LR: which shipment it is for [server: handoff.service `shipmentForLr`]. */
      if (loadId) form.append('loadId', loadId);
      /* Said by the screen itself, with whether Production was asked [TaskWorkflow]. */
      return api.post(`/workspace/todos/${id}/result`, form, { feedback: false }).then((response) => response.data);
    },
    /** What the dispatch form offers: the models ordered and sent, ready or not, the plan and the modes [server: `dispatchSheet`]. */
    dispatchSheet: (id) => api.get(`/workspace/todos/${id}/dispatch`).then(unwrap),
    /**
     * A load from the dispatch form: the models and pieces, how it travels, what Dispatch knows of it
     * (LR number, transporter, vehicle) and — optional — its LR copy or proof. The server picks Part /
     * Fully Dispatched from what has gone.
     */
    dispatchLoad: ({ id, mode, lines, note, file, details = {} }) => {
      const form = new FormData();
      form.append('mode', mode);
      form.append('lines', JSON.stringify(lines));
      if (note) form.append('note', note);
      for (const [key, value] of Object.entries(details)) if (String(value || '').trim()) form.append(key, String(value).trim());
      if (file) form.append('file', file);
      return api.post(`/workspace/todos/${id}/dispatch`, form, { feedback: false }).then(unwrap);
    },
    /** The paper and details added to a load already gone [server: `addLoadProof`]. */
    loadProof: ({ id, loadId, file, details = {} }) => {
      const form = new FormData();
      for (const [key, value] of Object.entries(details)) if (String(value || '').trim()) form.append(key, String(value).trim());
      if (file) form.append('file', file);
      return api.post(`/workspace/todos/${id}/loads/${loadId}`, form, { feedback: false }).then(unwrap);
    },
    /** One shipment's proof of delivery or LR, by the load, from anywhere it is seen — Dispatch or Reception [server: `shipmentPaper`]; keeps `completed`. */
    shipmentPaper: ({ loadId, file, details = {}, from }) => {
      const form = new FormData();
      if (from) form.append('from', from);
      for (const [key, value] of Object.entries(details)) if (String(value || '').trim()) form.append(key, String(value).trim());
      if (file) form.append('file', file);
      return api.post(`/workspace/loads/${loadId}/paper`, form, { feedback: false }).then((response) => response.data);
    },
    /** The file already on the task sent to the buyer — Reception sending the LR copy Dispatch uploaded; keeps `sent`. */
    sendResult: (id, loadId) => api.post(`/workspace/todos/${id}/result/send`, loadId ? { loadId } : {}, { feedback: false }).then((response) => response.data),
    /** The job's shipments, each with its own LR or proof [server: handoff.service `shipmentsOf`]. */
    shipments: (id) => api.get(`/workspace/todos/${id}/shipments`).then(unwrap),
    /** What a payment on a Payment Collection or PRT task can go against: the buyer's dues, or on account [server: `duesOfTask`]. */
    dues: (id) => api.get(`/workspace/todos/${id}/dues`).then(unwrap),
    /** A Production task with no enquiry: the buyer's open enquiries to link, and the start points [server: teamProduction.service]. */
    linkOptions: (id) => api.get(`/workspace/todos/${id}/link-options`).then(unwrap),
    /** Team jobs — the tasks Admin and marketing gave with no enquiry [server: teamJobs.service]: open / done / all, with a search. */
    teamJobs: (params) => api.get('/workspace/team-jobs', { params }).then(unwrap),
    /** One team job, whole: what was asked, where it is now, each team's step, every move, money, shipments, files. */
    teamJob: (id) => api.get(`/workspace/team-jobs/${id}`).then(unwrap),
    /** The buyer named on a job given with none — or `noBuyer`: it goes as it is (stock, a fair); the job read again. */
    nameJobBuyer: ({ id, customer, noBuyer }) => api.post(`/workspace/team-jobs/${id}/buyer`, noBuyer ? { noBuyer: true } : { customer }, { feedback: false }).then(unwrap),
    /** Admin closes a team job where it stands — every open task on it, with the reason; the job read again. */
    closeJob: ({ id, reason }) => api.post(`/workspace/team-jobs/${id}/close`, { reason }, { feedback: false }).then(unwrap),
    /** Joins the buyer's enquiry — or closes onto the Production task it already has; keeps `mergedInto`. */
    linkEnquiry: ({ id, enquiry }) => api.post(`/workspace/todos/${id}/link-enquiry`, { enquiry }, { feedback: false }).then((response) => response.data),
    /** Each model started from where it is now. */
    startFrom: ({ id, models }) => api.post(`/workspace/todos/${id}/start-from`, { models }, { feedback: false }).then(unwrap),
    /** Papers a department keeps on its task — Dispatch's invoice and dispatch details, Reception's. */
    documents: (id) => api.get(`/workspace/todos/${id}/documents`).then(unwrap),
    /** A visit to the buyer's place, from the phone on the spot: `{ lat, lng, accuracyM, capturedAt, note }` [server: taskVisit.service]. Keeps the envelope (`data`, `visit`). */
    visit: ({ id, ...payload }) => api.post(`/workspace/todos/${id}/visit`, payload).then((r) => r.data),
    /** A visit's note — who was met, what happened, their response — written up for Admin and marketing [server: visitNote.llm]. Keeps the envelope (`data`, `visit`). */
    visitNote: ({ id, visitId, ...payload }) => api.post(`/workspace/todos/${id}/visits/${visitId}/note`, payload).then((r) => r.data),
    addDocument: ({ id, docType, file }) => {
      const form = new FormData();
      form.append('docType', docType);
      form.append('file', file);
      /* Said by the task itself, with what happens next [TaskDocuments]. */
      return api.post(`/workspace/todos/${id}/documents`, form, { feedback: false }).then(unwrap);
    },
    remove: (id) => api.delete(`/workspace/todos/${id}`).then(unwrap),
    /** Admin: what deleting a task (a team job's first task: its whole job) would take, and what stops it [server: deletion.service]. */
    deletion: (id) => api.get(`/workspace/todos/${id}/deletion`).then(unwrap),
    /** Admin deletes a department task — refused, with the reason, when it records something that happened. */
    destroy: ({ id, reason }) => api.delete(`/workspace/todos/${id}`, { data: reason ? { reason } : {}, feedback: false }).then(unwrap),
  },
  /**
   * The review [§25]: what matters now, ranked.
   *
   * Keeps the whole envelope, because the reply carries which scope answered, whether a model
   * or the plant's own severity arithmetic ordered it, and when — all of which the panel says
   * out loud, since a ranking nobody can attribute is one nobody can argue with.
   */
  review: {
    read: (params) => api.get('/workspace/review', { params }).then((response) => response.data),
    /** Handing one finding to the department that can clear it. A task, raised by the presser. */
    raise: (payload) => api.post('/workspace/review/raise', payload).then(unwrap),
  },
  notes: {
    list: () => api.get('/workspace/notes').then(unwrap),
    create: (payload) => api.post('/workspace/notes', payload).then(unwrap),
    update: ({ id, ...payload }) => api.patch(`/workspace/notes/${id}`, payload).then(unwrap),
    remove: (id) => api.delete(`/workspace/notes/${id}`).then(unwrap),
  },
  announcements: {
    list: () => api.get('/workspace/announcements').then((response) => response.data),
    create: (payload) => api.post('/workspace/announcements', payload).then(unwrap),
    markRead: (id) => api.post(`/workspace/announcements/${id}/read`).then(unwrap),
    remove: (id) => api.delete(`/workspace/announcements/${id}`).then(unwrap),
  },
};

/** Admin-only user administration. Gated server-side on the users module. */
/**
 * Field visits [server: services/fieldVisit.service.js]: the day (office punch, field duty, lunch),
 * the visits planned for a person, check-in with the fix, a fix every five minutes while there,
 * check-out with the outcome, and Field today for Admin and whoever plans visits for others.
 */
export const field = {
  me: (params) => api.get('/field/me', { params }).then(unwrap),
  day: (params) => api.get('/field/day', { params }).then(unwrap),
  team: (params) => api.get('/field/team', { params }).then(unwrap),
  act: (payload) => api.post('/field/day', payload).then(unwrap),
  ofTask: (taskId) => api.get(`/field/tasks/${taskId}`).then(unwrap),
  plan: (payload) => api.post('/field/visits', payload).then(unwrap),
  late: (payload) => api.post('/field/visits/late', payload).then(unwrap),
  get: (id) => api.get(`/field/visits/${id}`).then(unwrap),
  edit: ({ id, ...payload }) => api.patch(`/field/visits/${id}`, payload).then(unwrap),
  settle: ({ id, ...payload }) => api.post(`/field/visits/${id}/settle`, payload).then(unwrap),
  checkIn: ({ id, ...payload }) => api.post(`/field/visits/${id}/check-in`, payload).then(unwrap),
  ping: ({ id, fix, recheck }) => api.post(`/field/visits/${id}/ping`, { fix, ...(recheck ? { recheck: true } : {}) }, { feedback: false }).then(unwrap),
  checkOut: ({ id, ...payload }) => api.post(`/field/visits/${id}/check-out`, payload).then(unwrap),
  times: ({ id, ...payload }) => api.post(`/field/visits/${id}/times`, payload).then(unwrap),
};

/**
 * Queries on tasks and enquiries [server: services/taskQuery.service.js]: the team working the
 * task asks whoever raised it (the creator, else the enquiry's marketing person, else Admin);
 * the answer comes back onto the task. The lists carry `mayAsk` beside the rows.
 */
export const taskQueries = {
  board: (params) => api.get('/task-queries', { params }).then(unwrap),
  onTask: (id) => api.get(`/workspace/todos/${id}/queries`).then((response) => response.data),
  askOnTask: ({ id, question, subject }) => api.post(`/workspace/todos/${id}/queries`, { question, subject }).then(unwrap),
  /* Admin or the buyer's marketing person, under the task's timeline: answers its open query, else a reply to the team [server: taskQuery.service `replyOnTask`]. */
  replyOnTask: ({ id, body }) => api.post(`/workspace/todos/${id}/reply`, { body }).then(unwrap),
  onEnquiry: (id) => api.get(`/enquiries/${id}/queries`).then((response) => response.data),
  askOnEnquiry: ({ id, question, subject }) => api.post(`/enquiries/${id}/queries`, { question, subject }).then(unwrap),
  reply: ({ id, body }) => api.post(`/task-queries/${id}/reply`, { body }).then(unwrap),
  close: ({ id, reason }) => api.post(`/task-queries/${id}/close`, reason ? { reason } : {}).then(unwrap),
  seen: (id) => api.post(`/task-queries/${id}/seen`, {}, { feedback: false }).then(unwrap),
  /* The subject drop-down, shared by both kinds of query: anybody adds, Admin renames or removes [server: querySubjects.service]. */
  subjects: (params) => api.get('/query-subjects', { params }).then(unwrap),
  addSubject: (name) => api.post('/query-subjects', { name }).then(unwrap),
  editSubject: ({ id, ...payload }) => api.patch(`/query-subjects/${id}`, payload).then(unwrap),
};

/**
 * The PP sample and its delivery challans [server: services/ppSample.service.js]: the card on the
 * enquiry and the task, the buyer's answer, the DC Dispatch prepares on Send PP Sample, the DC
 * on paper, and the DC marked as added to an invoice.
 */
export const ppSamples = {
  ofTask: (id) => api.get(`/workspace/todos/${id}/pp-sample`).then(unwrap),
  ofEnquiry: (id) => api.get(`/enquiries/${id}/pp-sample`).then(unwrap),
  answer: ({ id, verdict, note }) => api.post(`/pp-samples/${id}/answer`, { verdict, note }).then(unwrap),
  challanForm: (taskId) => api.get(`/workspace/todos/${taskId}/challan`).then(unwrap),
  saveChallan: ({ taskId, ...payload }) => api.post(`/workspace/todos/${taskId}/challan`, payload).then(unwrap),
  challansOfTask: (taskId, params) => api.get(`/workspace/todos/${taskId}/challans`, { params }).then((response) => response.data),
  invoiced: ({ id, number, date }) => api.post(`/delivery-challans/${id}/invoiced`, { number, date }).then(unwrap),
  /** The DC on the letterhead, opened in a new tab to print or share. */
  openPdf: async (id) => {
    const response = await api.get(`/delivery-challans/${id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
};

/**
 * EDD change requests [server: services/eddChange.service.js]: Production, Printing or Assembly
 * asks to move the EDD with a date and why; Admin or the marketing person agrees, replies or
 * keeps it; the team answers. The enquiry's EDD history comes with them.
 */
export const eddChanges = {
  onTask: (id) => api.get(`/workspace/todos/${id}/edd-changes`).then((response) => response.data),
  ask: ({ id, date, reason, model }) => api.post(`/workspace/todos/${id}/edd-changes`, { date, reason, ...(model ? { model } : {}) }).then(unwrap),
  /* The Production in charge (or Admin) changes the EDD outright from the Production task [server: eddChange.service `changeEddDirect`]. */
  changeNow: ({ id, date, reason, model }) => api.post(`/workspace/todos/${id}/edd-changes/direct`, { date, reason, ...(model ? { model } : {}) }).then(unwrap),
  track: (enquiryId) => api.get(`/enquiries/${enquiryId}/edd-track`).then(unwrap),
  reply: ({ id, body, date }) => api.post(`/edd-changes/${id}/reply`, { body, ...(date ? { date } : {}) }).then(unwrap),
  agree: ({ id, date, note }) => api.post(`/edd-changes/${id}/agree`, { ...(date ? { date } : {}), ...(note ? { note } : {}) }).then(unwrap),
  keep: ({ id, note }) => api.post(`/edd-changes/${id}/keep`, { note }).then(unwrap),
  withdraw: (id) => api.post(`/edd-changes/${id}/withdraw`, {}).then(unwrap),
};

/** A small order's stock check: per model, the pieces in the godown [server: smallOrder.service]. */
export const smallOrders = {
  checkStock: ({ id, lines, note }) => api.post(`/workspace/todos/${id}/stock-check`, { lines, ...(note ? { note } : {}) }).then((response) => response.data),
};

export const users = {
  catalogue: () => api.get('/users/catalogue').then(unwrap),
  list: (params) => api.get('/users', { params }).then((response) => response.data),
  get: (id) => api.get(`/users/${id}`).then(unwrap),
  /** `{ data, invitation }` — whether the welcome email went, and the link when it did not. */
  create: (payload) => api.post('/users', payload).then((response) => response.data),
  resendInvitation: (id) => api.post(`/users/${id}/invitation`).then((response) => response.data),
  update: ({ id, ...payload }) => api.patch(`/users/${id}`, payload).then(unwrap),
  setAccess: ({ id, moduleAccess }) =>
    api.put(`/users/${id}/access`, { moduleAccess }).then(unwrap),
  resetAccess: (id) => api.post(`/users/${id}/access/reset`).then(unwrap),
  workload: (id) => api.get(`/users/${id}/workload`).then(unwrap),
  remove: (id, transferTo) => api.delete(`/users/${id}`, { data: { transferTo } }).then(unwrap),
  /** Deleting for good: an administrator's account needs the code this sends to the acting admin's email. */
  deleteCode: (id) => api.post(`/users/${id}/delete/code`, {}, { feedback: false }).then(unwrap),
  destroy: ({ id, transferTo, code }) => api.post(`/users/${id}/delete`, { transferTo, code }, { feedback: false }).then(unwrap),
};

/**
 * Phase 1: the pipeline that runs from a customer to an enquiry. List endpoints
 * return `{ data, pagination }`, so those keep the whole envelope.
 */
const listed = (response) => response.data;

/**
 * A board reply: the columns, plus the sort they were built with.
 *
 * The sort is not decoration. "Show more" on a column pages the ordinary list endpoint, and a
 * list ordered any differently would repeat some cards on page two while hiding others — with
 * page one still on screen to be compared against. Passing the board's own sort string back
 * through is what keeps the two halves of a column one list.
 */
const boarded = (response) => ({ columns: response.data.data.columns, sort: response.data.meta?.sort });

/**
 * The mould register, which is also the model master [§28]. Read by everyone with the grant,
 * written by the plant.
 *
 * The derived figures — consumption per piece, pieces an hour, shot weight — come back on
 * every row rather than being recomputed here. They are the register's answer, and a second
 * implementation in the browser is a second answer waiting to disagree with it.
 */
export const moulds = {
  list: (params) => api.get('/moulds', { params }).then(listed),
  get: (id) => api.get(`/moulds/${id}`).then(unwrap),
  create: (payload) => api.post('/moulds', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/moulds/${id}`, payload).then(unwrap),
  /** The part photo. Multipart, so it goes as a form rather than JSON. */
  setPhoto: (id, file) => {
    const form = new FormData();
    form.append('photo', file);
    return api.put(`/moulds/${id}/photo`, form).then(unwrap);
  },
  /** Admin: refused, with where it is used, while anything points at the mould — retire it then. */
  remove: (id) => api.delete(`/moulds/${id}`).then(unwrap),
};

/**
 * The material register — what the plant buys, and the grammage basis a costing converts on.
 *
 * `pricings` answers the question a rate change raises: which sheets were built on the old
 * number. A costing deliberately keeps the rate it was built on, so nothing re-prices itself,
 * which means somebody has to decide what to re-cost.
 */
export const materials = {
  list: (params) => api.get('/materials', { params }).then(listed),
  get: (id) => api.get(`/materials/${id}`).then(unwrap),
  /** New prices for several materials in one save — the supplier's revised list. */
  bulkRates: (payload) => api.post('/materials/bulk-rates', payload, { feedback: false }).then(unwrap),
  create: (payload) => api.post('/materials', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/materials/${id}`, payload).then(unwrap),
  /**
   * What has been costed on this resin, and how much of it on a rate that has since moved.
   *
   * Unwrapped to `{ rows, stale }` rather than handed over as a raw axios response — it had no
   * callers until the detail page, so nothing depended on the old shape and nothing should have
   * to know that `.data.data` is the list.
   */
  pricings: (id) =>
    api.get(`/materials/${id}/pricings`).then((response) => ({
      rows: response.data.data || [],
      stale: response.data.stale || 0,
    })),
  /**
   * The colours the register actually holds.
   *
   * Not a colour master — there is deliberately none. The colour of a moulded hanger is the
   * colour of the resin it is moulded in, so the list is derived from the material register and
   * offered as a suggestion rather than enforced as an enum. What it prevents is "White",
   * "white" and "Wht" becoming three colours nothing can be counted by.
   */
  colours: () => api.get('/materials/colours').then(unwrap),
};

/**
 * The hook, clip and print registers — three registers over one collection.
 *
 * `kind` is required on every list, not optional: the server refuses a request without one
 * rather than returning all three, so a clip picker can never quietly fill with hooks.
 */
export const components = {
  list: (params) => api.get('/components', { params }).then(listed),
  get: (id) => api.get(`/components/${id}`).then(unwrap),
  create: (payload) => api.post('/components', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/components/${id}`, payload).then(unwrap),
  /** The store's book for a hook or clip, and a receipt, issue or count correction on it. */
  stock: (id) => api.get(`/components/${id}/stock`).then(unwrap),
  moveStock: ({ id, ...payload }) => api.post(`/components/${id}/stock`, payload).then(unwrap),
  /** What has been costed with this part — see the note on the material register's own. */
  pricings: (id) =>
    api.get(`/components/${id}/pricings`).then((response) => ({
      rows: response.data.data || [],
      stale: response.data.stale || 0,
    })),
};

/**
 * Queries: a threaded question about a buyer, and everybody pulled in to answer it.
 *
 * Two calls here keep their whole envelope rather than unwrapping to `data`, and in both cases
 * it is because the extra half is the point:
 *
 *   `list` carries `read` — what a typed phrase was taken to mean, when the model read one. The
 *   screen shows those filters so the reader can see what narrowed their list and drop it. A
 *   list that has been quietly filtered by a guess is the failure this feature has to avoid.
 *
 *   `get` carries `gist` — the thread in a sentence, and `gist.writtenBy` saying whether a model
 *   or the thread's own words wrote it. Never stored anywhere, regenerated on every read, so
 *   there is no version of this the screen could fetch later.
 */
export const queries = {
  list: (params) => api.get('/queries', { params }).then((response) => response.data),
  get: (id) => api.get(`/queries/${id}`).then((response) => response.data),
  /*
   * The pickers, and what the model can do here.
   *
   * Keeps the envelope rather than unwrapping to the list, because `can` travels beside it: a
   * "draft a reply" button with no key behind it is a button that fails, and a spinner
   * resolving to nothing teaches people the feature is broken rather than absent.
   */
  options: () => api.get('/queries/options').then((response) => ({
    departments: response.data.data,
    can: response.data.can || {},
    admins: response.data.admins || [],
  })),
  create: (payload) => api.post('/queries', payload).then(unwrap),
  say: ({ id, ...payload }) => api.post(`/queries/${id}/messages`, payload).then(unwrap),
  /** A photo or document into the thread, with an optional caption and tags. */
  sendFile: ({ id, file, body, kind, mentions }) => {
    const form = new FormData();
    form.append('file', file);
    if (body) form.append('body', body);
    if (kind) form.append('kind', kind);
    if (mentions?.length) form.append('mentions', JSON.stringify(mentions));
    return api.post(`/queries/${id}/files`, form).then(unwrap);
  },
  /** Administrators: flag a thread urgent, or take the flag off. */
  urgent: ({ id, urgent, reason }) => api.post(`/queries/${id}/urgent`, { urgent, reason }).then(unwrap),
  /**
   * Pulling somebody else in. Keeps the envelope, because the reply says what the press actually
   * granted — adding a participant also lets them open the buyer, and a consequence nobody is
   * told about is one they meet later as a colleague who knows something they should not.
   */
  addParticipant: ({ id, ...payload }) =>
    api.post(`/queries/${id}/participants`, payload).then((response) => ({
      query: response.data.data,
      granted: response.data.granted,
    })),
  /**
   * How pressing the rows on screen are, read by the model.
   *
   * Asked for *after* the list has drawn, never as part of it: the rows already carry the
   * reading the rules gave them, and this refines it. A list that waited on a model call would
   * look broken for as long as the call took.
   */
  urgency: (ids) => api.post('/queries/urgency', { ids }).then(unwrap),
  /** A line per row, read after the list has drawn. Quiet: nobody pressed anything. */
  summaries: (ids) => api.post('/queries/summaries', { ids }, { feedback: false }).then(unwrap),
  /** One label added to, or taken off, several threads — the list's drag and drop. The page
      says what happened itself (with an undo), so the generic toast stays quiet. */
  bulkLabel: ({ ids, add, remove }) =>
    api.post('/queries/labels', { ids, add, remove }, { feedback: false }).then(unwrap),
  /** Labels that might fit a thread, from the ones in use. A suggestion — nothing is filed. */
  labelSuggestions: (id) => api.get(`/queries/${id}/label-suggestions`).then(unwrap),
  /** The thread's labels, replaced as a set. */
  setLabels: ({ id, labels }) => api.put(`/queries/${id}/labels`, { labels }).then(unwrap),
  /** A draft for the composer. Nothing is said in the thread until somebody presses send. */
  draftReply: (id) => api.post(`/queries/${id}/draft-reply`).then(unwrap),
  /**
   * Moves my own read cursor. A POST so that nothing but the screen actually opening the thread
   * — no prefetch, no link preview — can mark it read on somebody's behalf.
   *
   * `feedback: false` because it is a write nobody made: the toast layer announces every POST,
   * and "Query marked as read" on every thread opened is noise a chat app cannot make — nobody
   * pressed anything, so there is nothing to confirm.
   */
  read: (id) => api.post(`/queries/${id}/read`, {}, { feedback: false }).then(unwrap),
  /** The Queries panel: unread count, threads with something new, the latest threads [QueriesPanel]. */
  unread: () => api.get('/queries/unread', { feedback: false }).then(unwrap),
  close: (id) => api.post(`/queries/${id}/close`).then(unwrap),
  reopen: (id) => api.post(`/queries/${id}/reopen`).then(unwrap),
};

export const customers = {
  list: (params) => api.get('/customers', { params }).then(listed),
  /** Everything about the buyer, newest first; `before` pages back through it. */
  timeline: ({ id, before }) =>
    api.get(`/customers/${id}/timeline`, { params: before ? { before } : undefined }).then((response) => response.data),
  get: (id) => api.get(`/customers/${id}`).then(unwrap),
  /**
   * Everything hanging off one buyer, for the map view.
   *
   * Its own request rather than part of `get`, because it reaches eight collections and most
   * visits to a customer never switch to the map — paying for it on every open would slow the
   * screen everybody uses to serve the one they sometimes want.
   */
  map: (id) => api.get(`/customers/${id}/map`).then(unwrap),
  /**
   * The buyer's gate, pinned from a location somebody shared in a thread. Takes the thread and
   * the message rather than coordinates: the pin is only ever a recorded check-in, never typed.
   */
  pinSite: ({ id, query, message }) =>
    api.post(`/customers/${id}/site`, { query, message }).then(unwrap),
  clearSite: (id) => api.delete(`/customers/${id}/site`).then(unwrap),
  create: (payload) => api.post('/customers', payload).then(unwrap),
  /* Customers from Excel [server: customerImport.service]: `commit: false` answers the preview, `true` creates. */
  importSheet: ({ file, commit, defaultOwner }) => {
    const form = new FormData();
    form.append('file', file);
    if (defaultOwner) form.append('defaultOwner', defaultOwner);
    if (commit) form.append('commit', 'true');
    return api.post('/customers/import', form, { feedback: commit }).then(unwrap);
  },
  update: ({ id, ...payload }) => api.patch(`/customers/${id}`, payload).then(unwrap),
  /** Admin's word on the buyer's credit: Watch or Hold with a reason, or nothing to clear it. */
  setCredit: ({ id, ...payload }) => api.post(`/customers/${id}/credit`, payload).then(unwrap),
  /** The customer's own follow-up: its history, and set / log / close [components/TodaysActions.jsx]. */
  followUp: (id) => api.get(`/customers/${id}/follow-up`).then(unwrap),
  /** The side panel off a party master row: contact, open enquiries and tasks, who to hand on to. */
  panel: (id) => api.get(`/customers/${id}/panel`).then(unwrap),
  /** Admin hands the buyer and every enquiry of theirs still being worked to someone else. */
  delegate: ({ id, ...payload }) => api.post(`/customers/${id}/delegate`, payload).then(unwrap),
  followUpAction: ({ id, ...payload }) => api.post(`/customers/${id}/follow-up`, payload).then(unwrap),
  /** Warns before submitting, on the same GST-then-number rule the server enforces. */
  checkDuplicate: (params) => api.get('/customers/check-duplicate', { params }).then(unwrap),
  /**
   * Who a new customer may be given to: the marketing team.
   *
   * Not `owners` — that is who currently holds records, for the filter, and it is scoped down to
   * one name for a marketing person. This is who *may* hold a new one, which is the whole team.
   * Keeps the envelope, because `meta.you` says whether the reader is on it.
   */
  team: () => api.get('/customers/team').then((response) => response.data),
  /* The delivery routes, for the customer form's drop-down — readable without the Dispatch module [server: defaultRoutes.service]. */
  deliveryRoutes: () => api.get('/customers/delivery-routes').then(unwrap),
  /** Who holds buyers, with how many each — Admin's picker on the dashboard. One name for a marketing person. */
  owners: () => api.get('/customers/owners').then(unwrap),
};

/**
 * Draft enquiries: chat screenshots and visiting cards — sent to the WhatsApp number or uploaded
 * here — read by the model, and made a customer and an enquiry only when a person confirms them.
 */
export const buyerCards = {
  list: (params) => api.get('/buyer-cards', { params }).then(listed),
  get: (id) => api.get(`/buyer-cards/${id}`).then(unwrap),
  /** The model dropdown on a draft: moulds and trading items in one list; `ref` reads back one picked. */
  models: (search) => api.get('/buyer-cards/models', { params: { search: search || undefined } }).then(listed),
  model: (ref) => api.get('/buyer-cards/models', { params: { ref } }).then(unwrap),
  /**
   * What a draft may already be on the master as: the customers it could be, and per model row the
   * master models it could mean. `asked` is one entry per row, sent as repeated keys.
   */
  suggestions: ({ asked = [], ...fields }) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(fields)) if (String(value ?? '').trim()) params.append(key, String(value).trim());
    for (const words of asked) params.append('asked', words || '');
    return api.get('/buyer-cards/suggestions', { params }).then(unwrap);
  },
  /** The photo, as a blob: the route needs the session's token, which an <img src> cannot send. */
  /** `n` is 0 for the first picture, 1 and on for the later screenshots of a long chat. */
  image: (id, n = 0) => api.get(`/buyer-cards/${id}/image`, { params: n ? { n } : undefined, responseType: 'blob', feedback: false }).then((r) => r.data),
  upload: ({ file, caption }) => {
    const form = new FormData();
    form.append('image', file);
    if (caption) form.append('caption', caption);
    return api.post('/buyer-cards', form).then(unwrap);
  },
  confirm: ({ id, ...fields }) => api.post(`/buyer-cards/${id}/confirm`, fields).then(unwrap),
  discard: (id) => api.post(`/buyer-cards/${id}/discard`).then(unwrap),
};

/**
 * Department tasks about an enquiry: the buttons and the twelve stages (`catalogue`), what has
 * been asked on one enquiry (`list`, with its stage and stage history), and sending one.
 */
export const handoffs = {
  catalogue: () => api.get('/handoffs').then(unwrap),
  list: (id) => api.get(`/enquiries/${id}/handoffs`).then((response) => response.data),
  send: ({ id, ...payload }) => api.post(`/enquiries/${id}/handoffs`, payload).then(unwrap),
  /** What a department task's form is filled from — the enquiry's models and parts, the buyer, the order. */
  prefill: (id) => api.get(`/enquiries/${id}/handoffs/prefill`).then(unwrap),
  /** The PDF sent with a task, right after it is raised. */
  attach: ({ id, taskId, file }) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/enquiries/${id}/handoffs/${taskId}/attachment`, form).then(unwrap);
  },
};

/** Department dashboards: one department's (`mine` for your own), and Admin's view of all ten. */
export const departments = {
  dashboard: (key = 'mine') => api.get(`/departments/${key}/dashboard`).then(unwrap),
  /** The SO team's desk at a glance: readiness, size, buyer, duplicates, clarifications, the week's bookings [components/SoDesk.jsx]. */
  soDesk: () => api.get('/departments/order_confirmation/so-desk').then(unwrap),
  overview: () => api.get('/departments/overview').then(unwrap),
};

/**
 * The overview dashboard [pages/OverviewDashboard.jsx]: the figures and new enquiries, the
 * department tasks this person follows, and the customer / party master — each the reader's own.
 */
export const overview = {
  summary: () => api.get('/dashboard/overview').then(unwrap),
  /** `department` (Admin: any) and `state` — open, done or all. */
  tasks: (params) => api.get('/dashboard/tasks', { params }).then(unwrap),
  parties: (params) => api.get('/dashboard/parties', { params }).then(unwrap),
  /** Today's actions beside the customer list: open customer follow-ups and enquiries due by tonight. */
  followUps: (params) => api.get('/dashboard/follow-ups', { params }).then(unwrap),
};

export const enquiries = {
  /** Who is holding enquiries, for the owner filter. Scoped like the list itself. */
  owners: () => api.get('/enquiries/owners').then(unwrap),
  list: (params) => api.get('/enquiries', { params }).then(listed),
  get: (id) => api.get(`/enquiries/${id}`).then(unwrap),
  /** Previous and next in the list it was opened from (that list's filters and sort), and where it stands. */
  neighbours: (id, params) => api.get(`/enquiries/${id}/neighbours`, { params, feedback: false }).then(unwrap),
  /** Admin: what deleting the enquiry would take — its tasks, samples, quotations — and what stops it. */
  deletion: (id) => api.get(`/enquiries/${id}/deletion`).then(unwrap),
  /** Admin: what closing the enquiry would close — its open tasks, money cases kept open, samples stopped. */
  closing: (id) => api.get(`/enquiries/${id}/closing`).then(unwrap),
  /* Admin closes an enquiry and records how it ended — dispatched, completed, cancelled [server: enquiryClosure.service]. */
  closeOutcomes: () => api.get('/enquiry-close-outcomes').then(unwrap),
  closeOut: ({ id, ...payload }) => api.post(`/enquiries/${id}/close-out`, payload).then(unwrap),
  /** Admin deletes the enquiry and every task on it [server: deletion.service]. */
  remove: ({ id, reason }) => api.delete(`/enquiries/${id}`, { data: reason ? { reason } : {}, feedback: false }).then(unwrap),
  create: (payload) => api.post('/enquiries', payload).then(unwrap),
  createGroup: (payload) => api.post('/enquiries/group', payload).then(unwrap),
  /**
   * A prospect's enquiry made a customer's: `{ customer }` links one already on the register,
   * anything else is the new customer's form. The whole conversation moves with it.
   */
  convert: ({ id, ...payload }) => api.post(`/enquiries/${id}/customer`, payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/enquiries/${id}`, payload).then(unwrap),
  setStatus: ({ id, ...payload }) => api.post(`/enquiries/${id}/status`, payload).then(unwrap),
  /**
   * What can be done to this enquiry from where it is, and doing one.
   *
   * The action carries the stage move, the follow-up it implies and the handover to whichever
   * department picks the work up — so the screen offers verbs rather than a list of stages.
   */
  actions: (id) => api.get(`/enquiries/${id}/actions`).then(unwrap),
  act: ({ id, ...payload }) => api.post(`/enquiries/${id}/actions`, payload).then(unwrap),
  promoteToMould: ({ id, ...payload }) =>
    api.post(`/enquiries/${id}/promote-mould`, payload).then(unwrap),
  pipeline: () => api.get('/enquiries/pipeline').then(unwrap),
  /** The funnel as columns you can work in, rather than a strip of counts you can only read. */
  board: (params) => api.get('/enquiries/board', { params }).then(boarded),
  /** Calls, WhatsApps, emails, visits and meetings logged on an enquiry — and the list of them. */
  logActivity: ({ id, ...payload }) => api.post(`/enquiries/${id}/activities`, payload).then(unwrap),
  /** The conversation with the buyer — the owner's only; `meta.mayRead` says whether it is yours. */
  messages: (id) => api.get(`/enquiries/${id}/messages`).then((response) => response.data),
  /** WhatsApp from the company number, or email from the company mail: `{ channel, subject?, body }`. */
  sendMessage: ({ id, ...payload }) => api.post(`/enquiries/${id}/messages`, payload).then(unwrap),
  /** The papers to attach to a message: quote, enquiry and sample details, SO, invoice, dispatch details, LR. */
  attachables: (id) => api.get(`/enquiries/${id}/attachables`).then((response) => response.data),
  /** Every paper on the enquiry, by section — the Documents section [server: enquiryDocuments `documentsFor`]; `meta.mayEmail`, `meta.buyer`. */
  papers: (id) => api.get(`/enquiries/${id}/papers`).then((response) => response.data),
  /** One paper's bytes, to open in a tab or save — the route needs the session's token. */
  paperBlob: ({ id, type, docId }) => api.get(`/enquiries/${id}/papers/${type}/${docId}`, { responseType: 'blob' }).then((response) => response.data),
  /** Marketing's own status for the enquiry; two of them also start work (see MARKETING_STATUSES). */
  setMarketingStatus: ({ id, ...payload }) =>
    api.post(`/enquiries/${id}/marketing-status`, payload).then((response) => response.data),
  /** Everything that happened on the enquiry, newest first. */
  timeline: (id) => api.get(`/enquiries/${id}/timeline`).then(unwrap),
  activities: (params) => api.get('/enquiries/activities', { params }).then(listed),
  activityTypes: () => api.get('/enquiries/activity-types').then(unwrap),
  /** Handing the enquiry to another marketing person: who it may go to, and doing it. */
  delegateTargets: (id) => api.get(`/enquiries/${id}/delegate`).then((response) => response.data),
  delegate: ({ id, ...payload }) => api.post(`/enquiries/${id}/delegate`, payload).then(unwrap),
  /** "Save & Mark as Checked": the captured details corrected, and the enquiry marked as read through. */
  check: ({ id, ...payload }) => api.post(`/enquiries/${id}/check`, payload).then(unwrap),
  /** The expected delivery date, set by marketing on the enquiry; the departments working to it hear it. */
  setEdd: ({ id, ...payload }) => api.post(`/enquiries/${id}/edd`, payload, { feedback: false }).then(unwrap),
  /** Marketing's final EDD, model by model; every task working to it is told. */
  setModelEdds: ({ id, ...payload }) => api.post(`/enquiries/${id}/edd/models`, payload, { feedback: false }).then(unwrap),
  /** Each model as it is ready (`by_model`), or all together (`together`). */
  setDispatchPlan: ({ id, ...payload }) => api.post(`/enquiries/${id}/dispatch-plan`, payload, { feedback: false }).then(unwrap),
  /** The picture the enquiry was read from, or null when it was typed in. */
  source: (id) => api.get(`/enquiries/${id}/source`, { feedback: false }).then(unwrap),
  /** That picture, as a blob — the route needs the session's token. */
  sourceImage: (id, n = 0) => api.get(`/enquiries/${id}/source/image`, { params: n ? { n } : undefined, responseType: 'blob', feedback: false }).then((r) => r.data),
};

/**
 * The enquiry's screenshots on a task [server: routes/enquiryShots.routes.js] — shown once forwarded
 * to it; forwarded later by the enquiry's marketing person or Admin.
 */
export const taskShots = {
  of: (id) => api.get(`/workspace/todos/${id}/screenshots`, { feedback: false }).then(unwrap),
  image: (id, n = 0) => api.get(`/workspace/todos/${id}/screenshots/image`, { params: n ? { n } : undefined, responseType: 'blob', feedback: false }).then((r) => r.data),
  forward: (id) => api.post(`/workspace/todos/${id}/screenshots/forward`).then(unwrap),
};

/**
 * Phase 4: sales orders [§12-13].
 *
 * An order comes back with its value redacted for anyone who may not see what the customer
 * agreed — production, quality and despatch get the model, the quantity and the date — and
 * carries `valueHidden` so the screen can say why the money is missing rather than looking
 * broken.
 *
 * `get` keeps the whole envelope rather than unwrapping to `data`, because the §13 checklist
 * travels beside the order: what the eight checks are, which are ticked and what each means is
 * the server's list, so adding a ninth needs no second edit here.
 */
export const orders = {
  list: (params) => api.get('/orders', { params }).then(listed),
  get: (id) => api.get(`/orders/${id}`).then((response) => response.data),
  create: (payload) => api.post('/orders', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/orders/${id}`, payload).then(unwrap),
  /** Ticking, or un-ticking, one of §13's eight. Keeps the envelope: it carries what is left. */
  setCheck: ({ id, ...payload }) => api.post(`/orders/${id}/checks`, payload).then((r) => r.data),
  /** What can be done from here, and doing one — verbs rather than a ladder of fourteen. */
  actions: (id) => api.get(`/orders/${id}/actions`).then(unwrap),
  act: ({ id, ...payload }) => api.post(`/orders/${id}/actions`, payload).then(unwrap),
  /* One click: the checks still open confirmed, and the order released — with its checklist back [server: applyOrderAction `confirmAll`]. */
  release: ({ id, ...payload }) => api.post(`/orders/${id}/actions`, { ...payload, action: 'release', confirmAll: true }).then((r) => r.data),
  /** The draft the SO upload made, with its review: who verified or confirmed it, who still must [server: soDraftReview.service]. Keeps the envelope (`data`, `review`). */
  draft: (id) => api.get(`/orders/${id}/draft`).then((r) => r.data),
  /** The SO team's verification of the draft; marketing's or Admin's confirmation. Keeps the envelope (`data`, `review`, `outcome`). */
  verifyDraft: ({ id, ...payload }) => api.post(`/orders/${id}/draft/verify`, payload).then((r) => r.data),
  confirmDraft: ({ id, ...payload }) => api.post(`/orders/${id}/draft/confirm`, payload).then((r) => r.data),
  /** Where the order stands against its payment terms, before production and before dispatch. */
  payment: (id) => api.get(`/orders/${id}/payment`).then(unwrap),
  /** Admin lets production or dispatch go on before the money is in: `{ stage, reason }`. */
  waivePayment: ({ id, ...payload }) => api.post(`/orders/${id}/payment-waiver`, payload).then(unwrap),
  /** What new payment terms would do, before they are saved: `{ needsDecision, sendsNow, message, … }`. */
  termsPreview: ({ id, terms }) => api.get(`/orders/${id}/payment-terms`, { params: { terms } }).then(unwrap),
  /** New payment terms — `decision` 'hold' | 'keep' when it is in production and the advance is not in. Keeps the envelope (`said`, `held`, `released`). */
  changeTerms: ({ id, ...payload }) => api.post(`/orders/${id}/payment-terms`, payload).then((r) => r.data),
  /** New pieces on the lines, after release too: `{ lines: [{ _id, quantity }], note }`. Keeps the envelope (`said`). */
  changeQuantities: ({ id, ...payload }) => api.post(`/orders/${id}/quantities`, payload).then((r) => r.data),
  /** The customer's own paperwork. Multipart, so it goes as a form rather than JSON. */
  setPo: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.put(`/orders/${id}/po`, form).then(unwrap);
  },
  /**
   * What marketing is asking the plant to pull forward, and why [§29].
   *
   * Its own door rather than part of `update`, because an order can only be edited before it is
   * released and this matters most after — when the job is on a press and the buyer has rung.
   */
  setPriority: ({ id, ...payload }) => api.post(`/orders/${id}/priority`, payload).then(unwrap),
  /**
   * A new delivery date the buyer has agreed to [§25].
   *
   * Per line, because two models on one PO are promised separately. The only thing that may move
   * a line's deadline — the plant's own `expectedCompletion` is a forecast and deliberately
   * cannot, which is the whole point of this door existing.
   */
  /** A line's print reference — words and, if given, the artwork — editable after release too. */
  setPrintReference: ({ id, lineId, text, file, removeFile }) => {
    const form = new FormData();
    form.append('text', text || '');
    if (file) form.append('file', file);
    if (removeFile) form.append('removeFile', 'true');
    return api.put(`/orders/${id}/lines/${lineId}/print-reference`, form).then(unwrap);
  },
  rePromise: ({ id, lineId, ...payload }) =>
    api.post(`/orders/${id}/lines/${lineId}/promise`, payload).then(unwrap),
  /** An accepted quotation becoming an order. Nothing is retyped — see the controller. */
  fromQuotation: ({ id, ...payload }) => api.post(`/quotations/${id}/order`, payload).then(unwrap),
  board: (params) => api.get('/orders/board', { params }).then(boarded),
};

/**
 * Production status [§14-17]: how far each order line has got.
 *
 * The unit is the line, so `list` returns one row per line across every released order rather
 * than a list of orders — the filters are about the line, and a screen that fetched orders and
 * filtered lines in the browser would page by order and show the wrong number of rows.
 *
 * `list` keeps the envelope: the counts of what is open, late and held travel with the rows,
 * and a screen that recounted them would be a second implementation of what "late" means.
 */
/**
 * Quality [§15]: what was inspected, what was found, and what it cost.
 *
 * `onOrder` keeps the whole envelope rather than unwrapping to `data`, because the reply carries
 * two different things the order screen needs together — the history of what happened, and the
 * standing verdict per line, which is what is true *now*. A screen that fetched them separately
 * could show a verdict that disagrees with the inspection printed under it.
 */
export const quality = {
  /** The defect list, stages and verdicts — so a form cannot invent a defect the reports lack. */
  options: () => api.get('/quality/options').then(unwrap),
  list: (params) => api.get('/quality', { params }).then(listed),
  onOrder: (orderId) => api.get(`/orders/${orderId}/inspections`).then((response) => response.data),
  record: ({ orderId, ...payload }) =>
    api.post(`/orders/${orderId}/inspections`, payload).then((response) => response.data),
  /** Which tool, which defect, which resin, and what the scrap cost. */
  report: (params) => api.get('/quality/report', { params }).then((response) => response.data),
  /** Consignments sent despite the warning. The report that makes a soft gate honest. */
  overrides: (params) => api.get('/quality/overrides', { params }).then((response) => response.data),
};

/**
 * Payments [§20, §25] — a chase, not a ledger.
 *
 * Two departments work these and the split is deliberate. **Reading and following up** are on
 * the payments read grant, which the follow-up team and marketing both hold: the buyer knows
 * their marketing person and takes their call, so a chase only accounts could write is a chase
 * where marketing rings anyway and nobody records it.
 *
 * **A receipt needs write**, and that is not a status distinction — it is a claim about a bank
 * account, and the person who can check the bank account should be the one making it. Marketing
 * hearing "we paid Tuesday" logs a follow-up, which is what it is: something they were told.
 *
 * `get` keeps the envelope because the reply carries two things the screen needs together: this
 * one invoice, and the *order's* whole position with advances netted off. The number a buyer
 * quotes back on the phone is what they owe on the order, not on one document.
 */
export const payments = {
  list: (params) => api.get('/payments', { params }).then((response) => response.data),
  /**
   * The chase as a day's work, grouped by which conversation it is: a broken promise, an
   * overdue nobody has rung, the cheap call before it is late, and what is promised and still
   * ahead. One reply, so the screen cannot render half of itself.
   */
  day: () => api.get('/payments/day').then((response) => response.data),
  get: (id) => api.get(`/payments/${id}`).then((response) => response.data),
  /** What they said, and what they promised. Either department may log one. */
  followUp: ({ id, ...payload }) => api.post(`/payments/${id}/follow-ups`, payload).then(unwrap),
  /** The payment statuses (TPCF and the rest) and ways of reaching a buyer, as the server lists them. */
  followUpOptions: () => api.get('/payments/follow-up-options').then(unwrap),
  /** Who to speak to about the money — accounts keeps it. */
  setContact: ({ id, ...payload }) => api.put(`/payments/${id}/contact`, payload).then(unwrap),
  /** Money in — Accounts, Payment Collection or PRT; only Accounts' counts at the payment gate until confirmed. */
  receipt: ({ id, ...payload }) => api.post(`/payments/${id}/receipts`, payload).then(unwrap),
  /** The buyer's marketing person enters a payment the buyer made — logged, for Accounts to confirm [server: `ownerMayLogReceipt`]. */
  ownerReceipt: ({ id, ...payload }) => api.post(`/payments/${id}/owner-receipts`, payload).then(unwrap),
  /** Accounts has seen a logged payment in the bank — with the bank line: UTR, amount, day credited, account, remark. */
  confirmReceipt: ({ id, receiptId, ...bankLine }) => api.post(`/payments/${id}/receipts/${receiptId}/confirm`, bankLine).then(unwrap),
  /**
   * Accounts did not find a logged payment in the bank — which of the reasons (not received yet,
   * UTR / amount mismatch, cheque bounced) and a note; the task it came from reopens and its people are told.
   */
  rejectReceipt: ({ id, receiptId, reasonKey, reason }) => api.post(`/payments/${id}/receipts/${receiptId}/reject`, { reasonKey, ...(reason ? { reason } : {}) }).then(unwrap),
  /** The money came after all: Accounts confirms a payment marked Not in bank on that same entry, with the bank line. */
  confirmLate: ({ id, receiptId, ...bankLine }) => api.post(`/payments/${id}/rejected/${receiptId}/confirm`, bankLine).then(unwrap),
  /** Disputed or on hold, and clearing it again. Both stop the escalation ladder. */
  judgement: ({ id, ...payload }) => api.post(`/payments/${id}/judgement`, payload).then(unwrap),
  /** The advance a buyer owes before anything is made, against the order it belongs to. */
  raiseAdvance: ({ orderId, ...payload }) =>
    api.post(`/orders/${orderId}/advance`, payload).then(unwrap),
};

export const production = {
  list: (params) => api.get('/production', { params }).then((response) => response.data),
  /** The queue in EDD order with the other teams beside each row — `{ data, meta }`, read by every department. */
  queue: () => api.get('/production/queue').then((response) => response.data),
  /** Printing's or Assembly's queue in EDD order, with where the goods are model by model — `{ data, meta }`. */
  teamQueue: (team) => api.get(`/production/queue/${team}`).then((response) => response.data),
  /** The orders in danger of missing marketing's EDD, worst first — `{ data, meta }` [server: deliveryRisk.service]. */
  atRisk: () => api.get('/production/at-risk', { feedback: false }).then((response) => response.data),
  /** One Production task worked whole: models, hand-overs, EDD, work orders and the teams after it. */
  workflow: (taskId) => api.get(`/production/workflow/${taskId}`).then(unwrap),
  /**
   * The plant's front page: what to run next, with the reason on each row, and the questions
   * marketing is waiting on. Both in one reply so the screen cannot render half of itself.
   */
  day: () => api.get('/production/day').then((response) => response.data),
  /** The planning board: presses by day with their work orders, daily load, and what is not on a press. */
  plan: (params) => api.get('/production/plan', { params }).then(unwrap),
  /** The floor tablet's view: each press, its running job, its next work orders, any open call. */
  floor: () => api.get('/production/floor').then(unwrap),
  /** Every job's place in the Production, Printing and Assembly queues: `{ tasks: {id: place}, enquiries: {id: [place]} }`. */
  queuePlaces: () => api.get('/production/queue-places', { feedback: false }).then(unwrap),
  /** Today on the presses: each press, its run, the job next and whether its start has come; where task and floor disagree. */
  pressDay: () => api.get('/production/press-day').then(unwrap),
  /** On a work order: `confirm` it runs (`counterStart`), `hold` it a day (`reason`), `said-started`, `call-in` — `{ lines }`. */
  pressDayMove: ({ id, move, ...payload }) => api.post(`/production/press-day/${id}/${move}`, payload, { feedback: false }).then(unwrap),
  /** The shift change: the counter on each running press, and the pieces made — `{ lines }`. */
  shiftReadings: (payload) => api.post('/production/press-day/shift', payload, { feedback: false }).then(unwrap),
  /** What one shift hands the next: per press, runs, pieces, stops, problems; presses still called in. */
  shiftSummary: (params) => api.get('/production/shift-summary', { params }).then(unwrap),
  /** What the open work orders need from the stores, what is short, and what to buy. */
  shortages: () => api.get('/production/shortages').then(unwrap),
  /** A press's queue light to dark — `{ before, after }` colour changes. */
  sequenceByColour: (machineId) => api.post(`/production/plan/${machineId}/sequence-by-colour`).then(unwrap),
  /** Every press ranked for one work order, lowest score best: `{ choices, cannot, sized, why }`. */
  choices: (workOrderId) => api.get(`/production/plan/choices/${workOrderId}`, { feedback: false }).then(unwrap),
  /** A Production task's press step, model by model — `{ on: false }` while floor planning is off. */
  taskPlan: (taskId) => api.get(`/production/task-plan/${taskId}`).then(unwrap),
  /** One model of the task put on a press; answers the task's press step again. */
  placeTaskModel: ({ taskId, model, machine }) => api.post(`/production/task-plan/${taskId}/place`, { model, machine }, { feedback: false }).then(unwrap),
  /** The auto-planner's proposals confirmed by the in charge — all, or `models`; answers the press step with `confirmed`, `failed`. */
  confirmTaskPlan: ({ taskId, models }) => api.post(`/production/task-plan/${taskId}/confirm`, models?.length ? { models } : {}, { feedback: false }).then(unwrap),
  /** The planner proposes again for the task's models not on a press. */
  proposeTaskPlan: (taskId) => api.post(`/production/task-plan/${taskId}/propose`, {}, { feedback: false }).then(unwrap),
  /** How often the in charge confirmed the planner as proposed: `{ accepted, changed, manual, agreement, days }`. */
  plannerStats: () => api.get('/production/planner-stats', { feedback: false }).then(unwrap),
  /** Traded models on Production tasks — bought in, not moulded: `{ rows, counts, late }`; `status: 'all'` for closed too. */
  trading: (params) => api.get('/production/trading', { params }).then(unwrap),
  /** A traded model moved: ordered (with `expectedOn`), part received / received (with `receivedQty`), or cancelled (with `note`). */
  updateTrade: ({ id, ...body }) => api.patch(`/production/trading/${id}`, body, { feedback: false }).then(unwrap),
  /** Whether a mould can go on a press: `{ ok, blocks, warnings }`. */
  fit: (params) => api.get('/production/fit', { params }).then(unwrap),
  /** OEE for a span of days, by press, mould, shift and day, with the losses behind it. */
  oee: (params) => api.get('/production/oee', { params }).then(unwrap),
  /** A suggested schedule: each press's queue, the reason for each job, and the moves to apply. */
  suggestPlan: (body = {}) => api.post('/production/plan/suggest', body).then(unwrap),
  /** Applies a suggestion's moves; a work order changed since is skipped and said. */
  applyPlan: (moves) => api.post('/production/plan/apply', { moves }, { feedback: false }).then(unwrap),
  /** Presses and moulds most likely to stop soon, with the reasons. */
  maintenanceRisk: () => api.get('/production/maintenance-risk').then(unwrap),
  /** Each resin and part: weekly use, weeks of cover, run-out and order-by days. */
  purchaseForecast: (params) => api.get('/production/purchase-forecast', { params }).then(unwrap),
  /** Press readings sent over WhatsApp, newest first. */
  floorMessages: () => api.get('/production/floor-messages').then(unwrap),
  /** A question answered from the plant's own figures. */
  ask: (question) => api.post('/production/ask', { question }, { feedback: false }).then(unwrap),
  statuses: () => api.get('/production/statuses').then(unwrap),
  /** What the plant did to one line. The figures and the status go through one door. */
  record: ({ orderId, lineId, ...payload }) =>
    api.patch(`/orders/${orderId}/lines/${lineId}/production`, payload).then((r) => r.data),
};

/**
 * Questions asked against an order, and the answers they are waiting for.
 *
 * All on the orders *read* grant, which is the point: marketing holds orders at read and is
 * who asks. Nothing here changes an order.
 *
 * `list` keeps the envelope — the counts of what is open and what is overdue travel with the
 * rows, and a panel that had to recount them would be a second implementation of the rule.
 */
export const orderQueries = {
  list: (orderId) => api.get(`/orders/${orderId}/queries`).then((response) => response.data),
  raise: ({ orderId, ...payload }) => api.post(`/orders/${orderId}/queries`, payload).then(unwrap),
  answer: ({ orderId, queryId, ...payload }) =>
    api.post(`/orders/${orderId}/queries/${queryId}/answers`, payload).then(unwrap),
  close: ({ orderId, queryId, ...payload }) =>
    api.post(`/orders/${orderId}/queries/${queryId}/close`, payload).then(unwrap),
  /** What my department is being asked, across every order. Defaults to the caller's own. */
  queue: (params) => api.get('/order-queries', { params }).then(listed),
};

/**
 * Orders the floor has stopped on.
 *
 * The mirror of an order's `priority`, raised from the other end: marketing pulls an order
 * forward, and this is how production and despatch say one cannot move. Unlike a query it is
 * addressed to nobody, so `feed` is not narrowed by department — every day screen reads the
 * same list, scoped only by the orders the reader may already see.
 *
 * `feed` and `onOrder` keep their envelopes because the counts travel with the rows, and a
 * screen totalling them again would disagree with the one that did not.
 */
export const escalations = {
  feed: (params) => api.get('/escalations', { params }).then(listed),
  options: () => api.get('/escalations/options').then(unwrap),
  onOrder: (orderId) => api.get(`/orders/${orderId}/escalations`).then((response) => response.data),
  raise: ({ orderId, ...payload }) => api.post(`/orders/${orderId}/escalations`, payload).then(unwrap),
  update: ({ id, ...payload }) => api.post(`/escalations/${id}/updates`, payload).then(unwrap),
  resolve: ({ id, ...payload }) => api.post(`/escalations/${id}/resolve`, payload).then(unwrap),
};

/**
 * Dispatch [§18-19]: what is on a lorry, and what is still free to put on one.
 *
 * `ready` is despatch's own queue rather than a list of consignments — one row per order line
 * with what is packed, what other consignments are already holding and what is left. It keeps
 * its envelope because the "why is only 20,000 free when 30,000 are packed" answer travels
 * with the rows, and a screen that worked it out again would be a second implementation of the
 * reservation.
 *
 * `onOrder` is the tracker panel, and it is on the **orders** grant rather than this one: the
 * question "where are my customer's goods" belongs to whoever owns the order, and §19 is
 * written for exactly the people who cannot load a lorry themselves.
 */
export const dispatches = {
  list: (params) => api.get('/dispatches', { params }).then((response) => response.data),
  get: (id) => api.get(`/dispatches/${id}`).then((response) => response.data),
  create: (payload) => api.post('/dispatches', payload).then((response) => response.data),
  update: ({ id, ...payload }) => api.patch(`/dispatches/${id}`, payload).then((r) => r.data),
  actions: (id) => api.get(`/dispatches/${id}/actions`).then(unwrap),
  act: ({ id, ...payload }) => api.post(`/dispatches/${id}/actions`, payload).then((r) => r.data),
  board: (params) => api.get('/dispatches/board', { params }).then(boarded),
  /** What is free to send today, across every released order. */
  ready: (params) => api.get('/dispatches/ready', { params }).then((response) => response.data),
  /**
   * Despatch's front page: what to move today, what is packed with nothing claiming it, and the
   * questions marketing is waiting on. One reply, so the screen cannot render half of itself.
   */
  day: () => api.get('/dispatches/day').then((response) => response.data),
  /** The tracker panel: the consignments on one order, and the stock behind them. */
  onOrder: (orderId) => api.get(`/orders/${orderId}/dispatches`).then((response) => response.data),
  /**
   * What the customer was actually told, and why they need it then.
   *
   * Marketing's to set — it is a fact about a conversation the yard was not on. A null date
   * clears it and hands lateness back to the plant's own estimate.
   */
  promise: ({ id, ...payload }) => api.put(`/dispatches/${id}/promise`, payload).then(unwrap),
  /** Answering whoever flagged this consignment, on the to-do list they already read. */
  tellMarketing: ({ id, note }) =>
    api.post(`/dispatches/${id}/tell-marketing`, { note }).then(unwrap),
  /** The signed delivery note coming back. Multipart, so it goes as a form rather than JSON. */
  setPod: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.put(`/dispatches/${id}/pod`, form).then(unwrap);
  },
};

/**
 * Quotations, with their costing on their lines [§7, §9, §10].
 *
 * A quotation comes back redacted for anyone without `pricing: write` — the cost, the margin and
 * the minimum are the Quotation department's and Admin's [§8] — and carries `costingHidden` so
 * the screen can say why it is thin rather than looking broken.
 */
export const quotations = {
  list: (params) => api.get('/quotations', { params }).then(listed),
  /** Costing one line — the Quotation department and Admin. The calculated price is never posted. */
  cost: ({ id, lineId, ...payload }) => api.patch(`/quotations/${id}/lines/${lineId}/cost`, payload).then(unwrap),
  /** Admin signs off, or refuses, a price under its line's minimum [§9]. */
  decide: ({ id, lineId, ...payload }) => api.post(`/quotations/${id}/lines/${lineId}/decision`, payload).then(unwrap),
  /** What this mould in this material was quoted at before: `{ same, similar }` — same hook and clips first. */
  previous: (params) => api.get('/quotations/previous', { params, feedback: false }).then(unwrap),
  get: (id) => api.get(`/quotations/${id}`).then(unwrap),
  create: (payload) => api.post('/quotations', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/quotations/${id}`, payload).then(unwrap),
  /** A new price, keeping the old one [§10]. */
  revise: ({ id, ...payload }) => api.post(`/quotations/${id}/revisions`, payload).then(unwrap),
  /** Putting it in front of the customer — where §9's gate applies. */
  send: ({ id, ...payload }) => api.post(`/quotations/${id}/send`, payload).then(unwrap),
  /** The email and WhatsApp message as they would go, for the sender to edit first. */
  sendPreview: (id) => api.get(`/quotations/${id}/send-preview`).then(unwrap),
  /** Sends what was edited. The dialog reports each channel itself, so no generic toast. */
  deliver: ({ id, ...payload }) =>
    api
      .post(`/quotations/${id}/send`, payload, { feedback: false })
      .then((response) => ({ quotation: response.data.data, deliveries: response.data.deliveries || [] })),
  respond: ({ id, ...payload }) => api.post(`/quotations/${id}/response`, payload).then(unwrap),
  /**
   * The document itself, as a blob.
   *
   * Fetched rather than linked, because the route needs the session's bearer token and an
   * `<iframe src>` cannot carry one. The caller owns the object URL it makes from this and is
   * responsible for revoking it — an un-revoked blob URL holds the whole PDF in memory for the
   * life of the tab.
   */
  pdf: (id) => api.get(`/quotations/${id}/pdf`, { responseType: 'blob' }).then((r) => r.data),
  /** The same quote as an Excel sheet, laid out as the plant's 26-27 Quote tab, with the model photos. */
  xlsx: (id) => api.get(`/quotations/${id}/xlsx`, { responseType: 'blob' }).then((r) => r.data),
  /** The costing register as Excel — one row per model quoted in the dates, with its costing. Admin and Quotation only. */
  register: (params) => api.get('/quotations/register.xlsx', { params, responseType: 'blob' }).then((r) => r.data),
  /** Where this year's and next year's quote sequences stand. */
  numbering: () => api.get('/quotations/numbering').then(unwrap),
  /** Where a sequence carries on from — administrators only, and never onto a number in use. */
  setNumbering: (payload) => api.put('/quotations/numbering', payload).then(unwrap),
};

/** Phase 2: sample requests, from the enquiry that raised one to the customer's answer. */
export const samples = {
  list: (params) => api.get('/samples', { params }).then(listed),
  /**
   * The bench's day: what has just come in, what is late, and what each open one needs next.
   *
   * A different question from `/samples/dashboard`, which answers how the team is doing over a
   * month. This answers what to pick up in the next hour, so it keeps its envelope — the counts
   * travel with the rows rather than being recounted on screen.
   */
  day: () => api.get('/samples/day').then((response) => response.data),
  /** The sampling department's work queue: rows, tiles and the six statuses the team uses. */
  queue: () => api.get('/samples/queue').then(unwrap),
  /** The sample team closing its task; a reason when the sample never went out (it cancels). */
  closeTask: ({ id, note }) => api.post(`/samples/${id}/close-task`, { note }).then(unwrap),
  get: (id) => api.get(`/samples/${id}`).then(unwrap),
  create: (payload) => api.post('/samples', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/samples/${id}`, payload).then(unwrap),
  assign: ({ id, ...payload }) => api.post(`/samples/${id}/assign`, payload).then(unwrap),
  setStatus: ({ id, ...payload }) => api.post(`/samples/${id}/status`, payload).then(unwrap),
  /** Courier, tracking number, date and quantity — recorded whenever they are known. */
  setDispatchDetails: ({ id, ...payload }) =>
    api.patch(`/samples/${id}/dispatch-details`, payload).then(unwrap),
  /** What the customer said. On marketing's grant, not the sample team's. */
  recordFeedback: ({ id, ...payload }) => api.post(`/samples/${id}/feedback`, payload).then(unwrap),
  resample: ({ id, ...payload }) => api.post(`/samples/${id}/resample`, payload).then(unwrap),
  /** Marketing's answer to Not available: wait, change the spec, or cancel [server: decideNotAvailable]. */
  decideNotAvailable: ({ id, ...payload }) => api.post(`/samples/${id}/not-available`, payload).then(unwrap),
  /** Attaches a request raised before its enquiry existed. */
  linkEnquiry: ({ id, enquiry }) => api.post(`/samples/${id}/link-enquiry`, { enquiry }).then(unwrap),
  /** Names the buyer on a request raised for nobody — a counter job, or a trial gone real. */
  linkCustomer: ({ id, customer }) =>
    api.post(`/samples/${id}/link-customer`, { customer }).then(unwrap),
  pipeline: () => api.get('/samples/pipeline').then(unwrap),
  /** The bench as columns. The four outcome columns are drawn but refuse a dropped card. */
  board: (params) => api.get('/samples/board', { params }).then(boarded),
  /**
   * Samples nobody is working on. Separate from `?overdue=true`, which asks whether a date
   * has passed — this asks whether anyone has touched it, and catches the sample quietly on
   * its way to being overdue while there is still time to do something about it.
   */
  anomalies: () => api.get('/samples/anomalies').then((response) => response.data),
  dashboard: () => api.get('/samples/dashboard').then(unwrap),
  analytics: (params) => api.get('/samples/analytics', { params }).then(unwrap),

  /** Outbound customer updates [§42]: the draft, the send, and everything already sent. */
  messagePreview: ({ id, event }) =>
    api.get(`/samples/${id}/customer-message/preview`, { params: { event } }).then(unwrap),
  sendMessage: ({ id, ...payload }) =>
    api.post(`/samples/${id}/customer-message`, payload).then(unwrap),
  messages: (id) => api.get(`/samples/${id}/customer-messages`).then(unwrap),

  /** The working record: notes, photos and comments on either. Paged — a feed, not a table. */
  logs: ({ id, ...params }) => api.get(`/samples/${id}/logs`, { params }).then(listed),
  addLog: ({ id, body, photo }) => {
    // Multipart only when there is a file; a plain note stays a JSON post.
    if (!photo) return api.post(`/samples/${id}/logs`, { body }).then(unwrap);

    const form = new FormData();
    if (body) form.append('body', body);
    form.append('photo', photo);
    return api.post(`/samples/${id}/logs`, form).then(unwrap);
  },
  /*
   * Handed to the buyer without a courier: by the marketer on a visit, or at reception
   * [server: sample.controller `handOverSample`]. Multipart only with a photo.
   */
  handOver: ({ id, photo, ...fields }) => {
    const said = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== ''));
    if (!photo) return api.post(`/samples/${id}/hand-over`, said).then(unwrap);
    const form = new FormData();
    for (const [key, value] of Object.entries(said)) form.append(key, String(value));
    form.append('photo', photo);
    return api.post(`/samples/${id}/hand-over`, form).then(unwrap);
  },
  removeLog: ({ id, logId }) => api.delete(`/samples/${id}/logs/${logId}`).then(unwrap),
  addComment: ({ id, logId, body }) =>
    api.post(`/samples/${id}/logs/${logId}/comments`, { body }).then(unwrap),
  removeComment: ({ id, logId, commentId }) =>
    api.delete(`/samples/${id}/logs/${logId}/comments/${commentId}`).then(unwrap),

  setReferencePhoto: ({ id, photo }) => {
    const form = new FormData();
    form.append('photo', photo);
    return api.put(`/samples/${id}/reference-photo`, form).then(unwrap);
  },
  clearReferencePhoto: (id) => api.delete(`/samples/${id}/reference-photo`).then(unwrap),
  /*
   * The two pictures on each model row [server: sampleLog.controller `setItemPhoto`]: the finished
   * piece the bench photographs at Sample Ready, and the buyer's reference for that model.
   */
  setItemPhoto: ({ id, itemId, photo }) => {
    const form = new FormData();
    form.append('photo', photo);
    return api.put(`/samples/${id}/items/${itemId}/photo`, form).then(unwrap);
  },
  clearItemPhoto: ({ id, itemId }) => api.delete(`/samples/${id}/items/${itemId}/photo`).then(unwrap),
  /** The hand-over's photo, taken afterwards — added, or in place of the one it had. */
  setHandoverPhoto: ({ id, photo }) => {
    const form = new FormData();
    form.append('photo', photo);
    return api.put(`/samples/${id}/hand-over/photo`, form).then(unwrap);
  },
  setItemReferencePhoto: ({ id, itemId, photo }) => {
    const form = new FormData();
    form.append('photo', photo);
    return api.put(`/samples/${id}/items/${itemId}/reference-photo`, form).then(unwrap);
  },
  clearItemReferencePhoto: ({ id, itemId }) => api.delete(`/samples/${id}/items/${itemId}/reference-photo`).then(unwrap),
  /*
   * The model's readings of those pictures, suggest only [server: sampleVision.llm.js]: the courier
   * slip into the dispatch fields, a buyer's photo matched to the register, the finished piece checked.
   */
  readCourierCopy: (photo) => {
    const form = new FormData();
    form.append('photo', photo);
    return api.post('/samples/read-courier-copy', form).then(unwrap);
  },
  matchItemPhoto: ({ id, itemId, fresh }) => api.post(`/samples/${id}/items/${itemId}/match${fresh ? '?fresh=true' : ''}`).then(unwrap),
  pickMatchedModel: ({ id, itemId, ref }) => api.post(`/samples/${id}/items/${itemId}/pick-model`, { ref }).then(unwrap),
  checkItemPhoto: ({ id, itemId }) => api.post(`/samples/${id}/items/${itemId}/check`).then(unwrap),
  /** The sample rack as a stock list [server: sampleRack.controller]. */
  rack: () => api.get('/samples/rack').then((response) => response.data),
  setRack: (rows) => api.put('/samples/rack', { rows }).then(unwrap),
  removeRackLine: (lineId) => api.delete(`/samples/rack/${lineId}`).then(unwrap),
};

/** Per-department dashboards [§21-24]. */
export const dashboards = {
  marketing: () => api.get('/dashboard/marketing').then(unwrap),
};

/**
 * Ask Jarvis — one question, one answer, from the asker's own records.
 *
 * Stateless: no thread is sent, because each question stands on its own. An assistant whose
 * third answer depends on how it read the first is one nobody can retrace when it is wrong.
 */
export const jarvis = {
  ask: (message) => api.post('/jarvis/ask', { message }).then(unwrap),
};

/**
 * States and towns, suggested as somebody types one.
 *
 * The list exists for consistency rather than convenience: free text fills the database with
 * three spellings of Tiruppur, which is one town to the plant and three to every report that
 * groups by city.
 */
export const places = {
  states: (params) => api.get('/places/states', { params }).then(unwrap),
  cities: (params) => api.get('/places/cities', { params }).then(unwrap),
};

/** One search across everything [§32], grouped by record type. */
/**
 * Outside feeds [§41 by analogy]. Administrators only — reading this says nothing about the
 * pipeline and everything about the plumbing behind it.
 */
export const integrations = {
  indiamart: {
    status: () => api.get('/integrations/indiamart').then(unwrap),
    /** Spends one of a small number of API calls the whole plant shares — see the controller. */
    sync: () => api.post('/integrations/indiamart/sync').then(unwrap),
  },
};

export const search = (q) => api.get('/search', { params: { q } }).then(unwrap);

/** A stored file, fetched with the session's token rather than linked to directly. */
export const files = {
  blob: (key) => api.get(`/files/${key}`, { responseType: 'blob' }).then((response) => response.data),
};

/**
 * Documents on the records that carry them [§27] — a drawing, artwork, a signed approval.
 *
 * One shape for every collection, because the rule is the owning record's own access and only
 * the collection differs. `collection` is the URL segment: 'customers' or 'enquiries'.
 */
export const documents = {
  list: ({ collection, id }) => api.get(`/${collection}/${id}/documents`).then(unwrap),
  add: ({ collection, id, file, title }) => {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    return api.post(`/${collection}/${id}/documents`, form).then(unwrap);
  },
  remove: ({ collection, id, documentId }) =>
    api.delete(`/${collection}/${id}/documents/${documentId}`).then(unwrap),
};

/** Who changed what, and when. Gated on the record, so this 404s exactly where the record does. */
export const history = ({ model, id }) => api.get(`/history/${model}/${id}`).then(unwrap);

/** Moving a batch of records to another owner. Administration only, server-side. */
export const bulk = {
  reassign: ({ collection, ids, assignTo }) =>
    api.post(`/bulk/${collection}/reassign`, { ids, assignTo }).then(unwrap),
};

/**
 * Saves a file the browser cannot simply be pointed at.
 *
 * An export needs the session's token and an `<a href>` carries none, so it goes through the
 * same client as everything else and reaches the browser as a blob. The name comes from the
 * server's Content-Disposition rather than being invented here, so the date stamp on the file
 * is the one the server put on it.
 */
async function save(path, params, fallbackName) {
  const response = await api.get(path, { params, responseType: 'blob' });

  const disposition = response.headers['content-disposition'] || '';
  const named = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);

  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = named ? decodeURIComponent(named[1]) : fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  // Released on a later tick: revoking it synchronously can beat the download starting.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/**
 * The list on screen, as a spreadsheet [§34].
 *
 * Each takes the same filters as its list endpoint, so the file is what the screen is showing
 * rather than a second query that drifts from it. Exporting "overdue follow-ups" and getting
 * every enquiry would be worse than having no export at all, because the file looks right.
 */
/**
 * The trading master: bought-in items and what we pay for them. The price comes back only to
 * the Quotation department and Admin; everyone else gets the item with `priceHidden`.
 */
export const tradedItems = {
  list: (params) => api.get('/traded-items', { params }).then(listed),
  get: (id) => api.get(`/traded-items/${id}`).then(unwrap),
  create: (payload) => api.post('/traded-items', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/traded-items/${id}`, payload).then(unwrap),
  /** The piece's photo, as on the mould register. Multipart. */
  setPhoto: (id, file) => {
    const form = new FormData();
    form.append('photo', file);
    return api.put(`/traded-items/${id}/photo`, form).then(unwrap);
  },
  /** Admin: refused while a quotation is costed on it — mark it no longer bought then. */
  remove: (id) => api.delete(`/traded-items/${id}`).then(unwrap),
  /** An Excel/CSV upload: `commit: false` answers the preview, `true` writes it. */
  importSheet: ({ file, commit }) => {
    const form = new FormData();
    form.append('file', file);
    if (commit) form.append('commit', 'true');
    return api.post('/traded-items/import', form, { feedback: commit }).then(unwrap);
  },
  quotations: (id) =>
    api.get(`/traded-items/${id}/quotations`).then((response) => ({
      rows: response.data.data || [],
      stale: response.data.stale || 0,
    })),
};

export const downloads = {
  customers: (params) => save('/customers/export', params, 'customers.csv'),
  enquiries: (params) => save('/enquiries/export', params, 'enquiries.csv'),
  orders: (params) => save('/orders/export', params, 'sales-orders.csv'),
  production: (params) => save('/production/export', params, 'production.csv'),
  dispatches: (params) => save('/dispatches/export', params, 'dispatches.csv'),
  moulds: (params) => save('/moulds/export', params, 'moulds.csv'),
  materials: (params) => save('/materials/export', params, 'materials.csv'),
  components: (params) => save('/components/export', params, `${params?.kind || 'parts'}s.csv`),
  tradedItems: (params) => save('/traded-items/export', params, 'trading-master.csv'),
  tradingTemplate: () => save('/traded-items/template', {}, 'trading-master-template.csv'),
  customerTemplate: () => save('/customers/import/template', {}, 'customer-import-template.xlsx'),
};


export const auth = {
  login: (payload) => api.post('/auth/login', payload).then(unwrap),
  /* Password links: the welcome invitation and a forgotten password. Quiet — each page says
     what happened in its own words, and a toast reading "Signed in" over a reset is wrong. */
  forgotPassword: (email) =>
    api.post('/auth/password/forgot', { email }, { feedback: false }).then((response) => response.data),
  checkResetLink: (token) => api.get(`/auth/password/reset/${encodeURIComponent(token)}`, { feedback: false }).then(unwrap),
  resetPassword: (payload) => api.post('/auth/password/reset', payload, { feedback: false }).then(unwrap),
  me: () => api.get('/auth/me').then(unwrap),
  /** The device switched to this account: a sign-in for the record, quietly. */
  switched: () => api.post('/auth/switched', {}, { feedback: false }).then(unwrap),
  updateProfile: (payload) => api.patch('/auth/me', payload).then(unwrap),
  changePassword: (payload) => api.post('/auth/change-password', payload).then(unwrap),

  /** Sends a one-time code to an email address or phone number. */
  requestOtp: (identifier) => api.post('/auth/otp/request', { identifier }).then(unwrap),
  verifyOtp: (payload) => api.post('/auth/otp/verify', payload).then(unwrap),

  requestVerification: (target) => api.post('/auth/verify/request', { target }).then(unwrap),
  confirmVerification: (payload) => api.post('/auth/verify/confirm', payload).then(unwrap),
};

/**
 * Dispatch planning [server: services/dispatchPlanning.service.js]: the open dispatch requests in
 * groups that can go together, a schedule for a whole group in one press, and the delivery
 * details (usual way, transporter, route, area, landmark) set on several buyers at once.
 */
export const dispatchPlanning = {
  plan: () => api.get('/dispatch-planning/plan').then(unwrap),
  /** The delivery queue: every open request by delivery urgency, the most pressing first. */
  queue: () => api.get('/dispatch-planning/queue').then(unwrap),
  schedule: (payload) => api.post('/dispatch-planning/schedule', payload).then(unwrap),
  customerDelivery: (payload) => api.post('/dispatch-planning/customer-delivery', payload).then(unwrap),
  /** A draft of trips for the ready groups — nothing saved until confirmed. */
  suggest: () => api.get('/dispatch-planning/suggest').then(unwrap),
  /* The reply says which were made and which were refused; the screen shows both, so no toast. */
  makeSuggested: (payload) => api.post('/dispatch-planning/suggest', payload, { feedback: false }).then((r) => r.data),
  report: (params) => api.get('/dispatch-planning/report', { params }).then(unwrap),
};

/** The transport companies the plant books with, and their booking offices. */
export const transportersApi = {
  list: (params) => api.get('/transporters', { params }).then(unwrap),
  create: (payload) => api.post('/transporters', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/transporters/${id}`, payload).then(unwrap),
};

/** The plant's own delivery routes — the roads its vehicle runs and the days it goes. */
export const deliveryRoutesApi = {
  list: (params) => api.get('/delivery-routes', { params }).then(unwrap),
  create: (payload) => api.post('/delivery-routes', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/delivery-routes/${id}`, payload).then(unwrap),
};

/** The plant's own vehicles, with their usual driver and how many cartons they carry. */
export const vehiclesApi = {
  list: (params) => api.get('/vehicles', { params }).then(unwrap),
  create: (payload) => api.post('/vehicles', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/vehicles/${id}`, payload).then(unwrap),
};

/**
 * Trips [server: services/trip.service.js]: a group made into a vehicle on a day, loaded, sent and
 * ticked off. Leaving marks every request on it Dispatched, which gives Reception the LR copy.
 */
export const tripsApi = {
  list: (params) => api.get('/trips', { params }).then(unwrap),
  get: (id) => api.get(`/trips/${id}`).then(unwrap),
  create: (payload) => api.post('/trips', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/trips/${id}`, payload).then(unwrap),
  status: ({ id, ...payload }) => api.post(`/trips/${id}/status`, payload).then(unwrap),
  stop: ({ id, stopId, ...payload }) => api.post(`/trips/${id}/stops/${stopId}`, payload).then(unwrap),
  /* The 409 asking to send again is a question, answered in the screen — no red toast for it. */
  tellBuyers: ({ id, ...payload }) => api.post(`/trips/${id}/tell-buyers`, payload, { feedback: false }).then(unwrap),
  sheet: (trip) => save(`/trips/${trip._id}/sheet`, undefined, `${trip.number}-trip-sheet.pdf`),
};

/**
 * QC records [server: services/records.service.js]: the quality team's test sheet for one lot —
 * resin, mould, size, hook, clips, print, breaking strength and the rest — worked out on the server
 * from the figures, approved by someone other than the inspector, printed as a test report.
 */
export const qcRecordsApi = {
  list: (params) => api.get('/qc-records', { params }).then((r) => r.data),
  get: (id) => api.get(`/qc-records/${id}`).then(unwrap),
  create: (payload) => api.post('/qc-records', payload).then(unwrap),
  approve: (id) => api.post(`/qc-records/${id}/approve`).then(unwrap),
  certificate: (record) => save(`/qc-records/${record._id}/certificate`, undefined, `${record.number}-qc-report.pdf`),
  /** An SO's QC sheets, and the latest verdict on each of its lines. */
  onOrder: (orderId) => api.get(`/orders/${orderId}/qc-records`).then((r) => r.data),
  /** What a new sheet starts with, from the task, enquiry, SO and line it is opened from. */
  prefill: (params) => api.get('/qc-records/prefill', { params, feedback: false }).then(unwrap),
};

/** The moulding machines, and the maintenance and runs made on each. */
export const machinesApi = {
  list: (params) => api.get('/machines', { params }).then(unwrap),
  get: (id) => api.get(`/machines/${id}`).then(unwrap),
  create: (payload) => api.post('/machines', payload).then(unwrap),
  update: ({ id, ...payload }) => api.patch(`/machines/${id}`, payload).then(unwrap),
  /** The andon: call a breakdown on a press, and mark it running again. */
  andon: ({ id, ...payload }) => api.post(`/machines/${id}/andon`, payload, { feedback: false }).then(unwrap),
  clearAndon: ({ id, ...payload }) => api.post(`/machines/${id}/andon/clear`, payload, { feedback: false }).then(unwrap),
};

/** Maintenance on a machine or a mould; recording one sets when the next falls due. */
export const maintenanceApi = {
  list: (params) => api.get('/maintenance', { params }).then(unwrap),
  create: (payload) => api.post('/maintenance', payload).then(unwrap),
};

/** Mould runs: one mould on one machine for an order, its shots added to the mould's life when it ends. */
export const mouldRunsApi = {
  list: (params) => api.get('/mould-runs', { params }).then(unwrap),
  start: (payload) => api.post('/mould-runs', payload).then(unwrap),
  /** The models a run for this enquiry (and SO) may make, each with its mould, the pieces ordered and the most a run may plan. */
  models: (params) => api.get('/mould-runs/models', { params }).then(unwrap),
  finish: ({ id, ...payload }) => api.post(`/mould-runs/${id}/finish`, payload).then(unwrap),
  /** A line on a running job: counter read, a coded stop, or rejects by defect. */
  log: ({ id, ...payload }) => api.post(`/mould-runs/${id}/log`, payload).then(unwrap),
  /** The fixed lists stops and rejects are coded from: `{ downtime, rejects }`. */
  reasons: () => api.get('/mould-runs/reasons').then(unwrap),
  /** A mould's runs, maintenance and QC records, and where its shot count stands. */
  mouldHistory: (mouldId) => api.get(`/moulds/${mouldId}/history`).then(unwrap),
};

/**
 * Work orders: one per released order line, planned onto a press and fed by the runs
 * [server: workOrder.service]. `list` replies `{ data, meta: { moves } }`.
 */
export const workOrdersApi = {
  list: (params) => api.get('/work-orders', { params }).then((response) => response.data),
  get: (id) => api.get(`/work-orders/${id}`).then(unwrap),
  plan: ({ id, ...payload }) => api.patch(`/work-orders/${id}`, payload, { feedback: false }).then(unwrap),
  /** A tap on the mould change checklist: mouldOff, mouldOn, heated, firstPiece; `undo` takes it back. */
  setupStep: ({ id, step, undo }) => api.post(`/work-orders/${id}/setup`, { step, ...(undo ? { undo: true } : {}) }, { feedback: false }).then(unwrap),
  /** The job card PDF, opened in a new tab for printing. */
  jobCard: async (id) => {
    const response = await api.get(`/work-orders/${id}/job-card`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
};

/** The dispatch register: every stop on every trip that left, with the LR details. */
/** How an SO's goods went: its dispatch requests, the trips they went on, and the LR details. */
/** What an enquiry led to: its SOs, QC records and every dispatch request, trip and LR. */
/** Ask a buyer on WhatsApp to share their delivery location; the location they share is pinned. */
export const askCustomerLocation = (customerId) => api.post(`/customers/${customerId}/ask-location`).then(unwrap);

/** The resin store: a material's stock book, and receipts or corrected counts. */
export const materialStock = {
  book: (materialId) => api.get(`/materials/${materialId}/stock`).then(unwrap),
  move: ({ id, ...payload }) => api.post(`/materials/${id}/stock`, payload).then(unwrap),
};

/** Where the rejects come from: QC sheets and press rejects by mould, machine, defect and test. */
export const qcReportApi = (params) => api.get('/qc-records/report', { params }).then(unwrap);


export const enquiryRecords = (enquiryId) => api.get(`/enquiries/${enquiryId}/records`).then(unwrap);
export const orderDispatchDetails = (orderId) => api.get(`/orders/${orderId}/dispatch-details`).then(unwrap);

export const dispatchRegisterApi = {
  list: (params) => api.get('/dispatch-register', { params }).then((r) => r.data),
  csv: (params) => save('/dispatch-register', { ...params, format: 'csv' }, 'dispatch-register.csv'),
};

/** The plant's security policy: a device PIN for everyone, and the idle minutes before the lock. Admin sets it. */
export const settings = {
  security: () => api.get('/settings/security').then(unwrap),
  setSecurity: (payload) => api.put('/settings/security', payload).then(unwrap),
  /* The plant calendar capacity is worked out from: press hours a day, shifts, weekly off. */
  plant: () => api.get('/settings/plant').then(unwrap),
  setPlant: (payload) => api.put('/settings/plant', payload).then(unwrap),
  /** The days each finishing team gets before the EDD — the Production in charge, Admin or marketing. */
  setHandoverLead: (days) => api.put('/settings/handover-lead', { days }).then(unwrap),
  /** Production floor planning on or off — Admin's switch. */
  setFloorPlanning: (on) => api.put('/settings/floor-planning', { on }).then(unwrap),
};
