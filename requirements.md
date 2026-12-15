# Ariel Purchasing Module — Requirements

**Status:** Draft, prototype-based  
**Date:** 2026-12-15  
**Source:** `purchase-module.html`, `README.md`, `vercel.json`  
**Audience:** Product/business stakeholders; requirement IDs are usable for QA  
**Snapshot date (“as of”):** 2026-11-02  

---

## 1. Scope

### 1.1 Purpose

A purchasing workbench for:

- PO balances and completion,
- vendor shipments/receipts,
- container planning and tracking,
- vendor follow-ups and reminder drafting.

It answers: **what is open, what is moving, what needs planning, whom to chase.**

### 1.2 In scope

Dashboard, Purchase Orders, Vendors, Containers (Plan / In Transit / Arrived), Follow-ups, shared shell, status logic, browser-local persistence.

### 1.3 Out of scope

Backend/API/database, login and roles, real email, real file upload, source-system write-back, multi-user concurrency, server audit/security.

### 1.4 Convention

- **Must** = implemented in prototype.
- **Should** = intended behaviour where prototype is incomplete; see section 8.

---

## 2. Data baseline

### 2.1 Sources

| Source | Purpose |
|---|---|
| `PurchPO_*.csv` | PO header: date, vendor, buyer, FOB/port, segment, ready date |
| `PurchPODetail_*.csv` | Lines: item, description, ordered/balance, price, carton, CBM |
| `PurchReceipt_*.csv` | Shipments: invoice, ETA, receipt date, tracking, warehouse, type, PO match |
| `Vendors_*.csv` / `VendorContacts_*.csv` | Names, codes, contacts |
| `InventoryTransactions_*.csv` | Bundled; no direct UI dependency |

### 2.2 Snapshot totals

| Measure | Count |
|---|---:|
| PO headers | 5,700 |
| POs with lines | 2,289 |
| Header-only POs | 3,422 |
| Detail lines | 12,034 |
| Receipts | 681 |
| Matched / unmatched / invalid receipts | 520 / 160 / 1 |
| Vendors / purchasers | 178 / 17 |
| In-transit receipts (2026) | 317 |
| Past-ETA receipts | 25 |
| Arriving within 14 days | 111 |

### 2.3 Normalization (Must)

- Buyers: `Vannesa→VannesaM`, `Susan→SusanG`, `Jessica→jessicab`, `Mayra→MayraA`; tooltip flags assumed duplicates.
- Segment: `ACH` or FOB `LA` → Domestic/custom; Chinese port names → Import; else Other; explicit source segment wins.
- Warehouse: `1→WC`, `3→1825`; tracking suffix `-W` with blank warehouse → `1825 (likely)`; else `—`.
- Tracking: trim, strip trailing `-W`, uppercase; standard container = 4 letters + 7 digits; others tagged LCL/carrier reference.
- Synthetic PO: detail row with no header → `PO header missing`; vendor inferred from PO number.
- Check-data line: balance `<0` or `>ordered` → `Check data`; excluded from received/ordered-completion math.
- Only item IDs matching `AAA-XXXX…` load as product lines.

---

## 3. Shared requirements

### FR-G-01 Shell (Must)

Nav rail, top bar with user chip (`Admin / Super Admin / AD`), page header with breadcrumb/back/global filters, main area, live-region toast.

### FR-G-02 Navigation (Must)

Links: Dashboard, Purchase Orders, Containers, Follow-ups (count badge, `99+` cap), Vendors. Active item highlighted. Rail collapses on desktop (stored in `ap.nav.collapsed`); drawer on ≤820px closes via link/backdrop/Escape.

### FR-G-03 Header/back (Must)

Dashboard has no breadcrumb/back. Other views show `Dashboard > <Page>`; container detail appends container name. Back uses history, else Dashboard.

### FR-G-04 Global filters (Must)

Vendor and Buyer dropdowns apply to dashboard, Orders, Vendors, planner, containers and follow-ups. Filter changes reset pages. Vendor drill-down filter is temporary and clears on leaving Orders. `Reset filters` clears vendor/buyer/segment; `View All Vendors` clears vendor filter/search only.

### FR-G-05 Routes (Must)

`#home`, `#orders`, `#purchase-orders/<po>`, `#vendors`, `#containers`, `#containers/<key>`, `#followup`. Legacy planner/shipment/import/receive/vendor-update routes redirect to Containers. Unknown routes → Dashboard; unknown PO route → Orders. Back closes detail popups.

### FR-G-06 Dialogs/toasts (Must)

Modal semantics and labels; Escape/backdrop/close work; PO modal traps focus. Toasts confirm saves, transitions and validation errors, auto-hide after 2.4s.

### FR-G-07 Search/paging (Must)

200 ms debounce (PO item search 150 ms); search resets page. Page sizes: Vendors 25/50/100, Orders 25/50/100 (default 50), Containers 20, Follow-ups 25, Planner 60 + “Show 60 more”. POs sort by earliest ETA then PO; no-ETA last. Vendors sort by open value desc.

### FR-G-08 Formatting (Must)

Whole-unit counts; `$1.23M` style values; `12.34 CBM`; `D MMM YYYY`; relative ETA `today / in N days / N days late` using as-of date; blanks → `-`/`—`.

### FR-G-09 Persistence (Must, prototype)

`localStorage` key `ariel.containers.v1` stores containers, simulated receipts/line quantities, PO confirmations, shipment details, documents, activity. `ariel.vendorUpdates.v1` is migrated legacy data. Corrupt/missing storage is ignored; app remains usable in memory.

---

## 4. Core business rules

### FR-B-01 Quantities (Must)

- Open balance = effective PO balance after simulated arrivals, floored at 0.
- Received = `ordered − effective balance`, clamped to `[0, ordered]`.
- PO: ordered/balance = line sums; value = `ordered × price`; open value = `balance × price`.
- Open CBM is proportional; open lines without CBM are counted as missing.
- Completion % excludes check-data lines from received/countable ordered.

### FR-B-02 Receipt status (Must)

Priority: **Invalid data → No matching PO → Received → Past ETA → On the way → No ETA**.  
Display labels: Received, No matching PO, Past ETA, On the way, No ETA, Invalid data.

### FR-B-03 PO status (Must)

Priority: No lines → Received → Overdue → In transit → Unshipped balance → Partly received → Not shipped yet → In transit/Received fallback.  
Display: Overdue = Past ETA; Received = Completed; Partly received = Partially Completed.

### FR-B-04 Coverage bucket (Must, each PO counted once)

| Bucket | Rule |
|---|---|
| Received/Completed | Balance ≤ 0 |
| At risk | Balance > 0, no open receipt, unplanned > 0, and age > 90d or previously received |
| In transit | Open receipt, shipped units or status In transit; not At Risk |
| Planned | Balance > 0, not At Risk/In transit, no unplanned units |
| Not yet planned | Balance > 0, no coverage, unplanned > 0, not At Risk |

### FR-B-05 Planner math (Must)

- Eligible line: no open receipt on PO; remaining = open − editable planned − shipped.
- Requested qty capped to remaining and available CBM.
- Snap down to whole carton (`boxQty`, default 1); final sub-carton remainder allowed when it is the whole remaining balance.
- CBM/unit = line CBM / ordered; missing CBM warns and is excluded from fill math.
- Blocks labelled B1, B2…; first PO line added records `PO <n> added` activity.

### FR-B-06 Container lifecycle (Must)

Draft → Booked (needs ≥1 allocation) → Shipped (needs ≥1 allocation; ETD defaults to as-of) → Arrived (from Shipped only; adds units to simulated received balances). Real group → Arrived marks all unreceived receipts received on as-of, but cannot update PO balances (no line quantities in export). Delete/unassign only in Draft/Booked.

### FR-B-07 Container views (Must)

Plan = Draft/Booked planner containers. In Transit = Shipped planner containers + non-received real tracking groups. Arrived = Arrived planner + received real groups. Blank-tracking real groups excluded. Real group status = worst receipt: Past ETA > No matching PO > No ETA > On the way > Invalid data > Received.

### FR-B-08 Tracking status (Must)

Arrived → `Arrived`; past ETA → `N days past ETA`; today → `Due today`; Draft → `Not yet booked`; Booked → `Booked · on schedule / ETA not set`; Shipped → `Moving as expected / In transit · ETA not set`. Uses live browser date (see gap G-09).

---

## 5. Functional requirements

### 5.1 Dashboard

- **FR-D-01** Quick access to Orders, Containers, Follow-ups, Vendors.
- **FR-D-02** Four clickable KPIs: Open PO (+ open value), In Transit (+ arriving in 14 days), At Risk (highlighted when >0), Not Yet Planned (+ % of open). Click applies documented preset filters.
- **FR-D-03** Top 10 vendors: vendor ID/name/code, open value, completed %, needs-action, earliest ETA. Vendor rows drill to Orders; blank vendor is informational.
- **FR-D-04** Should provide Order Coverage explanation modal (currently unreachable; G-01).

### 5.2 Purchase Orders

- **FR-PO-01** Header-only POs hidden by default; checkbox includes them. Rows focusable and labelled `Open PO <n>`.
- **FR-PO-02** Search PO/vendor/buyer/port/FOB/item/description. Statuses: Completed, At risk, Not yet planned, Partially planned, Planned. Bucket filter Open PO/coverage; selecting status clears bucket.
- **FR-PO-03** Columns: PO, Buyer, Lines, Ordered, Completed %, Planned, Balance, Unplanned, ETA, Containers, Status.
- **FR-PO-04** Tags: No line items, PO header missing, Old (>90d not shipped), In container, At Risk / Not Yet Planned / Planned.
- **FR-PO-05** Row/button/Enter/Space opens route-driven PO popup; nested links keep behaviour; Back closes and restores list state (see G-04).
- **FR-PO-06** Popup summary: Ordered, In Transit, Planned, Not Yet Planned; PO date/value/ready date/FOB. Shipments sorted by date/ETA with Container vs Tracking No., LCL tag, Received/ETA/Days Late pill and container link when resolvable.
- **FR-PO-07** Line table: first 10 shown; search when >8 lines; Show 10 More; ordered/received/remaining; allocations sorted Arrived→Shipped→Booked→Draft; per-allocation dates; deduped shipment references.
- **FR-PO-08** Open POs only: confirmation (`Not sent/Sent/Confirmed/Changed/Rejected`), notes, per-line ready dates; browser-local.
- **FR-PO-09** Escape closes; Tab trapped; focus returns to opener where implemented.

### 5.3 Vendors

- **FR-V-01** One row per vendor from dashboard-eligible POs: PO count, open PO count, open value, completed %, needs-action, next ETA. Blank vendor shown, not clickable.
- **FR-V-02** Search name/code/ID/blank; page size 25/50/100; Clear Search and Reset filters; distinct empty states.
- **FR-V-03** Row click drills into Orders with temporary vendor filter and order filters cleared.
- **FR-V-04** Follow-ups show code/name/contact, `mailto:`/`tel:` links or `No contact details`.

### 5.4 Containers — Plan

- **FR-C-01** Plan tab is default; count = Draft/Booked containers.
- **FR-C-02** Eligible lines: no open receipt, all segments, including partly received; sorted PO then item; search PO/vendor/item/description; tags CBM missing / box qty missing / final partial carton / check data.
- **FR-C-03** Click toggles multi-selection; dragging a selected card drags all selected; drop targets highlight; dropping with no containers prompts creation.
- **FR-C-04** Horizontal picker with select/delete/add and scroll arrows; active tab revealed.
- **FR-C-05** Add: optional name/tracking, type 40HC/68, 40ST/58, 20GP/28 CBM; blank name auto `Container N`; queued lines planned after creation. Edit: name/type/port/warehouse/ETD/ETA/invoice/notes; order-like names rejected; ETA changes logged; ship mode saves details then ships.
- **FR-C-06** Card shows capacity, allocated units, remaining CBM, edit/save/action buttons and allocation table. Empty zone: “Drop PO lines here”. Locked when non-editable or over capacity.
- **FR-C-07** Single-line Add Quantity dialog: default/max = remaining, min 1, Enter confirms, Escape cancels; applies carton/CBM rules.
- **FR-C-08** Multi-line dialog: per-line quantities and row removal; confirm plans each, summarizes, reports skipped.
- **FR-C-09** Lifecycle actions per FR-B-06: Book, Ship, Shipped as planned, Shipped differently (shortfall returns as unplanned), Arrive, Delete/Unassign. Deleting a Draft/Booked container requires confirmation showing its name and allocation count; confirm deletes the container and returns allocations to planning, while Cancel/Escape/outside click leaves it unchanged.
- **FR-C-10** Detail panel: tracking status, next action, stepper, ID/type/vendors/POs/port/sailing/ETA/warehouse, activity log, collapsible details/contents/documents.
- **FR-C-11** Details form syncs planner ETA/port/ETD; documents store metadata only and must state nothing is uploaded/parsed.

### 5.5 Containers — In Transit / Arrived

- **FR-CS-01** Three tabs with counts; switching resets page/filters and closes detail.
- **FR-CS-02** Rows: container, type, POs (first 2 +N), port, sailing, ETA, warehouse, shipments/lines expander. Row opens detail.
- **FR-CS-03** Search, type filter (ContRec/LCL/CustCon/Internal), status filters (On the way/Past ETA/No ETA/No matching PO/Invalid data; Arrived = Received). Expand all/collapse all.
- **FR-CS-04** Real groups by normalized tracking; unavailable tracking label; LCL tag; matched POs/vendors/earliest ETA/worst status; explicit “contents not in export”.
- **FR-CS-05** Mark real group arrived updates receipts only, with toast clarifying no line quantities.

### 5.6 Follow-ups

- **FR-F-01** Categories: At risk, Not yet planned, Past ETA, Old/not shipped, Unmatched receipts, Already planned. Badge counts unique POs + unmatched receipts. At Risk default.
- **FR-F-02** Sorting: late days/age or balance desc then ETA/PO; unmatched by late days, ETA, invoice.
- **FR-F-03** Tabs show counts; active section shows records/vendors. PO table: PO+age, vendor+contacts, primary item (+N), balance+context, ETA, action. Unmatched table: invoice, vendor, ETA, receipt date, tracking, type, action. Preview layout should be used (G-06).
- **FR-F-04** Reminder draft: subject `Follow-up required — <vendor> — <category>`; body with count, up to 12 references (+“and N more”), status/ETD/ETA request, signature. Contacts shown; no-email case supported; blank vendor disabled.
- **FR-F-05** Send is simulated and logs vendor/email/count/channel/time in session; toast confirms; Clear Log works; nothing persisted.

---

## 6. Acceptance scenarios (condensed)

| ID | Scenario → expected |
|---|---|
| AC-01 | Load app → Dashboard with 4 KPIs, quick access, top 10 vendors. |
| AC-02 | KPI click → Orders/Containers with documented preset filters. |
| AC-03 | Global vendor/buyer filter → all dependent views update; pages reset. |
| AC-04 | Narrow viewport → nav drawer opens/closes via toggle/backdrop/link/Escape. |
| AC-05 | Orders loads → 2,289 POs with lines, header-only hidden, ETA/PO sort. |
| AC-06 | Include header-only → 3,422 more POs eligible. |
| AC-07 | Search/status/bucket filters → exact FR-PO-02 matches; page resets. |
| AC-08 | Click/focus row → PO popup at `#purchase-orders/<po>`; nested links unaffected. |
| AC-09 | Escape/Back in popup → closes; list state restored where implemented (G-04). |
| AC-10 | PO with >8 lines → item search + Show 10 More work. |
| AC-11 | Open PO → confirmation/status/notes/ready dates available and persist. |
| AC-12 | Fully received PO → ready-date column/confirmation hidden. |
| AC-13 | Past-ETA shipment → Overdue pill + days late. |
| AC-14 | Vendor list → aggregation, search, paging and empty states work. |
| AC-15 | Vendor row click → Orders filtered to that vendor. |
| AC-16 | Containers → Plan tab with eligible lines and no-container state. |
| AC-17 | Add blank/named container → correct Draft defaults; order-like name rejected. |
| AC-18 | One line dropped → Add Quantity dialog with remaining default. |
| AC-19 | Over-request/carton/CBM cases → capped, snapped, blocked or partial as specified. |
| AC-20 | Multi-line drop → dialog quantities/removal/confirm summary. |
| AC-21 | Book → requires allocation; Ship → as planned or via edit dialog. |
| AC-22 | Shipped differently → actual qty saved, shortfall unplanned. |
| AC-23 | Arrive → balances updated for planner containers; locked afterwards. |
| AC-24 | Delete/unassign on shipped/arrived → blocked with toast. |
| AC-25 | ETA edit/details/documents → saved locally; activity/doc metadata shown. |
| AC-26 | Reload → demo state restored; storage disabled → in-memory still works. |
| AC-27 | In Transit/Arrived tabs → correct membership, counts, filters, expansions. |
| AC-28 | Real group → detail says contents not in export; mark arrived updates receipts only. |
| AC-29 | Follow-up tabs → correct categories/sorting/counts; At Risk default. |
| AC-30 | Reminder → draft, contacts, simulated send, log row, Clear Log. |
| AC-31 | Invalid/unmatched/no-ETA receipt → correct status and Follow-up placement. |
| AC-32 | Check-data/no-line/synthetic PO → tags and math exclusions apply. |
| AC-33 | Unknown route / unknown PO route → Dashboard / Orders redirect. |
| AC-34 | Container deep link missing → not-found panel with Back. |
| AC-35 | Delete Draft/Booked container → confirmation appears; Cancel/Escape/outside click leaves it intact; confirm removes it and returns allocations to planning. |

---

## 7. Non-functional requirements

- **FR-N-01** Initial render uses bundled data; only visible pages inserted into DOM; typing stays responsive.
- **FR-N-02** Focus styles, accessible names, modal semantics, Escape/keyboard support, live-region toast, decorative icons hidden.
- **FR-N-03** Responsive at ~1000/900/820/700/640/600/520/420px; tables scroll horizontally; reduced motion respected.
- **FR-N-04** Escape all dynamic text; production needs auth, authorization, server validation and audit.
- **FR-N-05** Missing bundle shows clear message; corrupt storage ignored; missing references show dashes; storage failures non-fatal.
- **FR-N-06** Static SPA with clean URLs; root rewrites to `/purchase-module`; hash routes work on reload.

---

## 8. Gaps and decisions

| ID | Prototype observation | Impact / decision |
|---|---|---|
| G-01 | Coverage modal markup exists; no trigger/render call. | Add Order Coverage trigger or remove. |
| G-02 | Filters popover, mirrored selects and segment state have handlers/CSS but no markup. | Add UI or remove scope. |
| G-03 | `order-port` handler exists; no port control rendered. | Add control or remove handler. |
| G-04 | PO popup-only optimization checks `.orders-page`, never rendered. | PO route causes full re-render; add wrapper or persist list state explicitly. |
| G-05 | PO line expand-all/toggle handlers have no matching elements. | Implement row expansion or remove handlers. |
| G-06 | Follow-up preview layout unused; live view is paginated table. | Choose preview cards or paginated table as canonical. |
| G-07 | `clearPlanner()` exists without UI. | Add guarded Clear Planning button or remove. |
| G-08 | Planner inline expansion reads `allocations`, but data uses `assignments`. | Expansion always empty; map to `assignments`. |
| G-09 | Analytics use fixed as-of; tracking uses live date. | Align clocks or label difference. |
| G-10 | Reminder log/documents/details are local/session-only. | Define backend persistence and retention. |
| G-11 | Static Admin user; no roles. | Define production roles/permissions. |
| G-12 | Generated 11k-line HTML; source build scripts absent. | Add source files to repo. |
| G-13 | Over-capacity allocations are visually locked but not blocked at drop time. | Block, warn or require acknowledgement. |
| G-14 | Shipped-different changes add no activity event. | Add audit event if required. |
| G-15 | Real arrival does not update PO balances. | Confirm rule; already disclosed in UI. |

### Open questions

1. Include header-only POs by default in production?
2. Is At Risk age measured from PO date, ready date or first receipt?
3. Are vendor confirmation/ready dates written back externally?
4. Should shipped-different shortfalls auto-create follow-ups?
5. Should segment filtering become permanent top-level UI?
6. What retention/audit is required for reminders and documents?

---

## 9. Definition of done

- All five screens and hash routes work.
- Data totals match section 2.2.
- AC-01…AC-34 pass, with decisions recorded for dependent gaps.
- Status/coverage/quantity/carton/CBM rules match FR-B-01…FR-B-08.
- Keyboard/Escape, persistence and responsive behaviour verified.
- Every gap in section 8 is assigned **fix / defer / remove**.
- Product owner signs off on open questions.

---

*End of requirements document.*
