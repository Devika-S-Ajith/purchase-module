/**
 * Ariel Purchasing Module — prototype UI
 * ---------------------------------------------------------------------------
 * Data comes from the three CSV exports, pre-processed by
 * scripts/build_data.py into js/data.js.
 *
 * Containers merge planning, real receipt shipments and vendor details. Demo
 * edits are persisted in this browser under a single localStorage key.
 */
(function () {
  'use strict';

  const DATA = window.PURCHASING_DATA;
  const main = document.getElementById('main');

  if (!DATA) {
    main.innerHTML =
      '<div class="card"><h1>Data bundle missing</h1>' +
      '<p class="sub">Run <span class="mono">python scripts/build_data.py</span> and reload.</p></div>';
    return;
  }

  const HEALTH = DATA.health;
  const AS_OF = DATA.asOf;
  const CURRENT_USER = { name: "Admin", role: "Super Admin", initials: "AD" };
  const TRACKING_UNAVAILABLE = 'Tracking number unavailable';

  const SEGMENT_LABELS = {
    import: 'Import',
    domestic: 'Domestic/custom',
    other: 'Other',
  };

  const PURCHASER_ALIASES = {
    Vannesa: 'VannesaM',
    Susan: 'SusanG',
    Jessica: 'jessicab',
    Mayra: 'MayraA',
  };

  const PO_STATUSES = [
    'No lines',
    'Received',
    'Overdue',
    'In transit',
    'Unshipped balance',
    'Partly received',
    'Not shipped yet',
  ];

  const VENDOR_UPDATE_STORAGE_KEY = 'ariel.vendorUpdates.v1';
  const DEMO_STORAGE_KEY = 'ariel.containers.v1';

  const VENDOR_CONFIRMATION_STATUSES = [
    'Not sent',
    'Sent',
    'Confirmed',
    'Changed',
    'Rejected',
  ];

  const RECEIPT_STATUS_LABELS = {
    'Received': 'Received',
    'In transit': 'On the way',
    'Overdue': 'Past ETA',
    'No ETA': 'No ETA',
    'Unmatched': 'No matching PO',
    'Invalid data': 'Invalid data',
  };

  const CONTAINER_TYPES = {
    '40HC': { label: '40HC', capacity: 68 },
    '40ST': { label: '40ST', capacity: 58 },
    '20GP': { label: '20GP', capacity: 28 },
  };

  const CONTAINER_STATUSES = {
    draft: { label: 'Draft', variant: '' },
    booked: { label: 'Booked', variant: 'wn' },
    shipped: { label: 'Shipped', variant: 'info' },
    arrived: { label: 'Arrived', variant: 'ok' },
  };

  const WAREHOUSE_LABELS = {
    '1': 'WC',
    '3': '1825',
  };

  /* =========================================================================
     1. Decode the compact data bundle
     ========================================================================= */

  function decodeTable(name) {
    const table = DATA.tables[name];
    const stringColumns = new Set(table.stringCols);

    return table.rows.map((row) => {
      const value = {};
      table.columns.forEach((column, index) => {
        const cell = row[index];
        value[column] = stringColumns.has(index)
          ? (DATA.strings[cell] ?? '')
          : cell;
      });
      return value;
    });
  }

  const poRows = decodeTable('po');
  const lineRows = decodeTable('detail');
  const receiptRows = decodeTable('receipt');

  const poById = new Map();
  const lineById = new Map();

  poRows.forEach((raw) => {
    const po = Object.assign({}, raw, {
      header: Number(raw.header) || 0,
      lines: [],
      receipts: [],
    });

    po.synthetic = po.header === 0;
    po.buyer = displayPurchaser(po.purchaser);
    po.port = po.port || '';
    po.segment = po.segment || segmentFor(po.vendorId, po.fob);
    poById.set(po.po, po);
  });

  lineRows.forEach((raw) => {
    const line = Object.assign({}, raw, {
      id: Number(raw.id),
      ordered: raw.ordered == null ? 0 : Number(raw.ordered),
      balance: raw.balance == null ? 0 : Number(raw.balance),
      price: raw.price == null ? 0 : Number(raw.price),
      boxQty: raw.boxQty == null ? 0 : Number(raw.boxQty),
      cbm: raw.cbm == null ? 0 : Number(raw.cbm),
    });

    line.isCheckData = line.balance < 0 || line.balance > line.ordered;
    line.poRef = poById.get(line.po) || null;
    lineById.set(line.id, line);

    if (line.poRef) line.poRef.lines.push(line);
  });

  receiptRows.forEach((receipt) => {
    receipt.id = Number(receipt.id);
    receipt.invalid = Number(receipt.invalid) || 0;
    receipt.poRef = receipt.matchPo ? (poById.get(receipt.matchPo) || null) : null;
    receipt.buyer = receipt.poRef ? receipt.poRef.buyer : '';
    receipt.groupKey = receipt.containerId || receipt.trackingKey || `R-${receipt.id}`;
    receipt.groupLabel = receipt.containerId || receipt.trackingKey || receipt.tracking || `Receipt ${receipt.id}`;

    if (receipt.poRef) receipt.poRef.receipts.push(receipt);
  });

  /* =========================================================================
     2. Display normalisation helpers
     ========================================================================= */

  function displayPurchaser(raw) {
    return PURCHASER_ALIASES[raw] || raw || '';
  }

  function purchaserTitle(raw) {
    const shown = displayPurchaser(raw);
    if (shown && raw && shown !== raw) {
      return `${raw} → ${shown} (assumed duplicate, confirm with client)`;
    }
    return raw || '';
  }

  function segmentFor(vendorId, fob) {
    const vendor = String(vendorId || '').toUpperCase();
    const rawFob = String(fob || '').trim();

    if (vendor === 'ACH' || rawFob.toUpperCase() === 'LA') return 'domestic';
    if (/ningbo|xiamen|shenzhen|shanghai|qingdao|guangzhou|yantian|dalian/i.test(rawFob)) {
      return 'import';
    }
    return 'other';
  }

  /* =========================================================================
     3. Formatting helpers
     ========================================================================= */

  const numberFormatter = new Intl.NumberFormat('en-US');

  function formatNumber(value) {
    return numberFormatter.format(Math.round(Number(value) || 0));
  }

  function formatValue(value) {
    const number = Number(value) || 0;
    if (Math.abs(number) >= 1e9) return `${(number / 1e9).toFixed(2)}B`;
    if (Math.abs(number) >= 1e6) return `${(number / 1e6).toFixed(2)}M`;
    if (Math.abs(number) >= 1e3) return `${(number / 1e3).toFixed(1)}K`;
    return numberFormatter.format(Math.round(number));
  }

  function formatCbm(value) {
    return `${(Number(value) || 0).toFixed(2)} CBM`;
  }

  function toDate(value) {
    if (!value) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function diffDays(from, to) {
    const a = toDate(from);
    const b = toDate(to);
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000);
  }

  function addDays(value, days) {
    const date = toDate(value);
    if (!date) return '';
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function formatDate(value) {
    const date = toDate(value);
    if (!date) return '—';
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  function formatDateTime(value) {
    const raw = String(value || '');
    if (!raw) return '—';
    if (!raw.includes('T')) return formatDate(raw);
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return formatDate(raw);
    return date.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function todayIso() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function nowTimestamp() {
    return new Date().toISOString();
  }

  function relativeEta(value) {
    if (!value) return '';
    const days = diffDays(AS_OF, value);
    if (days === null) return '';
    if (days === 0) return 'today';
    return days > 0 ? `in ${days} day${days === 1 ? '' : 's'}` : `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} late`;
  }

  function daysLate(value) {
    if (!value) return null;
    const days = diffDays(value, AS_OF);
    return days == null ? null : days;
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const ICONS = {
    save: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2 0v5h8V3H7zm-1 9h10v7H6v-7zm2 2v3h6v-3H8z"/></svg>',
    ship: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20 8h-3V4H3v11h2a3 3 0 0 0 6 0h4a3 3 0 0 0 6 0h1V12l-2-4zM8 18a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm10 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM17 9h2.2l1 2H17V9zM5 6h10v7H5V6z"/></svg>',
    remove: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h2v9H6V9zm5 0h2v9h-2V9zm5 0h2v9h-2V9zM5 7h14l-1 14H6L5 7z"/></svg>',
  };

  function attr(value) {
    return esc(value);
  }

  function renderTag(variant, label, title = '') {
    return `<span class="tag ${variant}"${title ? ` title="${attr(title)}"` : ''}>${esc(label)}</span>`;
  }

  function statusTagVariantForContainer(statusKey) {
    if (statusKey === 'arrived') return 'ok';
    if (statusKey === 'shipped') return 'info';
    if (statusKey === 'booked') return 'wn';
    return '';
  }

  function tagVariantForStatus(status) {
    if (status === 'Received' || status === 'Fully received') return 'ok';
    if (status === 'Overdue' || status === 'Unshipped balance' || status === 'Invalid data') return 'bad';
    if (status === 'In transit' || status === 'Partly received') return 'wn';
    return '';
  }

  function renderStatusTag(status) {
    return renderTag(tagVariantForStatus(status), status === 'Overdue' ? 'Past ETA' : status);
  }

  function wrapperLabel(vendorId) {
    return vendorId || '—';
  }

  function vendorName(vendorId) {
    const id = String(vendorId || '');
    return (DATA.vendorNames && DATA.vendorNames[id]) || '';
  }

  function vendorCode(vendorId) {
    const id = String(vendorId || '');
    return (DATA.vendorCodes && DATA.vendorCodes[id]) || '';
  }

  function vendorContact(vendorId) {
    const id = String(vendorId || '');
    const contact = DATA.vendorContacts && DATA.vendorContacts[id];
    return {
      name: (contact && contact.name) || '',
      emails: contact && Array.isArray(contact.emails) ? contact.emails.filter(Boolean) : [],
      phone: (contact && contact.phone) || '',
    };
  }

  function contactEmailLink(email) {
    return `<a class="followup-contact-link" href="${attr(`mailto:${email}`)}" title="${attr(email)}">${esc(email)}</a>`;
  }

  function contactPhoneLink(phone) {
    const dial = String(phone || '').replace(/[^\d+]/g, '');
    return `<a class="followup-contact-link" href="${attr(`tel:${dial}`)}" title="${attr(phone)}">${esc(phone)}</a>`;
  }

  function vendorSearchText(vendorId) {
    return [vendorId, vendorCode(vendorId), vendorName(vendorId), vendorId === '(blank)' ? 'blank unassigned vendor' : '']
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  function normalizeTracking(value) {
    return String(value || '').trim().replace(/-W$/i, '').toUpperCase();
  }

  function isContainerShaped(value) {
    return /^[A-Z]{4}\d{7}$/.test(normalizeTracking(value));
  }

  function isOrderReference(value) {
    return /\b(?:order|sample|cancel(?:led)?|prepaid|tbd|unknown)\b/i.test(String(value || ''));
  }

  function safeContainerName(value, id, fallback = '') {
    const raw = String(value || '').trim();
    if (raw && !isOrderReference(raw)) return raw;
    if (fallback) return fallback;
    return id && id.startsWith('C-') ? `Container ${id.slice(2)}` : (id || 'Unassigned');
  }

  function receiptContainerKey(receipt) {
    return normalizeTracking(receipt.tracking) || `R-${receipt.id}`;
  }

  /* =========================================================================
     4. Runtime state and derived model
     ========================================================================= */

  const state = {
    vendorFilter: '',
    buyerFilter: '',
    segmentFilter: 'all',
    coverageModalOpen: false,

    vendorQuery: '',
    vendorPage: 1,
    vendorPageSize: 25,

    searchQuery: '',
    statusFilter: '',
    orderBucketFilter: '',
    orderPage: 1,
    orderPageSize: 50,
    includeHeaderOnly: false,
    portFilter: '',
    expandedOrders: new Set(),

    containersView: 'plan',
    containersQuery: '',
    containersType: '',
    containersStatus: '',
    containersPage: 1,
    containersPageSize: 20,
    expandedContainerGroups: new Set(),
    containersReturnScroll: null,
    lastRenderedDetailId: '',
    shippingLineEdit: '',
    containerDocuments: {},
    containerActivity: {},
    vendorDetails: {},
    poConfirmations: {},

    reminders: [],
    followUpExpandedCategory: '',
    followUpCategory: 'unplanned',
    followUpPage: 1,
    followUpReminderDraft: null,

    vendorUpdates: [],

    plannerContainers: [],
    plannerContainerSequence: 0,
    plannerActiveContainerId: '',
    plannerSelectedLineId: null,
    plannerSelectedLineIds: [],
    plannerPendingLineIds: [],
    plannerAssigned: {},
    plannerLineQuery: '',
    plannerPendingAssignment: null,
    plannerPendingMultiAssignment: null,
    plannerAddContainerOpen: false,
    clearPlanConfirmOpen: false,
    poDetailOpen: '',

    simulatedReceipts: {},
    simulatedLineQty: {},
  };

  let summaryCache = new Map();

  function loadVendorUpdates() {
    try {
      const raw = window.localStorage.getItem(VENDOR_UPDATE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((row) => row && typeof row === 'object')
        .map((row, index) => Object.assign({}, row, { id: row.id || `vu-loaded-${index}` }));
    } catch (error) {
      return [];
    }
  }

  function normalizePlannerContainer(raw, index) {
    const id = String(raw && raw.id ? raw.id : `C-${index + 1}`);
    const type = String((raw && raw.type) || '40HC');
    const capacity = Number(raw && raw.capacity) || (CONTAINER_TYPES[type] ? CONTAINER_TYPES[type].capacity : CONTAINER_TYPES['40HC'].capacity);
    const assignments = Array.isArray(raw && raw.assignments) ? raw.assignments : [];

    return {
      id,
      name: safeContainerName(
        raw && (raw.name || raw.containerName),
        id,
        id.startsWith('C-') ? `Container ${id.slice(2)}` : id
      ),
      type,
      capacity,
      status: CONTAINER_STATUSES[raw && raw.status] ? raw.status : 'draft',
      sailingDate: String((raw && raw.sailingDate) || ''),
      port: String((raw && raw.port) || ''),
      etaDate: String((raw && raw.etaDate) || ''),
      arrivedDate: String((raw && raw.arrivedDate) || ''),
      assignments: assignments.map((assignment) => {
        const line = lineById.get(Number(assignment.lineId));
        const units = Math.max(0, Number(assignment.units) || 0);
        const plannedUnits = Math.max(units, Number(assignment.plannedUnits) || units);
        const cbmPerUnit = assignment.cbmPerUnit != null
          ? Number(assignment.cbmPerUnit)
          : (line && line.cbm > 0 && line.ordered > 0 ? line.cbm / line.ordered : null);
        const cbm = assignment.cbm == null
          ? (cbmPerUnit == null ? null : units * cbmPerUnit)
          : Number(assignment.cbm) || 0;
        return {
          lineId: Number(assignment.lineId),
          units,
          plannedUnits,
          cbm,
          cbmPerUnit,
          carton: Number(assignment.carton) || (line && line.boxQty > 0 ? line.boxQty : 1),
          block: String(assignment.block || 'B1'),
        };
      }),
    };
  }

  function loadDemoState() {
    let parsed = null;
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      parsed = raw ? JSON.parse(raw) : null;
    } catch (error) {
      parsed = null;
    }

    if (!parsed || typeof parsed !== 'object') return;

    state.plannerContainers = Array.isArray(parsed.plannerContainers)
      ? parsed.plannerContainers.filter((row) => row && typeof row === 'object').map(normalizePlannerContainer)
      : [];
    state.plannerContainerSequence = Math.max(
      Number(parsed.plannerContainerSequence) || 0,
      ...state.plannerContainers.map((container) => {
        const match = /^C-(\d+)$/.exec(container.id);
        return match ? Number(match[1]) : 0;
      }),
      0
    );
    state.simulatedReceipts = parsed.simulatedReceipts && typeof parsed.simulatedReceipts === 'object'
      ? parsed.simulatedReceipts
      : {};
    state.simulatedLineQty = parsed.simulatedLineQty && typeof parsed.simulatedLineQty === 'object'
      ? parsed.simulatedLineQty
      : {};
    state.poConfirmations = parsed.poConfirmations && typeof parsed.poConfirmations === 'object'
      ? parsed.poConfirmations
      : {};
    state.vendorDetails = parsed.vendorDetails && typeof parsed.vendorDetails === 'object'
      ? parsed.vendorDetails
      : {};
    state.containerDocuments = parsed.containerDocuments && typeof parsed.containerDocuments === 'object'
      ? parsed.containerDocuments
      : {};
    state.containerActivity = parsed.containerActivity && typeof parsed.containerActivity === 'object'
      ? Object.fromEntries(
        Object.entries(parsed.containerActivity)
          .filter(([, rows]) => Array.isArray(rows))
          .map(([key, rows]) => [key, rows.filter((row) => row && typeof row === 'object')])
      )
      : {};
  }

  function persistDemoState() {
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({
        version: 1,
        plannerContainers: state.plannerContainers,
        plannerContainerSequence: state.plannerContainerSequence,
        simulatedReceipts: state.simulatedReceipts,
        simulatedLineQty: state.simulatedLineQty,
        poConfirmations: state.poConfirmations,
        vendorDetails: state.vendorDetails,
        containerDocuments: state.containerDocuments,
        containerActivity: state.containerActivity,
      }));
    } catch (error) {
      /* The prototype still works in memory when storage is unavailable. */
    }
  }

  function clearSummaryCache() {
    summaryCache = new Map();
  }

  function isReceiptReceived(receipt) {
    return Boolean(receipt.receiptDate) || Boolean(state.simulatedReceipts[receipt.id]);
  }

  function receiptReceivedDate(receipt) {
    if (receipt.receiptDate) return receipt.receiptDate;
    const simulated = state.simulatedReceipts[receipt.id];
    return simulated ? simulated.receivedDate : '';
  }

  function renderReceiptReceivedDate(receipt, emptyLabel = 'Open') {
    const date = receiptReceivedDate(receipt);
    return date ? formatDate(date) : `<span class="sub">${esc(emptyLabel)}</span>`;
  }

  function getReceiptStatus(receipt) {
    if (receipt.invalid) return 'Invalid data';
    if (!receipt.matchPo) return 'Unmatched';
    if (isReceiptReceived(receipt)) return 'Received';
    if (receipt.etaDate && receipt.etaDate < AS_OF) return 'Overdue';
    if (receipt.etaDate && receipt.etaDate >= AS_OF) return 'In transit';
    return 'No ETA';
  }

  function effectiveBalance(line) {
    const raw = line.balance || 0;
    if (raw <= 0) return raw;
    return Math.max(0, raw - (state.simulatedLineQty[line.id] || 0));
  }

  function openUnitsForLine(line) {
    return Math.max(0, effectiveBalance(line));
  }

  function receivedUnitsForLine(line) {
    return Math.max(0, Math.min(line.ordered, line.ordered - effectiveBalance(line)));
  }

  function poHasOpenReceipt(po) {
    return po.receipts.some((receipt) => !receipt.invalid && !isReceiptReceived(receipt));
  }

  function containerStatusKey(container) {
    return CONTAINER_STATUSES[container.status] ? container.status : 'draft';
  }

  function containerIsEditable(container) {
    const key = containerStatusKey(container);
    return key === 'draft' || key === 'booked';
  }

  function containerUnits(container) {
    return container.assignments.reduce((sum, assignment) => sum + assignment.units, 0);
  }

  function plannedUnitsForLine(line) {
    return state.plannerAssigned[line.id] || 0;
  }

  function plannedUnitsForPo(po) {
    return po.lines.reduce((sum, line) => sum + plannedUnitsForLine(line), 0);
  }

  function shippedUnitsForLine(line) {
    return state.plannerContainers.reduce((sum, container) => {
      if (containerStatusKey(container) !== 'shipped') return sum;
      return sum + container.assignments
        .filter((assignment) => assignment.lineId === line.id)
        .reduce((assignmentSum, assignment) => assignmentSum + assignment.units, 0);
    }, 0);
  }

  function shippedUnitsForPo(po) {
    return po.lines.reduce((sum, line) => sum + shippedUnitsForLine(line), 0);
  }

  function plannerContainersForPo(po, statuses) {
    const lineIds = new Set(po.lines.map((line) => line.id));
    return state.plannerContainers.filter((container) =>
      statuses.includes(containerStatusKey(container))
      && container.assignments.some((assignment) => lineIds.has(assignment.lineId))
    );
  }

  function shippedContainersForPo(po) {
    return plannerContainersForPo(po, ['shipped']);
  }

  function arrivedContainersForPo(po) {
    return plannerContainersForPo(po, ['arrived']);
  }

  function unplannedUnitsForLine(line) {
    return Math.max(0, openUnitsForLine(line) - plannedUnitsForLine(line) - shippedUnitsForLine(line));
  }

  function unplannedUnitsForPo(po) {
    return po.lines.reduce((sum, line) => sum + unplannedUnitsForLine(line), 0);
  }

  function poIsAtRisk(po, summary) {
    return summary.balance > 0
      && !poHasOpenReceipt(po)
      && unplannedUnitsForPo(po) > 0
      && (summary.ageDays > 90 || summary.receivedReceipts.length > 0);
  }

  function orderCoverageBucket(po, summary) {
    if (summary.balance <= 0) return 'Received';
    if (poIsAtRisk(po, summary)) return 'At risk';
    if (poHasOpenReceipt(po) || shippedUnitsForPo(po) > 0 || summary.status === 'In transit') return 'In transit';
    if (plannedUnitsForPo(po) > 0) return 'Planned';
    return 'Not yet planned';
  }

  function lineStatus(line) {
    if (line.isCheckData) return 'Check data';
    if (openUnitsForLine(line) <= 0) return 'Received';
    if (shippedUnitsForLine(line) > 0) return 'In transit';
    if (receivedUnitsForLine(line) > 0) return 'Partly received';
    return 'Open';
  }

  function getPoSummary(po) {
    const cached = summaryCache.get(po.po);
    if (cached) return cached;

    let ordered = 0;
    let received = 0;
    let countedOrdered = 0;
    let balance = 0;
    let totalValue = 0;
    let openValue = 0;
    let openCbm = 0;
    let missingCbmOpen = 0;
    let checkDataLines = 0;
    let openLines = 0;

    po.lines.forEach((line) => {
      const effective = effectiveBalance(line);
      const open = Math.max(0, effective);

      ordered += line.ordered;
      balance += open;
      totalValue += line.ordered * (line.price || 0);
      openValue += open * (line.price || 0);

      if (line.isCheckData) {
        checkDataLines += 1;
      } else {
        received += receivedUnitsForLine(line);
        countedOrdered += line.ordered;
      }

      if (open > 0) {
        openLines += 1;
        if (line.cbm > 0 && line.ordered > 0) {
          openCbm += line.cbm * Math.min(1, open / line.ordered);
        } else {
          missingCbmOpen += 1;
        }
      }
    });

    const openReceipts = po.receipts
      .filter((receipt) => !receipt.invalid && !isReceiptReceived(receipt))
      .sort((a, b) => (a.etaDate || '9999-12-31').localeCompare(b.etaDate || '9999-12-31'));

    const receivedReceipts = po.receipts
      .filter((receipt) => !receipt.invalid && isReceiptReceived(receipt))
      .sort((a, b) => (b.receiptDate || '').localeCompare(a.receiptDate || ''));

    const nextEta = openReceipts
      .map((receipt) => receipt.etaDate)
      .filter(Boolean)
      .sort()[0] || '';

    const nextReceipt = openReceipts[0] || receivedReceipts[0] || null;
    const ageDays = po.poDate ? diffDays(po.poDate, AS_OF) : null;
    const shippedUnits = shippedUnitsForPo(po);

    let status;
    if (!po.lines.length) {
      status = 'No lines';
    } else if (po.lines.every((line) => effectiveBalance(line) <= 0)) {
      status = 'Received';
    } else if (openReceipts.some((receipt) => receipt.etaDate && receipt.etaDate < AS_OF)) {
      status = 'Overdue';
    } else if (openReceipts.some((receipt) => receipt.etaDate && receipt.etaDate >= AS_OF)) {
      status = 'In transit';
    } else if (shippedUnits > 0) {
      status = 'In transit';
    } else if (balance > 0 && receivedReceipts.length > 0) {
      status = 'Unshipped balance';
    } else if (received > 0 && balance > 0) {
      status = 'Partly received';
    } else if (balance > 0 && po.receipts.length === 0) {
      status = 'Not shipped yet';
    } else if (openReceipts.length > 0) {
      status = 'In transit';
    } else {
      status = balance > 0 ? 'Not shipped yet' : 'Received';
    }

    const summary = {
      ordered,
      received,
      countedOrdered,
      receivedPct: countedOrdered > 0 ? (received / countedOrdered) * 100 : null,
      balance,
      totalValue,
      openValue,
      openCbm,
      missingCbmOpen,
      checkDataLines,
      openLines,
      lineCount: po.lines.length,
      status,
      old: status === 'Not shipped yet' && ageDays != null && ageDays > 90,
      ageDays,
      nextEta,
      nextReceipt,
      openReceipts,
      receivedReceipts,
      receiptCount: po.receipts.length,
    };

    summaryCache.set(po.po, summary);
    return summary;
  }

  function poMatchesGlobal(po) {
    if (state.vendorFilter && po.vendorId !== state.vendorFilter) return false;
    if (state.buyerFilter && po.buyer !== state.buyerFilter) return false;
    if (state.segmentFilter !== 'all' && po.segment !== state.segmentFilter) return false;
    return true;
  }

  function poSearchText(po) {
    if (po._searchText == null) {
      po._searchText = [
        po.po,
        po.vendorId,
        po.purchaser,
        po.buyer,
        po.port,
        po.fob,
        ...po.lines.map((line) => `${line.itemId} ${line.description}`),
      ].join(' ').toLowerCase();
    }
    return po._searchText;
  }

  function filteredOrders(options = {}) {
    const includeHeaderOnly = options.includeHeaderOnly ?? state.includeHeaderOnly;
    const query = String(options.query ?? state.searchQuery ?? '').trim().toLowerCase();
    const status = options.status ?? state.statusFilter;
    const bucket = options.bucket ?? state.orderBucketFilter;
    const port = options.port ?? state.portFilter;

    const rows = [];

    poById.forEach((po) => {
      if (!includeHeaderOnly && po.lines.length === 0) return;
      if (!poMatchesGlobal(po)) return;
      if (port && po.port !== port) return;
      if (query && !poSearchText(po).includes(query)) return;

      const summary = getPoSummary(po);
      if (status && summary.status !== status) return;
      if (bucket === 'Open POs' && summary.balance <= 0) return;
      if (bucket && bucket !== 'Open POs' && orderCoverageBucket(po, summary) !== bucket) return;
      rows.push({ po, summary });
    });

    rows.sort((a, b) => {
      const aEta = a.summary.nextEta;
      const bEta = b.summary.nextEta;
      if (aEta && !bEta) return 1;
      if (!aEta && bEta) return -1;
      if (aEta && bEta && aEta !== bEta) return aEta.localeCompare(bEta);
      return a.po.po.localeCompare(b.po.po);
    });

    return rows;
  }

  function dashboardOrders() {
    return filteredOrders({ includeHeaderOnly: false, status: '', port: '', query: '' });
  }

  /* =========================================================================
     5. Shared render helpers
     ========================================================================= */

  function closeFiltersPopover() {
    const popover = document.getElementById('filters-popover');
    const toggle = document.getElementById('filters-toggle');
    if (popover) popover.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  function renderHeader(title, subtitle, extra = '') {
    const titleEl = document.getElementById('page-title');
    const metaEl = document.getElementById('page-meta');
    const infoBtn = document.getElementById('page-meta-info');
    const infoTip = document.getElementById('page-meta-tip');
    if (titleEl) titleEl.textContent = title;
    const meta = [subtitle, extra].filter(Boolean).join(' ');
    if (metaEl) {
      metaEl.textContent = meta;
      metaEl.hidden = !meta;
    }
    if (infoBtn) {
      infoBtn.hidden = !meta;
      infoBtn.setAttribute('aria-label', meta ? `Page info: ${meta}` : 'Page info');
      infoBtn.setAttribute('title', meta || '');
    }
    if (infoTip) infoTip.textContent = meta;
    return '';
  }

  function renderWarehouse(receipt) {
    const raw = String(receipt.warehouse || '').trim();
    if (raw) {
      const key = raw.replace(/^(\d+)\.0+$/, '$1');
      const label = WAREHOUSE_LABELS[key] || raw;
      return {
        label,
        title: label === raw
          ? 'WHLocation from export'
          : `WHLocation ${raw} from export (shown as ${label})`,
      };
    }
    if (receipt.tracking && /-W$/i.test(receipt.tracking)) {
      return { label: '1825 (likely)', title: 'Inferred from the -W tracking suffix; WHLocation is blank' };
    }
    return { label: '—', title: 'WHLocation is blank' };
  }

  function receiptStatusLabel(status) {
    return RECEIPT_STATUS_LABELS[status] || status;
  }

  function renderReceiptStatusTag(receipt) {
    const status = getReceiptStatus(receipt);
    return renderTag(tagVariantForStatus(status), receiptStatusLabel(status));
  }

  function renderEtaCell(summary) {
    if (!summary.nextEta) return '<span class="sub">—</span>';
    const relative = relativeEta(summary.nextEta);
    const late = summary.nextEta < AS_OF;
    return `
      <span class="${late ? 'late' : ''}" title="Earliest open receipt ETA">
        ${formatDate(summary.nextEta)}
        <span class="sub">· ${esc(relative)}</span>
      </span>`;
  }

  function renderShipmentCell(summary, po) {
    const shippedContainers = po ? shippedContainersForPo(po) : [];
    const arrivedContainers = po ? arrivedContainersForPo(po) : [];
    const history = shippedContainers.length
      ? { containers: shippedContainers, label: 'Shipped', dateKey: 'sailingDate' }
      : arrivedContainers.length
        ? { containers: arrivedContainers, label: 'Arrived', dateKey: 'arrivedDate' }
        : null;
    if (history) {
      const first = history.containers[0];
      const extra = history.containers.length > 1 ? ` +${formatNumber(history.containers.length - 1)}` : '';
      const date = first[history.dateKey] ? ` ${formatDate(first[history.dateKey])}` : '';
      return `
        <a class="mono" href="#containers/${encodeURIComponent(first.id)}" data-action="open-container:${attr(first.id)}">${esc(first.name || first.id)}${extra}</a>
        <span class="sub">· ${history.label}${date}${first.port ? ` · ${esc(first.port)}` : ''}</span>`;
    }
    if (!summary.nextReceipt) return '<span class="sub">No receipt</span>';
    const receipt = summary.nextReceipt;
    const key = receiptContainerKey(receipt);
    const tracking = normalizeTracking(receipt.tracking);
    const type = receipt.type || '-';
    const trackingCell = tracking
      ? `<a class="mono" href="#containers/${encodeURIComponent(key)}" data-action="open-container:${attr(key)}">${esc(tracking)}</a>`
      : `<span class="sub">${esc(TRACKING_UNAVAILABLE)}</span>`;
    return `
      ${trackingCell}
      <span class="sub">· ${esc(type)} · ${formatNumber(summary.receiptCount)} shipment${summary.receiptCount === 1 ? '' : 's'}</span>${receipt.reference ? `<span class="sub">Reference: ${esc(receipt.reference)}</span>` : ''}`;
  }

  function vendorStats(rows) {
    const vendorMap = new Map();

    rows.forEach(({ po, summary }) => {
      const key = po.vendorId || '(blank)';
      const vendor = vendorMap.get(key) || {
        vendor: key,
        poCount: 0,
        openPos: 0,
        openValue: 0,
        receivedPos: 0,
        needsAction: 0,
        nextEta: '',
      };
      const atRisk = poIsAtRisk(po, summary);
      const received = summary.balance <= 0;

      vendor.poCount += 1;
      if (summary.balance > 0) vendor.openPos += 1;
      vendor.openValue += summary.openValue;
      if (received) vendor.receivedPos += 1;
      if (atRisk || summary.status === 'Overdue' || summary.status === 'Unshipped balance') {
        vendor.needsAction += 1;
      }
      if (summary.nextEta && (!vendor.nextEta || summary.nextEta < vendor.nextEta)) vendor.nextEta = summary.nextEta;
      vendorMap.set(key, vendor);
    });

    return Array.from(vendorMap.values())
      .sort((a, b) => b.openValue - a.openValue || a.vendor.localeCompare(b.vendor));
  }

  /* =========================================================================
     6. Dashboard
     ========================================================================= */

  function renderHome() {
    const rows = dashboardOrders();
    const end14 = addDays(AS_OF, 14);
    const totals = {
      openPos: 0,
      openValue: 0,
      arriving14: 0,
      atRiskPos: 0,
      receivedPos: 0,
      inTransitPos: 0,
      plannedPos: 0,
      notYetPlannedPos: 0,
    };

    rows.forEach(({ po, summary }) => {
      const bucket = orderCoverageBucket(po, summary);

      if (summary.balance > 0) {
        totals.openPos += 1;
        totals.openValue += summary.openValue;
      }
      if (bucket !== 'Received' && summary.nextEta && summary.nextEta >= AS_OF && summary.nextEta <= end14) {
        totals.arriving14 += 1;
      }

      /* Each PO is counted once in the order-coverage split. */
      if (bucket === 'Received') {
        totals.receivedPos += 1;
      } else if (bucket === 'At risk') {
        totals.atRiskPos += 1;
      } else if (bucket === 'In transit') {
        totals.inTransitPos += 1;
      } else if (bucket === 'Planned') {
        totals.plannedPos += 1;
      } else {
        totals.notYetPlannedPos += 1;
      }
    });

    const vendors = vendorStats(rows);
    const topVendors = vendors.slice(0, 8);

    const coverageTotal = rows.length;
    const coveragePct = (value) => (coverageTotal ? (value / coverageTotal) * 100 : 0);
    const coverage = [
      ['Received', totals.receivedPos, 'var(--chart-received)'],
      ['In transit', totals.inTransitPos, 'var(--chart-transit)'],
      ['Planned', totals.plannedPos, 'var(--chart-planned)'],
      ['Not yet planned', totals.notYetPlannedPos, 'var(--chart-unplanned)'],
      ['At risk', totals.atRiskPos, 'var(--chart-risk)'],
    ];
    const notYetPlannedPct = totals.openPos
      ? Math.round((totals.notYetPlannedPos / totals.openPos) * 100)
      : 0;
    const openValueShort = `$${(totals.openValue / 1e6).toFixed(2)}M`;
    const openValueLabel = `${openValueShort} open value`;

    return `
      <div class="dashboard">
        ${renderHeader('Purchasing dashboard')}

        <div class="grid home-kpis">
          <button class="card kp" data-action="open-open-orders">
            <b>${formatNumber(totals.openPos)}</b>
            <span class="sub">Open POs</span>
            <span class="sub">${esc(openValueLabel)}</span>
          </button>
          <button class="card kp" data-action="ship-on-way">
            <b>${formatNumber(totals.inTransitPos)}</b>
            <span class="sub">In transit</span>
            <span class="sub">${formatNumber(totals.arriving14)} arriving in 14 days</span>
          </button>
          <button class="card kp${totals.atRiskPos > 0 ? ' hot' : ''}" data-action="followup-open:unplanned">
            <b>${formatNumber(totals.atRiskPos)}</b>
            <span class="sub">At risk</span>
            <span class="sub">PO that needs attention</span>
          </button>
          <button class="card kp warn" data-action="followup-open:notYetPlanned">
            <span class="kp-flag">Needs planning</span>
            <b>${formatNumber(totals.notYetPlannedPos)}</b>
            <span class="sub">Not yet planned</span>
            <span class="sub">${notYetPlannedPct}% of open POs</span>
          </button>
        </div>

        <section class="card coverage-card">
          <div class="row">
            <h2>Order coverage <button type="button" class="info-icon" data-action="open-coverage" aria-label="Order coverage definition" aria-haspopup="dialog">i</button></h2>
            <span class="sub"><b>${formatNumber(coverageTotal)}</b> POs · <b>${formatNumber(totals.openPos)}</b> open</span>
          </div>
          <div class="pipe" role="img" aria-label="Order coverage split across five PO segments">
            ${coverage.map(([label, value, colour]) => value > 0
              ? `<span style="width:${coveragePct(value)}%;background:${colour}" title="${attr(label)}: ${formatNumber(value)} POs"></span>`
              : '').join('')}
          </div>
          <div class="coverage-legend">
            ${coverage.map(([label, value, colour]) => `
              <span><i style="background:${colour}"></i>${esc(label)} <b>${formatNumber(value)}</b> <span class="sub">${coveragePct(value).toFixed(1)}%</span></span>`).join('')}
          </div>
        </section>

        <section class="card vendors-card">
          <div class="row section-head">
            <h2>Top 8 vendors</h2>
            <button class="s" data-action="vendors-all">View all vendors</button>
          </div>
          <div class="sc">
            <table class="dashboard-table vendors-table">
              <thead><tr><th>Vendor</th><th class="n">Open value</th><th class="n">Received %</th><th class="n">Needs action</th><th>Next ETA</th></tr></thead>
              <tbody>
                ${topVendors.map((vendor) => `
                  <tr>
                    <td><b>${esc(vendor.vendor)}</b>${vendorName(vendor.vendor) ? `<span class="sub">${esc(vendorName(vendor.vendor))}</span>` : ''}${vendorCode(vendor.vendor) ? `<span class="sub">Code: ${esc(vendorCode(vendor.vendor))}</span>` : ''}</td>
                    <td class="n">$${formatValue(vendor.openValue)}</td>
                    <td class="n">${vendor.poCount ? `${Math.round((vendor.receivedPos / vendor.poCount) * 100)}%` : '—'}</td>
                    <td class="n">${formatNumber(vendor.needsAction)}</td>
                    <td>${vendor.nextEta ? `<b>${formatDate(vendor.nextEta)}</b><span class="sub">${esc(relativeEta(vendor.nextEta))}</span>` : '—'}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>
        ${state.coverageModalOpen ? renderCoverageModal({ coverageTotal, coverage }) : ''}
      </div>`;
  }

  function renderCoverageModal({ coverageTotal, coverage }) {
    const notes = {
      Received: 'Every line is received in the export (balance is zero).',
      'In transit': 'The PO has an open receipt, or some items are already on a shipped container.',
      Planned: 'The remaining balance sits in Draft or Booked containers.',
      'Not yet planned': 'Open balance with no open receipt and no container plan yet. This is the amber planning gap.',
      'At risk': 'Open balance with no open receipt and no plan. Needs attention because the PO is old or already partly received.',
    };
    const pct = (value) => (coverageTotal ? ((value / coverageTotal) * 100).toFixed(1) : '0.0');

    return `
      <div class="modal-backdrop coverage-backdrop" data-close-coverage>
        <section class="modal-card coverage-modal" role="dialog" aria-modal="true" aria-labelledby="coverage-modal-title" data-modal-card>
          <div class="modal-head">
            <div>
              <h2 id="coverage-modal-title">Order coverage</h2>
              <div class="sub">What each PO status means. Every PO is counted once.</div>
            </div>
            <button type="button" class="s modal-close" data-action="close-coverage" aria-label="Close order coverage">×</button>
          </div>

          <ul class="coverage-segments">
            ${coverage.map(([label, value, colour]) => `
              <li>
                <i style="background:${colour}" aria-hidden="true"></i>
                <div class="coverage-segment-copy">
                  <div class="coverage-segment-title">
                    <b>${esc(label)}</b>
                    <span class="coverage-segment-value"><strong>${formatNumber(value)}</strong><span>${pct(value)}%</span></span>
                  </div>
                  <span class="sub">${notes[label]}</span>
                </div>
              </li>`).join('')}
          </ul>

          <div class="modal-actions">
            <button type="button" class="p" data-action="close-coverage">Close</button>
          </div>
        </section>
      </div>`;
  }

  function vendorViewData() {
    const rows = filteredOrders({ includeHeaderOnly: false, status: '', port: '', query: '' });
    const allVendors = vendorStats(rows);
    const query = state.vendorQuery.trim().toLowerCase();
    const vendors = query
      ? allVendors.filter((vendor) => vendorSearchText(vendor.vendor).includes(query))
      : allVendors;
    const openValue = allVendors.reduce((sum, vendor) => sum + vendor.openValue, 0);
    return { allVendors, vendors, openValue, query };
  }

  function vendorPager(total, start, pageSize, pages) {
    const first = total ? start + 1 : 0;
    const last = Math.min(total, start + pageSize);
    return `
      <div class="row vendor-pager">
        <span class="sub">Showing ${formatNumber(first)}–${formatNumber(last)} of ${formatNumber(total)} vendors · Page ${state.vendorPage} of ${pages}</span>
        <span class="row pager-buttons">
          <button class="s" data-action="vendor-page:${state.vendorPage - 1}"${state.vendorPage <= 1 ? ' disabled' : ''}>‹ Previous</button>
          <button class="s" data-action="vendor-page:${state.vendorPage + 1}"${state.vendorPage >= pages ? ' disabled' : ''}>Next ›</button>
        </span>
      </div>`;
  }

  function renderVendorResults() {
    const { vendors, query } = vendorViewData();
    const pageSize = state.vendorPageSize;
    const pages = Math.max(1, Math.ceil(vendors.length / pageSize));
    state.vendorPage = Math.min(Math.max(1, state.vendorPage), pages);
    const start = (state.vendorPage - 1) * pageSize;
    const pageRows = vendors.slice(start, start + pageSize);

    if (!vendors.length) {
      return `
        <div class="empty-state vendor-empty">
          <div>
            <b>${query ? 'No vendors match your search.' : 'No vendors match the current filters.'}</b>
            <div class="sub" style="margin-top:4px">${query ? 'Try a different name or code, or clear the search.' : 'Clear the Vendor/Buyer filters to see all vendors.'}</div>
            <button class="s" style="margin-top:10px" data-action="${query ? 'clear-vendor-search' : 'vendors-all'}">${query ? 'Clear search' : 'Reset filters'}</button>
          </div>
        </div>`;
    }

    return `
      <div class="row vendor-results-head">
        <span class="sub">${query ? `${formatNumber(vendors.length)} result${vendors.length === 1 ? '' : 's'} for “${esc(state.vendorQuery.trim())}”` : `${formatNumber(vendors.length)} vendors in the current filters`}</span>
        <span class="sub">Select a vendor to open its purchase orders</span>
      </div>
      ${vendorPager(vendors.length, start, pageSize, pages)}
      <div class="sc">
        <table class="dashboard-table vendors-table">
          <thead>
            <tr>
              <th>Vendor</th>
              <th class="n">POs</th>
              <th class="n">Open POs</th>
              <th class="n">Open value</th>
              <th class="n">Received %</th>
              <th class="n">Needs action</th>
              <th>Next ETA</th>
            </tr>
          </thead>
          <tbody>
            ${pageRows.map((vendor) => `
              <tr${vendor.vendor === '(blank)' ? '' : ` class="lk" data-action="vendor-orders:${attr(vendor.vendor)}"`}>
                <td><b>${esc(vendor.vendor)}</b>${vendorName(vendor.vendor) ? `<span class="sub">${esc(vendorName(vendor.vendor))}</span>` : ''}${vendorCode(vendor.vendor) ? `<span class="sub">Code: ${esc(vendorCode(vendor.vendor))}</span>` : ''}</td>
                <td class="n">${formatNumber(vendor.poCount)}</td>
                <td class="n">${formatNumber(vendor.openPos)}</td>
                <td class="n">$${formatValue(vendor.openValue)}</td>
                <td class="n">${vendor.poCount ? `${Math.round((vendor.receivedPos / vendor.poCount) * 100)}%` : '—'}</td>
                <td class="n">${formatNumber(vendor.needsAction)}</td>
                <td>${vendor.nextEta ? `<b>${formatDate(vendor.nextEta)}</b><span class="sub">${esc(relativeEta(vendor.nextEta))}</span>` : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${vendorPager(vendors.length, start, pageSize, pages)}`;
  }

  function updateVendorResults() {
    const host = document.getElementById('vendor-results-host');
    if (!host) return;
    host.innerHTML = renderVendorResults();
    const clear = document.querySelector('[data-action="clear-vendor-search"]');
    if (clear) clear.disabled = !state.vendorQuery;
  }

  function renderVendors() {
    const { allVendors, openValue } = vendorViewData();

    return `
      ${renderHeader(
        'Vendors',
        '',
        `<div class="sub">${formatNumber(allVendors.length)} vendors · $${formatValue(openValue)} open value</div>`
      )}

      <section class="card vendors-card">
        <div class="row section-head">
          <h2>All vendors</h2>
          <span class="sub">Plain-language names are shown under each vendor code.</span>
        </div>
        <div class="card row vendor-toolbar" style="justify-content:flex-start">
          <input
            type="search"
            id="vendor-search"
            placeholder="Search vendor name or code/ID"
            value="${attr(state.vendorQuery)}"
            autocomplete="off"
          >
          <select id="vendor-page-size" aria-label="Vendors per page">
            <option value="25"${state.vendorPageSize === 25 ? ' selected' : ''}>25 / page</option>
            <option value="50"${state.vendorPageSize === 50 ? ' selected' : ''}>50 / page</option>
            <option value="100"${state.vendorPageSize === 100 ? ' selected' : ''}>100 / page</option>
          </select>
          <button class="s" data-action="clear-vendor-search"${state.vendorQuery ? '' : ' disabled'}>Clear search</button>
          ${state.vendorFilter || state.buyerFilter ? '<button class="s" data-action="vendors-all">Reset filters</button>' : ''}
        </div>
        <div id="vendor-results-host">${renderVendorResults()}</div>
      </section>`;
  }

  /* =========================================================================
     7. Purchase orders
     ========================================================================= */

  function orderStatusLabel(status) {
    return status === 'Overdue' ? 'Past ETA' : status;
  }

  function availableOrderStatuses() {
    const present = new Set(filteredOrders({ status: '' }).map(({ summary }) => summary.status));
    if (state.statusFilter && !present.has(state.statusFilter)) state.statusFilter = '';
    return PO_STATUSES.filter((status) => present.has(status));
  }

  function orderStatusOptionsMarkup(statuses) {
    return `<option value="">All statuses</option>${statuses
      .map((status) => `<option value="${attr(status)}"${state.statusFilter === status ? ' selected' : ''}>${esc(orderStatusLabel(status))}</option>`)
      .join('')}`;
  }

  function renderOrders() {
    const portOptions = (DATA.ports || [])
      .map((port) => `<option value="${attr(port)}"${state.portFilter === port ? ' selected' : ''}>${esc(port)}</option>`)
      .join('');

    const statusOptions = orderStatusOptionsMarkup(availableOrderStatuses());

    return `
      ${renderHeader(
        'Purchase orders',
        '',
        `<div class="sub">${formatNumber(HEALTH.counts.posWithLines)} POs with lines in export · ${SEGMENT_LABELS[state.segmentFilter] || 'All segments'}</div>`
      )}

      <div class="card row" style="justify-content:flex-start">
        <input
          type="search"
          id="order-search"
          placeholder="Search PO, vendor, item or description"
          value="${attr(state.searchQuery)}"
        >
        <select id="order-status">${statusOptions}</select>
        <select id="order-port">
          <option value="">All ports</option>
          ${portOptions}
        </select>
        <select id="order-page-size">
          <option value="25"${state.orderPageSize === 25 ? ' selected' : ''}>25 / page</option>
          <option value="50"${state.orderPageSize === 50 ? ' selected' : ''}>50 / page</option>
          <option value="100"${state.orderPageSize === 100 ? ' selected' : ''}>100 / page</option>
        </select>
        <label class="check" for="include-header-only">
          <input type="checkbox" id="include-header-only"${state.includeHeaderOnly ? ' checked' : ''}>
          Include header-only POs (${formatNumber(HEALTH.counts.headerOnlyPos)})
        </label>
        ${state.orderBucketFilter ? `
          <span class="row" style="gap:6px">
            <span class="tag info">${esc(state.orderBucketFilter)} filter</span>
            <button class="s" data-action="clear-order-bucket">Clear</button>
          </span>` : ''}
      </div>

      <div class="card" id="order-table"></div>`;
  }

  function paginationButtons(pages, current, action = 'page') {
    const window = 1;
    const numbers = new Set([1, pages]);
    for (let page = current - window; page <= current + window; page += 1) {
      if (page >= 1 && page <= pages) numbers.add(page);
    }

    let html = '';
    let previous = 0;
    Array.from(numbers).sort((a, b) => a - b).forEach((page) => {
      if (previous && page - previous > 1) html += '<span class="sub">…</span>';
      html += `<button class="s${page === current ? ' on' : ''}" data-action="${attr(action)}:${page}"${page === current ? ' disabled' : ''}>${page}</button>`;
      previous = page;
    });
    return html;
  }

  function orderPager(rows, start, pageSize, pages, position = '') {
    const first = rows.length ? start + 1 : 0;
    const last = Math.min(rows.length, start + pageSize);
    return `
      <div class="row order-pager ${attr(position)}">
        <span class="sub">Showing ${formatNumber(first)}–${formatNumber(last)} of ${formatNumber(rows.length)} POs · Page ${state.orderPage} of ${pages}</span>
        <span class="row pager-buttons">
          <button class="s" data-action="page:1"${state.orderPage <= 1 ? ' disabled' : ''}>« First</button>
          <button class="s" data-action="page:${state.orderPage - 1}"${state.orderPage <= 1 ? ' disabled' : ''}>‹ Prev</button>
          ${paginationButtons(pages, state.orderPage)}
          <button class="s" data-action="page:${state.orderPage + 1}"${state.orderPage >= pages ? ' disabled' : ''}>Next ›</button>
          <button class="s" data-action="page:${pages}"${state.orderPage >= pages ? ' disabled' : ''}>Last »</button>
        </span>
      </div>`;
  }

  function updateOrderTable(options = {}) {
    const host = document.getElementById('order-table');
    if (!host) return;
    const scrollHost = options.preserveScroll && host.querySelector
      ? host.querySelector('.order-table-scroll')
      : null;
    const previousScroll = scrollHost
      ? { top: scrollHost.scrollTop, left: scrollHost.scrollLeft }
      : null;

    const statusSelect = document.getElementById('order-status');
    if (statusSelect) {
      const statuses = availableOrderStatuses();
      statusSelect.innerHTML = orderStatusOptionsMarkup(statuses);
      statusSelect.value = state.statusFilter;
    }

    const rows = filteredOrders();
    const pageSize = state.orderPageSize;
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    state.orderPage = Math.min(Math.max(1, state.orderPage), pages);
    const start = (state.orderPage - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);

    host.innerHTML = pageRows.length ? `
      ${orderPager(rows, start, pageSize, pages, 'top')}
      <div class="sc order-table-scroll">
        <table class="order-table">
          <thead>
            <tr>
              <th>PO</th>
              <th>VENDOR</th>
              <th>BUYER</th>
              <th class="n">LINES</th>
              <th class="n">ORDERED</th>
              <th class="n">RECEIVED %</th>
              <th class="n">PLANNED</th>
              <th class="n">BALANCE</th>
              <th class="n">UNPLANNED</th>
              <th>ETA</th>
              <th>CONTAINERS</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            ${pageRows.map(({ po, summary }) => renderOrderRow(po, summary)).join('')}
          </tbody>
        </table>
      </div>` : `
      <div class="row" style="margin-bottom:8px">
        <span class="sub">0 POs</span>
        <span class="sub">Page 1 of 1</span>
      </div>
      <div class="sub">No POs match the current filters.</div>`;

    if (previousScroll && host.querySelector) {
      const nextScrollHost = host.querySelector('.order-table-scroll');
      if (nextScrollHost) {
        nextScrollHost.scrollTop = previousScroll.top;
        nextScrollHost.scrollLeft = previousScroll.left;
      }
    }
  }

  function renderOrderRow(po, summary) {
    const expanded = state.expandedOrders.has(po.po);
    const hasOpenReceipt = poHasOpenReceipt(po);
    const shipped = shippedUnitsForPo(po);
    const planned = Math.max(0, Math.min(plannedUnitsForPo(po), summary.balance - shipped));
    const unplanned = unplannedUnitsForPo(po);
    const tags = [];

    if (!po.lines.length) tags.push(renderTag('', 'No line items'));
    if (po.synthetic) tags.push(renderTag('bad', 'PO header missing', 'This detail PO has no row in PurchPO. Vendor was inferred from the PO number.'));
    if (summary.old) tags.push(renderTag('wn', 'Old', 'Not shipped yet and PO age is over 90 days'));
    if (shipped > 0) tags.push(renderTag('info', 'In container', 'Some or all open items are on a container marked Shipped.'));
    if (summary.balance > 0 && !hasOpenReceipt && unplanned > 0 && poIsAtRisk(po, summary)) {
      tags.push(renderTag('bad', 'At risk', 'Unplanned open balance on a PO over 90 days old or with a received receipt.'));
    } else if (summary.balance > 0 && !hasOpenReceipt && unplanned > 0) {
      tags.push(renderTag('', 'Not yet planned', 'Young PO balance that is not yet planned for shipment.'));
    } else if (summary.balance > 0 && !hasOpenReceipt && planned > 0 && unplanned <= 0) {
      tags.push(renderTag('ok', 'Planned', 'All remaining open balance is assigned to a Draft or Booked container.'));
    }

    return `
      <tr class="lk" data-action="toggle:${attr(po.po)}">
        <td><b>${expanded ? '▾' : '▸'} ${esc(po.po)}</b>${tags.length ? ` ${tags.join(' ')}` : ''}</td>
        <td>${esc(wrapperLabel(po.vendorId))}</td>
        <td title="${attr(purchaserTitle(po.purchaser))}">${esc(po.buyer || '—')}</td>
        <td class="n">${formatNumber(summary.lineCount)}</td>
        <td class="n">${formatNumber(summary.ordered)}</td>
        <td class="n" title="Received is derived as ordered minus PO balance in this export">${summary.receivedPct == null ? '—' : `${summary.receivedPct.toFixed(0)}%`}</td>
        <td class="n">${planned ? formatNumber(planned) : '—'}</td>
        <td class="n">${formatNumber(summary.balance)}</td>
        <td class="n" title="${hasOpenReceipt ? 'Open balance is covered by an open receipt' : shipped > 0 ? 'Open balance is partly or fully on shipped containers' : 'Open balance with no open receipt and some balance not planned'}">${hasOpenReceipt ? '<span class="sub">In transit</span>' : unplanned > 0 ? `<span class="late">${formatNumber(unplanned)}</span>` : shipped > 0 ? '<span class="sub">In transit</span>' : '0'}</td>
        <td>${renderEtaCell(summary)}</td>
        <td>${renderShipmentCell(summary, po)}</td>
        <td>${renderStatusTag(summary.status)}</td>
      </tr>
      ${expanded ? `
        <tr class="sub2">
          <td colspan="12">${renderOrderDetail(po, summary)}</td>
        </tr>` : ''}`;
  }

  function renderOrderDetail(po, summary) {
    const headerFields = [
      ['PO', po.po],
      ['Vendor', po.vendorId || '—'],
      ['Purchaser', `${po.purchaser || '—'}${po.buyer && po.buyer !== po.purchaser ? ` (shown as ${po.buyer})` : ''}`],
      ['PO date', po.poDate ? formatDate(po.poDate) : '—'],
      ['FOB', po.fob ? `${po.fob}${po.port && po.port !== po.fob ? ` → ${po.port}` : ''}` : '—'],
      ['Marking', po.marking || '—'],
      ['Ready date', po.readyDate ? formatDate(po.readyDate) : '—'],
      ['Segment', SEGMENT_LABELS[po.segment] || po.segment || '—'],
      ['PO age', summary.ageDays == null ? '—' : `${formatNumber(summary.ageDays)} days`],
      ['PO value', formatValue(summary.totalValue)],
      ['Open PO value', formatValue(summary.openValue)],
    ];

    const headerGrid = headerFields.map(([label, value]) => `
      <div>
        <div class="sub">${esc(label)}</div>
        <div>${esc(value)}</div>
      </div>`).join('');
    const hasOpenReceipt = poHasOpenReceipt(po);

    return `
      <div class="detail">
        ${po.synthetic ? `<div class="note bad-note">PO header missing in PurchPO. Vendor “${esc(po.vendorId || 'unknown')}” was inferred from the PO number; treat these values as incomplete.</div>` : ''}
        <div class="detail-grid">${headerGrid}</div>

        ${renderPoVendorConfirmation(po)}
        ${renderPoContainers(po)}

        <h3>Receipts</h3>
        ${po.receipts.length ? `
          <div class="sc">
            <table class="compact-table">
              <thead>
                <tr>
                  <th>INVOICE</th>
                  <th>STATUS</th>
                  <th>ETA</th>
                  <th>RECEIVED</th>
                  <th>TRACKING / CONTAINER</th>
                  <th>TYPE</th>
                  <th>WAREHOUSE</th>
                  <th>MATCH</th>
                </tr>
              </thead>
              <tbody>
                ${po.receipts.map((receipt) => {
                  const warehouse = renderWarehouse(receipt);
                  return `
                    <tr>
                      <td class="mono">${esc(receipt.invoiceNo)}</td>
                      <td>${renderReceiptStatusTag(receipt)}</td>
                      <td>${receipt.etaDate ? `${formatDate(receipt.etaDate)}<br><span class="sub">${esc(relativeEta(receipt.etaDate))}</span>` : '—'}</td>
                      <td>${renderReceiptReceivedDate(receipt)}</td>
                      <td>${normalizeTracking(receipt.tracking)
                        ? `<a class="mono" href="#containers/${encodeURIComponent(receiptContainerKey(receipt))}" data-action="open-container:${attr(receiptContainerKey(receipt))}">${esc(normalizeTracking(receipt.tracking))}</a>`
                        : `<span class="sub">${esc(TRACKING_UNAVAILABLE)}</span>`}
                        ${receipt.reference ? `<br><span class="sub">Reference: ${esc(receipt.reference)}</span>` : ''}
                        ${receipt.containerId ? `<br><span class="sub">Container ${esc(receipt.containerId)}</span>` : ''}</td>
                      <td>${esc(receipt.type || '—')}</td>
                      <td title="${attr(warehouse.title)}">${esc(warehouse.label)}</td>
                      <td>${esc(receipt.matchType || '—')}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">No receipt matched to this PO.</div>'}

        <h3>Lines</h3>
        <div class="row detail-lines-header" style="margin-bottom:8px">
          <div class="sub">
            Received is derived from ordered minus PO balance in this export. Planned is assigned to a draft or booked container. “In container” is on a container marked Shipped. “In transit” also includes open receipts.
          </div>
          ${po.lines.length ? `<span class="sub">${formatNumber(po.lines.length)} lines · all shown; scroll the line table to review.</span>` : ''}
        </div>
        ${po.lines.length ? `
          <div class="sc detail-lines-scroll" tabindex="0" aria-label="Line items for PO ${attr(po.po)}">
            <table class="compact-table detail-lines-table">
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th>DESCRIPTION</th>
                  <th class="n">ORDERED</th>
                  <th class="n">RECEIVED</th>
                  <th class="n">PLANNED</th>
                  <th class="n">IN CONTAINER</th>
                  <th class="n">BALANCE</th>
                  <th class="n">UNPLANNED</th>
                  <th class="n">PRICE</th>
                  <th class="n">CBM</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                ${po.lines.map((line) => {
                  const effective = effectiveBalance(line);
                  const status = lineStatus(line);
                  const open = openUnitsForLine(line);
                  const shipped = shippedUnitsForLine(line);
                  const planned = Math.max(0, Math.min(plannedUnitsForLine(line), open - shipped));
                  const unplanned = unplannedUnitsForLine(line);
                  return `
                    <tr>
                      <td class="mono">${esc(line.itemId || '—')}</td>
                      <td>${esc(line.description || '—')}</td>
                      <td class="n">${formatNumber(line.ordered)}</td>
                      <td class="n">${formatNumber(receivedUnitsForLine(line))}</td>
                      <td class="n">${planned ? formatNumber(planned) : '—'}</td>
                      <td class="n">${shipped ? formatNumber(shipped) : '—'}</td>
                      <td class="n">${formatNumber(effective)}</td>
                      <td class="n">${hasOpenReceipt ? '<span class="sub">In transit</span>' : unplanned > 0 ? `<span class="late">${formatNumber(unplanned)}</span>` : shipped > 0 ? '<span class="sub">In transit</span>' : '0'}</td>
                      <td class="n">${line.price ? line.price.toFixed(3) : '—'}</td>
                      <td class="n">${line.cbm > 0 ? formatCbm(line.cbm) : '<span class="sub">—</span>'}</td>
                      <td>${status === 'Check data' ? renderTag('bad', status, 'Balance is negative or greater than ordered quantity') : renderStatusTag(status)}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">This PO has no line items in the detail export.</div>'}
      </div>`;
  }

  /* =========================================================================
     10. Container planning
     ========================================================================= */

  function plannerItems() {
    const items = [];

    poById.forEach((po) => {
      // Plan any open balance that is not already covered by an open receipt.
      // This deliberately includes partially received POs: their remainder is
      // exactly the balance that gets forgotten. Includes all segments so the
      // plan list matches the dashboard's at-risk / not-yet-planned POs.
      if (poHasOpenReceipt(po)) return;
      if (!poMatchesGlobal(po)) return;

      po.lines.forEach((line) => {
        const remaining = plannerRemaining(line);
        if (remaining <= 0) return;
        items.push({ line, po, remaining });
      });
    });

    items.sort((a, b) => {
      const poCompare = a.po.po.localeCompare(b.po.po);
      return poCompare || a.line.itemId.localeCompare(b.line.itemId);
    });

    return items;
  }

  function filterPlannerItems(items) {
    const query = String(state.plannerLineQuery || '').trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => [
      item.po.po,
      item.po.vendorId,
      item.line.itemId,
      item.line.description,
    ].join(' ').toLowerCase().includes(query));
  }

  function syncPlannerAssigned() {
    const assigned = {};
    state.plannerContainers.forEach((container) => {
      if (!containerIsEditable(container)) return;
      container.assignments.forEach((assignment) => {
        assigned[assignment.lineId] = (assigned[assignment.lineId] || 0) + assignment.units;
      });
    });
    state.plannerAssigned = assigned;
  }

  function plannerRemaining(line) {
    return Math.max(
      0,
      openUnitsForLine(line) - (state.plannerAssigned[line.id] || 0) - shippedUnitsForLine(line)
    );
  }

  function plannerUsedCbm(container) {
    return container.assignments.reduce((sum, assignment) => sum + (assignment.cbm || 0), 0);
  }

  function plannerMissingCbm(container) {
    return container.assignments.filter((assignment) => assignment.cbm == null).length;
  }

  function containerActivityFor(key) {
    const rows = state.containerActivity[key];
    return Array.isArray(rows) ? rows : [];
  }

  function addContainerActivity(key, type, title, remark = '', extra = {}) {
    if (!key) return;
    const rows = containerActivityFor(key).slice();
    rows.push(Object.assign({
      at: nowTimestamp(),
      type,
      title,
      remark: String(remark || ''),
    }, extra));
    state.containerActivity[key] = rows;
  }

  function openPlannerAddContainer() {
    state.plannerAddContainerOpen = true;
    render();
    setTimeout(() => {
      const input = document.getElementById('planner-add-container-name');
      if (input) input.focus();
    }, 0);
  }

  function closePlannerAddContainer() {
    if (!state.plannerAddContainerOpen) return;
    state.plannerAddContainerOpen = false;
    state.plannerPendingLineIds = [];
    render();
  }

  function addPlannerContainer(value, requestedType = '40HC') {
    const typed = String(value || '').trim();
    const typeKey = CONTAINER_TYPES[requestedType] ? requestedType : '40HC';
    const type = CONTAINER_TYPES[typeKey].label;
    const sequence = state.plannerContainerSequence + 1;
    const defaultName = `Container ${sequence}`;
    const name = typed
      ? safeContainerName(typed, `C-${sequence}`, defaultName)
      : defaultName;

    state.plannerContainerSequence = sequence;
    state.plannerContainers.push({
      id: `C-${sequence}`,
      name,
      type,
      capacity: CONTAINER_TYPES[typeKey].capacity,
      status: 'draft',
      sailingDate: '',
      port: '',
      etaDate: '',
      arrivedDate: '',
      assignments: [],
    });
    state.plannerActiveContainerId = `C-${sequence}`;
    state.plannerAddContainerOpen = false;
    addContainerActivity(
      `C-${sequence}`,
      'created',
      'Container created',
      `${type} · ${CONTAINER_TYPES[typeKey].capacity} CBM`
    );
    clearSummaryCache();
    persistDemoState();
    const pendingLineIds = Array.isArray(state.plannerPendingLineIds) ? state.plannerPendingLineIds.slice() : [];
    state.plannerPendingLineIds = [];
    render();
    showToast(`${name} added as Draft (${type}, ${CONTAINER_TYPES[typeKey].capacity} CBM).`);
    if (pendingLineIds.length) {
      requestPlanLines(pendingLineIds, `C-${sequence}`);
    }
  }

  function savePlannerPlanning(containerId) {
    const container = syncContainerFieldsFromDom(containerId);
    if (!container) return;
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(`${container.name} planning saved.`);
  }

  function removePlannerContainer(containerId) {
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!container) return;
    if (!containerIsEditable(container)) {
      showToast(`${container.id} is ${CONTAINER_STATUSES[containerStatusKey(container)].label.toLowerCase()} and locked.`);
      return;
    }
    state.plannerContainers = state.plannerContainers.filter((row) => row.id !== containerId);
    if (state.plannerActiveContainerId === containerId) state.plannerActiveContainerId = '';
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
  }

  function unassignPlanner(containerId, lineId, assignmentIndex) {
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!container) return;
    if (!containerIsEditable(container)) {
      showToast(`${container.id} is ${CONTAINER_STATUSES[containerStatusKey(container)].label.toLowerCase()} and locked.`);
      return;
    }
    const index = Number(assignmentIndex);
    const assignment = container.assignments[index];
    if (!assignment) return;
    container.assignments.splice(index, 1);
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
  }

  function clearPlanner() {
    const removable = state.plannerContainers.filter((container) => containerIsEditable(container));
    if (!removable.length) {
      showToast('No draft or booked planning to clear.');
      return;
    }
    const removedBlocks = removable.reduce((sum, container) => sum + container.assignments.length, 0);
    state.plannerContainers = state.plannerContainers.filter((container) => !containerIsEditable(container));
    state.plannerActiveContainerId = '';
    state.plannerSelectedLineId = null;
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(
      `Cleared ${formatNumber(removedBlocks)} draft/booked allocation${removedBlocks === 1 ? '' : 's'}. ` +
      'Shipped and arrived containers were kept.'
    );
  }

  function updateContainerFieldFromEvent(event) {
    const dataset = event.target.dataset || {};
    const containerId = dataset.containerSailing || dataset.containerPort;
    if (!containerId) return false;
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (container) {
      if (dataset.containerSailing) container.sailingDate = event.target.value;
      if (dataset.containerPort) container.port = event.target.value;
      if (event.type === 'change') {
        clearSummaryCache();
        persistDemoState();
      }
    }
    return true;
  }

  function syncContainerFieldsFromDom(containerId) {
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!container) return null;
    const sailing = document.querySelector(`[data-container-sailing="${containerId}"]`);
    if (sailing) container.sailingDate = sailing.value;
    const port = document.querySelector(`[data-container-port="${containerId}"]`);
    if (port) container.port = port.value;
    return container;
  }

  function markContainerBooked(containerId) {
    const container = syncContainerFieldsFromDom(containerId);
    if (!container) return;
    const statusKey = containerStatusKey(container);
    if (!containerIsEditable(container)) {
      showToast(`${container.id} is already ${CONTAINER_STATUSES[statusKey].label.toLowerCase()}.`);
      return;
    }
    if (!container.assignments.length) {
      showToast('Add at least one allocation before booking this container.');
      return;
    }
    if (statusKey === 'booked') {
      showToast(`${container.id} is already booked.`);
      return;
    }
    container.status = 'booked';
    addContainerActivity(
      container.id,
      'booked',
      'Booking confirmed',
      [container.sailingDate ? `Sailing ${formatDate(container.sailingDate)}` : '', container.port]
        .filter(Boolean)
        .join(' · ')
    );
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(`${container.name} marked booked${container.sailingDate ? ` · sailing ${formatDate(container.sailingDate)}` : ''}.`);
  }

  function markContainerShipped(containerId) {
    const container = syncContainerFieldsFromDom(containerId);
    if (!container) return;
    const statusKey = containerStatusKey(container);
    if (statusKey === 'shipped' || statusKey === 'arrived') {
      showToast(`${container.id} is already ${CONTAINER_STATUSES[statusKey].label.toLowerCase()}.`);
      return;
    }
    if (!container.assignments.length) {
      showToast('Add at least one allocation before shipping this container.');
      return;
    }
    if (!container.sailingDate) container.sailingDate = AS_OF;
    container.status = 'shipped';
    const units = containerUnits(container);
    addContainerActivity(
      container.id,
      'shipped',
      'Shipment marked as shipped',
      [`${formatNumber(units)} items`, container.port].filter(Boolean).join(' · ')
    );
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(
      `${container.name} marked shipped - ${formatNumber(units)} items moved to In transit` +
      `${container.sailingDate ? ` (sailing ${formatDate(container.sailingDate)})` : ''}.`
    );
  }

  function markContainerArrived(containerId) {
    const container = syncContainerFieldsFromDom(containerId);
    if (!container) return;
    const statusKey = containerStatusKey(container);
    if (statusKey !== 'shipped') {
      showToast('Mark the container as shipped before marking it arrived.');
      return;
    }
    if (!container.assignments.length) {
      showToast('This container has no allocated items to receive.');
      return;
    }
    const units = containerUnits(container);
    container.status = 'arrived';
    container.arrivedDate = AS_OF;
    container.assignments.forEach((assignment) => {
      state.simulatedLineQty[assignment.lineId] =
        (state.simulatedLineQty[assignment.lineId] || 0) + assignment.units;
    });
    const arrivalDetails = state.vendorDetails[container.id] || {};
    addContainerActivity(
      container.id,
      'arrived',
      'Container arrived',
      [
        `${formatNumber(units)} items received`,
        arrivalDetails.warehouse || '',
        container.port || '',
      ].filter(Boolean).join(' · ')
    );
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(
      `${container.name} marked arrived — ${formatNumber(units)} items added to received balances.`
    );
  }

  function ensurePlannerContainerForLines(lineIds) {
    const ids = Array.from(new Set((Array.isArray(lineIds) ? lineIds : [lineIds]).map(Number).filter((n) => Number.isFinite(n) && n > 0)));
    if (!ids.length) return false;
    const editable = state.plannerContainers.filter((row) => containerIsEditable(row));
    if (editable.length === 0) {
      state.plannerPendingLineIds = ids;
      openPlannerAddContainer();
      return true;
    }
    return false;
  }

  function requestPlanLines(lineIds, containerId) {
    const ids = Array.from(new Set((Array.isArray(lineIds) ? lineIds : [lineIds]).map(Number).filter((n) => Number.isFinite(n) && n > 0)));
    if (!ids.length) return false;
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!container) {
      // No target container: prompt to create one and assign after.
      if (ensurePlannerContainerForLines(ids)) return true;
      showToast('Select or create a container first.');
      return false;
    }
    if (!containerIsEditable(container)) {
      showToast(`${container.id} is ${CONTAINER_STATUSES[containerStatusKey(container)].label.toLowerCase()} and locked.`);
      return false;
    }

    // Single line keeps the quantity dialog (existing behavior).
    if (ids.length === 1) {
      return requestPlanLine(ids[0], containerId);
    }

    // Multiple lines: ask for quantities in a table dialog.
    const items = ids.map((lineId) => {
      const line = lineById.get(Number(lineId));
      if (!line) return null;
      const remaining = plannerRemaining(line);
      if (remaining <= 0) return null;
      const carton = line.boxQty > 0 ? line.boxQty : 1;
      return {
        lineId: line.id,
        qty: remaining,
        remaining,
        carton,
      };
    }).filter(Boolean);

    if (!items.length) {
      showToast('Selected lines are already fully planned or shipped.');
      return false;
    }

    state.plannerActiveContainerId = container.id;
    state.plannerPendingAssignment = null;
    state.plannerPendingMultiAssignment = { containerId: container.id, items };
    render();
    return true;
  }

  function requestPlanLine(lineId, containerId) {
    const line = lineById.get(Number(lineId));
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!line || !container) {
      if (!container && line) {
        if (ensurePlannerContainerForLines([line.id])) return true;
      }
      return false;
    }

    if (!containerIsEditable(container)) {
      showToast(`${container.id} is ${CONTAINER_STATUSES[containerStatusKey(container)].label.toLowerCase()} and locked.`);
      return false;
    }

    if (plannerRemaining(line) <= 0) {
      showToast('This line is already fully planned or shipped.');
      return false;
    }

    state.plannerActiveContainerId = container.id;
    state.plannerSelectedLineId = null;
    state.plannerSelectedLineIds = [];
    state.plannerPendingAssignment = { lineId: line.id, containerId: container.id };
    render();
    setTimeout(() => {
      const input = document.getElementById('planner-assignment-qty');
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
    return true;
  }

  function cancelPlannerAssignment() {
    if (!state.plannerPendingAssignment) return;
    state.plannerPendingAssignment = null;
    render();
  }

  function confirmPlannerAssignment() {
    const pending = state.plannerPendingAssignment;
    if (!pending) return;
    const input = document.getElementById('planner-assignment-qty');
    const requested = Number(input ? input.value : '');
    if (!Number.isFinite(requested) || requested <= 0) {
      showToast('Enter a quantity greater than 0.');
      if (input) input.focus();
      return;
    }
    planLine(pending.lineId, pending.containerId, requested);
  }

  function planLine(lineId, containerId, requestedUnits = null, options = {}) {
    const opts = options || {};
    const silent = !!opts.silent;
    const skipRender = !!opts.skipRender;
    const line = lineById.get(Number(lineId));
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!line || !container) return false;

    if (!containerIsEditable(container)) {
      if (!silent) showToast(`${container.id} is ${CONTAINER_STATUSES[containerStatusKey(container)].label.toLowerCase()} and locked.`);
      return false;
    }

    const remaining = plannerRemaining(line);
    if (remaining <= 0) {
      if (!silent) showToast('This line is already fully planned or shipped.');
      return false;
    }

    const carton = line.boxQty > 0 ? line.boxQty : 1;
    const cbmPerUnit = line.cbm > 0 && line.ordered > 0 ? line.cbm / line.ordered : null;
    let units = requestedUnits != null && requestedUnits > 0 ? Math.min(remaining, requestedUnits) : remaining;

    if (cbmPerUnit != null) {
      const availableCbm = Math.max(0, container.capacity - plannerUsedCbm(container));
      const maxUnits = Math.floor(availableCbm / cbmPerUnit);
      units = Math.min(units, maxUnits);
    }

    const requested = units;
    const snapped = Math.floor(units / carton) * carton;
    if (snapped > 0) {
      units = snapped;
    } else if (remaining < carton && requested === remaining) {
      // A final balance smaller than one carton can be planned as a partial
      // block; otherwise a sub-carton remainder would be impossible to plan.
      units = remaining;
    } else {
      units = 0;
    }

    if (units <= 0) {
      const capacityUnits = cbmPerUnit == null
        ? null
        : Math.floor(Math.max(0, container.capacity - plannerUsedCbm(container)) / cbmPerUnit);
      const cbmLimited = capacityUnits != null && capacityUnits < carton;
      showToast(
        cbmLimited
          ? `Not enough CBM left in ${container.id} for this allocation.`
          : `Quantity must be at least one full carton (${formatNumber(carton)} items).`
      );
      return false;
    }

    const cbm = cbmPerUnit == null ? null : units * cbmPerUnit;
    const blockNumber = state.plannerContainers
      .flatMap((row) => row.assignments)
      .filter((assignment) => assignment.lineId === line.id).length + 1;
    const po = line.poRef;
    const poAlreadyPlanned = po && container.assignments.some((assignment) => {
      const existingLine = lineById.get(assignment.lineId);
      return existingLine && existingLine.poRef && existingLine.poRef.po === po.po;
    });
    const poHasEvent = po && containerActivityFor(container.id)
      .some((event) => event.type === 'po-added' && event.po === po.po);
    container.assignments.push({
      lineId: line.id,
      units,
      plannedUnits: units,
      cbm,
      cbmPerUnit,
      carton,
      block: `B${blockNumber}`,
    });
    if (po && !poAlreadyPlanned && !poHasEvent) {
      addContainerActivity(
        container.id,
        'po-added',
        `PO ${po.po} added`,
        po.vendorId ? `Vendor ${po.vendorId}` : '',
        { po: po.po }
      );
    }
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    state.plannerSelectedLineId = null;
    state.plannerSelectedLineIds = [];
    state.plannerPendingAssignment = null;
    if (!skipRender) render();
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    state.plannerSelectedLineId = null;
    state.plannerSelectedLineIds = [];
    state.plannerPendingAssignment = null;
    if (!skipRender) render();
    if (!silent) showToast(`${formatNumber(units)} items of ${line.itemId} planned into ${container.name || container.id}${cbm == null ? ' - CBM missing' : ''}.`);
    return true;
  }

  function renderPlannerLine(item) {
    const { line, po, remaining } = item;
    const carton = line.boxQty > 0 ? line.boxQty : 1;
    const selectedIds = new Set((state.plannerSelectedLineIds || []).map(Number));
    const selected = selectedIds.has(Number(line.id));
    const atRisk = poIsAtRisk(po, getPoSummary(po));
    const tags = [];

    if (line.cbm <= 0) tags.push(renderTag('bad', 'CBM missing', 'This line cannot be counted in the container fill.'));
    if (line.boxQty <= 0) tags.push(renderTag('wn', 'Box qty missing', 'Carton snapping falls back to one item.'));
    if (line.boxQty > 0 && remaining < carton) tags.push(renderTag('wn', 'Final partial carton', 'The remaining balance is smaller than one carton; it can still be planned as a partial quantity.'));
    if (line.isCheckData) tags.push(renderTag('bad', 'Check data'));

    return `
      <div
        class="blk planner-line-card${selected ? ' sel' : ''} ${atRisk ? 'risk-at' : 'risk-plan'}"
        draggable="true"
        data-planner-line="${line.id}"
        data-po="${attr(po.po)}"
        data-vendor="${attr(po.vendorId || '')}"
        title="Click to select/unselect. Drag selected items into a container. If no container exists, you will be asked to create one."
      >
        <div class="planner-line-select" aria-hidden="true">
          <span class="planner-check${selected ? ' checked' : ''}">${selected ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 8 6.5 11.5 13 4.5"/></svg>' : ''}</span>
        </div>
        <div class="planner-line-main">
          <div class="planner-line-head">
            <div class="planner-line-field">
              <span class="planner-line-label">PO:</span>
              <button type="button" class="planner-po-link mono" data-action="open-po-detail:${attr(po.po || '')}" title="View PO details">${esc(po.po || '-')}</button>
            </div>
            <div class="planner-line-field">
              <span class="planner-line-label">Item ID:</span>
              <b class="mono">${esc(line.itemId || '-')}</b>
            </div>
          </div>
          <div class="planner-line-meta">
            <span><span class="planner-line-label">Remaining:</span> <b>${formatNumber(remaining)} items</b></span>
          </div>
          ${tags.length ? `<div class="planner-line-tags">${tags.join(' ')}</div>` : ''}
        </div>
      </div>`;
  }

  function renderPlannerLineGroups(items) {
    return items.map(renderPlannerLine).join('')
      || `<div class="sub">${state.plannerLineQuery ? 'No PO lines match this search.' : 'No at-risk or not-yet-planned PO balances in this filter.'}</div>`;
  }

  function updatePlannerLines() {
    const host = document.getElementById('planner-lines-zone');
    if (!host) return;
    const items = filterPlannerItems(plannerItems());
    host.innerHTML = renderPlannerLineGroups(items);
    bindPlannerDragAndDrop();
  }

  function renderPlannerMultiAssignmentDialog() {
    const pending = state.plannerPendingMultiAssignment;
    if (!pending) return '';
    const container = state.plannerContainers.find((row) => row.id === pending.containerId);
    if (!container) return '';
    const items = (pending.items || []).map((item) => {
      const line = lineById.get(Number(item.lineId));
      if (!line) return null;
      const po = poById.get(line.po) || line.poRef || null;
      const remaining = plannerRemaining(line);
      return { ...item, line, po, remaining, carton: line.boxQty > 0 ? line.boxQty : 1 };
    }).filter((row) => row && row.remaining > 0);
    if (!items.length) return '';

    const rows = items.map((row, index) => `
      <tr>
        <td class="mono">${esc(row.po ? row.po.po : (row.line.po || '-'))}</td>
        <td><span class="mono">${esc(row.line.itemId || '-')}</span><div class="sub">${esc(row.line.description || '')}</div></td>
        <td class="n">${formatNumber(row.remaining)}</td>
        <td class="n">${formatNumber(row.carton)}</td>
        <td class="n">
          <input
            class="qty-input planner-multi-qty"
            type="number"
            min="0"
            max="${row.remaining}"
            step="1"
            value="${Math.min(row.remaining, Number(row.qty) || row.remaining)}"
            data-multi-assign-line="${row.line.id}"
            aria-label="Quantity for ${attr(row.line.itemId || row.line.id)}"
          >
        </td>
      </tr>`).join('');

    return `
      <div class="modal-backdrop">
        <div class="modal-card planner-multi-assign-modal" role="dialog" aria-modal="true" aria-labelledby="planner-multi-assign-title">
          <div class="modal-head">
            <div>
              <h2 id="planner-multi-assign-title">Add quantities to ${esc(container.name || container.id)}</h2>
            </div>
            <button type="button" class="modal-close" data-action="cancel-planner-multi-assignment" aria-label="Close">&times;</button>
          </div>
          <div class="sc">
            <table class="compact-table planner-multi-assign-table">
              <thead>
                <tr>
                  <th>PO</th>
                  <th>Item</th>
                  <th class="n">Available</th>
                  <th class="n">Carton</th>
                  <th class="n">Qty to add</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="modal-actions">
            <button type="button" class="s" data-action="cancel-planner-multi-assignment">Cancel</button>
            <button type="button" class="p" data-action="confirm-planner-multi-assignment">Add to container</button>
          </div>
        </div>
      </div>`;
  }

  function confirmPlannerMultiAssignment() {
    const pending = state.plannerPendingMultiAssignment;
    if (!pending) return;
    const container = state.plannerContainers.find((row) => row.id === pending.containerId);
    if (!container) {
      state.plannerPendingMultiAssignment = null;
      render();
      return;
    }
    const inputs = Array.from(document.querySelectorAll('[data-multi-assign-line]'));
    const qtyByLine = new Map();
    inputs.forEach((input) => {
      const lineId = Number(input.getAttribute('data-multi-assign-line'));
      const qty = Number(input.value);
      qtyByLine.set(lineId, Number.isFinite(qty) && qty > 0 ? qty : 0);
    });

    let plannedCount = 0;
    let plannedUnits = 0;
    const skipped = [];
    (pending.items || []).forEach((item) => {
      const lineId = Number(item.lineId);
      const requested = qtyByLine.has(lineId) ? qtyByLine.get(lineId) : Number(item.qty) || 0;
      if (!requested || requested <= 0) return;
      const line = lineById.get(Number(lineId));
      if (!line) return;
      const before = plannerRemaining(line);
      const ok = planLine(lineId, pending.containerId, requested, { silent: true, skipRender: true });
      const afterLine = lineById.get(Number(lineId));
      const after = afterLine ? plannerRemaining(afterLine) : before;
      if (ok && after < before) {
        plannedCount += 1;
        plannedUnits += (before - after);
      } else {
        skipped.push(line.itemId || String(lineId));
      }
    });

    state.plannerPendingMultiAssignment = null;
    state.plannerSelectedLineIds = [];
    state.plannerSelectedLineId = null;
    state.plannerActiveContainerId = container.id;
    clearSummaryCache();
    persistDemoState();
    render();
    if (plannedCount > 0) {
      const msg = `Planned ${formatNumber(plannedUnits)} items across ${formatNumber(plannedCount)} line${plannedCount === 1 ? '' : 's'} into ${container.name}.`;
      showToast(skipped.length ? `${msg} Some lines could not be fully planned.` : msg);
    } else {
      showToast('No quantities were planned.');
    }
  }

  function cancelPlannerMultiAssignment() {
    if (!state.plannerPendingMultiAssignment) return;
    state.plannerPendingMultiAssignment = null;
    render();
  }

  function renderPlannerAssignmentDialog() {
    const pending = state.plannerPendingAssignment;
    if (!pending) return '';

    const line = lineById.get(Number(pending.lineId));
    const container = state.plannerContainers.find((row) => row.id === pending.containerId);
    if (!line || !container) return '';

    const remaining = plannerRemaining(line);
    if (remaining <= 0) return '';
    const carton = line.boxQty > 0 ? line.boxQty : 1;

    return `
      <div class="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="planner-assignment-title">
          <div>
            <h2 id="planner-assignment-title">Add quantity</h2>
            <div class="sub">${esc(container.id)} · ${esc(container.type)}</div>
          </div>
          <div class="assignment-summary">
            <b class="mono">${esc(line.itemId || '—')}</b> · ${esc(line.description || '—')}
            <div class="sub">
              ${line.poRef ? `${esc(line.poRef.po)} · ` : ''}${formatNumber(remaining)} items available ·
              ${formatNumber(carton)} items per carton
            </div>
          </div>
          <label class="field-label" for="planner-assignment-qty">Quantity to add</label>
          <input
            id="planner-assignment-qty"
            class="qty-input assignment-qty"
            type="number"
            min="1"
            max="${remaining}"
            step="1"
            value="${remaining}"
          >
          <div class="modal-actions">
            <button class="s" data-action="cancel-planner-assignment">Cancel</button>
            <button class="p" data-action="confirm-planner-assignment">Add to container</button>
          </div>
        </div>
      </div>`;
  }

  /* =========================================================================
     10b. Containers
     ========================================================================= */

  function realContainerGroups() {
    const groups = new Map();

    receiptRows.forEach((receipt) => {
      const key = receiptContainerKey(receipt);
      if (!groups.has(key)) {
        const tracking = normalizeTracking(receipt.tracking);
        groups.set(key, {
          key,
          tracking,
          label: tracking || TRACKING_UNAVAILABLE,
          isContainer: isContainerShaped(tracking),
          isBlank: !tracking,
          receipts: [],
        });
      }
      groups.get(key).receipts.push(receipt);
    });

    return Array.from(groups.values()).sort((a, b) => {
      const aEta = realGroupEta(a) || '9999-12-31';
      const bEta = realGroupEta(b) || '9999-12-31';
      return aEta.localeCompare(bEta) || a.label.localeCompare(b.label);
    });
  }

  function realGroupEta(group) {
    return group.receipts
      .map((receipt) => receipt.etaDate)
      .filter(Boolean)
      .sort()[0] || '';
  }

  function realGroupReceived(group) {
    return group.receipts.length > 0 && group.receipts.every((receipt) => isReceiptReceived(receipt));
  }

  function realGroupStatus(group) {
    const rank = {
      Overdue: 5,
      Unmatched: 4,
      'No ETA': 3,
      'In transit': 2,
      'Invalid data': 1,
      Received: 0,
    };
    return group.receipts.reduce((worst, receipt) => {
      const status = getReceiptStatus(receipt);
      return (rank[status] ?? 0) > (rank[worst] ?? 0) ? status : worst;
    }, 'Received');
  }

  function realGroupPos(group) {
    return Array.from(new Set(group.receipts.map((receipt) => receipt.matchPo).filter(Boolean)))
      .map((poNumber) => poById.get(poNumber))
      .filter(Boolean);
  }

  function realGroupVendors(group) {
    return Array.from(new Set(group.receipts.map((receipt) => receipt.vendorId).filter(Boolean))).sort();
  }

  function plannerContainerPos(container) {
    const seen = new Set();
    const rows = [];
    container.assignments.forEach((assignment) => {
      const line = lineById.get(assignment.lineId);
      const po = line && line.poRef;
      if (!po || seen.has(po.po)) return;
      seen.add(po.po);
      rows.push(po);
    });
    return rows.sort((a, b) => a.po.localeCompare(b.po));
  }

  function plannerContainerVendors(container) {
    return Array.from(new Set(plannerContainerPos(container).map((po) => po.vendorId).filter(Boolean))).sort();
  }

  function realGroupSearchText(group) {
    return [
      group.key,
      group.label,
      ...group.receipts.flatMap((receipt) => [
        receipt.invoiceNo,
        receipt.matchPo,
        receipt.vendorId,
        receipt.type,
        receipt.reference,
      ]),
    ].filter(Boolean).join(' ').toLowerCase();
  }

  function plannerContainerSearchText(container) {
    return [
      container.id,
      container.name,
      container.type,
      container.port,
      ...plannerContainerVendors(container),
      ...plannerContainerPos(container).map((po) => po.po),
    ].filter(Boolean).join(' ').toLowerCase();
  }

  function containerViewCounts() {
    const groups = realContainerGroups();
    return {
      plan: state.plannerContainers.filter((container) => containerIsEditable(container)).length,
      water: state.plannerContainers.filter((container) => containerStatusKey(container) === 'shipped').length
        + groups.filter((group) => !group.isBlank && !realGroupReceived(group)).length,
      arrived: state.plannerContainers.filter((container) => containerStatusKey(container) === 'arrived').length
        + groups.filter((group) => !group.isBlank && realGroupReceived(group)).length,
    };
  }

  function containerRecordsForView(view) {
    const rows = [];
    if (view === 'plan') {
      state.plannerContainers
        .filter((container) => containerIsEditable(container))
        .forEach((container) => rows.push({ kind: 'planner', key: container.id, container }));
      return rows;
    }

    state.plannerContainers
      .filter((container) => containerStatusKey(container) === (view === 'arrived' ? 'arrived' : 'shipped'))
      .forEach((container) => rows.push({ kind: 'planner', key: container.id, container }));

    realContainerGroups()
      .filter((group) => !group.isBlank && (view === 'arrived' ? realGroupReceived(group) : !realGroupReceived(group)))
      .forEach((group) => rows.push({ kind: 'real', key: group.key, group }));

    return rows;
  }

  function findContainerRecord(key) {
    const decoded = decodeURIComponent(String(key || ''));
    const container = state.plannerContainers.find((row) => row.id === decoded);
    if (container) return { kind: 'planner', key: container.id, container };
    const normalized = normalizeTracking(decoded);
    const group = realContainerGroups().find((row) =>
      row.key === decoded || row.label === decoded || (normalized && row.tracking === normalized));
    if (group) return { kind: 'real', key: group.key, group };
    return null;
  }

  function containerRecordLabel(record) {
    if (record.kind === 'planner') return record.container.name || record.container.id;
    return `Container ${record.group.label}`;
  }

  function containerRecordType(record) {
    if (record.kind === 'planner') return record.container.type;
    return Array.from(new Set(record.group.receipts.map((receipt) => receipt.type).filter(Boolean))).join(', ') || '—';
  }

  function containerRecordVendors(record) {
    return record.kind === 'planner' ? plannerContainerVendors(record.container) : realGroupVendors(record.group);
  }

  function containerRecordPos(record) {
    return record.kind === 'planner' ? plannerContainerPos(record.container) : realGroupPos(record.group);
  }

  function containerRecordWarehouse(record) {
    if (record.kind === 'planner') return '';
    const receipt = record.group.receipts.find((row) => row.warehouse) || record.group.receipts[0];
    return receipt ? renderWarehouse(receipt).label : '';
  }

  function containerRecordPort(record) {
    if (record.kind === 'planner') return record.container.port || '';
    const ports = Array.from(new Set(containerRecordPos(record)
      .map((po) => po.port || po.fob)
      .filter(Boolean)));
    return ports.join(', ');
  }

  function inferredVendorDetails(record) {
    if (record.kind === 'planner') {
      const container = record.container;
      return {
        tracking: container.name || container.id,
        invoice: '',
        vessel: '',
        etd: container.sailingDate || '',
        eta: container.etaDate || '',
        port: container.port || '',
        warehouse: '',
        cartons: null,
        grossWeight: null,
        cbm: Number(plannerUsedCbm(container).toFixed(2)),
        status: CONTAINER_STATUSES[containerStatusKey(container)].label,
        source: '',
        contact: '',
        notes: '',
      };
    }

    const group = record.group;
    return {
      tracking: group.tracking || '',
      invoice: Array.from(new Set(group.receipts.map((receipt) => receipt.invoiceNo).filter(Boolean))).join(', '),
      vessel: '',
      etd: '',
      eta: realGroupEta(group),
      port: containerRecordPort(record),
      warehouse: containerRecordWarehouse(record),
      cartons: null,
      grossWeight: null,
      cbm: null,
      status: receiptStatusLabel(realGroupStatus(group)),
      source: '',
      contact: '',
      notes: '',
    };
  }

  function vendorDetailsFor(record) {
    const saved = state.vendorDetails[record.key];
    return Object.assign(inferredVendorDetails(record), saved && typeof saved === 'object' ? saved : {});
  }

  function containerNextAction(record) {
    if (record.kind === 'planner') {
      const container = record.container;
      const key = containerStatusKey(container);
      if (key === 'draft') {
        return `<button class="p" data-action="book-container:${attr(container.id)}">Mark booked</button>`;
      }
      if (key === 'booked') {
        return `<button class="p" data-action="confirm-ship-as-planned:${attr(container.id)}">Shipped as planned</button>`;
      }
      if (key === 'shipped') {
        return `<button class="p" data-action="arrive-container:${attr(container.id)}">Mark arrived</button>`;
      }
      return '<span class="tag ok">Arrived</span>';
    }

    if (!realGroupReceived(record.group)) {
      return `<button class="p" data-action="arrive-real:${attr(record.key)}">Mark arrived</button>`;
    }
    return '<span class="tag ok">Arrived</span>';
  }

  function renderContainerStepper(record) {
    const statusKey = record.kind === 'planner'
      ? containerStatusKey(record.container)
      : (realGroupReceived(record.group) ? 'arrived' : 'shipped');
    const labels = ['Draft', 'Booked', 'Shipped', 'Arrived'];
    const current = labels.findIndex((label) => label.toLowerCase() === statusKey);
    return `
      <ol class="container-stepper" aria-label="Container status ${attr(labels[current])}">
        ${labels.map((label, index) => `
          <li class="container-step${index < current ? ' done' : ''}${index === current ? ' current' : ' future'}"${index === current ? ' aria-current="step"' : ''}>
            <i aria-hidden="true">${index < current ? '✓' : index + 1}</i>
            <span>${esc(label)}</span>
          </li>`).join('')}
      </ol>`;
  }

  function containerTrackingStatus(record, details) {
    const statusKey = record.kind === 'planner'
      ? containerStatusKey(record.container)
      : (realGroupReceived(record.group) ? 'arrived' : 'shipped');
    if (statusKey === 'arrived') return { label: 'Arrived', variant: 'ok' };

    const eta = details.eta || '';
    const daysPast = eta ? diffDays(eta, todayIso()) : null;
    if (daysPast !== null && daysPast > 0) {
      return {
        label: `${formatNumber(daysPast)} day${daysPast === 1 ? '' : 's'} past ETA`,
        variant: 'bad',
      };
    }
    if (daysPast === 0) return { label: 'Due today', variant: 'wn' };

    if (statusKey === 'draft') {
      return { label: 'Not yet booked', variant: eta ? 'info' : 'wn' };
    }
    if (statusKey === 'booked') {
      return { label: eta ? 'Booked · on schedule' : 'Booked · ETA not set', variant: eta ? 'info' : 'wn' };
    }
    return { label: eta ? 'Moving as expected' : 'In transit · ETA not set', variant: eta ? 'ok' : 'wn' };
  }

  function compactTextList(values, limit = 3) {
    const list = values.filter(Boolean);
    if (!list.length) return '—';
    const shown = list.slice(0, limit).join(', ');
    const extra = list.length - limit;
    return `${esc(shown)}${extra > 0 ? ` +${formatNumber(extra)}` : ''}`;
  }

  function renderContainerPos(pos, limit = 3) {
    if (!pos.length) return '—';
    const shown = pos.slice(0, limit)
      .map((po) => `<a href="#orders" data-action="openpo:${attr(po.po)}">${esc(po.po)}</a>`)
      .join(', ');
    const extra = pos.length - limit;
    return `<span title="${attr(pos.map((po) => po.po).join(', '))}">${shown}${extra > 0 ? ` +${formatNumber(extra)}` : ''}</span>`;
  }

  function renderContainerDetailHeader(record) {
    const details = vendorDetailsFor(record);
    const vendors = containerRecordVendors(record);
    const pos = containerRecordPos(record);
    const sailing = details.etd || (record.kind === 'planner' ? record.container.sailingDate : '');
    const trackingStatus = containerTrackingStatus(record, details);
    const trackingTag = record.kind === 'real' && !record.group.isContainer
      ? renderTag('wn', 'LCL / carrier reference', 'This receipt export value is not a standard container number.')
      : '';
    const nameField = record.kind === 'planner'
      ? `
        <label class="container-name-field">
          <span class="field-label">Container ID / tracking no.</span>
          <input type="text" data-container-name="${attr(record.container.id)}" value="${attr(record.container.name)}">
        </label>`
      : `
        <div>
          <div class="field-label">Container ID / tracking no.</div>
          <div class="container-id-value"><b class="mono">${esc(record.group.label)}</b> ${trackingTag}</div>
        </div>`;

    return `
      <div class="container-detail-header container-tracking-header">
        <div class="row">
          <div>
            <h2>Container tracking</h2>
            <div class="tracking-status ${trackingStatus.variant}" role="status">${esc(trackingStatus.label)}</div>
          </div>
          <div class="row container-detail-actions">
            ${containerNextAction(record)}
            <button class="s" data-action="close-container">Close</button>
          </div>
        </div>

        <div class="detail-grid container-detail-grid container-tracking-grid">
          <div>${nameField}</div>
          <div><div class="field-label">Container type</div><div>${esc(containerRecordType(record))}</div></div>
          <div><div class="field-label">Vendors</div><div title="${attr(vendors.join(', '))}">${compactTextList(vendors)}</div></div>
          <div><div class="field-label">POs inside</div><div>${renderContainerPos(pos)}</div></div>
          <div><div class="field-label">Port</div><div>${esc(details.port || '—')}</div></div>
          <div><div class="field-label">Sailing date</div><div>${sailing ? formatDate(sailing) : '—'}</div></div>
          <div><div class="field-label">ETA</div><div>${details.eta ? formatDate(details.eta) : '—'}</div></div>
          <div><div class="field-label">Warehouse</div><div>${esc(details.warehouse || '—')}</div></div>
        </div>

        ${renderContainerStepper(record)}
      </div>`;
  }

  function containerActivityEvents(record) {
    const events = containerActivityFor(record.key).map((event) => Object.assign({}, event));
    const hasArrivedEvent = events.some((event) => event.type === 'arrived');

    if (!hasArrivedEvent) {
      if (record.kind === 'planner' && record.container.arrivedDate) {
        const details = vendorDetailsFor(record);
        events.push({
          at: record.container.arrivedDate,
          type: 'arrived',
          title: 'Container arrived',
          remark: [details.warehouse, record.container.port].filter(Boolean).join(' · '),
        });
      } else if (record.kind === 'real') {
        record.group.receipts.forEach((receipt) => {
          const receivedDate = receiptReceivedDate(receipt);
          if (!receivedDate) return;
          const warehouse = renderWarehouse(receipt).label;
          events.push({
            at: receivedDate,
            type: 'arrived',
            title: 'Vendor shipment received',
            remark: [
              receipt.invoiceNo ? `Invoice ${receipt.invoiceNo}` : '',
              receipt.vendorId || '',
              warehouse === '—' ? '' : warehouse,
            ].filter(Boolean).join(' · '),
          });
        });
      }
    }

    return events
      .filter((event) => event && event.at)
      .sort((a, b) => {
        const aTime = Date.parse(a.at);
        const bTime = Date.parse(b.at);
        return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
      });
  }

  function renderContainerActivity(record) {
    const events = containerActivityEvents(record);
    return `
      <section class="container-detail-section container-activity-section">
        <div class="row">
          <div>
            <h3>Activity</h3>
            <div class="sub">Latest first</div>
          </div>
        </div>
        ${events.length ? `
          <ol class="container-activity">
            ${events.map((event) => `
              <li class="activity-event">
                <div class="activity-head">
                  <b>${esc(event.title || 'Update')}</b>
                  <time class="sub" datetime="${attr(event.at)}">${formatDateTime(event.at)}</time>
                </div>
                ${event.remark ? `<div class="sub activity-remark">${esc(event.remark)}</div>` : ''}
              </li>`).join('')}
          </ol>` : `
          <div class="activity-empty sub">No activity recorded for this container yet. Status changes and ETA edits will appear here.</div>`}
      </section>`;
  }

  function plannerAssignmentSummary(container) {
    const rows = new Map();

    container.assignments.forEach((assignment) => {
      const line = lineById.get(assignment.lineId);
      if (!line) return;
      if (!rows.has(line.id)) {
        rows.set(line.id, {
          line,
          po: line.poRef,
          units: 0,
          plannedUnits: 0,
          cbm: 0,
          blocks: [],
        });
      }
      const row = rows.get(line.id);
      row.units += assignment.units;
      row.plannedUnits += assignment.plannedUnits == null ? assignment.units : assignment.plannedUnits;
      row.cbm += assignment.cbm || 0;
      row.blocks.push(assignment.block || 'B1');
    });

    const status = containerStatusKey(container);
    const result = Array.from(rows.values()).map((row) => {
      const open = openUnitsForLine(row.line);
      const balanceAfter = status === 'arrived' ? open : Math.max(0, open - row.units);
      let otherPlanning = plannedUnitsForLine(row.line) + shippedUnitsForLine(row.line);
      if (containerIsEditable(container) || status === 'shipped') otherPlanning -= row.units;
      otherPlanning = Math.max(0, otherPlanning);
      const shortfall = Math.max(0, row.plannedUnits - row.units);
      const unplanned = unplannedUnitsForLine(row.line);
      let resultLabel = 'Not planned';
      let resultVariant = 'wn';
      if (shortfall > 0) {
        resultLabel = `Short by ${formatNumber(shortfall)}`;
        resultVariant = 'bad';
      } else if (balanceAfter <= 0) {
        resultLabel = 'Done';
        resultVariant = 'ok';
      } else if (otherPlanning > 0) {
        resultLabel = 'Balance planned elsewhere';
        resultVariant = 'info';
      }
      return {
        ...row,
        open,
        balanceAfter,
        shortfall,
        unplanned,
        resultLabel,
        resultVariant,
      };
    }).sort((a, b) => {
      const aPo = a.po ? a.po.po : '';
      const bPo = b.po ? b.po.po : '';
      return aPo.localeCompare(bPo) || a.line.itemId.localeCompare(b.line.itemId);
    });

    return {
      rows: result,
      poCount: new Set(result.map((row) => row.po && row.po.po).filter(Boolean)).size,
      lineCount: result.length,
      balanceLeft: result.filter((row) => row.balanceAfter > 0).length,
      notPlanned: result.filter((row) => row.resultLabel === 'Not planned').length,
    };
  }

  function renderShippedLineEditor(container, row) {
    const editKey = `${container.id}:${row.line.id}`;
    if (state.shippingLineEdit !== editKey) return '';
    return `
      <div class="shipped-line-editor">
        <label class="field-label" for="shipped-line-qty">Actually shipped</label>
        <div class="row">
          <input id="shipped-line-qty" class="qty-input" type="number" min="0" max="${row.plannedUnits}" step="1" value="${row.units}" data-shipped-line-input>
          <button class="p s" data-action="save-shipped-line:${attr(container.id)}:${row.line.id}">Save</button>
          <button class="s" data-action="cancel-shipped-line">Cancel</button>
        </div>
        <div class="sub">Planned ${formatNumber(row.plannedUnits)}. Any shortfall returns to the PO as unplanned.</div>
      </div>`;
  }

  function renderPlannerContainerContents(container) {
    const summary = plannerAssignmentSummary(container);
    const statusKey = containerStatusKey(container);
    const canEditShipped = statusKey === 'booked' || statusKey === 'shipped';

    return `
      <section class="container-detail-section">
        <div class="row">
          <div>
            <h3>Contents</h3>
            <div class="sub">${formatNumber(summary.poCount)} POs, ${formatNumber(summary.lineCount)} lines, ${formatNumber(summary.balanceLeft)} with balance left, ${formatNumber(summary.notPlanned)} not planned.</div>
          </div>
          ${statusKey === 'booked' ? '<span class="tag wn">Booked · confirm shipment when ready</span>' : ''}
        </div>
        ${summary.rows.length ? `
          <div class="sc container-contents-scroll">
            <table class="compact-table container-contents-table">
              <thead>
                <tr>
                  <th>VENDOR</th>
                  <th>PO</th>
                  <th>ITEM</th>
                  <th class="n">ORDERED</th>
                  <th class="n">IN THIS CONTAINER</th>
                  <th class="n">BALANCE AFTER</th>
                  <th>RESULT</th>
                </tr>
              </thead>
              <tbody>
                ${summary.rows.map((row) => `
                  <tr>
                    <td>${esc(row.po ? row.po.vendorId || '—' : '—')}</td>
                    <td>${row.po ? `<a href="#orders" data-action="openpo:${attr(row.po.po)}"><b>${esc(row.po.po)}</b></a>` : '—'}</td>
                    <td><span class="mono">${esc(row.line.itemId || '—')}</span><div class="sub">${esc(row.line.description || '—')}</div></td>
                    <td class="n">${formatNumber(row.line.ordered)}</td>
                    <td class="n">
                      <b>${formatNumber(row.units)}</b>
                      ${row.plannedUnits !== row.units ? `<div class="sub">of ${formatNumber(row.plannedUnits)} planned</div>` : ''}
                      ${canEditShipped ? `<button class="link-btn" data-action="edit-shipped-line:${attr(container.id)}:${row.line.id}">Shipped differently</button>` : ''}
                      ${renderShippedLineEditor(container, row)}
                    </td>
                    <td class="n">${formatNumber(row.balanceAfter)}</td>
                    <td>${renderTag(row.resultVariant, row.resultLabel)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">No allocations assigned to this container.</div>'}
        ${statusKey === 'booked' ? `
          <div class="card note container-confirm-note">
            <b>Shipped as planned</b> is the default: confirming does not change quantities. Use “Shipped differently” on a line only if the vendor shipped less.
          </div>` : statusKey === 'shipped' ? `
          <div class="sub">Shipped containers are locked except for “Shipped differently” until this container is marked arrived.</div>` : ''}
      </section>`;
  }

  function renderRealContainerContents(group) {
    const pos = realGroupPos(group);
    const unmatched = group.receipts.filter((receipt) => !receipt.matchPo);

    return `
      <section class="container-detail-section">
        <div class="row">
          <div>
            <h3>Contents</h3>
            <div class="sub">${formatNumber(pos.length)} matched POs, ${formatNumber(group.receipts.length)} vendor shipments. Real shipment contents are not in the export.</div>
          </div>
          ${renderTag('wn', 'Contents are not in the export')}
        </div>

        ${pos.length ? `
          <div class="sc">
            <table class="compact-table">
              <thead>
                <tr>
                  <th>VENDOR</th>
                  <th>PO</th>
                  <th>ITEM</th>
                  <th class="n">ORDERED</th>
                  <th class="n">IN THIS CONTAINER</th>
                  <th class="n">BALANCE AFTER</th>
                  <th>RESULT</th>
                </tr>
              </thead>
              <tbody>
                ${pos.map((po) => {
                  const summary = getPoSummary(po);
                  let label = 'Not planned';
                  let variant = 'wn';
                  if (summary.balance <= 0) {
                    label = 'Done';
                    variant = 'ok';
                  } else if (plannedUnitsForPo(po) > 0 || shippedUnitsForPo(po) > 0) {
                    label = 'Balance planned elsewhere';
                    variant = 'info';
                  }
                  return `
                    <tr>
                      <td>${esc(po.vendorId || '—')}</td>
                      <td><a href="#orders" data-action="openpo:${attr(po.po)}"><b>${esc(po.po)}</b></a></td>
                      <td><span class="sub">Contents are not in the export</span></td>
                      <td class="n">${formatNumber(summary.ordered)}</td>
                      <td class="n"><span class="sub">—</span></td>
                      <td class="n">${formatNumber(summary.balance)}</td>
                      <td>${renderTag(variant, label)}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">No receipt in this container matches a PO.</div>'}

        ${unmatched.length ? `
          <div class="unmatched-container-block">
            <h3>No matching PO</h3>
            ${unmatched.map((receipt) => `
              <div class="row">
                <span class="mono">${esc(receipt.invoiceNo || 'Receipt')}</span>
                <span class="sub">${esc(receipt.vendorId || '—')} · ${esc(receipt.type || '—')}</span>
                ${renderReceiptStatusTag(receipt)}
              </div>`).join('')}
          </div>` : ''}

        <div class="sc container-receipts-scroll">
          <table class="compact-table">
            <thead>
              <tr>
                <th>INVOICE</th>
                <th>PO</th>
                <th>VENDOR</th>
                <th>ETA</th>
                <th>RECEIVED</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              ${group.receipts.map((receipt) => `
                <tr>
                  <td class="mono">${esc(receipt.invoiceNo)}${receipt.reference ? `<div class="sub">Reference: ${esc(receipt.reference)}</div>` : ''}</td>
                  <td>${receipt.matchPo ? `<a href="#orders" data-action="openpo:${attr(receipt.matchPo)}"><b>${esc(receipt.matchPo)}</b></a>` : '<span class="sub">No matching PO</span>'}</td>
                  <td>${esc(receipt.vendorId || '—')}</td>
                  <td>${receipt.etaDate ? `${formatDate(receipt.etaDate)}<div class="sub">${esc(relativeEta(receipt.etaDate))}</div>` : '—'}</td>
                  <td>${renderReceiptReceivedDate(receipt, 'Not yet')}</td>
                  <td>${renderReceiptStatusTag(receipt)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  function containerRecordMatchesLegacyUpdate(record, update) {
    const tracking = normalizeTracking(update.tracking);
    if (record.kind === 'planner') {
      if (tracking && (tracking === normalizeTracking(record.container.name) || tracking === normalizeTracking(record.container.id))) {
        return true;
      }
      return Boolean(update.po && plannerContainerPos(record.container).some((po) => po.po === update.po));
    }
    if (tracking && tracking === record.group.tracking) return true;
    return Boolean(update.po && record.group.receipts.some((receipt) => receipt.matchPo === update.po));
  }

  function migrateLegacyVendorUpdates() {
    const records = [
      ...state.plannerContainers.map((container) => ({ kind: 'planner', key: container.id, container })),
      ...realContainerGroups().filter((group) => !group.isBlank).map((group) => ({ kind: 'real', key: group.key, group })),
    ];

    state.vendorUpdates.forEach((update) => {
      const record = records.find((row) => containerRecordMatchesLegacyUpdate(row, update));
      if (!record || state.vendorDetails[record.key]) return;
      state.vendorDetails[record.key] = {
        tracking: update.tracking || '',
        invoice: update.invoice || '',
        vessel: update.vessel || '',
        etd: update.etd || '',
        eta: update.eta || '',
        port: update.port || '',
        warehouse: update.warehouse || '',
        cartons: update.cartons == null ? null : update.cartons,
        grossWeight: update.grossWeight == null ? null : update.grossWeight,
        cbm: update.cbm == null ? null : update.cbm,
        status: update.status || '',
        source: update.source || '',
        contact: update.contact || '',
        notes: update.notes || '',
      };
    });
  }

  function updateFromVendorDetailsForm(form) {
    const key = form.dataset.containerKey;
    const record = findContainerRecord(key);
    if (!record) return;

    const value = (field) => {
      const input = form.querySelector(`[data-vd="${field}"]`);
      return input ? String(input.value || '').trim() : '';
    };

    const previousDetails = vendorDetailsFor(record);
    const details = Object.assign({}, previousDetails, {
      invoice: value('invoice'),
      vessel: value('vessel'),
      etd: value('etd'),
      eta: value('eta'),
      port: value('port'),
      warehouse: value('warehouse'),
      notes: value('notes'),
      updatedAt: nowTimestamp(),
    });
    const previousEta = previousDetails.eta || '';
    const nextEta = details.eta || '';

    state.vendorDetails[key] = details;

    if (record.kind === 'planner') {
      record.container.etaDate = nextEta;
      record.container.port = details.port || '';
      record.container.sailingDate = details.etd || '';
    }

    if (previousEta !== nextEta) {
      addContainerActivity(
        key,
        'eta-changed',
        'ETA changed',
        `${previousEta ? formatDate(previousEta) : 'Not set'} → ${nextEta ? formatDate(nextEta) : 'Not set'}`
      );
    }

    persistDemoState();
    render();
    showToast(`Shipment details saved for ${containerRecordLabel(record)}.`);
  }

  function renderContainerVendorDetails(record) {
    const details = vendorDetailsFor(record);
    const portOptions = Array.from(new Set([details.port, ...(DATA.ports || [])].filter(Boolean)))
      .map((port) => `<option value="${attr(port)}"${details.port === port ? ' selected' : ''}>${esc(port)}</option>`)
      .join('');

    return `
      <section class="container-detail-section">
        <div class="row">
          <div>
            <h3>Shipment details</h3>
            <div class="sub">Changes are saved in this browser only.</div>
          </div>
        </div>

        <form id="container-vendor-form" class="container-form" data-container-key="${attr(record.key)}">
          <div class="container-form-grid">
            <label class="cf"><span>Invoice / booking no.</span><input data-vd="invoice" type="text" value="${attr(details.invoice || '')}" placeholder="Vendor invoice or booking no."></label>
            <label class="cf"><span>Vessel / carrier</span><input data-vd="vessel" type="text" value="${attr(details.vessel || '')}" placeholder="Vessel or carrier"></label>
            <label class="cf"><span>Port</span><select data-vd="port"><option value="">Select port…</option>${portOptions}</select></label>
            <label class="cf"><span>Sailing date (ETD)</span><input data-vd="etd" type="date" value="${attr(details.etd || '')}"></label>
            <label class="cf"><span>ETA</span><input data-vd="eta" type="date" value="${attr(details.eta || '')}"></label>
            <label class="cf"><span>Warehouse</span><input data-vd="warehouse" type="text" value="${attr(details.warehouse || '')}" placeholder="Destination warehouse"></label>
          </div>
          <label class="cf"><span>Notes</span><textarea data-vd="notes" rows="3" placeholder="Delays, partial shipment, documents, other POs in the same container…">${esc(details.notes || '')}</textarea></label>
          <div class="row">
            <span class="sub">${details.updatedAt ? `Last saved ${formatDateTime(details.updatedAt)}` : 'Not edited yet'}</span>
            <button class="p" type="submit">Save details</button>
          </div>
        </form>
      </section>`;
  }

  function renderContainerDocuments(record) {
    const documents = state.containerDocuments[record.key] || [];
    return `
      <section class="container-detail-section">
        <div class="row">
          <div>
            <h3>Documents</h3>
            <div class="sub">Packing list, invoice, booking confirmation. File metadata is kept in this browser only; nothing is uploaded or parsed.</div>
          </div>
        </div>
        <div class="container-doc-input">
          <label class="field-label" for="container-doc-input">Attach file</label>
          <input id="container-doc-input" type="file" multiple data-container-document="${attr(record.key)}">
        </div>
        ${documents.length ? `
          <div class="sc">
            <table class="compact-table container-doc-table">
              <thead><tr><th>FILE</th><th>TYPE</th><th>DATE</th><th></th></tr></thead>
              <tbody>
                ${documents.map((document, index) => `
                  <tr>
                    <td>${esc(document.name)}</td>
                    <td>${esc(document.type || '—')}</td>
                    <td>${formatDate(document.date)}</td>
                    <td class="n"><button class="s" data-action="remove-container-document:${attr(record.key)}:${index}">Remove</button></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">No documents attached.</div>'}
      </section>`;
  }

  function renderContainerDetail(record) {
    return `
      <button class="container-detail-backdrop" data-action="close-container" aria-label="Close container detail"></button>
      <section class="container-detail" role="dialog" aria-modal="true" aria-labelledby="container-detail-title">
        <div class="container-detail-mobile-bar">
          <button class="s" data-action="close-container">← Back to containers</button>
        </div>
        <div id="container-detail-title">${renderContainerDetailHeader(record)}</div>
        ${renderContainerActivity(record)}
        <details class="container-detail-more">
          <summary>Shipment details, contents and documents</summary>
          ${renderContainerVendorDetails(record)}
          ${record.kind === 'planner'
            ? renderPlannerContainerContents(record.container)
            : renderRealContainerContents(record.group)}
          ${renderContainerDocuments(record)}
        </details>
      </section>`;
  }

  function renderContainersToolbar() {
    const counts = containerViewCounts();
    const views = [
      ['plan', 'Plan'],
      ['water', 'In transit'],
      ['arrived', 'Arrived'],
    ];
    const detailId = currentContainerDetailId();
    const isPlan = state.containersView === 'plan';
    const drafts = state.plannerContainers.filter((container) => containerIsEditable(container));

    return `
      <div class="view-tabs" role="tablist" aria-label="Container views">
        ${views.map(([key, label]) => `
          <button class="view-tab${state.containersView === key ? ' on' : ''}" data-action="container-view:${key}" role="tab" aria-selected="${state.containersView === key}">
            <span>${esc(label)}</span>
            <span class="view-tab-count">${formatNumber(counts[key])}</span>
          </button>`).join('')}
      </div>
      ${isPlan && !detailId ? `
        <div class="tb-view-actions">
          <button class="p s" data-action="open-add-container">+ Add container</button>
          ${drafts.length ? `<button class="s" data-action="clear-plan" title="Removes draft and booked containers only. Shipped and arrived containers stay.">Clear drafts</button>` : ''}
        </div>` : ''}`;
  }

  function renderPlannerAllocationRows(container, editable) {
    if (!container.assignments.length) {
      return `
        <div class="planner-drop-empty">
          <div class="planner-drop-empty-mark" aria-hidden="true">+</div>
          <b>Drag PO lines here to assign them to this container.</b>
          <span class="sub">You can also select a PO line on the left, then click this area.</span>
        </div>`;
    }

    return `
      <table class="planner-allocation-table">
        <thead>
          <tr>
            <th>PO</th>
            <th>VENDOR</th>
            <th>ITEM</th>
            <th class="n">ALLOCATED</th>
            <th class="n">CBM</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${container.assignments.map((assignment, index) => {
            const line = lineById.get(assignment.lineId);
            const po = line && line.poRef;
            const warnings = [];
            if (assignment.cbm == null) warnings.push(renderTag('wn', 'CBM missing', 'This allocation is excluded from the container fill calculation.'));
            if (!line || line.boxQty <= 0) warnings.push(renderTag('wn', 'Carton data missing', 'Carton snapping falls back to one item for this line.'));
            return `
              <tr>
                <td><b class="mono">${esc(po ? po.po : '—')}</b></td>
                <td>${esc(po ? po.vendorId || '—' : '—')}</td>
                <td>
                  <span class="mono">${esc(line ? line.itemId || '—' : '—')}</span>
                  <div class="sub">${esc(line ? line.description || '—' : 'Line not available')}</div>
                  ${warnings.length ? `<div class="planner-row-warnings">${warnings.join(' ')}</div>` : ''}
                </td>
                <td class="n"><b>${formatNumber(assignment.units)}</b> items</td>
                <td class="n">${assignment.cbm == null ? '<span class="late">Missing</span>' : formatCbm(assignment.cbm)}</td>
                <td class="n">
                  ${editable ? `<button class="s icon-btn danger-icon" data-action="unassign:${attr(container.id)}:${assignment.lineId}:${index}" title="Remove allocation" aria-label="Remove allocation">${ICONS.remove}</button>` : ''}
                </td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  }

  function renderPlannerContainerCard(container, containers = []) {
    const used = plannerUsedCbm(container);
    const fill = container.capacity > 0 ? (used / container.capacity) * 100 : 0;
    const remainingCbm = Math.max(0, container.capacity - used);
    const missing = plannerMissingCbm(container);
    const missingCartons = container.assignments.filter((assignment) => {
      const line = lineById.get(assignment.lineId);
      return !line || line.boxQty <= 0;
    }).length;
    const statusKey = containerStatusKey(container);
    const status = CONTAINER_STATUSES[statusKey];
    const editable = containerIsEditable(container);
    const units = containerUnits(container);
    const hasBlocks = container.assignments.length > 0;
    const overCapacity = fill > 100;
    const locked = !editable || overCapacity;

    return `
      <div class="card planner-container-card" data-container-card="${attr(container.id)}" data-planner-zone="${attr(container.id)}">
        ${containers.length ? `
        <div class="planner-container-picker" aria-label="Draft and booked containers">
          <span class="planner-container-picker-label">containers</span>
          <button type="button" class="planner-pick-nav" data-action="scroll-plan-containers:left" aria-label="Scroll containers left" title="Scroll left">‹</button>
          <div class="planner-container-picker-list" role="tablist">
            ${containers.map((item) => {
              const active = item.id === container.id;
              const itemStatus = CONTAINER_STATUSES[containerStatusKey(item)];
              return `
                <button
                  type="button"
                  class="planner-pick${active ? ' on' : ''}"
                  data-action="select-plan-container:${attr(item.id)}"
                  role="tab"
                  aria-selected="${active ? 'true' : 'false'}"
                  title="${attr(`${item.name} · ${item.type} · ${itemStatus.label} · ${formatNumber(containerUnits(item))} items`)}"
                >
                  <span class="planner-pick-name">${esc(item.name)}</span>
                </button>`;
            }).join('')}
          </div>
          <button type="button" class="planner-pick-nav" data-action="scroll-plan-containers:right" aria-label="Scroll containers right" title="Scroll right">›</button>
        </div>` : ''}
        <div class="planner-selected-head planner-selected-head-compact">
          <div class="planner-inline-stats">
            <span class="planner-inline-stat"><span>Allocated</span><b>${formatNumber(units)} items</b></span>
            <span class="planner-inline-stat"><span>Capacity</span><b>${formatNumber(container.capacity)} CBM</b></span>
            <span class="planner-inline-stat"><span>Remaining</span><b class="${overCapacity ? 'late' : ''}">${formatCbm(remainingCbm)} CBM</b></span>
          </div>
          <div class="container-actions">
            <button class="p s icon-btn" data-action="save-plan-container:${attr(container.id)}" title="Save planning" aria-label="Save planning">${ICONS.save}</button>
            ${statusKey === 'draft' || statusKey === 'booked' ? `<button class="s icon-btn" data-action="ship-container:${attr(container.id)}"${hasBlocks ? '' : ' disabled'} title="Mark as shipped" aria-label="Mark as shipped">${ICONS.ship}</button>` : ''}
            ${statusKey === 'shipped' ? `<button class="s icon-btn" data-action="arrive-container:${attr(container.id)}" title="Mark arrived" aria-label="Mark arrived">${ICONS.ship}</button>` : ''}
            ${editable ? `<button class="s icon-btn danger-icon" data-action="remove-container:${attr(container.id)}" title="Remove container" aria-label="Remove container">${ICONS.remove}</button>` : ''}
          </div>
        </div>

        <div class="planner-allocation-head">
          <div>
            <b>Container allocation</b>
            <span class="sub">${formatNumber(container.assignments.length)} allocation${container.assignments.length === 1 ? '' : 's'}</span>
          </div>
          <span class="sub">${editable ? 'Drop a PO line anywhere in this area.' : 'This container is locked.'}</span>
        </div>

        <div class="zone container-drop planner-drop-zone${locked ? ' lock' : ''}" data-planner-zone="${attr(container.id)}">
          ${renderPlannerAllocationRows(container, editable)}
        </div>
      </div>`;
  }

  function renderPoDetailModal() {
    const po = poById.get(state.poDetailOpen);
    if (!po) return '';
    const summary = getPoSummary(po);

    // Build per-item container allocations (planner containers only; assigned units)
    const containersByItem = new Map();
    state.plannerContainers.forEach((container) => {
      container.assignments.forEach((assignment) => {
        const line = lineById.get(assignment.lineId);
        if (!line || line.po !== po.po) return;
        const key = line.itemId || String(line.id);
        const arr = containersByItem.get(key) || [];
        const statusKey = containerStatusKey(container);
        arr.push({
          label: container.name || container.id,
          containerId: container.id,
          statusKey,
          status: (CONTAINER_STATUSES[statusKey] || CONTAINER_STATUSES.draft).label,
          port: container.port || '',
          eta: container.etaDate || container.eta || container.sailingDate || '',
          units: Number(assignment.units) || 0,
        });
        containersByItem.set(key, arr);
      });
    });

    const lineRows = po.lines.map((line) => {
      const ordered = Number(line.ordered) || 0;
      const received = receivedUnitsForLine(line);
      const inTransit = shippedUnitsForLine(line);
      const planned = plannedUnitsForLine(line);
      const remaining = Math.max(0, ordered - received);
      const notYetPlanned = Math.max(0, remaining - planned - inTransit);
      const key = line.itemId || String(line.id);
      const itemContainers = containersByItem.get(key) || [];

      let statusLabel = 'Open';
      let statusVariant = '';
      if (remaining <= 0 && ordered > 0) {
        statusLabel = 'Received';
        statusVariant = 'ok';
      } else if (inTransit > 0 && remaining > 0) {
        statusLabel = 'In transit';
        statusVariant = 'info';
      } else if (poIsAtRisk(po, summary) && notYetPlanned > 0) {
        statusLabel = 'At risk';
        statusVariant = 'bad';
      } else if (planned > 0 && remaining > 0) {
        statusLabel = 'Planned';
        statusVariant = 'wn';
      } else if (remaining > 0) {
        statusLabel = 'Not yet planned';
        statusVariant = 'wn';
      }

      return {
        line,
        key,
        ordered,
        received,
        inTransit,
        planned,
        remaining,
        notYetPlanned,
        statusLabel,
        statusVariant,
        itemContainers,
      };
    });

    const totals = lineRows.reduce((acc, row) => {
      acc.ordered += row.ordered;
      acc.received += row.received;
      acc.inTransit += row.inTransit;
      acc.planned += row.planned;
      acc.remaining += row.remaining;
      acc.notYetPlanned += row.notYetPlanned;
      return acc;
    }, { ordered: 0, received: 0, inTransit: 0, planned: 0, remaining: 0, notYetPlanned: 0 });

    const showInTransit = totals.inTransit > 0;
    const showPlanned = totals.planned > 0;
    const atRisk = poIsAtRisk(po, summary);
    const riskLabel = atRisk ? 'At risk' : 'Not yet planned';
    const riskValue = totals.notYetPlanned;
    const showRisk = riskValue > 0;

    const summaryStats = [
      totals.ordered > 0 ? { label: 'Ordered', value: totals.ordered } : null,
      totals.received > 0 ? { label: 'Received', value: totals.received } : null,
      showInTransit ? { label: 'In transit', value: totals.inTransit } : null,
      showPlanned ? { label: 'Planned', value: totals.planned } : null,
      showRisk ? { label: riskLabel, value: riskValue, tone: atRisk ? 'bad' : 'wn' } : null,
    ].filter(Boolean);

    const summaryStrip = summaryStats.length ? `
            <div class="po-sum-strip">
              ${summaryStats.map((stat) => `
                <div class="po-sum-stat">
                  <span class="po-sum-label">${esc(stat.label)}</span>
                  <span class="po-sum-value${stat.tone === 'bad' ? ' bad' : stat.tone === 'wn' ? ' wn' : ''}">${formatNumber(stat.value)}</span>
                </div>`).join('')}
            </div>` : '';

    // Nested columns visibility based on assigned containers only (all items)
    const anyPort = lineRows.some((row) => row.itemContainers.some((c) => String(c.port || '').trim()));
    const anyEta = lineRows.some((row) => row.itemContainers.some((c) => String(c.eta || '').trim()));
    const showPortCol = anyPort;
    const showEtaCol = anyEta;

    const rowsHtml = lineRows.map((row, idx) => {
      const line = row.line;
      const searchText = `${line.itemId || ''} ${line.description || ''}`.toLowerCase();
      const hasAssigned = row.itemContainers.length > 0;

      const gridTemplate = showPortCol
        ? 'minmax(140px, 1.4fr) 110px 90px 120px minmax(160px, 1.2fr)'
        : 'minmax(140px, 1.4fr) 110px 90px minmax(160px, 1.2fr)';

      const detailRows = row.itemContainers.map((alloc) => {
        const etaText = alloc.eta ? formatDate(alloc.eta) : '\u2014';
        const relative = alloc.eta ? relativeEta(alloc.eta) : '';
        const relativeClass = relative.toLowerCase().includes('late') ? ' is-late' : '';
        const containerLink = alloc.containerId
          ? `<button type="button" class="po-container-link" data-action="open-container:${attr(alloc.containerId)}">${esc(alloc.label)}</button>`
          : `<span class="mono">${esc(alloc.label)}</span>`;
        return `
              <div class="po-nested-row" style="grid-template-columns:${gridTemplate};">
                <div class="po-nested-cell">${containerLink}</div>
                <div class="po-nested-cell">${renderTag(statusTagVariantForContainer(alloc.statusKey), alloc.status)}</div>
                <div class="po-nested-cell n num">${formatNumber(alloc.units)}</div>
                ${showPortCol ? `<div class="po-nested-cell">${esc(alloc.port || '\u2014')}</div>` : ''}
                ${showEtaCol ? `<div class="po-nested-cell po-nested-eta"><span class="po-eta-date">${esc(etaText)}</span>${relative ? `<span class="po-eta-relative${relativeClass}">${esc(relative)}</span>` : ''}</div>` : ''}
              </div>`;
      }).join('');

      const nestedHead = `
            <div class="po-nested-row po-nested-head" style="grid-template-columns:${gridTemplate};">
              <div class="po-nested-cell">Container</div>
              <div class="po-nested-cell">Status</div>
              <div class="po-nested-cell n">Qty</div>
              ${showPortCol ? '<div class="po-nested-cell">Port</div>' : ''}
              ${showEtaCol ? '<div class="po-nested-cell">ETA / Sailing</div>' : ''}
            </div>`;

      const nestedBody = hasAssigned ? `
          <div class="po-nested-wrap">
            <div class="po-nested-table" role="table" aria-label="Container allocations">
              ${nestedHead}
              ${detailRows}
            </div>
          </div>` : '';

      const itemCell = hasAssigned
        ? `
            <span class="po-row-chevron" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 3 10 8 5 13"/></svg>
            </span>
            <span class="po-item-id mono">${esc(line.itemId || '-')}</span>
            <span class="po-item-desc" title="${attr(line.description || '')}">${esc(line.description || '-')}</span>`
        : `
            <span class="po-row-chevron po-row-chevron-empty" aria-hidden="true"></span>
            <span class="po-item-id mono">${esc(line.itemId || '-')}</span>
            <span class="po-item-desc" title="${attr(line.description || '')}">${esc(line.description || '-')}</span>`;

      const itemRow = `
        <tr class="po-item-row${idx >= 10 ? ' po-item-row-paged is-hidden-paged' : ''}${hasAssigned ? ' is-expandable' : ' is-static'}" data-po-row="${idx}" data-search="${attr(searchText)}" data-expandable="${hasAssigned ? '1' : '0'}"${hasAssigned ? ' tabindex="0" aria-expanded="false"' : ''}>
          <td class="po-item-cell">${itemCell}</td>
          <td class="n num">${formatNumber(row.ordered)}</td>
          <td class="n num">${formatNumber(row.received)}</td>
          <td class="n num">${formatNumber(row.remaining)}</td>
          <td>${renderTag(row.statusVariant, row.statusLabel)}</td>
        </tr>`;

      const detailRow = hasAssigned ? `
        <tr class="po-detail-row${idx >= 10 ? ' is-hidden-paged' : ''}" id="po-line-detail-${idx}" data-detail-for="${idx}" hidden>
          <td colspan="5">${nestedBody}</td>
        </tr>` : '';

      return itemRow + detailRow;
    }).join('');

    const moreCount = Math.max(0, lineRows.length - 10);
    const moreRow = moreCount > 0 ? `
      <tr class="po-show-more-row" id="po-show-more-row">
        <td colspan="5">
          <button type="button" class="po-show-more-btn" id="po-show-more-btn" data-shown="10">Show 10 more of ${formatNumber(moreCount)} remaining</button>
        </td>
      </tr>` : '';

    const showSearch = lineRows.length > 8;
    const expandableCount = lineRows.filter((r) => r.itemContainers.length > 0).length;
    const showExpandAll = expandableCount > 1;
    const showToolbar = showSearch || showExpandAll;

    const toolbar = showToolbar ? `
            <div class="po-toolbar">
              <div class="po-toolbar-left">
                ${showSearch ? `
                <label class="po-search-wrap">
                  <input id="po-item-search" class="po-search-input" type="search" placeholder="Search item ID or description" aria-label="Search item ID or description">
                </label>` : ''}
                ${showExpandAll ? `<button type="button" class="s po-expand-all-btn" id="po-expand-all-btn" aria-expanded="false">Expand all</button>` : ''}
              </div>
            </div>` : '';

    return `
      <div class="modal-backdrop" data-action="close-po-detail">
        <div class="modal-card po-detail-modal" role="dialog" aria-modal="true" aria-labelledby="po-detail-title">
          <div class="po-modal-top">
            <div class="po-detail-head">
              <h2 id="po-detail-title" class="po-detail-title">PO ${esc(po.po)}</h2>
              <button type="button" class="modal-close po-close-btn" data-action="close-po-detail" aria-label="Close">&times;</button>
            </div>
            ${summaryStrip}
            ${toolbar}
          </div>

          <div class="po-table-scroll">
            <table class="compact-table po-items-table po-items-table-modern">
              <thead>
                <tr>
                  <th class="po-col-item">Item<div class="po-th-sub">ID / description</div></th>
                  <th class="n">Ordered<div class="po-th-sub">units</div></th>
                  <th class="n">Received<div class="po-th-sub">units</div></th>
                  <th class="n">Remaining<div class="po-th-sub">units</div></th>
                  <th>Status<div class="po-th-sub">&nbsp;</div></th>
                </tr>
              </thead>
              <tbody id="po-items-tbody">
                ${rowsHtml}
                ${moreRow}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function renderClearPlanDialog() {
    if (!state.clearPlanConfirmOpen) return '';
    const drafts = state.plannerContainers.filter((container) => containerIsEditable(container));
    const count = drafts.length;
    const blockCount = drafts.reduce((sum, container) => sum + container.assignments.length, 0);
    return `
      <div class="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="clear-plan-title">
          <div class="modal-head">
            <div>
              <h2 id="clear-plan-title">Clear draft containers?</h2>
              <div class="sub">This will remove ${formatNumber(count)} draft/booked container${count === 1 ? '' : 's'} and ${formatNumber(blockCount)} allocation${blockCount === 1 ? '' : 's'}. Shipped and arrived containers will stay.</div>
            </div>
            <button type="button" class="modal-close" data-action="cancel-clear-plan" aria-label="Close">×</button>
          </div>
          <div class="modal-actions">
            <button type="button" class="s" data-action="cancel-clear-plan">Cancel</button>
            <button type="button" class="p" data-action="confirm-clear-plan">Clear drafts</button>
          </div>
        </div>
      </div>`;
  }

  function renderPlannerAddContainerDialog() {
    if (!state.plannerAddContainerOpen) return '';
    const typeOptions = Object.entries(CONTAINER_TYPES)
      .map(([key, value]) => `<option value="${attr(key)}">${esc(value.label)} · ${formatNumber(value.capacity)} CBM</option>`)
      .join('');
    return `
      <div class="modal-backdrop">
        <form id="planner-add-container-form" class="modal-card planner-add-container-modal" role="dialog" aria-modal="true" aria-labelledby="planner-add-container-title">
          <div class="modal-head">
            <div>
              <h2 id="planner-add-container-title">Add container</h2>
              <div class="sub">Create a new Draft container. Existing allocations are not changed.</div>
            </div>
            <button type="button" class="modal-close" data-action="close-add-container" aria-label="Close add container">×</button>
          </div>
          <label class="field-label" for="planner-add-container-name">Container name or tracking number</label>
          <input id="planner-add-container-name" name="containerName" type="text" placeholder="e.g. TCLU1234567 or Container 4" autocomplete="off">
          <div class="sub">Leave blank to use the next container number.</div>
          <label class="field-label" for="planner-add-container-type">Container type</label>
          <select id="planner-add-container-type" name="containerType">${typeOptions}</select>
          <div class="modal-actions">
            <button type="button" class="s" data-action="close-add-container">Cancel</button>
            <button type="submit" class="p">Add container</button>
          </div>
        </form>
      </div>`;
  }

  function renderContainersPlan() {
    const allItems = plannerItems();
    const items = filterPlannerItems(allItems);
    const containers = state.plannerContainers.filter((container) => containerIsEditable(container));
    const activeContainer = containers.find((container) => container.id === state.plannerActiveContainerId)
      || containers[0]
      || null;
    state.plannerActiveContainerId = activeContainer ? activeContainer.id : '';
    const selectedCount = (state.plannerSelectedLineIds || []).filter((id) => lineById.has(Number(id))).length;
    return `
      <div class="cols planner-cols">
        <div class="card planner-po-panel">
          <div class="planner-po-panel-head">
            <input
              class="planner-po-search"
              type="search"
              id="planner-line-search"
              placeholder="Search PO, vendor, item ID or description..."
              aria-label="Search PO, vendor, item ID or description"
              autocomplete="off"
              value="${attr(state.plannerLineQuery)}"
            >
            ${selectedCount > 0 ? `<div class="planner-selection-bar"><span class="sub"><b>${formatNumber(selectedCount)}</b> item${selectedCount === 1 ? '' : 's'} selected</span><button type="button" class="s sm" data-action="clear-planner-selection">Clear selection</button></div>` : `<div class="planner-selection-bar"><span class="sub">Tip: click to select multiple items, then drag to a container.</span></div>`}
          </div>
          <div class="zone big planner-po-list" id="planner-lines-zone" data-planner-zone="">
            ${renderPlannerLineGroups(items)}
          </div>
        </div>

        <div class="ctns planner-canvas">
          ${activeContainer
            ? renderPlannerContainerCard(activeContainer, containers)
            : `<div class="card planner-container-empty planner-drop-zone" data-planner-zone="">
                <div>
                  <h2>Start a container plan</h2>
                  <p class="sub">Add a Draft container to begin allocating available PO quantities, or drag selected items here to create one.</p>
                </div>
              </div>`}
        </div>
      </div>`;
  }

  function revealActivePlannerContainerTab() {
    const tab = document.querySelector('.planner-pick.on');
    const tabs = tab && tab.closest('.planner-container-picker-list');
    if (!tab || !tabs) return;
    const tabsRect = tabs.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const left = tabRect.left - tabsRect.left + tabs.scrollLeft;
    const right = left + tabRect.width;
    const pad = 8;
    if (left < tabs.scrollLeft + pad) {
      tabs.scrollLeft = Math.max(0, left - pad);
    } else if (right > tabs.scrollLeft + tabs.clientWidth - pad) {
      tabs.scrollLeft = right - tabs.clientWidth + pad;
    }
  }

  function realGroupMatchesStatus(group, status) {
    if (!status) return true;
    return group.receipts.some((receipt) => getReceiptStatus(receipt) === status);
  }

  function filteredContainerRows(view) {
    const query = String(state.containersQuery || '').trim().toLowerCase();
    const type = state.containersType;
    const status = state.containersStatus;

    return containerRecordsForView(view).filter((record) => {
      if (record.kind === 'planner') {
        const container = record.container;
        if (type) return false;
        if (status && !(view === 'water' && status === 'In transit') && !(view === 'arrived' && status === 'Received')) return false;
        if (state.vendorFilter && !plannerContainerVendors(container).includes(state.vendorFilter)) return false;
        if (state.buyerFilter && !plannerContainerPos(container).some((po) => po.buyer === state.buyerFilter)) return false;
        return !query || plannerContainerSearchText(container).includes(query);
      }

      const group = record.group;
      if (type && !group.receipts.some((receipt) => receipt.type === type)) return false;
      if (!realGroupMatchesStatus(group, status)) return false;
      if (state.vendorFilter && !group.receipts.some((receipt) => receipt.vendorId === state.vendorFilter)) return false;
      if (state.buyerFilter && !group.receipts.some((receipt) => receipt.poRef && receipt.poRef.buyer === state.buyerFilter)) return false;
      return !query || realGroupSearchText(group).includes(query);
    });
  }

  function renderRealContainerRow(group) {
    const expanded = state.expandedContainerGroups.has(group.key);
    const vendors = realGroupVendors(group);
    const pos = realGroupPos(group);
    const eta = realGroupEta(group);
    const status = realGroupStatus(group);
    const trackingTag = group.isContainer
      ? ''
      : renderTag('wn', 'LCL / carrier reference', 'This receipt export value is not a standard container number.');
    const shared = group.receipts.length > 1;

    return `
      <div class="ship-group">
        <div class="ship-group-head">
          <button class="ship-group-open" data-action="open-container:${attr(group.key)}">
            <span class="ship-group-name">
              <b>Container ${esc(group.label)}</b>
              ${trackingTag}
              <span class="sub">${formatNumber(group.receipts.length)} vendor shipment${group.receipts.length === 1 ? '' : 's'} · ${formatNumber(pos.length)} PO${pos.length === 1 ? '' : 's'}${vendors.length ? ` · ${esc(vendors.slice(0, 2).join(', '))}${vendors.length > 2 ? ` +${vendors.length - 2}` : ''}` : ''}</span>
            </span>
            <span class="ship-group-eta">${eta ? formatDate(eta) : 'No ETA'}</span>
            ${shared ? renderTag('info', `Shared · ${formatNumber(group.receipts.length)}`) : ''}
            ${renderTag(tagVariantForStatus(status), receiptStatusLabel(status))}
          </button>
          <button class="s ship-expand-btn" data-action="toggle-container-group:${attr(group.key)}" aria-expanded="${expanded}">
            ${expanded ? '▾ Hide shipments' : '▸ Show shipments'}
          </button>
        </div>
        ${expanded ? `
          <div class="sc">
            <table class="compact-table">
              <thead>
                <tr>
                  <th>INVOICE</th>
                  <th>PO</th>
                  <th>VENDOR</th>
                  <th>ETA</th>
                  <th>RECEIVED</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                ${group.receipts.map((receipt) => `
                  <tr>
                    <td class="mono">${esc(receipt.invoiceNo)}<div class="sub">${esc(receipt.type || '—')}</div></td>
                    <td>${receipt.matchPo ? `<a href="#orders" data-action="openpo:${attr(receipt.matchPo)}"><b>${esc(receipt.matchPo)}</b></a>` : '<span class="sub">No matching PO</span>'}</td>
                    <td>${esc(receipt.vendorId || '—')}</td>
                    <td>${receipt.etaDate ? `${formatDate(receipt.etaDate)}<div class="sub">${esc(relativeEta(receipt.etaDate))}</div>` : '—'}</td>
                    <td>${renderReceiptReceivedDate(receipt, 'Not yet')}</td>
                    <td>${renderReceiptStatusTag(receipt)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : ''}
      </div>`;
  }

  function renderPlannerContainerRow(container) {
    const statusKey = containerStatusKey(container);
    const status = CONTAINER_STATUSES[statusKey];
    const vendors = plannerContainerVendors(container);
    const pos = plannerContainerPos(container);
    const eta = vendorDetailsFor({ kind: 'planner', key: container.id, container }).eta;
    return `
      <div class="ship-group">
        <div class="ship-group-head">
          <button class="ship-group-open" data-action="open-container:${attr(container.id)}">
            <span class="ship-group-name">
              <b>${esc(container.name)}</b>
              <span class="sub">${esc(container.type)} · ${formatNumber(vendors.length)} vendor${vendors.length === 1 ? '' : 's'} · ${formatNumber(pos.length)} PO${pos.length === 1 ? '' : 's'} · ${formatNumber(containerUnits(container))} items</span>
            </span>
            <span class="ship-group-eta">${eta ? formatDate(eta) : 'No ETA'}</span>
            ${renderTag(status.variant, status.label)}
          </button>
        </div>
      </div>`;
  }

  function renderUntrackedReceipts(view) {
    const query = String(state.containersQuery || '').trim().toLowerCase();
    const groups = realContainerGroups().filter((group) => group.isBlank
      && (view === 'arrived' ? realGroupReceived(group) : !realGroupReceived(group))
      && (!state.containersType || group.receipts.some((receipt) => receipt.type === state.containersType))
      && realGroupMatchesStatus(group, state.containersStatus)
      && (!state.vendorFilter || group.receipts.some((receipt) => receipt.vendorId === state.vendorFilter))
      && (!state.buyerFilter || group.receipts.some((receipt) => receipt.poRef && receipt.poRef.buyer === state.buyerFilter))
      && (!query || realGroupSearchText(group).includes(query)));
    if (!groups.length) return '';

    return `
      <section class="card untracked-receipts">
        <div class="row">
          <div>
            <h2>Receipts without a real tracking number</h2>
            <div class="sub">Kept from the receipt export, with any order note preserved as a reference. They are receipts, not containers, so they are excluded from the container counts.</div>
          </div>
          ${renderTag('wn', `${formatNumber(groups.reduce((sum, group) => sum + group.receipts.length, 0))} receipts`)}
        </div>
        <div class="sc">
          <table class="compact-table">
            <thead><tr><th>INVOICE</th><th>PO</th><th>VENDOR</th><th>ETA</th><th>RECEIVED</th><th>STATUS</th></tr></thead>
            <tbody>
              ${groups.flatMap((group) => group.receipts.map((receipt) => `
                <tr>
                  <td class="mono">${esc(receipt.invoiceNo)}<div class="sub">${esc(receipt.type || '—')}</div>${receipt.reference ? `<div class="sub">Reference: ${esc(receipt.reference)}</div>` : ''}</td>
                  <td>${receipt.matchPo ? `<a href="#orders" data-action="openpo:${attr(receipt.matchPo)}"><b>${esc(receipt.matchPo)}</b></a>` : '<span class="sub">No matching PO</span>'}</td>
                  <td>${esc(receipt.vendorId || '—')}</td>
                  <td>${receipt.etaDate ? `${formatDate(receipt.etaDate)}<div class="sub">${esc(relativeEta(receipt.etaDate))}</div>` : '—'}</td>
                  <td>${renderReceiptReceivedDate(receipt, 'Not yet')}</td>
                  <td>${renderReceiptStatusTag(receipt)}</td>
                </tr>`)).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  function renderContainersList(view) {
    const allRows = filteredContainerRows(view);
    const pageSize = state.containersPageSize;
    const pages = Math.max(1, Math.ceil(allRows.length / pageSize));
    state.containersPage = Math.min(Math.max(1, state.containersPage), pages);
    const start = (state.containersPage - 1) * pageSize;
    const pageRows = allRows.slice(start, start + pageSize);
    const realOnPage = pageRows.filter((row) => row.kind === 'real');
    const receiptsOnPage = realOnPage.reduce((sum, row) => sum + row.group.receipts.length, 0);
    const shared = allRows.filter((row) => row.kind === 'real' && row.group.receipts.length > 1).length;

    return `
      <div class="row" style="margin-bottom:8px">
        <span class="sub">${formatNumber(allRows.length)} container${allRows.length === 1 ? '' : 's'} · ${formatNumber(shared)} shared · ${formatNumber(receiptsOnPage)} vendor shipment${receiptsOnPage === 1 ? '' : 's'} on this page</span>
        <span class="row" style="gap:6px">
          <button class="s" data-action="containers-expand-all"${pageRows.some((row) => row.kind === 'real') ? '' : ' disabled'}>Expand all</button>
          <button class="s" data-action="containers-collapse-all"${state.expandedContainerGroups.size ? '' : ' disabled'}>Collapse all</button>
        </span>
      </div>

      ${pageRows.length ? `
        <div class="ship-groups">
          ${pageRows.map((row) => row.kind === 'planner' ? renderPlannerContainerRow(row.container) : renderRealContainerRow(row.group)).join('')}
        </div>
        <div class="row" style="margin-top:10px">
          <span class="sub">Showing ${formatNumber(start + 1)}–${formatNumber(Math.min(allRows.length, start + pageSize))} of ${formatNumber(allRows.length)} rows</span>
          <span class="row" style="gap:6px">
            <button class="s" data-action="containers-page:1"${state.containersPage <= 1 ? ' disabled' : ''}>« First</button>
            <button class="s" data-action="containers-page:${state.containersPage - 1}"${state.containersPage <= 1 ? ' disabled' : ''}>‹ Prev</button>
            ${paginationButtons(pages, state.containersPage, 'containers-page')}
            <button class="s" data-action="containers-page:${state.containersPage + 1}"${state.containersPage >= pages ? ' disabled' : ''}>Next ›</button>
            <button class="s" data-action="containers-page:${pages}"${state.containersPage >= pages ? ' disabled' : ''}>Last »</button>
          </span>
        </div>` : '<div class="card sub">No containers match the current filters.</div>'}
      ${renderUntrackedReceipts(view)}
    `;
  }

  function renderContainersShipments(view) {
    const statusOptions = view === 'arrived'
      ? [['Received', 'Received']]
      : [
        ['In transit', 'On the way'],
        ['Overdue', 'Past ETA'],
        ['No ETA', 'No ETA'],
        ['Unmatched', 'No matching PO'],
        ['Invalid data', 'Invalid data'],
      ];
    const typeOptions = ['ContRec', 'LCL', 'CustCon', 'Internal'];

    return `
      <div class="card row" style="justify-content:flex-start">
        <input type="search" id="containers-search" placeholder="Container, invoice, PO or vendor" value="${attr(state.containersQuery)}" style="min-width:280px">
        <select id="containers-type">
          <option value="">All receipt types</option>
          ${typeOptions.map((type) => `<option value="${attr(type)}"${state.containersType === type ? ' selected' : ''}>${esc(type)}</option>`).join('')}
        </select>
        <select id="containers-status">
          <option value="">All statuses</option>
          ${statusOptions.map(([value, label]) => `<option value="${attr(value)}"${state.containersStatus === value ? ' selected' : ''}>${esc(label)}</option>`).join('')}
        </select>
      </div>
      <div id="containers-list-host">${renderContainersList(view)}</div>`;
  }

  function updateContainersList() {
    const host = document.getElementById('containers-list-host');
    if (!host) return;
    host.innerHTML = renderContainersList(state.containersView);
  }

  function renderContainers() {
    const detailId = currentContainerDetailId();
    const record = detailId ? findContainerRecord(detailId) : null;
    if (detailId && record) {
      state.containersView = record.kind === 'real'
        ? (realGroupReceived(record.group) ? 'arrived' : 'water')
        : (containerStatusKey(record.container) === 'arrived'
          ? 'arrived'
          : containerStatusKey(record.container) === 'shipped' ? 'water' : 'plan');
    }
    const detailMarkup = detailId
      ? (record
        ? renderContainerDetail(record)
        : `<section class="container-detail"><div class="container-detail-mobile-bar"><button class="s" data-action="close-container">← Back to containers</button></div><div class="card">Container “${esc(detailId)}” was not found. <button class="s" data-action="close-container">Back to containers</button></div></section>`)
      : '';
    const planPage = !detailId && state.containersView === 'plan';

    let body;
    if (state.containersView === 'plan') body = renderContainersPlan();
    else body = renderContainersShipments(state.containersView);

    return `
      ${renderHeader('Containers')}
      <div class="containers-page${detailId ? ' has-detail' : ''}${planPage ? ' plan-page' : ''}">
        ${body}
      </div>
      ${detailMarkup}
      ${state.containersView === 'plan' ? renderPlannerAssignmentDialog() : ''}
      ${state.containersView === 'plan' ? renderPlannerMultiAssignmentDialog() : ''}
      ${state.containersView === 'plan' ? renderPlannerAddContainerDialog() : ''}
      ${state.containersView === 'plan' ? renderClearPlanDialog() : ''}`;
  }

  function confirmContainerShipping(containerId) {
    const container = syncContainerFieldsFromDom(containerId);
    if (!container) return;
    if (containerStatusKey(container) !== 'booked') {
      showToast('Confirm shipment is available on booked containers.');
      return;
    }
    if (!container.assignments.length) {
      showToast('Add at least one allocation before confirming this shipment.');
      return;
    }
    if (!container.sailingDate) container.sailingDate = AS_OF;
    container.status = 'shipped';
    addContainerActivity(
      container.id,
      'shipped',
      'Shipment marked as shipped',
      `${formatNumber(containerUnits(container))} items · shipped as planned`
    );
    state.shippingLineEdit = '';
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(`${container.name} shipped as planned — no quantities changed.`);
  }

  function editShippedLine(containerId, lineId) {
    const container = state.plannerContainers.find((row) => row.id === containerId);
    if (!container) return;
    const status = containerStatusKey(container);
    if (status !== 'booked' && status !== 'shipped') {
      showToast('Shipped differently is only available before arrival.');
      return;
    }
    state.shippingLineEdit = `${containerId}:${Number(lineId)}`;
    const scrollY = window.scrollY;
    render();
    window.scrollTo({ top: scrollY });
    setTimeout(() => {
      const input = document.querySelector('[data-shipped-line-input]');
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
  }

  function saveShippedLine(containerId, lineId) {
    const container = state.plannerContainers.find((row) => row.id === containerId);
    const lineNumber = Number(lineId);
    if (!container) return;
    const status = containerStatusKey(container);
    if (status !== 'booked' && status !== 'shipped') {
      showToast('Shipped differently is only available before arrival.');
      return;
    }
    const assignmentRows = container.assignments.filter((assignment) => assignment.lineId === lineNumber);
    if (!assignmentRows.length) return;
    const input = document.querySelector('[data-shipped-line-input]');
    const requested = Number(input ? input.value : '');
    if (!Number.isFinite(requested) || requested < 0) {
      showToast('Enter a shipped quantity of 0 or more.');
      if (input) input.focus();
      return;
    }
    const planned = assignmentRows.reduce((sum, assignment) => sum + (assignment.plannedUnits == null ? assignment.units : assignment.plannedUnits), 0);
    const actual = Math.min(planned, Math.floor(requested));
    let remaining = actual;
    assignmentRows.forEach((assignment) => {
      assignment.plannedUnits = assignment.plannedUnits == null ? assignment.units : assignment.plannedUnits;
      const nextUnits = Math.min(remaining, assignment.plannedUnits);
      assignment.units = nextUnits;
      remaining -= nextUnits;
      if (assignment.cbmPerUnit != null) assignment.cbm = nextUnits * assignment.cbmPerUnit;
    });
    state.shippingLineEdit = '';
    syncPlannerAssigned();
    clearSummaryCache();
    persistDemoState();
    const line = lineById.get(lineNumber);
    render();
    showToast(`${line ? line.itemId : 'Line'} updated to ${formatNumber(actual)} shipped${planned > actual ? ` · short by ${formatNumber(planned - actual)}` : ''}.`);
  }

  function markRealContainerArrived(groupKey) {
    const group = realContainerGroups().find((row) => row.key === groupKey);
    if (!group) return;
    let marked = 0;
    group.receipts.forEach((receipt) => {
      if (isReceiptReceived(receipt)) return;
      state.simulatedReceipts[receipt.id] = { receivedDate: AS_OF, quantities: {} };
      marked += 1;
    });
    addContainerActivity(
      group.key,
      'arrived',
      'Container arrived',
      [
        `${formatNumber(marked)} vendor shipment${marked === 1 ? '' : 's'} marked received`,
        containerRecordWarehouse({ kind: 'real', group }),
      ].filter(Boolean).join(' · ')
    );
    clearSummaryCache();
    persistDemoState();
    render();
    showToast(`${group.label} marked arrived — ${formatNumber(marked)} vendor shipment${marked === 1 ? '' : 's'} updated. Real receipts carry no line quantities.`);
  }

  function addContainerDocuments(key, files) {
    const record = findContainerRecord(key);
    if (!record) return;
    const existing = state.containerDocuments[key] || [];
    Array.from(files || []).forEach((file) => {
      existing.push({
        name: file.name,
        type: file.type || (file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : 'File'),
        date: todayIso(),
      });
    });
    state.containerDocuments[key] = existing;
    persistDemoState();
    render();
    showToast(`${formatNumber(files ? files.length : 0)} document${files && files.length === 1 ? '' : 's'} attached.`);
  }

  function removeContainerDocument(key, index) {
    const record = findContainerRecord(key);
    if (!record) return;
    const documents = state.containerDocuments[key] || [];
    documents.splice(Number(index), 1);
    state.containerDocuments[key] = documents;
    persistDemoState();
    render();
  }

  function poConfirmation(poNumber) {
    if (!state.poConfirmations[poNumber]) {
      state.poConfirmations[poNumber] = {
        status: 'Not sent',
        notes: '',
        readyDates: {},
      };
    }
    const record = state.poConfirmations[poNumber];
    if (!record.readyDates || typeof record.readyDates !== 'object') record.readyDates = {};
    if (!VENDOR_CONFIRMATION_STATUSES.includes(record.status)) record.status = 'Not sent';
    return record;
  }

  function savePoConfirmation(poNumber, field, value) {
    const record = poConfirmation(poNumber);
    if (field === 'status') record.status = value;
    if (field === 'notes') record.notes = value;
    persistDemoState();
  }

  function savePoLineReadyDate(poNumber, lineId, value) {
    const record = poConfirmation(poNumber);
    if (value) record.readyDates[lineId] = value;
    else delete record.readyDates[lineId];
    persistDemoState();
  }

  function renderPoVendorConfirmation(po) {
    const confirmation = poConfirmation(po.po);
    return `
      <div class="po-confirmation-block">
        <div class="row">
          <h3>Vendor confirmation</h3>
          <span class="sub">Saved in this browser</span>
        </div>
        <div class="po-confirmation-grid">
          <label class="cf">
            <span>Confirmation</span>
            <select data-po-confirmation="${attr(po.po)}">
              ${VENDOR_CONFIRMATION_STATUSES.map((status) => `<option value="${attr(status)}"${confirmation.status === status ? ' selected' : ''}>${esc(status)}</option>`).join('')}
            </select>
          </label>
          <label class="cf po-confirmation-notes">
            <span>Notes</span>
            <textarea data-po-notes="${attr(po.po)}" rows="2" placeholder="Vendor confirmation notes…">${esc(confirmation.notes || '')}</textarea>
          </label>
        </div>
        ${po.lines.length ? `
          <div class="sc po-ready-scroll">
            <table class="compact-table">
              <thead><tr><th>ITEM</th><th>DESCRIPTION</th><th>READY DATE</th><th>UNPLANNED</th></tr></thead>
              <tbody>
                ${po.lines.map((line) => {
                  const readyDate = confirmation.readyDates[line.id] || '';
                  const unplanned = unplannedUnitsForLine(line);
                  return `
                    <tr>
                      <td class="mono">${esc(line.itemId || '—')}</td>
                      <td>${esc(line.description || '—')}</td>
                      <td><input type="date" data-po-line-ready="${attr(po.po)}:${line.id}" value="${attr(readyDate)}"></td>
                      <td class="n">${unplanned > 0 ? `<span class="late">${formatNumber(unplanned)}</span>` : '0'}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : ''}
      </div>`;
  }

  function renderPoContainers(po) {
    const blocks = [];
    state.plannerContainers.forEach((container) => {
      const matching = container.assignments
        .map((assignment, index) => {
          const line = lineById.get(assignment.lineId);
          return line && line.po === po.po ? { assignment, index } : null;
        })
        .filter(Boolean);
      if (!matching.length) return;
      blocks.push({
        container,
        assignments: matching,
      });
    });

    return `
      <div class="po-containers-block">
        <div class="row">
          <h3>Containers</h3>
          <span class="sub">Blocks assigned to this PO</span>
        </div>
        ${blocks.length ? `
          <div class="sc">
            <table class="compact-table">
              <thead><tr><th>CONTAINER</th><th>TYPE</th><th>BLOCKS</th><th class="n">ITEMS</th><th>STATUS</th></tr></thead>
              <tbody>
                ${blocks.map(({ container, assignments }) => {
                  const statusKey = containerStatusKey(container);
                  const status = CONTAINER_STATUSES[statusKey];
                  return `
                    <tr>
                      <td><a href="#containers/${encodeURIComponent(container.id)}" data-action="open-container:${attr(container.id)}"><b>${esc(container.name)}</b></a></td>
                      <td>${esc(container.type)}</td>
                      <td>${assignments.map(({ assignment }) => renderTag('', assignment.block || 'B1')).join(' ')}</td>
                      <td class="n">${formatNumber(assignments.reduce((sum, { assignment }) => sum + assignment.units, 0))}</td>
                      <td>${renderTag(status.variant, status.label)}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>` : '<div class="sub">This PO has no container allocations yet.</div>'}
      </div>`;
  }

  /* =========================================================================
     11. Follow-ups
     ========================================================================= */

  function followUpBuckets() {
    const rows = dashboardOrders();
    const buckets = {
      unplanned: [],
      notYetPlanned: [],
      nothing: [],
      overdue: [],
      old: [],
      unmatched: [],
    };

    rows.forEach((row) => {
      const { po, summary } = row;
      const atRisk = poIsAtRisk(po, summary);
      const hasOpenReceipt = poHasOpenReceipt(po);
      const shipped = shippedUnitsForPo(po);
      const planned = plannedUnitsForPo(po);
      if (atRisk) buckets.unplanned.push(row);
      if (summary.balance > 0 && !hasOpenReceipt && !atRisk && unplannedUnitsForPo(po) > 0) {
        buckets.notYetPlanned.push(row);
      }
      if (
        summary.balance > 0
        && !hasOpenReceipt
        && !atRisk
        && planned > 0
        && summary.balance > shipped
      ) {
        buckets.nothing.push(row);
      }
      if (summary.status === 'Overdue') buckets.overdue.push(row);
      if (summary.status === 'Not shipped yet' && summary.old) buckets.old.push(row);
    });

    // Unmatched receipts have no PO and therefore no FOB segment. They are a
    // data-quality category, not an Import/Other planning list, so show them in
    // every segment (vendor search still applies).
    buckets.unmatched = receiptRows
      .filter((receipt) => !receipt.matchPo && !receipt.invalid)
      .filter((receipt) => !state.vendorFilter || receipt.vendorId === state.vendorFilter);

    return buckets;
  }

  function followUpTotal(buckets) {
    const poKeys = new Set();
    ['unplanned', 'notYetPlanned', 'nothing', 'overdue', 'old'].forEach((key) => {
      buckets[key].forEach((row) => poKeys.add(row.po.po));
    });
    return poKeys.size + buckets.unmatched.length;
  }

  const FOLLOW_UP_CATEGORY_LABELS = {
    unplanned: 'At risk',
    notYetPlanned: 'Not yet planned',
    nothing: 'Already planned',
    overdue: 'Past ETA',
    old: 'Old / not shipped',
    unmatched: 'Unmatched receipts',
  };

  const FOLLOW_UP_PREVIEW_LIMIT = 4;
  const FOLLOW_UP_LESS_URGENT_PREVIEW_LIMIT = 3;

  function followUpPreviewLimit(categoryKey) {
    return categoryKey === 'nothing' ? FOLLOW_UP_LESS_URGENT_PREVIEW_LIMIT : FOLLOW_UP_PREVIEW_LIMIT;
  }

  function followUpRowVendor(row, categoryKey) {
    if (categoryKey === 'unmatched') return row.vendorId || '(blank)';
    return (row.po && row.po.vendorId) || '(blank)';
  }

  function followUpDaysLate(value) {
    const late = daysLate(value);
    return late != null && late > 0 ? late : 0;
  }

  function sortFollowUpRows(rows, categoryKey) {
    if (categoryKey === 'unmatched') {
      return rows.slice().sort((a, b) => {
        const lateDiff = followUpDaysLate(b.etaDate) - followUpDaysLate(a.etaDate);
        if (lateDiff) return lateDiff;
        const aEta = a.etaDate || '';
        const bEta = b.etaDate || '';
        if (aEta && !bEta) return -1;
        if (!aEta && bEta) return 1;
        if (aEta && bEta && aEta !== bEta) return aEta.localeCompare(bEta);
        return String(a.invoiceNo || '').localeCompare(String(b.invoiceNo || ''));
      });
    }

    return rows.slice().sort((a, b) => {
      const sa = a.summary;
      const sb = b.summary;

      if (categoryKey === 'overdue') {
        const lateDiff = followUpDaysLate(sb.nextEta) - followUpDaysLate(sa.nextEta);
        if (lateDiff) return lateDiff;
        const balanceDiff = (sb.balance || 0) - (sa.balance || 0);
        if (balanceDiff) return balanceDiff;
      } else if (categoryKey === 'unplanned' || categoryKey === 'old') {
        const ageDiff = (sb.ageDays || 0) - (sa.ageDays || 0);
        if (ageDiff) return ageDiff;
        const balanceDiff = (sb.balance || 0) - (sa.balance || 0);
        if (balanceDiff) return balanceDiff;
      } else if (categoryKey === 'notYetPlanned' || categoryKey === 'nothing') {
        const balanceDiff = (sb.balance || 0) - (sa.balance || 0);
        if (balanceDiff) return balanceDiff;
      }

      const aEta = sa.nextEta || '';
      const bEta = sb.nextEta || '';
      if (aEta && !bEta) return 1;
      if (!aEta && bEta) return -1;
      if (aEta && bEta && aEta !== bEta) return aEta.localeCompare(bEta);
      return String(a.po.po || '').localeCompare(String(b.po.po || ''));
    });
  }

  function followUpReferences(categoryKey, vendor) {
    const buckets = followUpBuckets();
    if (categoryKey === 'unmatched') {
      return buckets.unmatched
        .filter((receipt) => (receipt.vendorId || '(blank)') === vendor)
        .map((receipt) => receipt.invoiceNo || 'receipt');
    }
    return (buckets[categoryKey] || [])
      .filter(({ po }) => (po.vendorId || '(blank)') === vendor)
      .map(({ po }) => po.po);
  }

  function openFollowUpReminder(categoryKey, vendor, count) {
    const categoryLabel = FOLLOW_UP_CATEGORY_LABELS[categoryKey] || 'Follow-up';
    const references = followUpReferences(categoryKey, vendor);
    const shown = references.slice(0, 12);
    const referenceLine = shown.length
      ? `${shown.join(', ')}${references.length > shown.length ? ` and ${references.length - shown.length} more` : ''}`
      : `${count} item${count === 1 ? '' : 's'}`;
    const subject = `Follow-up required — ${vendor} — ${categoryLabel}`;
    const body = [
      `Hi ${vendor} team,`,
      '',
      `We are following up on ${count} ${count === 1 ? 'item' : 'items'} in our ${categoryLabel} list.`,
      '',
      `References: ${referenceLine}`,
      '',
      'Please confirm the latest production and shipment status, including any updated ETD/ETA.',
      '',
      'Thank you,',
      'Ariel Purchasing',
    ].join('\n');

    state.followUpReminderDraft = {
      vendor,
      count,
      categoryKey,
      categoryLabel,
      subject,
      body,
      contact: vendorContact(vendor),
    };

    const scrollY = window.scrollY;
    render();
    window.scrollTo({ top: scrollY });
  }

  function closeFollowUpReminder() {
    state.followUpReminderDraft = null;
    const scrollY = window.scrollY;
    render();
    window.scrollTo({ top: scrollY });
  }

  function sendFollowUpReminder() {
    const draft = state.followUpReminderDraft;
    if (!draft) return;

    state.reminders.unshift({
      vendor: draft.vendor,
      email: draft.contact && draft.contact.emails.length ? draft.contact.emails[0] : '',
      count: draft.count,
      channel: 'Email (simulated)',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    state.followUpReminderDraft = null;

    const scrollY = window.scrollY;
    render();
    window.scrollTo({ top: scrollY });
    showToast(`Reminder sent to ${draft.vendor} · ${draft.count} item${draft.count === 1 ? '' : 's'} (simulated).`);
  }

  function renderFollowUpReminderDialog() {
    const draft = state.followUpReminderDraft;
    if (!draft) return '';
    const contact = draft.contact || vendorContact(draft.vendor);
    const toLabel = [draft.vendor, contact.name].filter(Boolean).join(' · ');

    return `
      <div class="modal-backdrop">
        <div class="modal-card mail-draft-card" role="dialog" aria-modal="true" aria-labelledby="followup-draft-title">
          <div>
            <h2 id="followup-draft-title">Draft reminder</h2>
            <div class="sub">${esc(draft.vendor)} · ${formatNumber(draft.count)} item${draft.count === 1 ? '' : 's'}</div>
          </div>
          <div class="mail-draft-meta">
            <div>
              <div class="sub">To</div>
              ${contact.emails.length
                ? `<div class="followup-mail-to">${contact.emails.map(contactEmailLink).join('<br>')}</div>`
                : '<div class="sub">No email on file</div>'}
              <div class="sub">${esc(toLabel)}</div>
            </div>
            <div><div class="sub">Phone</div><div>${contact.phone ? contactPhoneLink(contact.phone) : '<span class="sub">—</span>'}</div></div>
            <div><div class="sub">Category</div><div>${esc(draft.categoryLabel)}</div></div>
          </div>
          <label class="field-label" for="followup-draft-subject">Subject</label>
          <input id="followup-draft-subject" class="mail-draft-subject" type="text" readonly value="${attr(draft.subject)}">
          <label class="field-label" for="followup-draft-body">Message</label>
          <textarea id="followup-draft-body" class="mail-draft-body" readonly rows="9">${esc(draft.body)}</textarea>
          <div class="sub">Sending is simulated in this prototype; no email is actually sent.</div>
          <div class="modal-actions">
            <button class="s" data-action="close-followup-draft">Cancel</button>
            <button class="p" data-action="send-followup-draft">Send</button>
          </div>
        </div>
      </div>`;
  }

  function renderFollowUpIndex(categories) {
    return `
      <div class="card">
        <div class="row">
          <div>
            <h2>Follow-up categories</h2>
            <div class="sub">Jump to a category. Each section previews its most urgent records.</div>
          </div>
        </div>
        <div class="followup-index">
          ${categories.map((category) => `
            <button class="followup-index-item tone-${category.tone}" data-action="jump-followup:${attr(category.key)}">
              <b>${formatNumber(category.total)}</b>
              <span>${esc(category.shortTitle)}</span>
            </button>`).join('')}
        </div>
      </div>`;
  }

  function followUpItemLines(po) {
    const openLines = po.lines
      .map((line) => ({
        line,
        open: openUnitsForLine(line),
        unplanned: unplannedUnitsForLine(line),
      }))
      .filter((entry) => entry.open > 0);
    const source = openLines.length
      ? openLines
      : po.lines.map((line) => ({ line, open: 0, unplanned: 0 }));
    source.sort((a, b) => b.unplanned - a.unplanned
      || b.open - a.open
      || String(a.line.itemId || '').localeCompare(String(b.line.itemId || '')));
    return {
      primary: source[0] ? source[0].line : null,
      total: source.length,
      openCount: openLines.length,
    };
  }

  function renderFollowUpItemCell(po) {
    const items = followUpItemLines(po);
    const line = items.primary;
    if (!line) return '<span class="sub">—</span>';

    const extra = items.openCount > 1
      ? `<span class="sub">+${formatNumber(items.openCount - 1)} more open line${items.openCount - 1 === 1 ? '' : 's'}</span>`
      : '';
    return `
      <div class="followup-item-cell">
        <b class="mono">${esc(line.itemId || '—')}</b>
        ${line.description ? `<span class="sub followup-item-description" title="${attr(line.description)}">${esc(line.description)}</span>` : ''}
        ${extra}
      </div>`;
  }

  function renderFollowUpVendorCell(vendor) {
    const code = vendorCode(vendor);
    const name = vendorName(vendor);
    const contact = vendorContact(vendor);
    const detail = Array.from(new Set([
      code && code !== vendor ? `Code ${code}` : '',
      name,
      contact.name,
    ].filter(Boolean))).join(' · ');
    const contactLinks = [];
    if (contact.emails.length) contactLinks.push(contactEmailLink(contact.emails[0]));
    if (contact.phone) contactLinks.push(contactPhoneLink(contact.phone));
    return `
      <div class="followup-vendor-cell">
        <b>${esc(vendor)}</b>
        ${detail ? `<span class="sub">${esc(detail)}</span>` : ''}
        ${contactLinks.length
          ? `<span class="followup-contact-links">${contactLinks.join('<span class="followup-contact-sep">·</span>')}</span>`
          : '<span class="sub">No contact details</span>'}
      </div>`;
  }

  function renderFollowUpActionCell(vendor, category) {
    const count = category.vendorCounts.get(vendor) || 0;
    const contact = vendorContact(vendor);
    const disabled = vendor === '(blank)' || count <= 0;
    const title = contact.emails.length
      ? `Draft email to ${contact.emails[0]}`
      : 'No email on file; the reminder draft will open without a recipient';
    return `<button type="button" class="s p followup-reminder-button" data-action="remind:${attr(category.key)}:${attr(vendor)}:${count}" title="${attr(title)}"${disabled ? ' disabled' : ''}>Send reminder</button>`;
  }

  function renderFollowUpPoTable(rows, category) {
    return `
      <div class="sc followup-table-scroll">
        <table class="compact-table followup-po-table">
          <thead>
            <tr>
              <th>PO</th>
              <th>VENDOR</th>
              <th>ITEM</th>
              <th class="n">OPEN BALANCE</th>
              <th>ETA</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(({ po, summary }) => {
              const hasOpenReceipt = poHasOpenReceipt(po);
              const shipped = shippedUnitsForPo(po);
              const planned = Math.max(0, Math.min(plannedUnitsForPo(po), summary.balance - shipped));
              const unplanned = unplannedUnitsForPo(po);
              const context = hasOpenReceipt
                ? 'In transit'
                : category.key === 'nothing' && planned > 0
                  ? `${formatNumber(planned)} planned`
                  : unplanned > 0
                    ? `${formatNumber(unplanned)} unplanned`
                    : 'No open balance';
              return `
                <tr data-followup-row="${attr(po.po)}">
                  <td>
                    <b class="mono followup-po-number">${esc(po.po)}</b>
                    ${summary.ageDays == null ? '' : `<span class="sub">${formatNumber(summary.ageDays)} days old</span>`}
                  </td>
                  <td>${renderFollowUpVendorCell(po.vendorId || '(blank)')}</td>
                  <td>${renderFollowUpItemCell(po)}</td>
                  <td class="n">
                    <div class="followup-balance">
                      <b>${formatNumber(summary.balance)}</b> <span class="followup-unit">items</span>
                      <span class="sub">${esc(context)}</span>
                    </div>
                  </td>
                  <td>
                    <div class="followup-eta">
                      ${summary.nextEta
                        ? `<b class="${summary.nextEta < AS_OF ? 'late' : ''}">${formatDate(summary.nextEta)}</b><span class="sub">${esc(relativeEta(summary.nextEta))}</span>`
                        : '<span class="sub">—</span>'}
                    </div>
                  </td>
                  <td>${renderFollowUpActionCell(po.vendorId || '(blank)', category)}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderFollowUpReceiptTable(rows, category) {
    return `
      <div class="sc followup-table-scroll">
        <table class="compact-table followup-receipt-table">
          <thead>
            <tr>
              <th>INVOICE</th>
              <th>VENDOR</th>
              <th>ETA</th>
              <th>RECEIPT DATE</th>
              <th>TRACKING</th>
              <th>TYPE</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((receipt) => `
              <tr data-followup-row="${attr(receipt.invoiceNo || receipt.id)}">
                <td><b class="mono">${esc(receipt.invoiceNo || '—')}</b></td>
                <td>${renderFollowUpVendorCell(receipt.vendorId || '(blank)')}</td>
                <td>
                  <div class="followup-eta">
                    ${receipt.etaDate
                      ? `<b class="${receipt.etaDate < AS_OF ? 'late' : ''}">${formatDate(receipt.etaDate)}</b><span class="sub">${esc(relativeEta(receipt.etaDate))}</span>`
                      : '<span class="sub">—</span>'}
                  </div>
                </td>
                <td>${renderReceiptReceivedDate(receipt)}</td>
                <td class="mono">${esc(receipt.tracking || '—')}</td>
                <td>${esc(receipt.type || '—')}</td>
                <td>${renderFollowUpActionCell(receipt.vendorId || '(blank)', category)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderFollowUpCategory(category) {
    const { key, title, tone, rows, total } = category;
    const limit = followUpPreviewLimit(key);
    const expanded = state.followUpExpandedCategory === key;
    const visibleRows = expanded ? rows : rows.slice(0, limit);
    const recordNoun = key === 'unmatched' ? 'receipt' : 'PO';
    const countLabel = `${formatNumber(total)} ${recordNoun}${total === 1 ? '' : 's'}`;
    const vendorLabel = `${formatNumber(category.vendorCount)} vendor${category.vendorCount === 1 ? '' : 's'}`;
    const previewLabel = total > limit
      ? expanded
        ? `Showing all ${formatNumber(total)}`
        : `Showing ${formatNumber(visibleRows.length)} of ${formatNumber(total)}`
      : '';
    const toggle = total > limit
      ? `<button class="s followup-view-all" data-action="followup-toggle-category:${attr(key)}">${expanded ? 'Show preview' : `View all ${formatNumber(total)}`}</button>`
      : '';
    const content = key === 'unmatched'
      ? renderFollowUpReceiptTable(visibleRows, category)
      : renderFollowUpPoTable(visibleRows, category);

    return `
      <section class="card followup-category tone-${tone}" id="followup-${attr(key)}" data-followup-category="${attr(key)}">
        <div class="followup-category-head">
          <div class="followup-category-title">
            <h2>${esc(title)}</h2>
            <span class="tag ${tone === 'neutral' ? '' : tone}">${countLabel}</span>
            <span class="followup-category-meta">${vendorLabel}</span>
          </div>
          ${previewLabel || toggle ? `
            <div class="followup-category-actions">
              ${previewLabel ? `<span class="followup-preview-count">${previewLabel}</span>` : ''}
              ${toggle}
            </div>` : ''}
        </div>
        <div class="followup-category-body">
          ${content}
        </div>
      </section>`;
  }

  function renderReminderLog() {
    if (!state.reminders.length) return '';
    return `
      <div class="card">
        <div class="row">
          <div>
            <h2>Reminder log</h2>
            <div class="sub">“Send reminder” opens a draft. Clicking Send logs the reminder in this session; no email is actually sent.</div>
          </div>
          <button class="s" data-action="clear-reminders">Clear log</button>
        </div>
        <div class="sc" style="margin-top:10px">
          <table style="min-width:560px">
            <thead>
              <tr>
                <th>VENDOR</th>
                <th class="n">ITEMS</th>
                <th>CHANNEL</th>
                <th>TIME</th>
              </tr>
            </thead>
            <tbody>
              ${state.reminders.map((reminder) => `
                <tr>
                  <td>
                    <b>${esc(reminder.vendor)}</b>
                    ${reminder.email ? `<div>${contactEmailLink(reminder.email)}</div>` : ''}
                  </td>
                  <td class="n">${formatNumber(reminder.count)}</td>
                  <td>${esc(reminder.channel)}</td>
                  <td>${esc(reminder.time)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderFollowUps() {
    const buckets = followUpBuckets();
    const definitions = [
      { key: 'unplanned', shortTitle: 'At risk', rows: buckets.unplanned, tone: 'bad' },
      { key: 'notYetPlanned', shortTitle: 'Not yet planned', rows: buckets.notYetPlanned, tone: 'wn' },
      { key: 'overdue', shortTitle: 'Past ETA', rows: buckets.overdue, tone: 'bad' },
      { key: 'old', shortTitle: 'Old / not shipped', rows: buckets.old, tone: 'wn' },
      { key: 'unmatched', shortTitle: 'Unmatched receipts', rows: buckets.unmatched, tone: 'neutral' },
      { key: 'nothing', shortTitle: 'Already planned', rows: buckets.nothing, tone: 'info' },
    ];

    const categories = definitions.map((definition) => {
      const rows = sortFollowUpRows(definition.rows, definition.key);
      const vendorCounts = new Map();
      rows.forEach((row) => {
        const vendor = followUpRowVendor(row, definition.key);
        vendorCounts.set(vendor, (vendorCounts.get(vendor) || 0) + 1);
      });
      return {
        ...definition,
        title: FOLLOW_UP_CATEGORY_LABELS[definition.key],
        rows,
        total: rows.length,
        vendorCount: vendorCounts.size,
        vendorCounts,
      };
    });

    const activeKey = categories.some((category) => category.key === state.followUpCategory) ? state.followUpCategory : 'unplanned';
    state.followUpCategory = activeKey;
    const active = categories.find((category) => category.key === activeKey) || categories[0];
    const pageSize = 25;
    const totalPages = Math.max(1, Math.ceil(active.rows.length / pageSize));
    if (state.followUpPage > totalPages) state.followUpPage = totalPages;
    if (state.followUpPage < 1) state.followUpPage = 1;
    const start = (state.followUpPage - 1) * pageSize;
    const visibleRows = active.rows.slice(start, start + pageSize);

    const tabs = `
      <div class="followup-tabs" role="tablist" aria-label="Follow-up categories">
        ${categories.map((category) => `
          <button
            type="button"
            role="tab"
            aria-selected="${category.key === activeKey}"
            class="followup-tab tone-${category.tone}${category.key === activeKey ? ' on' : ''}"
            data-action="jump-followup:${attr(category.key)}">
            <span class="followup-tab-label">${esc(category.shortTitle)}</span>
            <span class="followup-tab-count">${formatNumber(category.total)}</span>
          </button>`).join('')}
      </div>`;

    const pagination = active.rows.length > pageSize ? `
      <div class="order-pager followup-pager">
        <div class="sub">Showing ${formatNumber(start + 1)}?${formatNumber(Math.min(start + pageSize, active.rows.length))} of ${formatNumber(active.rows.length)}</div>
        <div class="pager-buttons">
          <button class="s sm" data-action="followup-page:${state.followUpPage - 1}" ${state.followUpPage <= 1 ? 'disabled' : ''}>Previous</button>
          <span class="sub">Page ${formatNumber(state.followUpPage)} / ${formatNumber(totalPages)}</span>
          <button class="s sm" data-action="followup-page:${state.followUpPage + 1}" ${state.followUpPage >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>` : '';

    const content = active.rows.length
      ? (active.key === 'unmatched'
        ? renderFollowUpReceiptTable(visibleRows, active)
        : renderFollowUpPoTable(visibleRows, active))
      : `<div class="sub" style="padding:16px 0;">No ${esc(active.shortTitle.toLowerCase())} items match the current filters.</div>`;

    return `
      ${renderHeader(
        'Follow-ups',
        '',
        `<div class="sub">${SEGMENT_LABELS[state.segmentFilter] || 'All segments'}</div>`
      )}

      <div class="card followup-tabs-card">
        <div class="row" style="margin-bottom:12px;">
          <div>
            <h2>Follow-up categories</h2>
            <div class="sub">Select a category. At risk is shown by default.</div>
          </div>
        </div>
        ${tabs}
      </div>

      <section class="card followup-category tone-${active.tone}" id="followup-${attr(active.key)}" data-followup-category="${attr(active.key)}">
        <div class="followup-category-head">
          <div class="followup-category-title">
            <h2>${esc(active.title)}</h2>
            <span class="tag ${active.tone === 'neutral' ? '' : active.tone}">${formatNumber(active.total)} ${active.key === 'unmatched' ? `receipt${active.total === 1 ? '' : 's'}` : `PO${active.total === 1 ? '' : 's'}`}</span>
            <span class="followup-category-meta">${formatNumber(active.vendorCount)} vendor${active.vendorCount === 1 ? '' : 's'}</span>
          </div>
          ${pagination}
        </div>
        <div class="followup-category-body">
          ${content}
        </div>
      </section>

      ${renderReminderLog()}
      ${renderFollowUpReminderDialog()}`;
  }

  /* =========================================================================
     12. Application shell
     ========================================================================= */

  const NAVIGATION = [
    ['OVERVIEW', [['home', 'Dashboard']]],
    ['ACT', [
      ['followup', 'Follow-ups'],
      ['containers', 'Containers'],
    ]],
    ['ORDERS', [
      ['orders', 'Purchase orders'],
      ['vendors', 'Vendors'],
    ]],
  ];

  function followUpCount() {
    return followUpTotal(followUpBuckets());
  }

  const NAV_COLLAPSE_KEY = 'ap.nav.collapsed';
  function readNavCollapsed() {
    try {
      const raw = localStorage.getItem(NAV_COLLAPSE_KEY);
      if (raw === '0') return false;
      if (raw === '1') return true;
    } catch (error) {
      // Ignore storage access issues and use the default.
    }
    return true; // default collapsed on desktop
  }
  let navCollapsed = readNavCollapsed();
  function isNarrowNav() {
    return window.matchMedia('(max-width: 820px)').matches;
  }
  function applyNavState() {
    const app = document.getElementById('app');
    if (!app) return;
    const narrow = isNarrowNav();
    app.classList.toggle('nav-collapsed', navCollapsed && !narrow);
    app.classList.toggle('nav-expanded', !navCollapsed && !narrow);
    app.classList.toggle('nav-drawer', narrow);
    const open = app.classList.contains('nav-open');
    if (!narrow && open) app.classList.remove('nav-open');
    const toggle = document.getElementById('nav-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', String(narrow ? app.classList.contains('nav-open') : !navCollapsed));
    const backdrop = document.getElementById('nav-backdrop');
    if (backdrop) backdrop.hidden = !(narrow && app.classList.contains('nav-open'));
  }
  function setNavCollapsed(value) {
    navCollapsed = !!value;
    try { localStorage.setItem(NAV_COLLAPSE_KEY, navCollapsed ? '1' : '0'); } catch (error) {
      // Ignore persistence failures.
    }
    applyNavState();
  }
  function openNavDrawer() {
    const app = document.getElementById('app');
    if (!app) return;
    app.classList.add('nav-open');
    applyNavState();
  }
  function closeNavDrawer() {
    const app = document.getElementById('app');
    if (!app) return;
    app.classList.remove('nav-open');
    applyNavState();
  }
  function toggleNav() {
    if (isNarrowNav()) {
      const app = document.getElementById('app');
      if (app && app.classList.contains('nav-open')) closeNavDrawer();
      else openNavDrawer();
      return;
    }
    setNavCollapsed(!navCollapsed);
  }

  function navIcon(view) {
    const icons = {
      home: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.2"></rect><rect x="14" y="3" width="7" height="7" rx="1.2"></rect><rect x="3" y="14" width="7" height="7" rx="1.2"></rect><rect x="14" y="14" width="7" height="7" rx="1.2"></rect></svg>',
      followup: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a5 5 0 0 0-5 5v2.5l-1.5 2.5h13L17 10.5V8a5 5 0 0 0-5-5Z"></path><path d="M9 17a3 3 0 0 0 6 0"></path></svg>',
      containers: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z"></path><path d="M3 7.5V16.5L12 21l9-4.5V7.5"></path><path d="M12 12v9"></path></svg>',
      orders: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="12" height="16" rx="2"></rect><path d="M9 2.5h6"></path><path d="M9 9h6"></path><path d="M9 13h6"></path><path d="M9 17h3"></path></svg>',
      vendors: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1.5-4.5h15L21 9"></path><path d="M3 9v9a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9"></path><path d="M9 19.5V13h6v6.5"></path></svg>',
    };
    return icons[view] || icons.home;
  }

  function renderNavigation(currentView) {
    const followUpTotal = followUpCount();
    const groups = NAVIGATION.map(([heading, links]) => `
      <div class="nav-group">
        <h4 class="nav-group-label">${esc(heading)}</h4>
        ${links.map(([view, label]) => {
          const isFollowup = view === 'followup';
          const badge = isFollowup && followUpTotal
            ? `<span class="bd" aria-label="${formatNumber(followUpTotal)} follow-ups">${followUpTotal > 99 ? '99+' : formatNumber(followUpTotal)}</span>`
            : '';
          return `
            <a href="#${view}" class="nav-item${view === currentView ? ' on' : ''}" aria-label="${attr(label)}" data-tooltip="${attr(label)}"${view === currentView ? ' aria-current="page"' : ''}>
              <span class="nav-icon-wrap">
                ${navIcon(view)}
                ${badge}
              </span>
              <span class="nav-label">${esc(label)}</span>
              <span class="nav-tooltip" aria-hidden="true">${esc(label)}</span>
            </a>`;
        }).join('')}
      </div>
    `).join('');

    document.getElementById('nav').innerHTML = `
      <a class="brand-mark" href="#home" aria-label="Ariel">
        <img class="brand-logo brand-logo-full" src="Ariel.png" alt="Ariel" width="150" height="40">
        <img class="brand-logo brand-logo-icon" src="A.png" alt="Ariel" width="36" height="36">
      </a>
      <nav class="nav-groups" aria-label="Primary">
        ${groups}
      </nav>
      <div class="sp"></div>
      <a class="nav-item nav-back-link dis" href="#" aria-label="Back to Ariel Analytics" data-tooltip="Back to Ariel Analytics" tabindex="-1" aria-disabled="true">
        <span class="nav-icon-wrap">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"></path><path d="M9 12h10"></path></svg>
        </span>
        <span class="nav-label">Back to Ariel Analytics</span>
        <span class="nav-tooltip" aria-hidden="true">Back to Ariel Analytics</span>
      </a>`;
  }

  const VIEWS = {
    home: renderHome,
    orders: renderOrders,
    vendors: renderVendors,
    containers: renderContainers,
    followup: renderFollowUps,
  };

  const LEGACY_ROUTES = {
    planner: 'containers',
    shipments: 'containers',
    import: 'containers',
    receive: 'containers',
    'vendor-updates': 'containers',
  };

  function normalizeLegacyRoute() {
    const raw = location.hash.slice(1);
    const base = raw.split('/')[0];
    if (!LEGACY_ROUTES[base]) return;
    if (base === 'shipments') state.containersView = 'water';
    else state.containersView = 'plan';
    try {
      window.history.replaceState(null, '', '#containers');
    } catch (error) {
      location.hash = 'containers';
    }
  }

  function parseRoute() {
    const raw = location.hash.slice(1);
    if (!raw) return { view: 'home', detailId: '' };
    const slash = raw.indexOf('/');
    const base = slash >= 0 ? raw.slice(0, slash) : raw;
    const detailId = slash >= 0 ? decodeURIComponent(raw.slice(slash + 1)) : '';
    if (base === 'containers') return { view: 'containers', detailId };
    if (LEGACY_ROUTES[base]) return { view: 'containers', detailId: '' };
    return { view: VIEWS[base] ? base : 'home', detailId: '' };
  }

  function currentContainerDetailId() {
    return parseRoute().detailId;
  }

  let toastTimer = null;

  function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'on';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.className = '';
    }, 2400);
  }

  function currentView() {
    return parseRoute().view;
  }

  function setView(view) {
    if (location.hash === `#${view}`) {
      render();
    } else {
      location.hash = view;
    }
  }

  function openContainerDetail(key) {
    const record = findContainerRecord(key);
    if (!record) {
      showToast('That container is not available.');
      return;
    }
    state.containersView = record.kind === 'real'
      ? (realGroupReceived(record.group) ? 'arrived' : 'water')
      : (containerStatusKey(record.container) === 'arrived'
        ? 'arrived'
        : containerStatusKey(record.container) === 'shipped' ? 'water' : 'plan');
    state.containersReturnScroll = parseRoute().view === 'containers' ? window.scrollY : 0;
    const nextHash = `containers/${encodeURIComponent(record.key)}`;
    if (location.hash === `#${nextHash}`) render();
    else location.hash = nextHash;
  }

  function closeContainerDetail() {
    if (!currentContainerDetailId()) return;
    if (location.hash === '#containers') render();
    else location.hash = 'containers';
  }

  function syncGlobalFilters() {
    const vendor = document.getElementById('vendor-filter');
    const buyer = document.getElementById('buyer-filter');
    if (vendor) vendor.value = state.vendorFilter;
    if (buyer) buyer.value = state.buyerFilter;
    const vendorMirror = document.getElementById('vendor-filter-mirror');
    const buyerMirror = document.getElementById('buyer-filter-mirror');
    if (vendorMirror) vendorMirror.value = state.vendorFilter;
    if (buyerMirror) buyerMirror.value = state.buyerFilter;
    const count = (state.vendorFilter ? 1 : 0) + (state.buyerFilter ? 1 : 0);
    const badge = document.getElementById('filters-count');
    if (badge) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }
  }

  function syncToolbarHeight() {
    const toolbar = document.querySelector('.tb');
    if (!toolbar) return;
    document.documentElement.style.setProperty('--app-toolbar-height', `${Math.ceil(toolbar.getBoundingClientRect().height)}px`);
  }

  function render() {
    normalizeLegacyRoute();
    const route = parseRoute();
    const viewKey = route.view;
    const detailId = route.detailId;
    const previousDetailId = state.lastRenderedDetailId;
    const planWorkspace = viewKey === 'containers' && state.containersView === 'plan' && !detailId;

    if (viewKey !== 'home') state.coverageModalOpen = false;
    if (!planWorkspace) state.plannerAddContainerOpen = false;
    document.body.classList.toggle('plan-workspace', planWorkspace);
    if (state._lastRenderedView !== viewKey || !document.getElementById('nav').children.length) {
      renderNavigation(viewKey);
    } else {
      // keep nav but update active state cheaply
      document.querySelectorAll('#nav .nav-item[data-view]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-view') === viewKey);
      });
    }
    state._lastRenderedView = viewKey;
    syncGlobalFilters();

    main.innerHTML = VIEWS[viewKey]();

    const viewbar = document.getElementById('tb-viewbar');
    if (viewbar) {
      const showViewbar = viewKey === 'containers';
      viewbar.hidden = !showViewbar;
      viewbar.innerHTML = showViewbar ? renderContainersToolbar() : '';
    }

    if (state.poDetailOpen) {
      main.insertAdjacentHTML('beforeend', renderPoDetailModal());
      bindPoDetailModal();
    }

    if (viewKey === 'orders') {
      updateOrderTable();
      const portSelect = document.getElementById('order-port');
      if (portSelect) portSelect.value = state.portFilter;
    }

    if (viewKey === 'containers') {
      if (state.containersView === 'plan') {
        bindPlannerDragAndDrop();
        setTimeout(revealActivePlannerContainerTab, 0);
      }
      if (detailId && !previousDetailId) {
        const scroll = window.scrollY;
        if (state.containersReturnScroll == null) state.containersReturnScroll = scroll;
        if (window.matchMedia('(max-width: 900px)').matches) {
          setTimeout(() => window.scrollTo({ top: 0 }), 0);
        }
      }
      if (!detailId && previousDetailId) {
        const restore = state.containersReturnScroll || 0;
        state.containersReturnScroll = null;
        setTimeout(() => window.scrollTo({ top: restore }), 0);
      }
    }

    state.lastRenderedDetailId = detailId;
    syncToolbarHeight();
    persistDemoState();
  }

  /* =========================================================================
     13. Interaction
     ========================================================================= */

  function syncPlannerSelectionUI() {
    const selected = new Set((state.plannerSelectedLineIds || []).map(Number));
    document.querySelectorAll('[data-planner-line]').forEach((el) => {
      const id = Number(el.getAttribute('data-planner-line'));
      const on = selected.has(id);
      el.classList.toggle('sel', on);
      const box = el.querySelector('.planner-check');
      if (box) {
        box.classList.toggle('checked', on);
        box.innerHTML = on ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 8 6.5 11.5 13 4.5"/></svg>' : '';
      }
    });
    const bar = document.querySelector('.planner-selection-bar');
    if (bar) {
      const count = selected.size;
      if (count > 0) {
        bar.innerHTML = `<span class="sub"><b>${formatNumber(count)}</b> item${count === 1 ? '' : 's'} selected</span><button type="button" class="s sm" data-action="clear-planner-selection">Clear selection</button>`;
      } else {
        bar.innerHTML = `<span class="sub">Tip: click to select multiple items, then drag to a container.</span>`;
      }
    }
  }

  let poDetailOpener = null;

  function getPoModalFocusables(modal) {
    return Array.from(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.disabled && el.offsetParent !== null);
  }

  function bindPoDetailModal() {
    const modal = document.querySelector('.po-detail-modal');
    if (!modal || modal.dataset.bound === '1') return;
    modal.dataset.bound = '1';

    const closeBtn = modal.querySelector('[data-action="close-po-detail"]');
    const search = modal.querySelector('#po-item-search');
    const expandAllBtn = modal.querySelector('#po-expand-all-btn');
    const showMoreBtn = modal.querySelector('#po-show-more-btn');

    const getItemRows = () => Array.from(modal.querySelectorAll('.po-item-row'));
    const getExpandableRows = () => getItemRows().filter((row) => row.getAttribute('data-expandable') === '1');
    const getVisibleExpandableRows = () => getExpandableRows().filter((row) => !row.classList.contains('is-search-hidden') && !row.classList.contains('is-hidden-paged'));
    const getDetailRow = (idx) => modal.querySelector(`#po-line-detail-${idx}`);

    function setRowExpanded(row, expanded) {
      if (row.getAttribute('data-expandable') !== '1') return;
      const idx = row.getAttribute('data-po-row');
      const detail = getDetailRow(idx);
      row.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      row.classList.toggle('is-open', expanded);
      if (detail) detail.toggleAttribute('hidden', !expanded);
    }

    function toggleRow(row) {
      if (row.getAttribute('data-expandable') !== '1') return;
      const expanded = row.getAttribute('aria-expanded') === 'true';
      setRowExpanded(row, !expanded);
      syncExpandAllLabel();
    }

    function syncExpandAllLabel() {
      if (!expandAllBtn) return;
      const rows = getVisibleExpandableRows();
      const allOpen = rows.length > 0 && rows.every((row) => row.getAttribute('aria-expanded') === 'true');
      expandAllBtn.textContent = allOpen ? 'Collapse all' : 'Expand all';
      expandAllBtn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
    }

    if (expandAllBtn) {
      expandAllBtn.addEventListener('click', () => {
        const rows = getVisibleExpandableRows();
        const allOpen = rows.length > 0 && rows.every((row) => row.getAttribute('aria-expanded') === 'true');
        rows.forEach((row) => setRowExpanded(row, !allOpen));
        syncExpandAllLabel();
      });
    }

    if (search) {
      let t = null;
      search.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const q = String(search.value || '').trim().toLowerCase();
          const rows = getItemRows();
          rows.forEach((row) => {
            const hay = row.getAttribute('data-search') || '';
            const match = !q || hay.includes(q);
            row.classList.toggle('is-search-hidden', !match);
            const idx = row.getAttribute('data-po-row');
            const detail = getDetailRow(idx);
            if (detail) detail.classList.toggle('is-search-hidden', !match);
            if (!match) {
              if (detail) { detail.toggleAttribute('hidden', true); detail.classList.remove('is-hidden-paged'); }
              row.setAttribute('aria-expanded', 'false');
              row.classList.remove('is-open');
            } else if (q) {
              row.classList.remove('is-hidden-paged');
              if (detail) {
                detail.classList.remove('is-hidden-paged');
                const expanded = row.getAttribute('aria-expanded') === 'true';
                detail.toggleAttribute('hidden', !expanded);
              }
            }
          });

          if (!q) {
            const shown = showMoreBtn ? (Number(showMoreBtn.getAttribute('data-shown')) || 10) : rows.length;
            rows.forEach((row, i) => {
              const paged = i >= shown;
              row.classList.toggle('is-hidden-paged', paged);
              const idx = row.getAttribute('data-po-row');
              const detail = getDetailRow(idx);
              if (detail) {
                detail.classList.toggle('is-hidden-paged', paged);
                if (paged) { detail.toggleAttribute('hidden', true); row.setAttribute('aria-expanded', 'false'); row.classList.remove('is-open'); }
              }
            });
          }

          const showMoreRow = modal.querySelector('#po-show-more-row');
          if (showMoreRow) showMoreRow.style.display = q ? 'none' : '';
          syncExpandAllLabel();
        }, 150);
      });
    }

    if (showMoreBtn) {
      showMoreBtn.addEventListener('click', () => {
        const rows = getItemRows();
        const shown = Number(showMoreBtn.getAttribute('data-shown')) || 10;
        const next = Math.min(rows.length, shown + 10);
        rows.forEach((row, i) => {
          if (i < next) {
            row.classList.remove('is-hidden-paged');
            const detail = getDetailRow(row.getAttribute('data-po-row'));
            if (detail) detail.classList.remove('is-hidden-paged');
          }
        });
        showMoreBtn.setAttribute('data-shown', String(next));
        const remaining = Math.max(0, rows.length - next);
        if (remaining <= 0) {
          const showMoreRow = modal.querySelector('#po-show-more-row');
          if (showMoreRow) showMoreRow.remove();
        } else {
          const batch = Math.min(10, remaining);
          showMoreBtn.textContent = `Show ${formatNumber(batch)} more of ${formatNumber(remaining)} remaining`;
        }
        syncExpandAllLabel();
      });
    }

    modal.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (actionEl && !actionEl.classList.contains('modal-backdrop')) return;
      const row = event.target.closest('.po-item-row');
      if (!row || !modal.contains(row)) return;
      toggleRow(row);
    });

    modal.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        const close = modal.querySelector('[data-action="close-po-detail"]');
        if (close) close.click();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const row = event.target.closest('.po-item-row');
        if (row && row.getAttribute('data-expandable') === '1' && !event.target.closest('button, a, input, select, textarea')) {
          event.preventDefault();
          toggleRow(row);
        }
      }
      if (event.key === 'Tab') {
        const focusables = getPoModalFocusables(modal);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    });

    setTimeout(() => {
      (closeBtn || getPoModalFocusables(modal)[0] || modal).focus?.();
    }, 0);

    syncExpandAllLabel();
  }

  let plannerDragReady = false;
  function bindPlannerDragAndDrop() {
    if (plannerDragReady) return;
    plannerDragReady = true;
    let dragLineIds = [];

    document.addEventListener('dragstart', (event) => {
      const lineEl = event.target.closest('[data-planner-line]');
      if (!lineEl) return;
      const lineId = Number(lineEl.dataset.plannerLine);
      const selected = new Set((state.plannerSelectedLineIds || []).map(Number));
      const ids = (selected.has(lineId) && selected.size > 0) ? Array.from(selected) : [lineId];
      dragLineIds = ids;
      event.dataTransfer.setData('text/plain', JSON.stringify(ids));
      event.dataTransfer.effectAllowed = 'move';
      lineEl.classList.add('dragging');
      // mark selected cards as dragging too (visual hint)
      ids.forEach((id) => {
        const el = document.querySelector(`[data-planner-line="${CSS.escape(String(id))}"]`);
        if (el) el.classList.add('dragging');
      });
    });

    document.addEventListener('dragend', () => {
      dragLineIds = [];
      document.querySelectorAll('.planner-line-card.dragging').forEach((el) => el.classList.remove('dragging'));
      document.querySelectorAll('[data-planner-zone].hot').forEach((el) => el.classList.remove('hot'));
    });

    document.addEventListener('dragover', (event) => {
      const zone = event.target.closest('[data-planner-zone]');
      if (!zone) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      if (!zone.classList.contains('hot')) zone.classList.add('hot');
    });

    document.addEventListener('dragleave', (event) => {
      const zone = event.target.closest('[data-planner-zone]');
      if (!zone) return;
      if (event.relatedTarget && zone.contains(event.relatedTarget)) return;
      zone.classList.remove('hot');
    });

    document.addEventListener('drop', (event) => {
      const zone = event.target.closest('[data-planner-zone]');
      if (!zone) return;
      event.preventDefault();
      zone.classList.remove('hot');
      const containerId = zone.dataset.plannerZone;
      const raw = event.dataTransfer.getData('text/plain');
      let lineIds = [];
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) lineIds = parsed.map(Number).filter((n) => Number.isFinite(n));
        else if (Number.isFinite(Number(parsed))) lineIds = [Number(parsed)];
      } catch (_) {
        const n = Number(raw);
        if (Number.isFinite(n)) lineIds = [n];
      }
      if (!lineIds.length) lineIds = dragLineIds.slice();
      dragLineIds = [];
      document.querySelectorAll('.planner-line-card.dragging').forEach((el) => el.classList.remove('dragging'));
      if (!lineIds.length) return;

      if (!containerId) {
        const editable = state.plannerContainers.filter((row) => containerIsEditable(row));
        if (editable.length === 0) {
          ensurePlannerContainerForLines(lineIds);
        } else {
          showToast('Drop the items onto a container to plan them.');
        }
        return;
      }

      requestPlanLines(lineIds, containerId);
    });
  }

  function handleAction(action, args) {
    switch (action) {
      case 'go':
        setView(args[0]);
        break;

      case 'open-open-orders':
        state.searchQuery = '';
        state.statusFilter = '';
        state.orderBucketFilter = 'Open POs';
        state.portFilter = '';
        state.includeHeaderOnly = false;
        state.orderPage = 1;
        setView('orders');
        break;

      case 'ship-on-way':
        state.containersView = 'water';
        state.containersStatus = 'In transit';
        state.containersQuery = '';
        state.containersType = '';
        state.containersPage = 1;
        setView('containers');
        break;

      case 'containers-plan':
        state.containersView = 'plan';
        state.containersPage = 1;
        setView('containers');
        break;

      case 'containers-at-risk':
        state.containersView = 'plan';
        state.containersPage = 1;
        state.plannerLineQuery = '';
        setView('containers');
        break;

      case 'containers-arrived':
        state.containersView = 'arrived';
        state.containersStatus = '';
        state.containersPage = 1;
        setView('containers');
        break;

      case 'container-view':
        state.containersView = ['plan', 'water', 'arrived'].includes(args[0]) ? args[0] : 'plan';
        state.containersPage = 1;
        state.containersStatus = '';
        state.containersQuery = '';
        state.containersType = '';
        if (currentContainerDetailId()) closeContainerDetail();
        else render();
        break;

      case 'containers-page':
        state.containersPage = Number(args[0]) || 1;
        updateContainersList();
        break;

      case 'toggle-container-group': {
        const key = args.join(':');
        if (state.expandedContainerGroups.has(key)) state.expandedContainerGroups.delete(key);
        else state.expandedContainerGroups.add(key);
        updateContainersList();
        break;
      }

      case 'containers-expand-all': {
        filteredContainerRows(state.containersView)
          .filter((row) => row.kind === 'real')
          .slice((state.containersPage - 1) * state.containersPageSize, state.containersPage * state.containersPageSize)
          .forEach((row) => state.expandedContainerGroups.add(row.key));
        updateContainersList();
        break;
      }

      case 'containers-collapse-all':
        state.expandedContainerGroups.clear();
        updateContainersList();
        break;

      case 'open-container':
        state.poDetailOpen = '';
        openContainerDetail(args.join(':'));
        break;

      case 'close-container':
        closeContainerDetail();
        break;

      case 'confirm-ship-as-planned':
        confirmContainerShipping(args[0]);
        break;

      case 'edit-shipped-line':
        editShippedLine(args[0], args[1]);
        break;

      case 'cancel-shipped-line':
        state.shippingLineEdit = '';
        render();
        break;

      case 'save-shipped-line':
        saveShippedLine(args[0], args[1]);
        break;

      case 'arrive-real':
        markRealContainerArrived(args.join(':'));
        break;

      case 'remove-container-document':
        removeContainerDocument(args[0], Number(args[1]));
        break;

      case 'vendors-all':
        state.vendorFilter = '';
        state.buyerFilter = '';
        state.segmentFilter = 'all';
        state.vendorQuery = '';
        state.vendorPage = 1;
        setView('vendors');
        break;

      case 'vendor-page':
        state.vendorPage = Number(args[0]) || 1;
        updateVendorResults();
        break;

      case 'clear-vendor-search':
        state.vendorQuery = '';
        state.vendorPage = 1;
        {
          const input = document.getElementById('vendor-search');
          if (input) input.value = '';
        }
        updateVendorResults();
        break;

      case 'open-coverage':
        state.coverageModalOpen = true;
        render();
        setTimeout(() => {
          const close = document.querySelector('.coverage-modal [data-action="close-coverage"]');
          if (close) close.focus();
        }, 0);
        break;

      case 'close-coverage':
        state.coverageModalOpen = false;
        render();
        break;

      case 'vendor-orders':
        state.vendorFilter = args[0] || '';
        state.searchQuery = '';
        state.statusFilter = '';
        state.orderBucketFilter = '';
        state.portFilter = '';
        state.includeHeaderOnly = false;
        state.orderPage = 1;
        setView('orders');
        break;

      case 'openpo': {
        const po = args[0] ? poById.get(args[0]) : null;
        // Container/receipt links can include Other/Domestic POs. If the link
        // points outside the current segment, move to that PO's segment so
        // the explicit navigation never lands on an empty order list.
        if (po && state.segmentFilter !== 'all' && po.segment !== state.segmentFilter) {
          state.segmentFilter = po.segment;
        }
        state.searchQuery = args[0] || '';
        state.statusFilter = '';
        state.orderBucketFilter = '';
        state.portFilter = '';
        state.orderPage = 1;
        state.includeHeaderOnly = true;
        if (args[0]) state.expandedOrders.add(args[0]);
        setView('orders');
        break;
      }

      case 'toggle': {
        const po = args[0];
        if (state.expandedOrders.has(po)) state.expandedOrders.delete(po);
        else state.expandedOrders.add(po);
        updateOrderTable({ preserveScroll: true });
        break;
      }

      case 'page':
        state.orderPage = Number(args[0]) || 1;
        updateOrderTable();
        break;

      case 'clear-order-bucket':
        state.orderBucketFilter = '';
        state.orderPage = 1;
        updateOrderTable();
        break;

      case 'add-container':
      case 'open-add-container':
        openPlannerAddContainer();
        break;

      case 'close-add-container':
        closePlannerAddContainer();
        break;

      case 'select-plan-container':
        state.plannerActiveContainerId = args[0];
        render();
        break;

      case 'open-po-detail': {
        poDetailOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        state.poDetailOpen = args.join(':');
        const existing = document.querySelector('.modal-backdrop[data-action="close-po-detail"]');
        if (existing) existing.remove();
        const mainEl = document.querySelector('main');
        if (mainEl) {
          mainEl.insertAdjacentHTML('beforeend', renderPoDetailModal());
          bindPoDetailModal();
        }
        break;
      }

      case 'close-po-detail': {
        state.poDetailOpen = '';
        const modal = document.querySelector('.modal-backdrop[data-action="close-po-detail"]');
        if (modal) modal.remove();
        if (poDetailOpener && typeof poDetailOpener.focus === 'function') {
          const el = poDetailOpener;
          poDetailOpener = null;
          setTimeout(() => { try { el.focus(); } catch (_) {} }, 0);
        } else {
          poDetailOpener = null;
        }
        break;
      }

      case 'scroll-plan-containers': {
        const list = document.querySelector('.planner-container-picker-list');
        if (list) {
          const dir = args[0] === 'right' ? 1 : -1;
          list.scrollBy({ left: dir * Math.max(160, list.clientWidth * 0.6), behavior: 'smooth' });
        }
        break;
      }

      case 'save-plan-container':
        savePlannerPlanning(args[0]);
        break;

      case 'book-container':
        markContainerBooked(args[0]);
        break;

      case 'ship-container':
        markContainerShipped(args[0]);
        break;

      case 'arrive-container':
        markContainerArrived(args[0]);
        break;

      case 'remove-container':
        removePlannerContainer(args[0]);
        break;

      case 'unassign':
        unassignPlanner(args[0], Number(args[1]), Number(args[2]));
        break;

      case 'clear-plan':
        state.clearPlanConfirmOpen = true;
        render();
        break;

      case 'confirm-clear-plan':
        state.clearPlanConfirmOpen = false;
        clearPlanner();
        break;

      case 'cancel-clear-plan':
        state.clearPlanConfirmOpen = false;
        render();
        break;

      case 'confirm-planner-assignment':
        confirmPlannerAssignment();
        break;

      case 'cancel-planner-assignment':
        cancelPlannerAssignment();
        break;

      case 'confirm-planner-multi-assignment':
        confirmPlannerMultiAssignment();
        break;

      case 'cancel-planner-multi-assignment':
        cancelPlannerMultiAssignment();
        break;

      case 'clear-planner-selection':
        state.plannerSelectedLineIds = [];
        state.plannerSelectedLineId = null;
        syncPlannerSelectionUI();
        break;

      case 'remind': {
        const categoryKey = args[0] || 'unplanned';
        const vendor = args[1] || 'vendor';
        const count = Number(args[2]) || 0;
        openFollowUpReminder(categoryKey, vendor, count);
        break;
      }

      case 'close-followup-draft':
        closeFollowUpReminder();
        break;

      case 'send-followup-draft':
        sendFollowUpReminder();
        break;

      case 'followup-toggle-category': {
        const categoryKey = args[0] || 'unplanned';
        state.followUpCategory = categoryKey;
        state.followUpPage = 1;
        state.followUpExpandedCategory = '';
        const scrollY = window.scrollY;
        render();
        window.scrollTo({ top: scrollY });
        break;
      }

      case 'jump-followup': {
        const categoryKey = args[0] || 'unplanned';
        state.followUpCategory = categoryKey;
        state.followUpPage = 1;
        state.followUpExpandedCategory = '';
        const scrollY = window.scrollY;
        render();
        window.scrollTo({ top: scrollY });
        break;
      }

      case 'followup-open': {
        const categoryKey = args[0] || 'unplanned';
        state.followUpCategory = categoryKey;
        state.followUpPage = 1;
        state.followUpExpandedCategory = '';
        setView('followup');
        break;
      }

      case 'followup-page':
        state.followUpPage = Number(args[0]) || 1;
        {
          const scrollY = window.scrollY;
          render();
          window.scrollTo({ top: scrollY });
        }
        break;

      case 'clear-reminders':
        state.reminders = [];
        render();
        showToast('Reminder log cleared.');
        break;

      default:
        break;
    }
  }

  document.addEventListener('click', (event) => {
    const coverageBackdrop = event.target.closest?.('[data-close-coverage]');
    if (coverageBackdrop && event.target === coverageBackdrop) {
      state.coverageModalOpen = false;
      render();
      return;
    }

    const poLineToggle = event.target.closest('[data-toggle-po-line]');
    if (poLineToggle) {
      const idx = poLineToggle.getAttribute('data-toggle-po-line');
      const detailRow = document.getElementById(`po-line-detail-${idx}`);
      if (detailRow) {
        const open = detailRow.hasAttribute('hidden') ? false : true;
        detailRow.toggleAttribute('hidden', open);
        poLineToggle.setAttribute('aria-expanded', String(!open));
        const chev = poLineToggle.querySelector('.po-line-chevron');
        if (chev) chev.textContent = open ? '?' : '?';
      }
      return;
    }

    /* Container plan: select line(s), then tap a container (or drag). */
    const plannerLine = event.target.closest('[data-planner-line]');
    if (plannerLine && !event.target.closest('[data-action]') && !event.target.closest('input, select, textarea')) {
      const id = Number(plannerLine.dataset.plannerLine);
      if (!Number.isFinite(id)) return;
      const selected = new Set((state.plannerSelectedLineIds || []).map(Number));
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      state.plannerSelectedLineIds = Array.from(selected);
      state.plannerSelectedLineId = state.plannerSelectedLineIds.length ? state.plannerSelectedLineIds[state.plannerSelectedLineIds.length - 1] : null;
      syncPlannerSelectionUI();
      return;
    }

    const plannerZone = event.target.closest('[data-planner-zone]');
    if (plannerZone && (state.plannerSelectedLineIds || []).length > 0 && !event.target.closest('[data-action]')) {
      const containerId = plannerZone.dataset.plannerZone;
      const ids = (state.plannerSelectedLineIds || []).slice();
      if (containerId) {
        requestPlanLines(ids, containerId);
        return;
      }
      if (!containerId) {
        if (ensurePlannerContainerForLines(ids)) return;
      }
    }

    const actionElement = event.target.closest('[data-action]');
    if (!actionElement) return;
    if (actionElement.classList.contains('modal-backdrop') && event.target !== actionElement) return;

    const [action, ...args] = actionElement.dataset.action.split(':');
    handleAction(action, args);
  });

  document.addEventListener('submit', (event) => {
    if (event.target.id === 'container-vendor-form') {
      event.preventDefault();
      updateFromVendorDetailsForm(event.target);
      return;
    }

    if (event.target.id === 'planner-add-container-form') {
      event.preventDefault();
      const name = document.getElementById('planner-add-container-name')?.value || '';
      const type = document.getElementById('planner-add-container-type')?.value || '40HC';
      addPlannerContainer(name, type);
      return;
    }
  });

  let searchTimer = null;
  let containersSearchTimer = null;
  let plannerLineSearchTimer = null;
  let vendorSearchTimer = null;

  document.addEventListener('input', (event) => {
    if (updateContainerFieldFromEvent(event)) return;

    if (event.target.id === 'order-search') {
      clearTimeout(searchTimer);
      const value = event.target.value;
      searchTimer = setTimeout(() => {
        state.searchQuery = value;
        state.orderPage = 1;
        updateOrderTable();
      }, 200);
      return;
    }

    if (event.target.id === 'planner-line-search') {
      clearTimeout(plannerLineSearchTimer);
      const value = event.target.value;
      plannerLineSearchTimer = setTimeout(() => {
        state.plannerLineQuery = value;
        updatePlannerLines();
      }, 200);
      return;
    }

    if (event.target.id === 'containers-search') {
      clearTimeout(containersSearchTimer);
      const value = event.target.value;
      containersSearchTimer = setTimeout(() => {
        state.containersQuery = value;
        state.containersPage = 1;
        updateContainersList();
      }, 200);
      return;
    }

    if (event.target.id === 'vendor-search') {
      clearTimeout(vendorSearchTimer);
      const value = event.target.value;
      vendorSearchTimer = setTimeout(() => {
        state.vendorQuery = value;
        state.vendorPage = 1;
        updateVendorResults();
      }, 200);
      return;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.poDetailOpen) {
      event.preventDefault();
      state.poDetailOpen = '';
      render();
      return;
    }

    if (event.key === 'Escape' && state.coverageModalOpen) {
      event.preventDefault();
      state.coverageModalOpen = false;
      render();
      setTimeout(() => document.querySelector('.info-icon[data-action="open-coverage"]')?.focus(), 0);
      return;
    }

    if (event.key === 'Escape' && currentContainerDetailId()) {
      event.preventDefault();
      closeContainerDetail();
      return;
    }

    if (state.plannerAddContainerOpen && event.key === 'Escape') {
      event.preventDefault();
      closePlannerAddContainer();
      return;
    }

    if (state.followUpReminderDraft && event.key === 'Escape') {
      event.preventDefault();
      closeFollowUpReminder();
      return;
    }

    if (state.clearPlanConfirmOpen && event.key === 'Escape') {
      event.preventDefault();
      state.clearPlanConfirmOpen = false;
      render();
      return;
    }

    if (event.key === 'Escape' && isNarrowNav()) {
      const app = document.getElementById('app');
      if (app && app.classList.contains('nav-open')) {
        event.preventDefault();
        closeNavDrawer();
        return;
      }
    }

    if (!state.plannerPendingAssignment) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelPlannerAssignment();
      return;
    }
    if (event.target.id === 'planner-assignment-qty' && event.key === 'Enter') {
      event.preventDefault();
      confirmPlannerAssignment();
    }
  });

  document.addEventListener('change', (event) => {
    if (updateContainerFieldFromEvent(event)) return;

    const dataset = event.target.dataset || {};
    if (dataset.containerName) {
      const container = state.plannerContainers.find((row) => row.id === dataset.containerName);
      if (container) {
        const nextName = String(event.target.value || '').trim();
        if (nextName && isOrderReference(nextName)) {
          showToast('Use a container ID or tracking number, not an order description.');
          event.target.value = container.name;
          return;
        }
        const previous = container.name;
        container.name = safeContainerName(nextName, container.id);
        if (state.vendorDetails[container.id] && state.vendorDetails[container.id].tracking === previous) {
          state.vendorDetails[container.id].tracking = container.name;
        }
        persistDemoState();
        render();
        showToast(`Container ID changed to ${container.name}.`);
      }
      return;
    }

    if (dataset.poConfirmation) {
      savePoConfirmation(dataset.poConfirmation, 'status', event.target.value);
      return;
    }

    if (dataset.poNotes) {
      savePoConfirmation(dataset.poNotes, 'notes', event.target.value);
      return;
    }

    if (dataset.poLineReady) {
      const [poNumber, lineId] = dataset.poLineReady.split(':');
      savePoLineReadyDate(poNumber, lineId, event.target.value);
      return;
    }

    if (dataset.containerDocument) {
      addContainerDocuments(dataset.containerDocument, event.target.files);
      return;
    }

    switch (event.target.id) {
      case 'vendor-filter':
      case 'vendor-filter-mirror':
        state.vendorFilter = event.target.value;
        state.orderPage = 1;
        state.vendorPage = 1;
        closeFiltersPopover();
        render();
        break;

      case 'buyer-filter':
      case 'buyer-filter-mirror':
        state.buyerFilter = event.target.value;
        state.orderPage = 1;
        state.vendorPage = 1;
        closeFiltersPopover();
        render();
        break;

      case 'vendor-page-size':
        state.vendorPageSize = Number(event.target.value) || 25;
        state.vendorPage = 1;
        updateVendorResults();
        break;

      case 'order-status':
        state.statusFilter = event.target.value;
        state.orderBucketFilter = '';
        state.orderPage = 1;
        updateOrderTable();
        break;

      case 'order-page-size':
        state.orderPageSize = Number(event.target.value) || 50;
        state.orderPage = 1;
        updateOrderTable();
        break;

      case 'order-port':
        state.portFilter = event.target.value;
        state.orderPage = 1;
        updateOrderTable();
        break;

      case 'include-header-only':
        state.includeHeaderOnly = event.target.checked;
        state.orderPage = 1;
        updateOrderTable();
        break;

      case 'containers-type':
        state.containersType = event.target.value;
        state.containersPage = 1;
        updateContainersList();
        break;

      case 'containers-status':
        state.containersStatus = event.target.value;
        state.containersPage = 1;
        updateContainersList();
        break;

      default:
        break;
    }
  });

  /* =========================================================================
     14. Start-up
     ========================================================================= */

  function populateFilters() {
    const vendors = Array.from(new Set(poRows.map((po) => po.vendorId).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));

    const buyers = Array.from(new Set(poRows.map((po) => displayPurchaser(po.purchaser)).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));

    const vendorHtml = '<option value="">All vendors</option>' +
      vendors.map((vendor) => `<option value="${attr(vendor)}"${state.vendorFilter === vendor ? ' selected' : ''}>${esc(vendor)}</option>`).join('');
    const buyerHtml = '<option value="">All buyers</option>' +
      buyers.map((buyer) => `<option value="${attr(buyer)}"${state.buyerFilter === buyer ? ' selected' : ''}>${esc(buyer)}</option>`).join('');

    ['vendor-filter', 'vendor-filter-mirror'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = vendorHtml;
    });
    ['buyer-filter', 'buyer-filter-mirror'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = buyerHtml;
    });
  }

  window.addEventListener('hashchange', () => {
    state.expandedOrders = new Set(state.expandedOrders);
    closeNavDrawer();
    render();
  });

  const navToggle = document.getElementById('nav-toggle');
  if (navToggle) navToggle.addEventListener('click', toggleNav);
  const navBackdrop = document.getElementById('nav-backdrop');
  if (navBackdrop) navBackdrop.addEventListener('click', closeNavDrawer);
  document.getElementById('nav').addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && isNarrowNav()) closeNavDrawer();
  });

  const filtersToggle = document.getElementById('filters-toggle');
  const filtersPopover = document.getElementById('filters-popover');
  function toggleFiltersPopover() {
    if (!filtersPopover) return;
    const willOpen = filtersPopover.hidden;
    filtersPopover.hidden = !willOpen;
    if (filtersToggle) filtersToggle.setAttribute('aria-expanded', String(willOpen));
  }
  if (filtersToggle) filtersToggle.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFiltersPopover();
  });
  document.addEventListener('click', (event) => {
    if (!filtersPopover || filtersPopover.hidden) return;
    if (filtersPopover.contains(event.target) || (filtersToggle && filtersToggle.contains(event.target))) return;
    closeFiltersPopover();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeFiltersPopover();
  });

  // Render user chip from constant
  const avatar = document.getElementById('user-avatar');
  const userName = document.getElementById('user-name');
  const userRole = document.getElementById('user-role');
  if (avatar) avatar.textContent = CURRENT_USER.initials;
  if (userName) userName.textContent = CURRENT_USER.name;
  if (userRole) userRole.textContent = CURRENT_USER.role;

  state.vendorUpdates = loadVendorUpdates();
  loadDemoState();
  migrateLegacyVendorUpdates();
  syncPlannerAssigned();
  populateFilters();
  applyNavState();
  syncToolbarHeight();
  render();
  window.addEventListener('resize', () => {
    applyNavState();
    syncToolbarHeight();
  });
})();
