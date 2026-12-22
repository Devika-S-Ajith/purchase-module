# Ariel Purchasing Module — Requirements Document

## 1. Introduction

### 1.1 Purpose

This document defines the requirements for the Ariel Purchasing Module: the part of Ariel's existing ERP used by the purchasing team to plan containers, check balances after receipts, follow up with vendors and see the true status of every purchase order (PO).

The module keeps one connected record from **PO → container → receipt**. It replaces manual checking in spreadsheets and forms with in-system planning, automatic balance checks, alerts and follow-up lists. People stay in control: the module does not change a PO or send anything on its own, and every write is made by a signed-in user and recorded in the ERP audit trail.

The document is aligned with the client-approved pain points, the agreed current scope and the working module behavior. Labels shown in "quotes" are the exact user-facing labels required in the application.

### 1.2 Scope of the Current Release

| Area | Included in the current release |
| --- | --- |
| Container planner | Create Draft/Booked containers, split PO lines into blocks, drag or select items into containers, live CBM fill and capacity warnings, planning to container blocks across multiple containers |
| PO view | Read-only Purchase Orders list and PO detail view with items, receipts, container allocations, vendor confirmation, notes and per-item ready dates |
| Balance and discrepancy checks | Automatic calculation of ordered, received, planned, shipped and unplanned quantities; flags for open balances with no plan |
| Receipt import | Import receipt records with automatic per-PO balance checks and instant results for every PO in the document |
| Vendor coordination | Vendor list, vendor contact details, follow-up categories, reminder drafts and a shared reminder log |
| Container tracking | Planner container lifecycle Draft → Booked → Shipped → Arrived; In Transit and Arrived lists combining planner containers and real vendor shipments; “Shipped differently” quantities |
| Shipment records | Shipment details, container activity history and attached document records on each container |
| Dashboard | Open PO, In Transit, At Risk and Not Yet Planned cards, Order Coverage explanation, Top 10 Vendors and Quick Access |
| Shared controls | Global Vendor and Buyer filters, search, sorting, pagination, deep links, responsive layout, keyboard access |

### 1.3 Out of Scope for the Current Release

The following items are **not** in the current release and are listed in Section 8 (Future Enhancements) where applicable:

* Creating, editing, splitting or cancelling POs, and generating PO PDFs (the PO data is read-only in this release; the PO page is view-only apart from vendor confirmation, notes and ready dates)
* Importing buyer sheets (Excel or Google Sheets), spreadsheet-to-system import/export or migration, and Google Forms
* Real outbound email delivery (reminder drafts are created and logged, but no email is sent in this release)
* Payment tracking, invoice register reconciliation and bank wires
* The Gmail robot account used to request export documents
* The US supplies and consumables accounting project
* The Mexico Odoo purchasing pilot
* Odoo integration for pushing receipts or pulling received quantities
* Landed cost, margin, HS codes and compliance tracking
* Vendor portal, auto-suggested container consolidation, supplier scorecards and invoice/payment reconciliation

### 1.4 Success Measures

* Every open PO line can be traced from its ordered quantity to planned blocks, shipped containers and received quantities without opening a spreadsheet.
* After a receipt import, a user sees the result for every PO in the document at once: **Done** (fully shipped), **Balance planned elsewhere** or **Not planned** (balance unplanned), with **Short by N** when the import leaves N units open, and unmatched receipts and invalid data flagged.
* Any open balance with no plan is automatically visible on the Dashboard and in Follow-ups, without a person checking PO by PO.
* Two staff members can work on planning, confirmations and follow-ups at the same time and see each other's saved work.

---

## 2. Overall Description

### 2.1 How the Module Fits Into the ERP

The Purchasing Module is a section of Ariel's existing ERP. Users sign in through the ERP, and the ERP supplies the user's identity, role, permissions, session and audit trail. The module is not a standalone application and does not have its own sign-in.

The module uses these data sets:

| Data set | Source | Use in the module |
| --- | --- | --- |
| PO headers | Existing ERP purchasing data (read-only in this release): PO number, vendor ID, buyer/purchaser, PO date, ready date, FOB, port | PO lists, Dashboard, Vendors, Follow-ups, planner |
| PO lines | ERP purchasing data (read-only): item ID, description, ordered quantity, remaining balance, price, box quantity, CBM per item | Calculated balances, planning, PO detail |
| Receipts | ERP receipt export plus receipts created by receipt import: invoice number, matched PO, vendor, type, ETA, receipt date, tracking/container reference, reference, warehouse, invalid flag; imported receipts also carry PO line quantities | PO detail shipments, In Transit/Arrived real containers, balance checks |
| Vendors and contacts | ERP vendor master: vendor ID, code, name, contact name, email addresses, phone | Vendor lists, Follow-ups, reminder drafts |
| Master lists | Module configuration / ERP reference data: ports, warehouses, container types and capacities, buyer alias mappings | Dropdown options, planning capacities, display names |
| User-entered records | Saved in the module's ERP database: planner containers, allocations, shipment details, documents, activity, vendor confirmations/notes/ready dates, imported receipts, reminder log | Shared across the team and kept after sign-out |

### 2.2 Assumptions and Data Rules

1. **Sign-in, permissions and audit trail are provided by the existing ERP.** They are integration dependencies for this release, not future enhancements. Every user action records the ERP user, local time and the changed values.
2. **Shared server-side persistence.** Plans, containers, allocations, shipment details, confirmations, notes, ready dates, documents, imported receipts and the reminder log are stored in the ERP database and shared by all users. A client session keeps only transient UI state (active filters, page, search text, selections, open dialog and sidebar state). No business record is saved only in the user's client; saves are confirmed with a server-saved indicator.
3. **Current date is dynamic.** All age, overdue, relative ETA, 14-day arrival window, default sailing date, arrival date and document date calculations use the ERP server's current date and configured timezone. No fixed “as of” date is stored in the application.
4. **Currency.** The source files do not state a currency. Values are labelled “PO Value” and shown with `$` (assumed USD) until the client confirms a currency; there is no currency conversion.
5. **Container capacities are configuration defaults.** `40HC - 68 CBM`, `40ST - 58 CBM` and `20GP - 28 CBM` are planning assumptions stored in the container type list. A Super Admin can change labels and capacities in reference data.
6. **PO data is read-only in this release.** The module writes only its own records (confirmations, notes, ready dates, plans, containers, documents, imported receipts, reminders). Writing confirmations or ready dates back to the purchasing source system is a later phase.
7. **Receipt granularity.** Receipt records received from the existing ERP export may contain header data only (no quantities per item). Those receipts appear in PO detail and In Transit/Arrived, and marking them arrived does not change PO line balances. Receipts created through Receipt Import must carry item-level received quantities when available; those quantities update PO balances and drive the automatic per-PO results. A receipt imported without line quantities is accepted as header-only, flagged as such, and does not change item balances until item quantities are supplied (later phase for existing export receipts).
8. **Product Item ID format.** Valid item IDs match `^[A-Z]{3}-[A-Z0-9]{4,}$` after trimming and upper-casing. PO lines that fail this check are excluded from line counts, ordered quantities, values and balances, and are reported in data-quality checks.
9. **Buyer name normalization.** The following purchaser names are normalized for display and buyer filtering: `Vannesa → VannesaM`, `Susan → SusanG`, `Jessica → jessicab`, `Mayra → MayraA`. When a raw name was normalized, the buyer cell's hover title shows `<raw> ? <shown> (assumed duplicate, confirm with client)`. A Super Admin maintains the alias mapping.
10. **Vendor blank handling.** POs and receipts with no vendor ID are grouped under `(blank)`. That row is displayed in vendor and follow-up lists but cannot be opened as a vendor-filtered PO list.
11. **Warehouse display.** Warehouse codes from the source are shown as `1 → WC`, `3 → 1825`. A receipt with blank warehouse and a tracking value ending in `-W` is shown as `1825 (likely)` with a tooltip; a blank warehouse without that suffix is shown as `-`.
12. **Segment classification.** Each PO has a segment used for display and future filtering: vendor `ACH` or FOB `LA` → `Domestic/custom`; FOB containing Ningbo, Xiamen, Shenzhen, Shanghai, Qingdao, Guangzhou, Yantian or Dalian → `Import`; otherwise `Other`. The current release has no segment filter control; the segment state defaults to all segments and page subtitles show `All segments`.
13. **Port filter.** No port filter control exists in the current release. The PO list data layer supports an optional exact-port filter for later phases, but the UI does not expose it.
14. **Header-only POs.** A PO with no valid item lines is a header-only PO. It is hidden from Purchase Orders by default, excluded from Dashboard, Vendors, Follow-ups and the planner, and counted in the `Include header-only PO (N)` checkbox.
15. **No spreadsheet handling in this release.** Excel and Google Sheets are not read from or written to by the module. Spreadsheet import, export and migration are later-phase items.
16. **Timezone and number formats.** Numbers use US English grouping (`1,234`); currency values use `$` with shortened values `K`, `M`, `B` (for example `$1.25M`); dates display as `d MMM yyyy` (day, abbreviated month, four-digit year, using the actual date); timestamps display date and time; CBM displays two decimals.
17. **Accessibility labels.** Icon-only controls have accessible names (`Delete container`, `Edit container details`, `Add container`, `Scroll containers left`, etc.).

### 2.3 Platform Integration Responsibilities

| Capability | Supplied by | Module responsibility |
| --- | --- | --- |
| Authentication / single sign-on | Existing ERP | Use the signed-in ERP user; never prompt for a separate password |
| Role-based permissions | Existing ERP | Enforce the permission matrix in Section 3.4 on pages, data and every write action |
| Audit trail (“who changed what, when”) | Existing ERP | Emit an audit event for every create/update/delete, including before/after values for key fields |
| Server-side storage and backup | Existing ERP | Persist all module records; handle concurrent edits; keep activity history |
| Master data (vendors, contacts, warehouses, ports, buyers) | ERP / module reference data | Read and cache current values; allow a Super Admin to manage configurable lists |
| File storage | ERP document storage | Store attached shipment documents against the container and expose them to authorised users; show file metadata |
| Date/time service | ERP server | Provide current date and timezone for all calculations |
| Email | Later phase | In this release create and log reminder drafts only; do not connect an email sender |

---

## 3. Users and Roles

### 3.1 Buyer

The staff member who owns POs placed with vendors and chases them when something is late.

**Goals:** Find a PO quickly, see where its items are, record vendor answers and contact the right vendors without checking several files.

**Can do:** View Dashboard, Purchase Orders, Vendors, Containers and Follow-ups; search and filter; open POs; record vendor confirmation, notes and per-item ready dates; review receipt import results; generate reminder drafts and log them.

### 3.2 Manager

The person responsible for planning containers and making sure every open balance has a shipping plan.

**Goals:** Keep containers moving and ensure no open balance is forgotten.

**Can do:** Everything a Buyer can do, plus create/edit/delete Draft and Booked containers; assign PO lines to containers; mark containers booked, shipped and arrived; record actual shipped quantities; edit shipment details; attach/remove documents; mark real shipments arrived; run receipt imports; view the container activity history.

### 3.3 Super Admin

A staff member who manages module setup and can do everything a Manager can do.

**Can do:** Everything a Manager can do, plus maintain access and role assignment through the ERP; maintain module reference lists (container types and capacities, ports, warehouses, buyer aliases); reassign work or correct master data; configure defaults. Production records and audit history cannot be reset from the module.

### 3.4 Default Permission Matrix

| Action | Buyer | Manager | Super Admin |
| --- | --- | --- | --- |
| View Dashboard, Purchase Orders, Vendors, Containers, Follow-ups | Yes | Yes | Yes |
| Search, filter, sort, page and deep-link | Yes | Yes | Yes |
| Open PO detail; view items, receipts, allocations and container contents | Yes | Yes | Yes |
| Record PO vendor confirmation status, notes and per-item ready dates | Yes | Yes | Yes |
| Open reminder draft and log reminder action | Yes | Yes | Yes |
| View container detail, activity, shipment details and documents | Yes | Yes | Yes |
| Run receipt import and confirm import | No | Yes | Yes |
| Create, edit or delete Draft/Booked containers | No | Yes | Yes |
| Assign PO lines to containers; remove allocations | No | Yes | Yes |
| Mark container Booked, Shipped or Arrived; use “Shipped differently” | No | Yes | Yes |
| Mark real shipment group arrived | No | Yes | Yes |
| Edit Shipment Details; attach or remove documents | No | Yes | Yes |
| Manage reference lists, capacities, ports, warehouses, buyer aliases | No | No | Yes |
| Manage users and roles; view ERP audit trail | Per ERP | Per ERP | Yes (as configured in ERP) |

The exact mapping of ERP roles to these capabilities is configured in the ERP. The table above is the default; a Super Admin may adjust permissions through the ERP administration.

---

## 4. User Stories

1. **Planner:** I want to plan containers inside the ERP instead of a large spreadsheet, so the plan stays connected to PO data and balances.
2. **Planner:** I want to split a large PO line into blocks across several containers, so one PO can ship in multiple containers without a second PO.
3. **Planner:** I want to drag selected PO lines into a container and see the fill level update immediately, so I can fill containers quickly and spot missing volume data.
4. **Planner / Buyer:** I want a receipt import to show the result for every PO in the document at once — fully shipped, balance planned elsewhere or balance unplanned — so I do not open POs and the spreadsheet one by one.
5. **Follow-up owner:** I want the system to flag every open balance with no plan automatically, so forgotten vendor balances are noticed before they cause wrong inventory or missed reorders.
6. **Follow-up owner:** I want one follow-up list grouped by reason, showing the vendor, PO, item, balance and ETA, so I chase the most urgent items first.
7. **Follow-up owner:** I want a ready-to-review reminder draft with the vendor's contact details and PO/invoice references, so I do not write each one by hand.
8. **Buyer:** I want to open one PO and see ordered, received, remaining, in-transit, planned and not-yet-planned quantities plus every container holding each item, so I know the true status in one place.
9. **Buyer:** I want to record whether the vendor has confirmed a PO and when each open item will be ready, so the information stays with the order.
10. **Manager:** I want to move a container through Booked, Shipped and Arrived, so PO statuses and received balances update with the shipment.
11. **Manager:** I want to record that a container shipped less than planned, so the shortfall returns to the PO as unplanned and is followed up.
12. **Manager:** I want to keep shipment details and attach the packing list, invoice and booking confirmation to the container, so documents are not scattered in email.
13. **Manager:** I want to see real vendor shipments that are in transit or arrived, grouped by tracking number, and mark them arrived, so I can track shipments that were not planned in the module.
14. **Dashboard user:** I want one dashboard showing open POs, value, in-transit arrivals, at-risk POs, planning gaps and top vendors, so I know where to focus today.
15. **Data reviewer:** I want warnings on data that looks wrong (Check data, invalid item IDs, missing CBM or carton data), so I do not trust a number I should check.
16. **Team member:** I want plans, confirmations, shipment details and reminders saved on the server and shared, so the work does not depend on one person's spreadsheet or device.

---

## 5. Functional Requirements

### 5.1 Application Shell, Navigation, Filters and Shared Controls

#### 5.1.1 Pages and Layout

| Element | Label / options | Behavior |
| --- | --- | --- |
| Routes | `#home` Dashboard; `#orders` Purchase Orders; `#vendors` Vendors; `#containers` Containers; `#containers/<key>` Container detail; `#followup` Follow-ups; `#purchase-orders/<po>` PO detail popup | Direct links load on first load and reload. Unknown route falls back to Dashboard. Invalid PO number redirects to `#orders`. Missing container key shows `Container "<key>" was not found.` with `Back to containers`. |
| Legacy routes | `#planner`, `#import`, `#receive`, `#vendor-updates` → Containers Plan view; `#shipments` → Containers In Transit view | Redirect to `#containers` and set the matching tab. |
| Sidebar | Brand mark (returns to Dashboard); group heading `OVERVIEW`; link `Purchasing Dashboard` | Current page is highlighted (`aria-current="page"`). The panel is collapsible; collapsed by default on desktop; collapsed state is a client preference. At widths ≤820px it becomes a slide-out drawer with backdrop; Escape closes the drawer. Tooltips expose link names. |
| Page header | User chip showing user name, role and initials (from ERP); page title; breadcrumbs | Breadcrumbs start with `Dashboard` on every page except Dashboard; the last item is the current page and earlier items are links. On container detail the container name is appended. Back button is hidden only on Dashboard; it returns to the previous view. |
| Global filters | `Vendor` select and `Buyer` select | First options are `All vendors` and `All buyers`. Vendor options come from PO vendor IDs, sorted; buyer options come from normalized buyer names, sorted. Both filters apply to Dashboard, Purchase Orders, Vendors, Containers and Follow-ups. Changing either filter resets both the Orders and Vendors pages to 1; changing `Vendor` also clears any temporary vendor filter. Unmatched receipts in Follow-ups honour the vendor filter only (they have no buyer). |
| Temporary vendor filter | Applied from Dashboard Top 10 Vendors or a Vendors row | Filters Purchase Orders to the chosen vendor and clears the search, status, bucket, port and header-only controls and resets page to 1. It is temporary and clears when leaving the Purchase Orders page. |
| Notifications | Toast messages | Short confirmations appear in a live region for about 2.4 seconds. Errors use the exact messages listed in the relevant sections. |
| Modal behavior | Dialog | All dialogs use `role="dialog"`, `aria-modal="true"`, labelled title, focus trap, Escape/backdrop/Cancel close where applicable, and return focus to the trigger. |

**FR-1** The module shall provide the five pages and routes listed above, including direct links to a PO popup and a container detail, and redirect legacy routes to Containers with the correct tab.

**FR-2** The application shell shall show the signed-in ERP user, page title, breadcrumbs (starting `Dashboard`), a Back control hidden only on Dashboard, and a collapsible sidebar that becomes a drawer at ≤820px. The sidebar shows the `OVERVIEW` group with `Purchasing Dashboard`; the other pages are reached through Quick Access, KPI cards, breadcrumbs and links.

**FR-3** Global `Vendor` and `Buyer` filters shall filter all five pages, honour the temporary vendor-filter rules, and reset Orders/Vendors pagination to page 1 when a filter changes.

**FR-4** Every search box shall filter as the user types after the specified debounce (150 ms for the PO item search, 200 ms for the other searches), ignore case and leading/trailing spaces, and reset the relevant page/limit as specified in each section.

**FR-5** All business records shall be saved to the ERP database through authenticated server calls; a failed save shall keep the user's input on screen, show a clear error, and never be silently swallowed.

**FR-6** The module shall apply the number, currency, date, timestamp and relative-ETA formats defined in Section 6.7 consistently, and shall never label a value with a fixed “as of” date.

**FR-7** The module shall follow the legacy redirects (`#planner`, `#import`, `#receive`, `#vendor-updates` → Plan; `#shipments` → In Transit) and shall preserve the return list, filters, page and scroll position when a PO popup or container detail is closed.

**FR-8** Tables and cards shall use the exact column headers, button labels, placeholders and empty-state messages documented in the following sections; all user-entered and source text shall be escaped before display.

---

### 5.2 Dashboard

#### 5.2.1 Dashboard Controls and Cards

| Element | Label / options | Behavior |
| --- | --- | --- |
| Quick Access strip | Group label `Quick Access`; links `Purchase Orders`, `Containers`, `Follow-ups`, `Vendors` | Links navigate to `#orders`, `#containers`, `#followup`, `#vendors`. The Vendors action resets the vendor filter, vendor search and vendor page before opening Vendors. |
| KPI card | `Open PO` | Big number = count of POs with balance > 0; sub-labels `$X.XXM open value` and card title `Open PO`. Click opens Purchase Orders with search, status, port and header-only cleared, bucket `Open PO` active and page 1. |
| KPI card | `In Transit` | Big number = count of POs in the In Transit coverage bucket; sub-label `N arriving in 14 days`. Click opens Containers In Transit tab with status `In transit` (shown as `On the way`) and container search/type cleared. |
| KPI card | `At Risk` | Big number = count of at-risk POs; sub-label `PO that needs attention`; card gets the attention styling when count > 0. Click opens Containers Plan tab and clears the planner line search. |
| KPI card | `Not Yet Planned` | Flag `Needs planning`; big number = count of POs in the Not Yet Planned bucket; sub-label `N% of open PO` (rounded, 0 when no open POs). Click opens Containers Plan tab and resets the container page to 1 (any existing planner line search is kept). |
| Order Coverage trigger | Button/link labelled `Order Coverage` near the KPI cards | Opens the Order Coverage dialog. |
| Top 10 Vendors section | Heading `Top 10 Vendors`; button `View All Vendors` | Table columns: `Vendor`, `Open PO ($)`, `Completed %`, `Needs Action`, `Next ETA`. View All Vendors resets vendor filter/query/page and opens Vendors. |
| Top 10 Vendors row | Vendor cell | Shows bold vendor ID, optional vendor name sub-line, optional `Code: <code>` sub-line. Non-blank rows are clickable and open Purchase Orders temporarily filtered to that vendor; `(blank)` rows are not clickable. |

#### 5.2.2 Dashboard Rules

| Rule | Definition |
| --- | --- |
| Dashboard data set | POs with at least one valid item line (header-only POs excluded), after global Vendor, Buyer and segment filters. Current source quirk: the dashboard query inherits the active Orders bucket filter state if one is set; production implementation should compute Dashboard from the full Dashboard data set independent of Orders list bucket state. |
| Open PO | PO with calculated balance > 0. Open value = sum of open quantity × line price. |
| Arriving in 14 days | PO is not in Received bucket, has an earliest open-receipt ETA from today through today + 14 days inclusive. |
| In Transit bucket | Not at risk, not received, and (has an open valid receipt, or shipped units > 0, or PO status is In transit). |
| Planned bucket | Not received, not at risk, not in transit, and planned units in Draft/Booked containers > 0. |
| Not Yet Planned bucket | Open balance, no open receipt, not at risk, planned units = 0, shipped units = 0, unplanned > 0. |
| At Risk bucket | Balance > 0, no open valid receipt, unplanned > 0, and (PO age > 90 days or at least one received valid receipt). |
| Completed bucket | Balance ≤ 0. |
| Top 10 Vendors | Vendors built from the Dashboard PO set, sorted by open value descending then vendor ascending; first 10 shown. `Completed %` = received POs / PO count rounded; `Needs Action` = count of POs that are at risk or have status Overdue or Unshipped balance; `Next ETA` = earliest open-receipt ETA among the vendor's POs. |
| Order Coverage dialog | Title `Order Coverage`; subtitle `What each PO status means. Every PO is counted once.`; lists Completed, In Transit, Planned, Not Yet Planned and At Risk in that order, each with count, percentage with one decimal, and definition. Close button, backdrop and Escape close it; focus returns to the trigger. |

Order Coverage definitions shown in the dialog:

| Segment | Definition |
| --- | --- |
| Completed | Every line is completed in the export (balance is zero). |
| In Transit | The PO has an open receipt, or some items are already on a shipped container. |
| Planned | The remaining balance sits in Draft or Booked containers. |
| Not Yet Planned | Open balance with no open receipt and no container plan yet. This is the amber planning gap. |
| At Risk | Open balance with no open receipt and no plan. Needs attention because the PO is old or already partly received. |

**FR-9** The Dashboard shall show the four clickable KPI cards (`Open PO`, `In Transit`, `At Risk`, `Not Yet Planned`) with the counts, sub-labels and click-through behavior in the table above.

**FR-10** The Dashboard shall calculate coverage so that every PO in the Dashboard data set is counted in exactly one of Completed, In Transit, Planned, Not Yet Planned or At Risk.

**FR-11** The Dashboard shall provide the `Order Coverage` dialog with all five segments, counts, one-decimal percentages and definitions, and a working trigger, with dialog focus handling and Escape/backdrop close.

**FR-12** The Dashboard shall show the Top 10 Vendors table with the defined columns and values, vendor drill-through to temporarily filtered Purchase Orders, and a `View All Vendors` action that resets vendor filters and opens Vendors.

**FR-13** The Dashboard shall provide Quick Access links to Purchase Orders, Containers, Follow-ups and Vendors.

---

### 5.3 Purchase Orders

#### 5.3.1 Purchase Orders List

| Element | Label / options | Behavior / validation |
| --- | --- | --- |
| Page header | Title `Purchase Orders`; subtitle `<N> PO with lines in export - All segments` | N is the count of POs with valid item lines from the data health count. |
| Search box | Placeholder `Search PO, vendor, item or description` | 200 ms debounce; matches PO number, vendor ID, raw purchaser, normalized buyer, port, FOB, and every line's item ID and description; resets page to 1. |
| Status select | `All Statuses` (default), `Completed`, `At risk`, `Not yet planned`, `Partially planned`, `Planned` | Filters using the rules in 5.3.3; changing the status clears any active bucket filter and resets page to 1. |
| Page size | `25 / page`, `50 / page`, `100 / page` | Default 50; resets page to 1. |
| Header-only checkbox | `Include header-only PO (N)` | Unchecked by default. N is the count of POs with no valid item lines. When checked, header-only POs are included in the list (they have 0 lines and status `No lines`). |
| Bucket filter chip | Tag `<Bucket> filter` plus button `Clear` | Shown only when a Dashboard bucket filter is active (`Open PO`, `Received`, `In transit`, `At risk`, `Planned`, `Not yet planned`). Clear removes the bucket filter. |
| Table columns | `PO`, `BUYER`, `LINES`, `ORDERED`, `COMPLETED %`, `PLANNED`, `BALANCE`, `UNPLANNED`, `ETA`, `CONTAINERS`, `STATUS` | Exact labels above the columns. |
| Empty state | `No PO match the current filters.` | Shown when no rows match. |
| Pager | `Showing X-Y of N PO - Page P of T`; buttons `« First`, `‹ Prev`, numbered pages with ellipsis, `Next ›`, `Last »` | Current page button disabled; bounds disabled; page numbers centered on current page plus first and last. |

**Row display rules:**

| Column | Display rule |
| --- | --- |
| PO | PO number button; whole row is clickable (and Enter/Space on a focused row) to open the PO popup; `aria-label="Open PO <po>"`. Links inside the row keep their own behavior. |
| BUYER | Normalized buyer name or `-`. Hover title shows `raw ? shown (assumed duplicate, confirm with client)` when the raw purchaser was normalized; otherwise raw purchaser. |
| LINES | Number of valid item lines. |
| ORDERED | Sum of ordered quantities on valid lines. |
| COMPLETED % | Received quantity ÷ counted ordered quantity × 100, rounded to whole percent, with tooltip `Completed is derived as ordered minus PO balance in this export`; `-` when no counted ordered quantity. Check-data lines are excluded from both received and denominator. |
| PLANNED | `max(0, min(planned units in Draft/Booked containers, balance - shipped units))`. |
| BALANCE | Sum of open quantities (effective balance) across lines. |
| UNPLANNED | If PO has an open receipt: text `In Transit`. Else if unplanned > 0: red number equal to unplanned. Else if shipped > 0: text `In Transit`. Else `0`. Tooltips explain the state. |
| ETA | Earliest ETA among open valid receipts: date plus ` - relative` (`today`, `in N days`, `N days late`). Red when the date is before today. `-` when no open receipt ETA. Tooltip `Earliest open receipt ETA`. |
| CONTAINERS | If the PO has shipped or arrived planner containers: link to the first container name plus ` +N` when more than one, followed by `- Shipped <date> - <port>` or `- Arrived <date> - <port>`. Else if no next receipt: `No receipt`. Else show the receipt shipment reference (normalized tracking/container reference) as a link when a matching container record exists, otherwise plain text; blank reference shows `Tracking number unavailable`. Followed by `- <type> - N shipment(s)` and, when present, `Reference: <reference>`. |
| STATUS | Status tag using the display labels in 5.3.3. |

**Ordering:** rows with container/tracking information come first (shipped/arrived planner container or an open receipt with a shipment reference); then earliest open-receipt ETA ascending with missing ETA last; then PO number ascending.

#### 5.3.2 PO Detail Popup

| Element | Label / options | Behavior / validation |
| --- | --- | --- |
| Popup | Title `PO <number>`; close X, backdrop click, Escape; route `#purchase-orders/<po>` | Direct link and reload open the popup. Invalid PO redirects to `#orders`. Close/Back returns to the same list, filters, page and scroll position. |
| Summary strip | `Ordered Quantity`, `In Transit`, `Planned`, `Not Yet Planned` | Values per line-summary calculation: ordered total; in-transit = shipped units in shipped containers; planned = units in Draft/Booked containers; not yet planned = `max(0, ordered - received - planned - inTransit)` per line, summed. |
| Extra facts | `PO Date <date>`, `PO Value $<value>`, `Ready Date <date>`, `FOB <fob> - <port>` | Shown only when the source field is present; `PO Value` is shown only when the total value is non-zero; port is shown when present and different from FOB. |
| Shipments list | For every receipt on the PO, sorted by received/ETA date ascending | Label `Container` when the shipment reference has the container shape (`4 letters + 7 digits` after trim, stripping trailing `-W`, upper-case); otherwise `Tracking No.` and, when the tracking value is non-blank, warning tag `LCL / carrier reference`. Value is a link to the container detail when a matching container record exists, otherwise plain text; blank reference shows `Tracking number unavailable`. Date shows `Received <date>` for received receipts or `ETA <date>` for open receipts. If open and ETA < today, show `N Days Late`. Status badge: `In Transit`, `Received` or `Overdue`. |
| Item search | Placeholder `Search Item ID Or Description`, `aria-label` same | Shown only when the PO has more than 8 valid lines. 150 ms debounce; case-insensitive match on item ID and description; while filtering, the paging row is hidden and all matching lines are shown; clearing restores 10-row paging. |
| Items table | Columns `Item Details`, `Ordered Quantity`, `Received Quantity`, `Remaining Quantity`, `Container Allocation`, plus `Ready Date` when the PO has any open line | Item Details = item ID over description (`-` for blank). Quantities are numbers with `units`. First 10 rows visible; button labelled `Show 10 More Of N Remaining` reveals the next 10 rows per click (after each click its label becomes `Show <batch> more of <remaining> remaining`, where batch is at most 10, and the button disappears once all rows are shown; hidden when 10 or fewer rows). |
| Container Allocation cell | Per-item container allocations and PO-level shipment references | For each planner container holding the item's PO line (matched by item ID, falling back to line ID): container name button (opens container detail) or static label; date (arrived date for Arrived, sailing date for Shipped, otherwise ETA or sailing date); `N units`; status badge. Sorted arrived ? shipped ? booked ? draft, then container name. Distinct non-blank PO-level receipt shipment references are also listed below as container links/static text (deduped by reference; they may overlap with item-level container allocations). `-` when none. |
| Check Data lines | Visible in items table | Lines whose raw balance < 0 or > ordered are tagged/identified as Check Data in data-quality contexts and excluded from received totals and completion percentage. |

| Confirmation block | Select `Confirmation`: `Not sent` (default), `Sent`, `Confirmed`, `Changed`, `Rejected`; input `Notes` with placeholder `Add a note`; saved indicator; per-open-line input `Ready Date` | Shown only when the PO has at least one open line. Ready Date is held per line and only rendered for lines with remaining quantity > 0. Changes save automatically to the ERP with audit trail; saved status is shown as a server-saved indicator. |
| Check Data lines | Visible in items table | Lines whose raw balance < 0 or > ordered are tagged/identified as Check Data in data-quality contexts and excluded from received totals and completion percentage. |

**FR-14** The Purchase Orders page shall list POs with the toolbar fields, column set, bucket chip, empty state and pager defined above.

**FR-15** Search shall match all PO and line fields listed; status, bucket and header-only filters shall combine with global Vendor/Buyer filters.

**FR-16** Rows shall display buyer, line count, ordered, completed percentage, planned, balance, unplanned, ETA, container/tracking and status exactly per the display rules, and shall open the PO popup on row click, Enter or Space.

**FR-17** Purchase Orders shall sort by container/tracking availability, then earliest ETA (missing last), then PO number, and paginate with 25/50/100 rows per page.

**FR-18** The PO popup shall open from the row and from `#purchase-orders/<po>`, show the summary strip and available facts, and return to the same list/filters/page/scroll on close or Back.

**FR-19** The popup shall list all receipts as shipments with the container/tracking, date, lateness and badge rules above.

**FR-20** The popup shall show the items table with the defined columns, first-10 paging, `Show 10 More Of N Remaining`, and the item search for POs with more than 8 lines.

**FR-21** The Container Allocation cell shall show every container allocation for the item and any PO-level shipment reference using the defined dates, quantities, status badges and sort order.

**FR-22** For POs with open lines, the popup shall show vendor confirmation status, notes and a ready-date input per open item, saved to the shared ERP database and audit trail.

**FR-23** Data flagged Check Data shall remain visible but shall be excluded from received totals and completion percentage calculations.

**FR-24** Invalid PO deep links shall redirect to `#orders` without breaking navigation.

---

### 5.4 Vendors

| Element | Label / options | Behavior |
| --- | --- | --- |
| Page header | Title `Vendors`; meta `N vendors - $X.XXM open value` | N = vendors in the current filtered PO set; open value formatted with the short-value formatter. |
| Search | Placeholder `Search vendor name or code/ID`; button `Clear search` | 200 ms debounce. Matches vendor ID, vendor code, vendor name, and for `(blank)` also the phrase `blank unassigned vendor`. Clear search is disabled when the query is empty. |
| Page size | `25 / page`, `50 / page`, `100 / page` | Default 25. |
| Reset filters | Button `Reset filters` | Shown only when a global Vendor or Buyer filter is active; clears both global filters, any temporary vendor filter, the vendor search and the page (returns to page 1). |
| Table columns | `Vendor`, `PO`, `Open PO`, `Open PO ($)`, `Completed %`, `Needs Action`, `Next ETA` | See rules below. |
| Vendor cell | Bold vendor ID; optional vendor name sub-line; optional `Code: <code>` sub-line | For `(blank)` only the `(blank)` ID is shown. |
| Row actions | Click/Enter on any row except `(blank)` | Opens Purchase Orders temporarily filtered to that vendor (clearing search, status, bucket, port and header-only; page 1). `(blank)` is not clickable. |
| Empty states | With search: `No vendors match your search.` + `Try a different name or code, or clear the search.` + `Clear search`. Without search: `No vendors match the current filters.` + `Clear the Vendor/Buyer filters to see all vendors.` + `Reset filters` | Buttons perform the matching action. |
| Pager | `Showing X-Y of N vendors`; `First`, `Prev`, numbered pages, `Next`, `Last` | Disabled at bounds; current page disabled. |
| Vendor contacts | Name, all email addresses as `mailto:` links, phone as `tel:` link | Shown where vendor contact details are used (Follow-ups vendor cells and Draft Reminder); when none are on file, the UI says `No contact details` or `No email on file` as applicable. |

**Vendor calculations (based on the current global-filtered PO set with valid lines):**

| Column | Definition |
| --- | --- |
| PO | Number of POs for the vendor. |
| Open PO | Number of POs with balance > 0. |
| Open PO ($) | Sum of open value for the vendor's POs. |
| Completed % | Rounded percentage of the vendor's POs with balance ≤ 0; `-` if no POs. |
| Needs Action | Count of POs that are at risk or have status Overdue or Unshipped balance. |
| Next ETA | Earliest open-receipt ETA among the vendor's POs, shown as date + relative ETA; `-` when none. |

**FR-25** The Vendors page shall show one row per vendor from the filtered PO set with the defined columns, sorting by open value descending then vendor ID, and the vendor cell format.

**FR-26** Vendor search and page size shall work as defined, with `Clear search`, `Reset filters`, empty states and pager.

**FR-27** Clicking a non-blank vendor row shall open Purchase Orders temporarily filtered to that vendor with the cleared state and page 1; `(blank)` shall not be clickable.

**FR-28** Vendor contact details from ERP master data shall be available to Follow-ups and reminder drafts, with email and phone rendered as links and clear no-contact messaging when absent.

---

### 5.5 Containers: Views and Plan Workspace

#### 5.5.1 Container Views

| Tab | Count definition | Contents |
| --- | --- | --- |
| `Plan` | Number of planner containers in Draft or Booked status | Plan workspace (left planner line list + active container card/picker). |
| `In Transit` | Planner Shipped containers + non-blank real shipment groups that are not fully received | Toolbar and list defined in 5.9. |
| `Arrived` | Planner Arrived containers + non-blank real shipment groups where all receipts are received | Toolbar and list defined in 5.9. |

Tab counts reflect the full module data, not the active search or type/status filter. Switching tabs clears the containers search, type and status filters and resets the page to 1; it closes any open detail. `+ Add Container` is shown only on the Plan tab when no container detail is open.

#### 5.5.2 Plan Workspace — Planner Line Panel

| Element | Label / options | Behavior |
| --- | --- | --- |
| Search | Placeholder `Search PO, vendor, item ID or description...`; `aria-label` same | 200 ms debounce; matches PO number, vendor ID, item ID and description; resets the line limit to 60. |
| Tip / selection bar | `Tip: click to select multiple items, then drag to a container.` or `<N> items selected` + button `Clear selection` | Shown above the line cards; selected count is the number of valid selected lines. |
| Line card fields | `PO:` link; `Item ID:`; `Remaining: N units` | PO link opens the PO popup (title `View PO details`) without selecting the card. Cards are draggable and clickable to select/unselect. Tooltip: `Click to select/unselect. Drag selected items into a container. If no container exists, you will be asked to create one.` At-risk PO lines use the at-risk card styling. |
| Line warning tags | `CBM missing` (bad), `Box qty missing` (warning), `Final partial carton` (warning), `Check data` (bad) | Tooltips: CBM missing = `This line cannot be counted in the container fill.`; Box qty missing = `Carton snapping falls back to one item.`; Final partial carton = `The remaining balance is smaller than one carton; it can still be planned as a partial quantity.` |
| Line set | Open planner remaining of every PO line whose PO has no open valid receipt (including partly received POs), after global Vendor/Buyer filters; all segments | `planner remaining = max(0, open - planned in Draft/Booked - shipped)`. Sorted by PO number then item ID. |
| Paging | First 60 cards; `Showing X of Y items`; button `Show N more` (up to 60) | Line limit starts at 60; each click adds up to 60 more. |
| Empty messages | `No PO lines match this search.` when searching; `No at-risk or not-yet-planned PO balances in this filter.` otherwise | Shown inside the line zone. |

#### 5.5.3 Plan Workspace ? Container Picker, Card and Allocation Table

| Element | Label / options | Behavior |
| --- | --- | --- |
| Container picker | Label `Containers`; horizontal tabs for each editable planner container (name); buttons with accessible labels `Scroll containers left` and `Scroll containers right`; `+` button `Add container`; delete X button `Delete <name>` on each editable tab | Active tab matches the selected container. Clicking a tab selects that container; clicking `+` opens Add Container; delete X opens the Delete confirmation. The picker shows Draft and Booked containers. |
| Card stats | Separate label/value pairs: `Capacity` + `N CBM`, `Allocated` + `N units`, `Remaining` + `X.XX CBM` | Remaining displayed = `max(0, capacity ? used CBM)` (it is never shown as a negative number). When allocations exceed capacity the Remaining value is shown in red. Edit pencil button has `aria-label="Edit container details"` and opens Edit Container. |
| Card actions | `Save`; `Ship`; (`Arrive` when status Shipped) | `Save` calls the server save and shows `<name> planning saved.`. `Ship` is disabled when the container has no allocations and is shown only for Draft/Booked cards; it opens the Ship Container dialog. In the current Plan workspace the card is rendered only for editable Draft/Booked containers, so the `Arrive` card button is not reachable there; arriving a Shipped container is done from the container detail header. |
| Allocation table columns | `PO`, `Item`, `Description`, `Allocated`, `CBM`, `Delete` | PO shows PO number; Item shows item ID plus warning tags `CBM Missing` (when allocation CBM is null; tooltip `This allocation is excluded from the container fill calculation.`) and `Carton Data Missing` (when the line is missing or box quantity ? 0; tooltip `Carton snapping falls back to one item for this line.`); Description is truncated with an expand affordance (keyboard accessible); Allocated is `N units`; CBM is two decimals or an em dash when missing; Delete is the trash button with `aria-label="Delete"` and `title="Delete"`. |
| Delete allocation | Row trash button | Removes the allocation immediately (no confirmation dialog) and returns its units to planning; container fill updates. Only editable containers show Delete controls. |
| Drop zone | `Drop PO lines here` when no allocations | The whole active card is the drop target. Draft/Booked cards accept drops. Non-editable containers reject assignment with the locked-container message. Cards that are over capacity show locked/drop styling, but the drop handler only blocks non-editable containers; CBM-limited lines are rejected by the allocation validation (`Not enough CBM left...` / carton rule) while a line with missing CBM data can still be added. |
| Empty planner | Heading `Start A Container Plan`; text `Add a Draft container to begin allocating available PO quantities, or drag selected items here to create one.` | Shown when no editable container exists. Dropping lines in this state prompts to create a container first. |

**FR-29** The Containers page shall show Plan, In Transit and Arrived tabs with the defined counts, clear filters and close detail on tab change, and show `+ Add Container` only on Plan with no detail open.

**FR-30** The Plan workspace shall list planner line cards for the defined eligible line set, with search, tip/selection bar, selection toggling, required fields, warning tags and 60-item paging.

**FR-31** The container picker shall show editable containers with selection, scroll controls, add button and delete control; the active container card shall show live capacity/allocated/remaining stats and the defined allocation rows.

**FR-32** The allocation table shall show PO, item, description, allocated units, CBM and delete controls, with the `CBM Missing` and `Carton Data Missing` warnings and expandable descriptions.

**FR-33** Draft/Booked cards shall accept dragged PO lines; deleting an allocation shall return units to planning; non-editable or over-capacity containers shall not accept new drops.

**FR-34** `Save` shall persist the container planning state and show `<name> planning saved.`; `Ship` shall be disabled without allocations and open the Ship Container dialog when enabled.

---

### 5.6 Containers: Creation, Editing, Deletion and Lifecycle

#### 5.6.1 Add Container Dialog

| Field | Label / options | Validation / behavior |
| --- | --- | --- |
| Dialog | Title `Add Container`; close X (`Close Add Container`), Cancel, `Create Container` | Focus moves to the name input. Cancel/X close without creating. |
| Name | `Container name or tracking number`; placeholder `e.g. TCLU1234567 or Container 4`; hint `Leave blank to use the next container number.` | Optional. Blank generates `Container N` using the next sequence number. A name matching an order-reference-like term (word-bounded `order`, `sample`, `cancel`, `cancelled`, `prepaid`, `tbd`, `unknown`, case-insensitive) is **not rejected** in this dialog: it is replaced by the default `Container N` and creation continues. |
| Type | `Container type`: `40HC - 68 CBM`, `40ST - 58 CBM`, `20GP - 28 CBM` | Defaults to 40HC; an invalid value falls back to 40HC. |

On create: a Draft container is created with an internal ID `C-<sequence>`, the selected type/capacity, no allocations; activity records `Container created` with remark `<type> - <capacity> CBM`; toast `<name> added as Draft (<type>, <capacity> CBM).`; it becomes the active card. If lines were waiting from a drag with no container, the assignment dialog opens immediately for the new container.

#### 5.6.2 Edit Container / Ship Container Dialog

| Field | Label / options | Validation / behavior |
| --- | --- | --- |
| Dialog | `Edit Container` with submit `Save Details`; or `Ship Container` with submit `Confirm Shipment`; Cancel and close X | Same layout for both modes; editing is allowed only for Draft/Booked containers. Ship mode saves details then, if the container is not already shipped/arrived, marks the container Shipped. |
| Name | `Container name / tracking no.`; placeholder `e.g. TCLU1234567 or Container 4` | Required. Empty ? `Enter a container name.`; order-reference-like name ? `Use a container ID or tracking number, not an order description.` On either validation error the dialog remains open and nothing is saved. When saved, the name is normalized and stored; changing the name updates the tracking value in Shipment Details when it previously matched the old name. |
| Type | `Container type`: same three options | Invalid type falls back to the container's current valid type, then 40HC. Changing type sets the new capacity; if allocations now exceed capacity, the save toast appends `- allocations now exceed the selected capacity.` |
| Port | Select `Port`: blank `Select port...` plus unique ports from the container's current port, receipt/PO data and configured port list | Optional; saved to container and Shipment Details. |
| Warehouse | Input `Warehouse`; placeholder `Destination warehouse` | Optional text. |
| Sailing date (ETD) | `Sailing date (ETD)` date input | Optional date. |
| ETA | `ETA` date input | Optional date. If the ETA differs from the previous ETA, activity records `ETA changed` with `<previous or Not set> ? <new or Not set>` (rendered with a separator). |
| Invoice / booking no. | `Invoice / booking no.`; placeholder `Vendor invoice or booking no.` | Optional text; saved to Shipment Details. |
| Notes | `Notes` textarea; placeholder `Delays, partial shipment, documents, other PO in the same container...` | Optional multi-line text; saved to Shipment Details. |

Save behavior: saves fields and shipment details (with updated timestamp), logs `ETA changed` when applicable. In Edit mode the toast is `<name> details saved[ - allocations now exceed the selected capacity.].` In Ship mode it saves details and then applies the Ship Container action below.

#### 5.6.3 Lifecycle and Status Rules

Statuses: `Draft` ? `Booked` ? `Shipped` ? `Arrived`.

| Action | Where available | Preconditions | Effect / message |
| --- | --- | --- | --- |
| Mark booked | Container detail header button `Mark booked` | Draft and at least one allocation | Status ? Booked; activity `Booking confirmed` with remark `<Sailing date> - <port>` where present; toast `<name> marked booked[ - sailing <date>].` No allocations ? `Add at least one allocation before booking this container.` Already booked ? `<id> is already booked.` |
| Shipped as planned | Detail header `Shipped as planned` | Booked and at least one allocation | Checks container status before allocations: if not Booked ? `Confirm shipment is available on booked containers.`; if Booked but no allocations ? `Add at least one allocation before confirming this shipment.` On success: default sailing date = today if blank; status ? Shipped; activity `Shipment marked as shipped` with remark `N items - shipped as planned`; toast `<name> shipped as planned - no quantities changed.` |
| Ship Container (card Ship / Ship dialog `Confirm Shipment`) | Card `Ship` opens `Ship Container`; submit `Confirm Shipment` | Card Ship button is shown only for Draft/Booked cards and is disabled without allocations. The action requires a non-shipped/non-arrived container with at least one allocation. | Default sailing date = today if blank; status ? Shipped; activity `Shipment marked as shipped` with remark `N items` + port when present; toast `<name> marked shipped - N items moved to In transit (sailing <date>).` No allocations ? `Add at least one allocation before shipping this container.` Already shipped/arrived ? `<id> is already shipped.` / `<id> is already arrived.` |
| Mark arrived (planner) | Detail header `Mark arrived` for Shipped | Shipped and at least one allocation | Status ? Arrived; arrived date = today; allocated units are added to each line's received quantity, reducing its open balance and the PO's balance; activity `Container arrived` with `<N> items received`, warehouse and port where present; toast `<name> marked arrived - N items added to received balances.` No allocations ? `This container has no allocated items to receive.` |
| Locked container | Any edit/assign attempt on Shipped/Arrived | Shipped or Arrived | Rejected with `<id> is <status lowercase> and locked.` (arrow/mark actions give their own state messages, below). |
| Repeat shipping | Ship on already Shipped/Arrived | ? | Toast `<id> is already shipped.` or `already arrived.` |
| Mark arrived too early | Mark arrived on non-Shipped planner container | Not Shipped | Toast `Mark the container as shipped before marking it arrived.` |

Editable statuses are Draft and Booked only; Shipped and Arrived are locked except for `Shipped differently` (5.8.5) and read-only viewing.

#### 5.6.4 Delete Container

Deleting is available only from editable (Draft/Booked) containers via the picker X.

| Element | Content |
| --- | --- |
| Dialog title | `Delete container?` |
| Body | Bold container name; `This will remove N PO line allocation(s) and return those quantities to planning. This action cannot be undone.` or when there are no allocations: `This container has no PO line allocations. This action cannot be undone.` |
| Buttons | `Cancel`, `Delete container` |

Confirming deletes the container, removes its allocations (returning units to planning), closes the confirmation and updates counts/fill. Attempting to delete a locked container shows `<id> is <status> and locked.`

**FR-35** Add Container shall create a Draft container with the selected type, generate the next `Container N` name when the name is blank or order-reference-like, record `Container created` activity, show the creation toast, and carry waiting dragged lines into the assignment dialog.

**FR-36** Edit Container shall validate the name (required; order-reference-like rejected with the defined messages), save type/capacity, port, warehouse, sailing date, ETA, invoice and notes, log `ETA changed` when applicable, and show the defined save toasts including the over-capacity warning.

**FR-37** Ship Container shall save details and then apply the Ship Container action: for a Draft or Booked container with allocations it shall set status to Shipped, default sailing date to today when blank, record the shipment activity and show the shipped toast; it shall reject containers with no allocations or containers already shipped/arrived with the defined messages.

**FR-38** Lifecycle actions shall enforce the Draft → Booked → Shipped → Arrived preconditions and exact messages above; Shipped and Arrived containers shall be locked for normal edits; marking a Shipped container arrived with allocations shall add its units to received balances and record the arrival activity.

**FR-39** Delete Container shall be offered only for editable containers, require confirmation, list the number of allocations affected, return units to planning, and record the deletion in the ERP audit trail.

---

### 5.7 Containers: Assigning PO Lines (Blocks)

#### 5.7.1 Assignment Entry and Dialogs

| Element | Label / options | Behavior |
| --- | --- | --- |
| Assignment triggers | Drag a single or multiple selected line cards onto a container card (or drop zone); or select/click a line and click a container tab | If no editable container exists, open Add Container; after it is created, open the assignment dialog for the waiting lines. If the target is not editable, toast `<id> is <status> and locked.`. If the line has no remaining quantity, toast `This line is already fully planned or shipped.` |
| Single assignment dialog | Title `Add Quantity`; sub `<containerId> - <type>`; summary `<itemId> - <description>` and `<PO> - N items available - N items per carton`; input `Quantity to add`; buttons `Cancel`, `Add to container` | Number input with `min=1`, `max=remaining`, `step=1`, prefilled with remaining units. Invalid or non-positive value → `Enter a quantity greater than 0.`; server clamps to available quantity/capacity as per 5.7.2. |
| Multi assignment dialog | Title `Add quantities to <container name>`; table columns `PO`, `Item`, `Remaining Units`, `Qty to add`, remove icon (`Remove item`); buttons `Cancel`, `Add to container` | One row per selected line with a quantity input (`min=0`, `max=remaining`, `step=1`, default remaining) and a remove button that drops the row (closing the dialog if none remain). Blank or zero quantities are ignored. After confirming, each positive row is planned independently with the 5.7.2 rules. Toast with at least one planned line: `Planned N items across M line(s) into <name>.` plus, if any line could not be fully planned, ` Some lines could not be fully planned.` If none planned: `No quantities were planned.` |
| Locked / exhausted errors | — | Locked target: `<id> is <status lowercase> and locked.` No remaining quantity: `This line is already fully planned or shipped.` Selected lines already fully planned or shipped: `Selected lines are already fully planned or shipped.` |

#### 5.7.2 Planning Algorithm (per line allocation)

1. Only editable (Draft/Booked) containers can receive allocations.
2. `remaining = max(0, open balance − planned units in Draft/Booked containers − shipped units)`.
3. Requested quantity is clamped to `remaining`.
4. Carton size = line box quantity when > 0, otherwise 1.
5. CBM per unit = line CBM ÷ ordered quantity when both are > 0; otherwise the line has no usable CBM data.
6. When CBM per unit is known: compute `availableCbm = max(0, container capacity − used CBM)` and cap requested units to `floor(availableCbm / cbmPerUnit)`.
7. Snap units down to whole cartons: `floor(units / carton) × carton`. If the snapped result is 0 but the remaining balance is smaller than one carton and the requested quantity equals the remaining balance, allow the whole remaining balance as a final partial-carton block. Otherwise units becomes 0 and the allocation fails with a message:
   * `Quantity must be at least one full carton (N items).` when the limiting factor is carton size;
   * `Not enough CBM left in <containerId> for this allocation.` when the container's available CBM could not fit one carton.
8. Each successful allocation creates a block labeled `B<n>`, where `n` is one plus the number of existing assignments for that line across all planner containers. A line may have multiple blocks in the same or different containers (for example B1 in Container 1, B2 in Container 2), which is how a PO line is split across containers.
9. CBM for the allocation = units × CBM per unit, or missing when the line has no usable CBM. Allocations with missing CBM are added normally, show `CBM Missing`, and are excluded from the container fill calculation; no CBM capacity cap applies to them.
10. The allocation records the units, planned units (baseline for “Shipped differently”), CBM, CBM per unit, carton size and block label.
11. Persist the allocation; update container fill and PO aggregates; record activity `PO <po> added` the first time a PO gets an allocation in that container (remark `Vendor <vendorId>` when present; duplicate PO-added events for the same PO in the same container are not repeated).
12. Single assignment toast: `N items of <itemId> planned into <container name>[ - CBM missing].`

**FR-40** Dragging lines, dropping onto a container and using the container tabs shall open the single or multi assignment dialog as defined, or prompt to create a container when none exists; locked targets and exhausted lines shall show the defined messages.

**FR-41** Single assignment shall validate the quantity (> 0, not above remaining) and add the allocation with the defined toast.

**FR-42** Multi assignment shall list each selected line with its remaining and editable quantity, ignore blanks/zeros, plan each positive row, allow row removal, and show the defined summary toast including skipped-line wording.

**FR-43** The planning algorithm shall enforce editable-container status, remaining quantity, CBM capacity, carton snapping, the final-partial-carton exception, the distinct error messages, and missing-CBM handling.

**FR-44** Every successful allocation shall receive the next per-line block label (`B1`, `B2`, …), update the container fill and PO quantities, persist server-side, and record `PO <po> added` once per PO per container.

---

### 5.8 Containers: Detail Overlay

The detail overlay opens from `#containers/<key>` and from links in lists, PO popup and activity. It is a modal-style panel with backdrop; Close/Back returns to the previous list and scroll position.

#### 5.8.1 Header, Status, Stepper and Actions

| Element | Label / options | Behavior / validation |
| --- | --- | --- |
| Header title | `Container Tracking` | For planner containers and real shipment groups. |
| Tracking status text | `Arrived`, `N days past ETA`, `Due today`, `Not yet booked`, `Booked - on schedule`, `Booked - ETA not set`, `Moving as expected`, `In transit - ETA not set` | Computed as: Arrived if status Arrived (or all real receipts received); else if ETA before today → `N days past ETA`; else if ETA is today → `Due today`; else Draft → `Not yet booked`; else Booked → `Booked - on schedule` when ETA exists, `Booked - ETA not set` otherwise; else Shipped → `Moving as expected` when ETA exists, `In transit - ETA not set` otherwise. |
| Header actions | Next action button + `Close`; mobile `Back to containers` | Next action: Draft → `Mark booked`; Booked → `Shipped as planned`; Shipped → `Mark arrived`; Arrived → `Arrived` tag. Real group: `Mark arrived` until all receipts received, then `Arrived` tag. |
| Name field | `Container ID / tracking no.` | Planner: editable text input inline; change saves on blur/Enter, rejects order-reference-like names with `Use a container ID or tracking number, not an order description.`, empty falls back to the existing/default name, updates matching tracking value, toast `Container ID changed to <name>.` Real: read-only tracking label plus `LCL / carrier reference` tag when not container-shaped. |
| Header fields | `Container type`, `Vendors`, `PO Inside`, `Port`, `Sailing date`, `ETA`, `Warehouse` | Vendors and PO Inside show first 3 entries with `+N` and a title listing all; `-` when empty. Planner values come from container/shipment fields. Real group values are inferred from receipts/POs (type list from receipts, PO list from matched POs, port from PO port/FOB, warehouse from receipt via rules, ETA earliest). The real-group detail header `Sailing date` is shown only when a saved Shipment Details ETD exists; otherwise it is `-` (the In Transit/Arrived list rows may still show the earliest receipt ETD/loading/sailing date). |
| Stepper | `Draft`, `Booked`, `Shipped`, `Arrived` | Four steps; completed steps check-marked, current step marked `aria-current="step"`. Real groups show Shipped as current until received, then Arrived. |

#### 5.8.2 Activity

| Element | Label / options | Behavior |
| --- | --- | --- |
| Activity section | Heading `Activity`; sub `Latest first`; empty text `No activity recorded for this container yet. Status changes and ETA edits will appear here.` | Events sorted newest first; each shows bold event title, date-time, optional remark. |
| Recorded events | `Container created`; `PO <po> added`; `Booking confirmed`; `Shipment marked as shipped`; `Container arrived`; `ETA changed`; inferred `Container arrived` (planner with an existing arrived date) and `Vendor shipment received` (real receipt with a received date, remark includes invoice, vendor, warehouse) | Activity history is server-side and retained across sessions. Business audit details (“who changed what”) are additionally recorded by the ERP audit trail. |

#### 5.8.3 Shipment Details

| Field | Label / placeholder | Behavior / validation |
| --- | --- | --- |
| Section header | Heading `Shipment Details`; helper text states changes are saved to the ERP | No client-only persistence wording. |
| Invoice / booking no. | `Invoice / booking no.`; placeholder `Vendor invoice or booking no.` | Optional text. |
| Vessel / carrier | `Vessel / carrier`; placeholder `Vessel or carrier` | Optional text. |
| Port | `Port`; select `Select port...` + unique ports from current value/container/receipt data and configured port list | Optional; blank allowed. |
| Sailing date (ETD) | `Sailing date (ETD)` date input | Optional date; synced to planner container sailing date. |
| ETA | `ETA` date input | Optional date; synced to planner container ETA; change logs `ETA changed` activity. |
| Warehouse | `Warehouse`; placeholder `Destination warehouse` | Optional text. |
| Notes | `Notes` textarea; placeholder `Delays, partial shipment, documents, other PO in the same container...` | Optional multi-line text. |
| Footer | `Last saved <date-time>` or `Not edited yet`; button `Save details` | Saves details server-side with updated timestamp, updates header fields, shows toast `Shipment details saved for <container label>.` and a saved confirmation. |

#### 5.8.4 Planner Container Contents

| Element | Label / options | Behavior |
| --- | --- | --- |
| Heading and summary | `Contents`; sub `N PO, N lines, N with balance left, N not planned.` | Counts from the container's allocations, grouped by PO line. |
| Booked/Shipped notices | Booked tag `Booked - confirm shipment when ready`; note: `Shipped as planned is the default: confirming does not change quantities. Use "Shipped differently" on a line only if the vendor shipped less.` (with `Shipped as planned` in bold); Shipped note: `Shipped containers are locked except for "Shipped differently" until this container is marked arrived.` | Shown by status. |
| Table columns | `VENDOR`, `PO`, `ITEM`, `ORDERED`, `IN THIS CONTAINER`, `BALANCE AFTER`, `RESULT` | ITEM shows item ID and description sub-line. IN THIS CONTAINER shows actual units; when actual differs from planned, sub-line `of N planned`. Booked/Shipped rows show the `Shipped differently` link. |
| Result logic | `Short by N` (bad), `Done` (ok), `Balance planned elsewhere` (info), `Not planned` (warning) | `shortfall = planned units − actual units`; if shortfall > 0 → `Short by N`; else if balance after ≤ 0 → `Done`; else if other planned/shipped units remain for the line → `Balance planned elsewhere`; else `Not planned`. `balanceAfter = open balance` for Arrived, otherwise `max(0, open − actual units in this container)`. Other planning excludes this container's actual units for editable and shipped containers. Rows sorted by PO then item ID. |
| Empty state | `No allocations assigned to this container.` | Shown when no allocations exist. |

#### 5.8.5 Shipped Differently

| Element | Label / options | Behavior / validation |
| --- | --- | --- |
| Link | `Shipped differently` on content rows | Available on Booked and Shipped containers only; not on Arrived. Attempting elsewhere shows `Shipped differently is only available before arrival.` |
| Editor | Label `Actually shipped`; number input (`min=0`, `max=planned units`, `step=1`, value = current actual); buttons `Save`, `Cancel`; note `Planned N. Any shortfall returns to the PO as unplanned.` | Value must be a finite number ≥ 0; otherwise toast `Enter a shipped quantity of 0 or more.` Actual quantity is clamped to planned units and rounded down to an integer. The difference returns to the PO as unplanned balance. Updates assignment units/CBM and planned baseline; toast `<ItemID> updated to N shipped[ - short by N].` |

#### 5.8.6 Real Container Contents and Receipts

| Element | Label / options | Behavior |
| --- | --- | --- |
| Heading and summary | `Contents`; sub `N matched PO, N vendor shipments. Real shipment contents are not in the export.`; tag `Contents are not in the export` | Real shipment groups come from receipt records without planner allocations. |
| Matched PO table | Columns `VENDOR`, `PO`, `ITEM`, `ORDERED`, `IN THIS CONTAINER`, `BALANCE AFTER`, `RESULT` | ITEM = `Contents are not in the export`; IN THIS CONTAINER = `-`; ORDERED, BALANCE AFTER from PO summary; RESULT: `Done` if balance ≤ 0; `Balance planned elsewhere` if planned or shipped units > 0; otherwise `Not planned`. Empty: `No receipt in this container matches a PO.` |
| No Matching PO block | Heading `No Matching PO`; rows: invoice/tracking label, vendor, type, receipt status tag | Shows receipts in the group with no matched PO. |
| Receipts table | Columns `INVOICE`, `PO`, `VENDOR`, `ETA`, `COMPLETED`, `STATUS` | INVOICE shows invoice number and optional sub-line `Reference: <reference>`; PO shows matched PO link or `No matching PO`; ETA shows date and relative ETA or `-`; COMPLETED shows receipt date or `Not yet`; STATUS shows receipt status tag. |

#### 5.8.7 Documents

| Element | Label / options | Behavior |
| --- | --- | --- |
| Heading | `Documents`; helper text explaining packing list, invoice, booking confirmation and that files are attached to the container | Updated helper text: files are stored against the container in ERP document storage and visible to authorised users. |
| Attach control | Label `Attach file`; file input supporting `multiple` | Attaching N files stores the files server-side with file name, document type (MIME/file type or extension upper-case; fallback `File`) and date (today), shows toast `N document(s) attached.` Duplicate names are allowed unless the ERP storage rejects them with a clear error. |
| Documents table | Columns `FILE`, `TYPE`, `DATE`, plus an unlabeled action column with `Remove` buttons | Shown when documents exist; `Remove` deletes the record/file immediately and refreshes the table. Empty state `No documents attached.` |

#### 5.8.8 Container Detail Behavior

**FR-45** The container detail overlay shall open from `#containers/<key>` and from container links, show the header, tracking status, fields, stepper and next-action button per status, and close via Close/Back/backdrop/Escape to the previous list and scroll position.

**FR-46** The detail header shall allow inline editing of a planner container's name with the defined validation, update tracking where applicable, and show the defined change toast; real container labels shall be read-only.

**FR-47** The Activity section shall list container events newest first with title, timestamp and remark, including creation, PO added, booking, shipping, arrival, ETA changes and inferred arrival events, and show the empty message when there are none.

**FR-48** The Shipment Details form shall provide Invoice/booking no., Vessel/carrier, Port, Sailing date (ETD), ETA, Warehouse and Notes with the stated placeholders/options, save to the shared database, sync planner container dates/port, log `ETA changed` when ETA changes, and show `Last saved`/`Not edited yet`.

**FR-49** Planner Contents shall show the defined summary, columns, result tags and status notices, group allocations by PO line, and show the empty message when none exist.

**FR-50** `Shipped differently` shall be available only on Booked/Shipped rows, validate a non-negative integer, clamp to planned units, return the shortfall to unplanned balance, update units/CBM, and show the defined toast.

**FR-51** Real Contents shall show the defined summary, matched PO table with result logic, `No Matching PO` block and receipts table with `Not yet`/status tags; the item-level export limitation shall be stated.

**FR-52** Document attachment shall store files server-side under the container, show file name/type/date, allow immediate removal, and show `No documents attached.` when empty.

---

### 5.9 Containers: In Transit and Arrived Tabs

#### 5.9.1 Shared Toolbar and List

| Element | Label / options | Behavior |
| --- | --- | --- |
| Search | Placeholder `Container, invoice, PO or vendor` | 200 ms debounce; matches container key/label, tracking, invoice number, matched PO, vendor ID, receipt type and reference. Clears page to 1. |
| Type filter | `All receipt types` (default), `ContRec`, `LCL`, `CustCon`, `Internal` | For planner rows, any non-default type hides the planner row (planner containers have no receipt type). For real groups, keeps groups having at least one receipt of the type. |
| Status filter | In Transit: `All statuses`, `On the way` (value `In transit`), `Past ETA` (value `Overdue`), `No ETA`, `No matching PO` (value `Unmatched`), `Invalid data`. Arrived: `All statuses`, `Received` | Planner rows only match In Transit's `On the way` (shown under In Transit) and Arrived's `Received` (shown under Arrived); other status filters hide them. Real groups match if any receipt has the selected status. |
| Expand controls | `Expand all`, `Collapse all` | Expand/collapse every row on the current page; disabled when the page has no rows (`Expand all`) or no expanded groups (`Collapse all`). |
| Table columns | `CONTAINER NAME`, `CONTAINER TYPE`, `PO INSIDE`, `PORT`, `SAILING DATE`, `ETA`, `WAREHOUSE`, `VENDOR SHIPMENTS` | On real rows the last column shows a `N shipment(s)` button with chevron. On planner rows it is intended to show a `N line(s)` button; current source quirk means planner rows show `-` (see 5.9.2). |
| Row click | Opens container detail (`#containers/<key>`) | Expand/collapse button stops row navigation. |
| Pager | Fixed 20 rows per page; `Showing X-Y of N rows`; `First`, `Prev`, numbered, `Next`, `Last` | Disabled at bounds. |
| Empty state | `No containers match these filters.` | Shown when no rows match. |

#### 5.9.2 Planner Container Rows

| Cell | Display |
| --- | --- |
| Container name | Bold container name; sub-line `N items` (allocated units). |
| Container type | Container type label (`40HC`, `40ST`, `20GP`) or `-`. |
| PO inside | Up to first 2 POs with ` +N` when more; title lists all PO numbers; `-` when none. |
| Port / Sailing date / ETA / Warehouse | From Shipment Details/container fields; ETA shows date + relative ETA; missing values `-`. |
| Vendor shipments | Intended: `N line(s)` toggle button that expands the row. **Current UI quirk (source):** the list row reads `container.allocations` (not the planner container's `assignments`), so planner rows currently show `-` in `VENDOR SHIPMENTS` and cannot be expanded. |
| Expanded row | Intended content (currently unreachable for planner rows because of the quirk above): title `Container Contents` with `(N lines)` and hint `Click row to open full container details`; columns `PO`, `ITEM`, `DESCRIPTION`, `UNITS`; rows from container allocations; empty `No allocations.` |

#### 5.9.3 Real Shipment Group Rows

Real shipment groups are built from all receipt records by group key: normalized tracking (trim, strip trailing `-W`, upper-case), else container ID, else tracking key, else `R-<receipt id>`. Groups with blank tracking are excluded from these lists.

| Cell | Display |
| --- | --- |
| Container name | Bold tracking label; sub-line `LCL / carrier reference` when the label is not container-shaped (`4 letters + 7 digits`). |
| Container type | Unique receipt types joined by comma, or `-`. |
| PO inside | Unique matched PO numbers (up to 2 + `+N`, title all), or `-` when none match. |
| Port | First non-empty receipt port, else `-`. |
| Sailing date | First available receipt ETD/loading/sailing date, formatted; `-` when absent. |
| ETA | Earliest receipt ETA date + relative ETA; `-` when none. |
| Warehouse | From first receipt with a warehouse value (or first receipt) using warehouse mapping (`1 → WC`, `3 → 1825`, `-W` suffix → `1825 (likely)`), else `-`. |
| Group ETA | Earliest receipt ETA (missing last when sorting groups). |
| Group status | Worst receipt status by rank: Overdue (5) > Unmatched (4) > No ETA (3) > In transit (2) > Invalid data (1) > Received (0). Not displayed as a column but used for filtering. |
| Vendor shipments | `N shipment(s)` toggle button expanding the row; real groups with multiple receipts share the group. |
| Expanded row | Title `Vendor Shipments (N)` and hint `Click row to open full container details`; columns `INVOICE`, `PO`, `VENDOR`, `TYPE`, `PORT`, `ETA`, `COMPLETED`, `STATUS`, `REFERENCE`; PO shows matched PO link or `-`; COMPLETED shows receipt date or `Not yet`; STATUS shows receipt status tag. Empty: `No shipment details.` |

#### 5.9.4 Mark Real Container Arrived

For a real group not fully received, the detail header shows `Mark arrived`. Activating it immediately marks every unreceived receipt in the group as received with today's date; for any receipt that carries imported line quantities, those quantities are added to the matching PO lines' received balances; for header-only export receipts, no quantities are added and PO balances do not change. Activity records `Container arrived` with `<N> vendor shipment(s) marked received` and the warehouse where available. Toast: `<label> marked arrived - N vendor shipment(s) updated. Real receipts carry no line quantities.`

**FR-53** In Transit and Arrived tabs shall list planner containers and real shipment groups as defined, with the tab counts.

**FR-54** The containers toolbar shall provide search, receipt type filter, status filter (with the exact option labels per tab), Expand all/Collapse all, the eight columns and 20-row pager.

**FR-55** Real shipment groups shall be built by tracking/container key with blank tracking excluded, display the defined cells, and expose group status by worst-receipt rank for filtering.

**FR-56** Expanding a real row shall show `Vendor Shipments` with the nine columns and receipt status tags. Planner rows are intended to expand to `Container Contents` with PO, Item, Description and Units from the container's allocations; current source quirk: planner rows read `container.allocations` instead of `assignments`, so the expansion control currently renders as `-` and the planner row cannot be expanded (correct to read `assignments` in implementation).

**FR-57** `Mark arrived` on a real shipment group shall mark all group receipts received with today's date, update balances only for receipts carrying line quantities, record activity and show the defined toast.

---

### 5.10 Follow-ups and Reminders

#### 5.10.1 Follow-up Categories

| Tab / heading (order) | Key | Rule | Empty row noun |
| --- | --- | --- | --- |
| `At risk` | unplanned | PO at-risk rule: open balance, no open receipt, unplanned > 0, and (age > 90 days or at least one received valid receipt). | PO |
| `Not yet planned` | notYetPlanned | Open balance, no open receipt, not at risk, unplanned > 0. | PO |
| `Past ETA` | overdue | PO summary status is Overdue. | PO |
| `Old / not shipped` | old | PO summary status is Not shipped yet and age > 90 days. | PO |
| `Unmatched receipts` | unmatched | Receipt has no matched PO and is not invalid; filtered by vendor filter only. | receipt |
| `Already planned` | nothing | Open balance, no open receipt, not at risk, planned units > 0, and balance > shipped units. | PO |

Follow-ups data uses the Dashboard PO set (valid-line POs after global filters) for PO categories; a PO can appear in more than one category. At risk is the default active tab. Header card: title `Follow-up Categories`, sub `Select a category. At risk is shown by default.` Six tabs show labels and counts. Active category section heading, `N PO(s)` or `N receipt(s)` tag, and `N vendor(s)` meta. Empty category: `No <category name lower-case> items match the current filters.`

| Category | Sort order |
| --- | --- |
| At risk / Old / not shipped | PO age descending, then balance descending, then missing ETA last, ETA ascending, PO ascending. |
| Past ETA | Days late descending, then balance descending, then missing ETA last, ETA ascending, PO ascending. |
| Unmatched receipts | Days late descending, then ETA present before missing, ETA ascending, invoice number ascending. |
| Not yet planned / Already planned | Balance descending, then missing ETA last, ETA ascending, PO ascending. |

#### 5.10.2 Follow-up Tables and Actions

| Table | Columns | Cell rules |
| --- | --- | --- |
| PO table | `PO`, `VENDOR`, `ITEM`, `OPEN BALANCE`, `ETA`, `ACTION` | PO cell: bold PO number (opens PO popup) and `N days old` sub-line when age is known. VENDOR cell: bold vendor ID; detail line `Code <code> - <name> - <contact name>` using available parts; first email as mailto link and phone as tel link, or `No contact details`. ITEM cell: primary item ID/description chosen from open lines with the largest unplanned quantity then largest open quantity then item ID; sub-line `+N more open line(s)` when multiple open lines. OPEN BALANCE: bold number + `items` and context `In transit` (has open receipt), `N planned` (Already planned category with planned > 0), `N unplanned` (unplanned > 0), or `No open balance`. ETA: date + relative ETA (red if late), `-` when none. ACTION: `Send reminder` button (disabled for `(blank)` or zero count; title `Draft email to <first email>` or `No email on file; the reminder draft will open without a recipient`). |
| Unmatched receipt table | `INVOICE`, `VENDOR`, `ETA`, `RECEIPT DATE`, `TRACKING`, `TYPE`, `ACTION` | INVOICE: bold invoice number or `-`; VENDOR cell same rules; ETA date + relative or `-` (red if late); RECEIPT DATE formatted date or `Open`; TRACKING text or `-`; TYPE text or `-`; ACTION same `Send reminder` button. |

Pagination for the active category: 25 rows per page; First/Prev/page numbers/Next/Last; `Showing X-Y of N`; hidden when the category is empty.

#### 5.10.3 Draft Reminder Dialog

| Element | Label / content | Behavior |
| --- | --- | --- |
| Title | `Draft Reminder` | Sub-line `<vendor> - N item(s)` refers to the vendor's count in the active category. |
| Recipient block | Labels `To`, `Phone`, `Category` | `To`: all vendor emails as mailto links (one per line) or `No email on file`; below: `<vendor> - <contact name>` (or vendor only). `Phone`: tel link or `-`. `Category`: active category label. |
| Subject | Read-only input labelled `Subject` | `Follow-up required - <vendor> - <category label>`. |
| Message | Read-only textarea labelled `Message` | Body lines: `Hi <vendor> team,`, blank line, `We are following up on N item(s) in our <category label> list.`, blank line, `References: <reference list>`, blank line, `Please confirm the latest production and shipment status, including any updated ETD/ETA.`, blank line, `Thank you,`, `Ariel Purchasing`. References are the PO numbers in the category for that vendor (unmatched: invoice numbers), first 12 listed with ` and N more` when there are more; if none, `N item(s)` fallback. |
| Delivery note | Text explaining that email sending is not enabled in this release and that sending records the reminder in the shared log without sending an email | The production UI shall state that sending logs the reminder only. |
| Actions | `Cancel`, `Send` | Cancel closes without logging. Send records the reminder, closes the dialog and shows toast `Reminder logged for <vendor> - N item(s).` |

#### 5.10.4 Reminder Log

The Reminder Log is shown below the active category when at least one reminder has been logged. It is stored server-side and shared; `Clear log` clears the entries immediately, shows toast `Reminder log cleared.`, and records the clear in the audit trail.

| Element | Label / content | Behavior |
| --- | --- | --- |
| Heading | `Reminder Log`; helper text explaining that Send logs the reminder without sending an email in this release; button `Clear log` | Log hidden when empty. Clear removes the entries and shows `Reminder log cleared.` |
| Table columns | `VENDOR`, `ITEMS`, `CHANNEL`, `TIME` | VENDOR: bold vendor plus first email link when available. ITEMS: N reference count. CHANNEL: `Email (not sent)` (production label for draft logging without delivery). TIME: local time of logging. |

**FR-58** Follow-ups shall provide the six category tabs with counts, default to At risk, show the active category heading/meta and the defined empty-state text.

**FR-59** The system shall classify POs and receipts into the six follow-up categories using the exact rules above; a PO may appear in multiple categories; unmatched receipts honour only the vendor filter.

**FR-60** Each category shall sort by its urgency rule and paginate at 25 rows per page with the defined pager.

**FR-61** The PO follow-up table shall show PO with age, vendor with contact details, primary item plus additional open-line count, open balance with context, ETA and `Send reminder` action; the unmatched receipt table shall show invoice, vendor, ETA, receipt date (`Open` when blank), tracking, type and action.

**FR-62** `Send reminder` shall be disabled for `(blank)` vendors or zero count and otherwise open the Draft Reminder dialog with the defined subject, message, references limit, contact links and category.

**FR-63** Sending a draft shall persist a reminder log entry with vendor, first email (if any), item count, channel `Email (not sent)` and time, show toast `Reminder logged for <vendor> - N item(s).`, and not send an email in this release; `Clear log` shall immediately clear the shared log and show `Reminder log cleared.`.

---

### 5.11 Receipt Import and Per-PO Balance Check

Receipt Import is a current-scope requirement from the client pain points. It replaces opening each PO and the planning spreadsheet after a receipt document arrives. The import is available to Managers and Super Admins from a clearly labelled `Import Receipt` action on the Containers page (Plan and In Transit/Arrived toolbars) and from Follow-ups for reviewing unmatched/invalid receipts.

#### 5.11.1 Import Flow

1. **Choose document/data.** The user selects a receipt source file (for example a packing list/invoice export in the agreed format) containing receipt header data and item lines. The file format and column mapping are configured with the client; the import preview always shows how columns were mapped before confirmation.
2. **Parse and validate.** The system parses the file, matches POs, vendors and items, and checks every line and header before applying anything.
3. **Preview and summary.** A preview dialog shows:
   * Source file name and import timestamp.
   * Header details: invoice number, vendor ID, tracking/container reference, carrier/reference, ETA date, receipt date (if received), type, warehouse, and any receipt reference.
   * Counts: rows ready to import, invalid rows, unmatched rows, POs affected.
   * A table of per-PO effects (defined in 5.11.2) and a table of validation issues with row number, field, value and reason.
   * Buttons `Cancel` and `Import N valid rows` (disabled when no valid rows).
4. **Confirm import.** Valid rows are saved as receipt records; the matching PO lines' received quantities and balances update when the receipt is marked received (a receipt date is present or the user marks it received). Invalid rows are not saved and remain listed for correction or re-import.
5. **Results.** After confirmation, the dialog shows the per-PO results for every PO in the document at once, including POs whose balance remains open, with links to each PO and to the relevant Follow-ups category. Results remain available until dismissed and are recorded in the ERP audit trail.

#### 5.11.2 Validation, Balance Rules and Results

| Check | Rule | Display / outcome |
| --- | --- | --- |
| Required header fields | Invoice number, vendor ID, and either a matching PO or tracking/container reference are required; receipt date or ETA is required for status; quantities must be positive whole numbers | Row/header marked invalid with a specific reason; not imported. |
| PO matching | Matched by PO number in the receipt data. A receipt with no PO match is recorded as unmatched (still visible in In Transit/Arrived and Follow-ups `Unmatched receipts`) and never forced onto a PO | `No matching PO` flag; not counted in PO balance results. |
| Invalid data | Invalid/missing item ID not matching the product pattern, unknown PO, non-numeric or ≤ 0 quantity, negative price if supplied, missing required data, or source-invalid receipt | `Invalid data` flag with row/field reason; excluded from PO balances and from planner/all totals. |
| Duplicate lines | Same PO + item ID repeated within the same receipt file | Flag `Duplicate line` with row numbers; require the user to correct the file; duplicates are not silently summed. |
| Over-receipt | Received quantity for a line exceeds its current open balance (or total received exceeds ordered) | Flag `Over-receipt` with PO, item and quantities; held for review and not applied to the line. |
| Unit/type mismatch | Receipt unit or item does not match the PO line's item (or unit is not recognised for that item) | Flag `Wrong unit/item` with expected item/unit; not applied. |
| Item not on PO | Item ID is valid but not present on the matched PO | Flag `Item not on PO`; not applied. |
| Missing price | Price missing when the receipt format requires price comparison | Warning `Missing price`; line can still be received if quantity/item are valid, but the discrepancy is reported. |
| Valid line | All required checks pass | Applied: line received quantity increases by the imported quantity; effective balance = max(0, raw balance − received additions); PO statuses and aggregates recalculate. |
| Receipt in transit | Receipt has ETA but no receipt date | Saved as open receipt (`On the way` or `Past ETA`); does not reduce balance until received/marked arrived. |
| Receipt received | Receipt date present | Saved as received; line quantities apply immediately if present. |
| Header-only receipt | No line quantities in the file | Accepted as header-only; flagged `Header-only (no item quantities)`; balance results cannot be computed for its POs, which are listed as `Not planned` only if their own current balances are unplanned; otherwise show their existing plan state. No line balance update. |

**Per-PO result table** (shown after import and available in import history):

| Column | Definition |
| --- | --- |
| `PO` | Matched PO number, linked to the PO popup. |
| `Vendor` | Vendor ID/name from the PO. |
| `Items` | Number of PO lines affected, with item IDs in a tooltip. |
| `Received` | Sum of quantities received in this import for the PO. |
| `Balance After` | Updated PO balance after applying valid received quantities. |
| `Planned` | Units currently planned in Draft/Booked containers for the PO's open lines. |
| `Shipped` | Units on Shipped containers for the PO's open lines. |
| `Result` | Coverage result label: `Done`, `Balance planned elsewhere` or `Not planned` (definitions below). |
| `Short by N` tag (shown beside `Result`) | Shown when the import applied at least one received quantity to the PO and the PO still has N units open after the import (N = `Balance After` > 0). N is the remaining open balance; the row's `Result` still states whether that remainder is covered elsewhere or unplanned. |

**Result labels (exact UI labels):**

| Label | Meaning |
| --- | --- |
| `Done` | Fully shipped/received: the PO's balance is zero after the import (client wording: fully shipped). |
| `Short by N` | The imported receipt was for less than the PO balance: N units remain open after the import (`N = Balance After`). Shown as an additional tag beside the coverage result; if the remainder is covered by other planned/shipped quantities the row also shows `Balance planned elsewhere`, otherwise it also shows `Not planned`. |
| `Balance planned elsewhere` | The PO still has an open balance after the import, and all of that balance is covered by units planned in other Draft/Booked containers or already on Shipped containers. No follow-up is needed for that covered part. |
| `Not planned` | The PO still has an unplanned open balance after the import (no open receipt and nothing planned or shipped elsewhere for the remaining balance). The PO and its unplanned units are added to the follow-up list automatically (client wording: balance unplanned). |

Separate lists after the result table:

* **Unmatched receipts**: invoice, vendor, ETA/status, tracking, type, reference; `No matching PO` status tag. These appear in Follow-ups `Unmatched receipts` (honouring the vendor filter).
* **Invalid data / rejected rows**: file row, PO/invoice, field, value, reason, status `Invalid data`; not imported. User can download/copy the error list.

#### 5.11.3 Import History and Links

Each import creates an import record (file name, user, timestamp, counts of valid/invalid/unmatched rows, affected POs) visible in the ERP audit trail; the final per-PO results remain accessible from the import record. Clicking a PO opens its popup showing the new receipt in Shipments and updated items/remaining quantities. Clicking a follow-up link opens Follow-ups filtered by vendor where applicable.

**FR-64** Managers and Super Admins shall be able to start `Import Receipt`, select a receipt source, preview header details, counts and validation issues, and confirm import of valid rows only.

**FR-65** The import validation shall enforce required fields, PO matching, item validity, positive quantities, duplicate-line detection, over-receipt checks, wrong unit/item checks, item-on-PO checks and missing-price warnings, with the defined messages/flags; invalid rows shall not be silently dropped.

**FR-66** Valid received lines shall update the matching PO lines' received quantities and balances, recalculate PO aggregates and statuses, and create/update receipt records visible on the PO and in In Transit/Arrived; in-transit receipts shall not reduce balances until received.

**FR-67** Immediately after import, the system shall show the per-PO result table for every PO in the document with coverage result label `Done`, `Balance planned elsewhere` or `Not planned` according to the definitions above, plus the `Short by N` tag when the import leaves N units open.

**FR-68** The system shall separately list unmatched receipts (`No matching PO`) and invalid/rejected rows/warnings (`Invalid data`, `Duplicate line`, `Over-receipt`, `Wrong unit/item`, `Item not on PO`, `Missing price`, `Header-only`), with reasons, and link unmatched receipts to Follow-ups `Unmatched receipts`.

**FR-69** Each import shall be recorded with user, file name, timestamp and counts, retain its result summary for later review, and add an entry to the ERP audit trail.

**FR-70** Receipts imported without line quantities shall be stored as header-only with a clear flag and shall not alter line balances; the limitation and its later-phase resolution shall be visible in the import result and PO detail.

---

## 6. Data, Calculation and Status Rules

### 6.1 Core Line Calculations

For each valid PO line:

* `effectiveBalance = rawBalance` when `rawBalance ? 0`; otherwise `effectiveBalance = max(0, rawBalance ? receivedAdjustments)`, where received adjustments come from arrived planner containers and received imported receipts. A negative raw balance stays as-is (it is not increased/clamped up).
* `open = max(0, effectiveBalance)`
* `received = max(0, min(ordered, ordered ? effectiveBalance))`
* `planned = sum of allocated units in Draft and Booked planner containers`
* `shipped = sum of allocated units in Shipped planner containers`
* `unplanned = max(0, open − planned − shipped)`
* `plannerRemaining = max(0, open − planned − shipped)`
* `PO balance = sum of open over valid lines`
* `PO ordered = sum of ordered`; `PO received = sum over valid non-Check-Data lines`; `completion % = received ÷ counted ordered × 100` (Check-Data lines excluded from both numerator and denominator)
* `PO open value = sum(open × price)`; `PO value = sum(ordered × price)`.

Check Data rule: a line is Check Data when `rawBalance < 0` or `rawBalance > ordered`. It stays visible and may be planned, but is excluded from received totals and completion percentage and flagged `Check data` on planner cards and data-quality contexts.

### 6.2 PO Summary Statuses

Evaluated in this order:

1. `No lines` — PO has no valid item lines.
2. `Received` — every valid line has effective balance ≤ 0.
3. `Overdue` — any open valid receipt has ETA before today (displayed `Past ETA`).
4. `In transit` — any open valid receipt has ETA today or later (also set when shipped units > 0, or when open receipts exist as fallback).
5. `Unshipped balance` — balance > 0 and at least one received valid receipt.
6. `Partly received` — received > 0 and balance > 0.
7. `Not shipped yet` — balance > 0 and no receipts at all.
8. `Received` fallback when balance ≤ 0, `Not shipped yet` fallback when balance > 0.

Display mapping: `Received → Completed`, `Partly received → Partially Completed`, `Overdue → Past ETA`, `In transit → In Transit`, others as-is. `No lines` appears for included header-only POs. Age = whole days between PO date and today; `old` = status `Not shipped yet` and age > 90 days.

### 6.3 Receipt Statuses

Evaluated in order:

1. `Invalid data` — receipt marked invalid.
2. `Unmatched` (display `No matching PO`) — receipt has no matched PO.
3. `Received` (display `Received`) — receipt has a received date (or is marked arrived).
4. `Overdue` (display `Past ETA`) — ETA before today.
5. `In transit` (display `On the way`) — ETA today or later.
6. `No ETA` — no ETA.

Real shipment group status = worst receipt status by rank: Overdue 5 > Unmatched 4 > No ETA 3 > In transit 2 > Invalid data 1 > Received 0.

### 6.4 PO Order Status Filters

| Filter | Matching rule |
| --- | --- |
| `Completed` | PO balance ≤ 0. |
| `At risk` | PO at-risk rule (see 5.2.2). |
| `Not yet planned` | Balance > 0, no open receipt, not at risk, planned = 0, shipped = 0, unplanned > 0. |
| `Partially planned` | Balance > 0, not at risk, (planned > 0 or shipped > 0 or has open receipt), unplanned > 0. |
| `Planned` | Balance > 0, not at risk, unplanned ≤ 0. |

### 6.5 Container Status and Activity Types

Container statuses: Draft, Booked, Shipped, Arrived. Editable statuses: Draft, Booked. Locked: Shipped, Arrived. Activity types and titles: `created` → `Container created`; `po-added` → `PO <po> added`; `booked` → `Booking confirmed`; `shipped` → `Shipment marked as shipped`; `arrived` → `Container arrived`; `eta-changed` → `ETA changed`.

### 6.6 Segment and Vendor Rules

* Segment: `ACH` vendor or `LA` FOB → `Domestic/custom`; FOB containing `Ningbo`, `Xiamen`, `Shenzhen`, `Shanghai`, `Qingdao`, `Guangzhou`, `Yantian`, `Dalian` → `Import`; otherwise `Other`.
* Vendor contact first email is used as the reminder recipient/log email when multiple emails exist; all emails are shown as links in the Draft Reminder.
* Normalized tracking for grouping: trim, strip one trailing `-W` (case-insensitive), upper-case. Container-shaped when exactly 4 letters followed by 7 digits.

### 6.7 Display Formats and Labels

* Numbers: US English grouped integers; quantities suffixed `units` or `items` as specified.
* Value: `$` followed by short format (`$X.XXM`, `$X.XK`, or integer).
* Dates: `d MMM yyyy`; timestamps include date and local time.
* Relative ETA: `today`, `in N day(s)`, `N day(s) late`; red when late.
* CBM: two decimals; missing allocation CBM shown as an em dash.
* Today: ERP server current date in the configured timezone.
* Counts and labels use the exact strings in Section 5; singular/plural is applied correctly (`1 item`, `2 items`, `1 day`, `2 days`).

---

## 7. Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | **Performance.** Lists shall page server-side or virtualize so that only the visible page is rendered; search responses shall stay responsive with thousands of POs, lines, receipts and containers. Default page-load targets: first meaningful dashboard content within 2 seconds and filter/search feedback within 500 ms on the ERP network. |
| NFR-2 | **Scalability and retention.** The data model shall support growth in POs, lines, receipts, containers, activity events, imported receipts and attachments. Retention and archival periods for plans, confirmations, documents, imports and reminder logs shall be agreed with the client; audit records shall follow the ERP retention policy. |
| NFR-3 | **Shared persistence and concurrency.** All writes shall be saved to the ERP database with user and timestamp. If two users edit the same container or PO confirmation, the system shall prevent silent overwrite (for example by version/updated-at check with a clear conflict message and refresh option) and preserve both edits in the audit trail. |
| NFR-4 | **Security and permissions.** The module shall rely on ERP single sign-on, enforce the permission matrix on the server for every read/write/import/delete, prevent unauthorised access to other roles' actions, escape all output to prevent script injection, and validate all client input again on the server. |
| NFR-5 | **Audit trail.** Every create, update and delete of plans, allocations, container details, confirmations, ready dates, documents, receipts/imports, reminders and cleared logs shall produce an ERP audit event identifying the user, time and changed values. Activity shown on containers is supplementary to the ERP audit trail. |
| NFR-6 | **Accessibility.** All actions shall be keyboard operable (including PO rows with Enter/Space, dialogs, planner selection/drag alternatives, expandable descriptions); dialogs shall trap focus and close with Escape; focus shall return to the trigger; buttons/icons shall have accessible names; toasts/status changes shall be announced on a live region; current step/tab shall be exposed with ARIA state; focus shall always be visible. |
| NFR-7 | **Responsive layout.** The interface shall adapt from large desktop screens down to phones (≤820px drawer navigation, mobile `Back to containers` bar, scrollable tables and toolbars). Wide tables shall scroll inside their own container without breaking the page. |
| NFR-8 | **Reduced motion and theming.** Animations and scrolling behaviour shall respect the user's reduced-motion preference; colours/tags shall not be the only way to convey status (labels accompany colour). |
| NFR-9 | **Error handling.** A failed save, import, upload or delete shall keep the user's input, show a clear message and not leave partial state unexplained. Document/file storage failures shall be reported. If source data is temporarily unavailable, the UI shall show a clear unavailable message rather than a blank page; unavailable history shall not be invented. |
| NFR-10 | **Data quality.** The system shall apply the item ID, Check Data, header-only, buyer alias, warehouse, tracking normalization and segment rules consistently across all pages and import paths, and surface data-quality flags to users. |
| NFR-11 | **Reliability and idempotency.** Re-confirming an import or retrying a failed save shall not duplicate receipts, allocations or activity entries; import retries shall be traceable to the original file/import record. |
| NFR-12 | **Browser compatibility.** The module shall support current versions of Chrome, Edge and Firefox and current mobile browsers used by Ariel staff, with usable keyboard and touch alternatives for drag-and-drop (select lines then choose a container). |
| NFR-13 | **Maintainability and configurability.** Container types/capacities, ports, warehouses, buyer aliases and reference lists shall be configuration, not hard-coded logic; user-facing labels and messages in Section 5 shall be used consistently and covered by automated tests. |

---

## 8. Future Enhancements (Next Phases)

Items in this section are explicitly **not** in the current release. They are ordered by the client's stated priorities; the PO management item is consolidated into one complete feature.

1. **Complete PO Management page (single consolidated feature).** Extend the current read-only Purchase Orders page into full PO management:
   * Import buyer sheets (Excel/Google Sheets) to create POs, with validation before creation: missing prices, duplicate lines, wrong units and other line errors are reported and blocked or corrected in a review step.
   * Generate PO PDFs from a standard template and send them to vendors.
   * Lifecycle status on each PO: `Draft`, `Sent`, `Confirmed` (by vendor), `In production`, `Ready`, `Shipped`, `Received`, `Closed`.
   * Change history for every PO: who changed what and when.
   * Vendor-coordinated dates on each PO line: vendor-confirmed ready date and ship date, with change history so delays are visible.
   * Confirmation-delay flags when a vendor has not confirmed within a configured number of days, and alerts for upcoming ship dates with items not ready or missing documents.
   * PO creation and editing are **out of scope for the current release**; the current PO page is view-only except for confirmation, notes and ready dates.
2. **Excel and Google Sheets import, export and migration.** Bulk import of legacy container/planning spreadsheets, export of PO/container/follow-up/balance reports to Excel or Sheets, and migration away from the Google Sheet/Form workflow. Not in current scope.
3. **Real email delivery and shared reminder history.** Send reminder emails (and PO PDFs) from the ERP with delivery status, saved sent history, attachments and templates, replacing the logged-draft-only behavior.
4. **Assisted/template receipt and document handling.** Template-based or assisted parsing of vendor packing lists/invoices, automatic field extraction, line-level receipt quantity parsing for the existing ERP export, price/quantity comparison against the PO before import, and document attachments stored against the PO as well as the container. Also allow assigning a vendor to an unmatched receipt.
5. **Odoo integration.** Push receipt records to Odoo when a container ships, show `Sent to Odoo`/`Received` status, and pull received quantities back so inventory updates automatically. The Mexico Odoo purchasing pilot remains out of scope until agreed.
6. **Smarter container planning.** Weight capacity and near-full/overload warnings alongside CBM; auto-suggested consolidation of blocks to fill remaining space based on ready dates; vendor and PO counts on container cards and list rows; a clear-all planning action with confirmation; a permanent segment (`Import`, `Domestic/custom`, `Other`) and port filter in the page header; hard-block warning when planned quantities exceed capacity.
7. **Alerts and notifications.** In-app and email alerts when an open PO balance has no container planned, a ship date is approaching while items are not ready, or a vendor has not confirmed a PO or sent documents. Include a single PO view showing blocks, containers, receipts and balance as one timeline.
8. **Vendor portal.** Secure vendor access to confirm POs, update ready dates and upload documents directly; changes flow into PO history and confirmation-delay flags.
9. **Landed cost, margin and compliance.** Track freight, duty and tariffs per container and allocate across items to show true cost and margin; keep HS codes and compliance details on items.
10. **Invoice and payment tracking.** Link receipts, invoices and payments, track invoice/payment status and support reconciliation; bank wires remain outside the ERP until this phase is approved.
11. **Supplier scorecards and reporting.** On-time delivery, fill rate, response time and other vendor KPIs; saved reports replacing the large Excel files (for example open balances by vendor).
12. **Work reassignment and access administration improvements.** Reassign ownership of POs/containers between staff during absence and expand role configuration through ERP administration if needed (current sign-in/RBAC/audit remain ERP-supplied).

---

## 9. Acceptance Criteria (Examples)

### 9.1 AC-1 — Assigning PO Lines to a Container (FR-40 to FR-44)

1. Dragging a line onto a Draft container opens `Add Quantity` with `Quantity to add` prefilled with the remaining units; the dialog shows the container ID/type, item, `<PO> - N items available - N items per carton`.
2. Entering `0` or a negative/non-numeric quantity shows `Enter a quantity greater than 0.` and nothing is added.
3. Entering more than available is reduced to the remaining units; if the container's free CBM cannot fit the requested quantity, the quantity is reduced to what fits, and the block is snapped down to whole cartons.
4. If nothing fits because the container lacks CBM for one carton, the toast is `Not enough CBM left in <id> for this allocation.` and nothing is added. If the limiting factor is carton size, the toast is `Quantity must be at least one full carton (N items).`
5. A remaining balance smaller than one carton is accepted as a final partial carton only when it equals the whole remaining balance for that line.
6. A line with no CBM data is added with `- CBM missing` in the toast and `CBM Missing` on the allocation row, and does not reduce remaining CBM.
7. Adding the line creates block `B1`; adding the same line to another container creates `B2`, and the line shows planning in both containers.
8. The first allocation for a PO in a container records `PO <po> added` in the container activity once; later allocations for the same PO in the same container do not add a duplicate event.
9. Selecting two lines and dragging them together opens `Add quantities to <name>` with both rows; a blank/zero quantity is ignored; the result toast reports total items across lines and adds `Some lines could not be fully planned.` when a row is skipped.
10. Shipped and Arrived containers reject assignment with `<id> is <status lowercase> and locked.`

### 9.2 AC-2 — Splitting a PO Line and Balance Check (pain point worked example, FR-43 to FR-44, FR-67)

A PO line orders 3,000 units. Block A of 1,800 units is placed in Container 1; Block B of 1,200 units is placed in Container 2.

1. Before Container 2 is planned, open balance is 3,000, planned is 1,800, unplanned is 1,200; the PO appears in `Not yet planned` (or `At risk` if older than 90 days or partly received) and in the relevant Follow-ups category.
2. After Block B is added, unplanned is 0 for the line; the PO coverage bucket moves to `Planned` (if nothing shipped) and it no longer appears in `Not yet planned`.
3. After Container 1 ships (Shipped status), shipped is 1,800; balance remains 1,200 while Block B is planned elsewhere. Container 1's Contents show balance after 1,200 and `Balance planned elsewhere`.
4. If Block B is deleted and never planned, the line becomes unplanned = 1,200 and is flagged again automatically.

### 9.3 AC-3 — Receipt Import Per-PO Results (FR-64 to FR-70)

1. A Manager selects `Import Receipt` and a receipt file covering several POs. The preview shows header details, counts and validation issues; `Import N valid rows` is disabled when no valid rows exist.
2. A row for a valid PO with received quantity equal to its open balance is applied; its PO result is `Done` (fully shipped) and the PO balance becomes 0.
3. A PO whose import leaves units open shows a `Short by N` tag with the remaining open quantity as N; if that remainder is fully planned in another Draft/Booked container or on a Shipped container, the coverage result is `Balance planned elsewhere` and the planned quantity is not flagged as a new planning gap.
4. A PO with an open balance and nothing planned elsewhere shows `Not planned`; when the import also leaves units open, it shows `Not planned` with `Short by N`; its unplanned units appear in Follow-ups and the Dashboard `Not Yet Planned`/`At Risk` counts update.
5. A receipt with no matching PO is saved and shown as `No matching PO` in the import results and under Follow-ups `Unmatched receipts`; it is never attached to a PO.
6. A row with a duplicate line, over-receipt, wrong unit/item, invalid item ID, non-positive quantity or missing required field is listed with its reason under invalid/rejected rows and is not applied; a missing-price line is applied with a `Missing price` warning when quantity/item checks pass.
7. A header-only receipt (no item quantities) is flagged `Header-only (no item quantities)`, does not change line balances, and is visible on the PO with its receipt status.
8. Clicking a PO in the result table opens its popup with the new receipt and updated Received/Remaining quantities; the other POs are not opened one by one to check results.

### 9.4 AC-4 — Container Lifecycle and Shipped Differently (FR-35 to FR-39, FR-45 to FR-51)

1. Creating a container with a blank name produces `Container 1`; creating with `order stuff` also produces the next `Container N` (Add falls back, does not error); editing that container's name to `order stuff` shows `Use a container ID or tracking number, not an order description.` and does not save.
2. An empty Draft container cannot be marked booked or shipped; attempting to ship via Ship Container shows the allocation message. An `Edit Container` save that changes type and leaves allocations over capacity shows the over-capacity suffix in the toast and the red Remaining CBM.
3. `Mark booked` on a Draft container with allocations changes status to Booked and shows `<name> marked booked[ - sailing <date>].`
4. `Shipped as planned` moves a Booked container to Shipped without changing quantities; cards/rows treat it as In Transit.
5. On a Booked/Shipped container, `Shipped differently` for a line planned 1,000 with `Actually shipped` 600 changes actual units to 600, leaves 400 as unplanned on the PO, and shows `<ItemID> updated to 600 shipped - short by 400.` The block becomes `Short by 400` in Contents; the 400 units appear in unplanned / follow-up counts.
6. Negative or non-numeric actual quantity shows `Enter a shipped quantity of 0 or more.`; values above planned are clamped to planned; the editor is unavailable once the container is Arrived.
7. `Mark arrived` on a Shipped container sets it Arrived, adds its actual units to line received balances, records `Container arrived`, and shows `<name> marked arrived - N items added to received balances.`; the container is then locked for further allocation/shipping changes.
8. The detail overlay shows tracking status text, the four-step stepper, activity newest first, Shipment Details with `Last saved` after save, Contents summary/results, and Documents with server-stored file metadata.
9. Real container `Mark arrived` marks all its receipts received; for header-only receipts PO balances stay unchanged and the toast includes `Real receipts carry no line quantities.`

### 9.5 AC-5 — Follow-ups, Reminder Draft and Log (FR-58 to FR-63)

1. Follow-ups opens with `At risk` active by default and six category tabs with counts in the order At risk, Not yet planned, Past ETA, Old / not shipped, Unmatched receipts, Already planned.
2. At risk sorts oldest PO first, then balance; Past ETA sorts most days late first; Not yet planned sorts largest balance first; switching tabs updates the active heading (`N PO(s)`/`N receipt(s)`, `N vendor(s)`) and resets pagination to page 1 of the new category.
3. A PO matching multiple categories appears in each; unmatched receipts appear only under Unmatched receipts and honour only the vendor filter.
4. `Send reminder` is disabled for `(blank)` vendor; for a vendor with an email, the Draft Reminder shows all emails as mailto links, phone as tel link, category, read-only Subject `Follow-up required - <vendor> - <category>` and Message with `Hi <vendor> team,`, references limited to 12 with `and N more`, status request and `Ariel Purchasing` signature.
5. Clicking `Send` logs the reminder in the shared Reminder Log (vendor, first email link, item count, channel `Email (not sent)`, time), shows toast `Reminder logged for <vendor> - N item(s).`, and sends no email; the log persists for other users and `Clear log` immediately clears entries and shows `Reminder log cleared.`.
6. Empty category text is `No <category> items match the current filters.` and pagination is 25 per page with `First`, `Prev`, page numbers, `Next`, `Last`.

### 9.6 AC-6 — Dashboard, Filters and Data Quality (FR-3 to FR-13, FR-25 to FR-28)

1. Global Vendor/Buyer filters change all five pages and reset Orders/Vendors pagination; clearing the filters restores the full lists.
2. `Open PO` card opens Purchase Orders with the `Open PO filter` chip active and shows only POs with balance > 0; `In Transit` opens Containers In Transit with status `On the way`; `At Risk` opens Containers Plan and clears the planner line search; `Not Yet Planned` opens Containers Plan and keeps any planner line search.
3. `Order Coverage` shows Completed, In Transit, Planned, Not Yet Planned and At Risk with counts that add up to the Dashboard PO total, one-decimal percentages, definitions, and closes on Escape/backdrop/Close returning focus to its trigger.
4. Top 10 Vendors shows at most ten vendors sorted by open value; clicking a non-blank vendor filters Orders to that vendor; `(blank)` is not clickable; `View All Vendors` clears vendor filters/search and opens Vendors.
5. A line with raw balance below zero or above ordered is shown as Check Data, excluded from received/completed percentage, and remains visible. A PO whose item IDs all fail the item pattern has no valid lines, is header-only, and is hidden unless `Include header-only PO (N)` is checked.
6. Closing a PO popup or container detail returns to the same list, global filters, page and scroll position; an invalid PO link redirects to `#orders`.

---

## 10. Glossary of Terms

| Term | Meaning |
| --- | --- |
| PO (Purchase Order) | An order placed with a vendor for a list of items. |
| PO line / item | One product on a PO with its ordered quantity, remaining balance, price, carton quantity and CBM. |
| Item | The product on a PO line; the term used throughout this document for what is ordered, planned, shipped and received. |
| Open balance | The quantity of an item still to be received. It drops when items arrive. |
| Ordered | The quantity on the PO line. |
| Received | The quantity already received (`ordered − effective balance`). |
| Planned | Units in Draft or Booked containers. |
| Shipped | Units in Shipped containers. |
| Unplanned | Open balance not covered by a Shipped container or a Draft/Booked container: `max(0, open − planned − shipped)`. |
| In transit | A shipment is on the way, or items sit on a container marked Shipped. |
| At risk | Unplanned open balance on a PO that is older than 90 days or already partly received. |
| Not yet planned | Unplanned open balance on a PO with no plan, no open receipt and not at risk. |
| Needs action | A PO or vendor that is At Risk, Past ETA or has an Unshipped Balance. |
| Receipt | A vendor shipment record (from the ERP export or receipt import) with invoice, matched PO, ETA, receipt date and tracking; imported receipts may also carry item quantities. |
| Container | Either a planner container created in the module or a real shipment group of receipts sharing a tracking number. |
| Planner container | A container created by staff with an internal ID `C-<sequence>` and status Draft, Booked, Shipped or Arrived. |
| Real shipment group | A group of receipt records from the ERP data/import sharing a tracking number or container reference. |
| Block | One allocation of a PO line placed in a container, labelled `B1`, `B2`, … across all containers. |
| Carton snapping | Rounding an allocation quantity down to whole cartons, with a final-partial-carton exception for the whole remaining balance. |
| CBM | Cubic metres of volume; configured capacities are 40HC 68, 40ST 58, 20GP 28 CBM by default. |
| ETD / ETA | Expected sailing/loading date and expected arrival date. |
| Header-only PO | A PO with no valid item lines in the data; hidden by default. |
| Header-only receipt | A receipt record without per-item quantities (existing export receipts may be header-only). |
| Check Data | Warning on a PO line whose raw balance is below zero or above ordered; excluded from received totals. |
| `(blank)` | Group label for records with no vendor ID; not clickable in vendor lists. |
| Not planned / Not Yet Planned / Unplanned | `Not planned` is the import and container result tag for an uncovered open balance; `Not Yet Planned` is the Dashboard/coverage bucket and follow-up category; `Unplanned` is the quantity calculation. |
| Done | Import result label meaning the PO is fully shipped/received (balance zero). Also a Contents result tag when the balance after this container is zero. |
| Short by N | Import tag for a receipt that leaves N units open after the import; also a Contents result tag when a container shipped N fewer units than planned. |
| Balance planned elsewhere | Result label meaning the remaining open balance is covered by other planned or shipped units. |
| Not planned | Import and container result label meaning the remaining open balance has nothing planned or shipped elsewhere (the client's “balance unplanned”). |
| ERP audit trail | The existing ERP record of who changed what and when. |
