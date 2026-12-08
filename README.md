# Ariel Purchasing Module (CSV-backed prototype)

Self-contained browser prototype for reviewing the exported China-import purchasing data. Open `index.html` directly from disk — **no build step and no local server required**. Containers are the source of truth for planning, real shipment receipts and vendor details. The interface uses the Ariel Analytics crimson and warm-white theme. Demo edits are browser-local; there is no packing-list import.

## Data sources (exports dated 2–4 Nov 2026)

- `PurchPO_202611021053.csv` — 5,700 PO headers
- `PurchPODetail_202611021056.csv` — 12,034 detail lines
- `PurchReceipt_202611021104.csv` — 681 receipt documents
- `Vendors_202611041459.csv` — vendor names, codes/IDs, contact person, phone and email
- `VendorContacts_202611041500.csv` — additional vendor contact names, phone numbers and emails
- `InventoryTransactions_202611041440.csv` — real tracking numbers for receipt invoices

## Building the data bundle

`js/data.js` is generated from the CSVs. Regenerate it after a new export:

```bash
python scripts/build_data.py
```

The script keeps PO numbers and invoice numbers as strings (leading zeros preserved), normalises keys, matches receipts to POs (exact `InvoiceNo = PO`, then one trailing `-<digits>` stripped), derives Import / Domestic-custom / Other segments, normalises purchaser and FOB-port labels for display, excludes the invalid receipt `5131-MAC-3` from ETA logic, and emits a compact string-pooled bundle. `POMemo` is excluded; `Marking` is retained. Vendor names, alternate codes and contact details are added to the bundle from `Vendors_202611041459.csv` and `VendorContacts_202611041500.csv` (main contact details take priority when present). Receipt tracking is reconciled by invoice against `InventoryTransactions_202611041440.csv`; when the receipt export contains an order note instead of a tracking number, the note is kept as a reference and the tracking value is left unavailable rather than invented.

## Pages and navigation

The sidebar is:

- **OVERVIEW** — Dashboard
- **ACT** — Follow-ups, Containers
- **ORDERS** — Purchase orders, Vendors
- **← Back to Ariel Analytics** — placeholder link at the bottom

Old links redirect to the merged Containers page: `#planner`, `#import`, `#receive` and `#vendor-updates` open the **Plan** view; `#shipments` opens the **In transit** view. The page name “Planner” and the old Shipments, Import packing list, Receive one receipt and Vendor updates sidebar entries are gone.

### Dashboard

Four PO-based KPIs: Open POs (including open value), In transit, At risk and Not yet planned. **Not yet planned** is shown as a prominent amber planning-gap KPI, and the **At risk** subtitle reads “PO that needs attention”. They use the same PO buckets as the coverage bar: Open POs = In transit + Planned + Not yet planned + At risk, while In transit, At risk and Not yet planned match their coverage segments exactly. The full-width Order coverage bar counts each PO once and splits them into Received, In transit, Planned, Not yet planned and At risk; its header also shows how many of the total POs are open. The **i** button opens a keyboard- and click-accessible Order coverage dialog (with close button, outside-click and Escape support) that is limited to the five status definitions, each with its PO count and share of POs in view.

Below it is Top 8 vendors by open value with a PO-based Received %; “View all vendors” opens the full vendor list.

### Containers

The page has three tabs with counts in the top bar: **Plan**, **In transit** and **Arrived**. On Plan, the top bar also holds **Add container** and **Clear drafts**, so the workspace starts with a compact draft/booked container switcher instead of a separate segmented row.

- **Plan** — limited to Draft and Booked containers. Containers appear as compact, clickable pills in a horizontal switcher with left/right scroll arrows above the workspace; only the active container workspace is shown, so planning focuses on one container at a time. **Add container** (in the top bar) opens a modal for the container name/tracking number and type (40HC 68 CBM, 40ST 58 CBM and 20GP 28 CBM are the capacity assumptions), creates a Draft container and selects it without changing existing allocations. Includes every open Import balance without an open receipt, including remainders of partly received POs. Drag or tap-to-assign open lines, snap down to whole cartons using `BoxQty` (a final sub-carton remainder can be planned as a partial quantity), and warn when CBM or carton data is missing. Search the awaiting lines by PO, vendor, item ID or description. The workspace gives roughly one third of the width to the available PO panel and two thirds to the selected container. The left PO panel is just the search box and a scrollable line list; there is no separate heading or subtitle. The selected container shows compact allocated/capacity/remaining CBM stats beside icon actions for **Save planning**, **Mark as shipped** and **Remove**. The allocation area is a compact table (PO, vendor, item, allocated quantity, CBM and an icon Remove) with a clear drag prompt and its own scroll area, so large plans do not create full-page scrolling. The active container pill is scrolled into view automatically. Each available line card shows only the PO (click it to open a PO detail popup with the PO's items and containers), item ID, remaining quantity and warnings; at-risk POs are highlighted red and other unplanned POs amber. A quantity dialog lets one PO line split across containers. There is no fill graph or percentage line; the card warns when over capacity.
- **In transit** — Shipped containers created in Plan plus real receipt-export groups without a `ReceiptDate`. Real groups are collapsed by default, paginated 20 per page and show shared-container counts. Search covers container/tracking, invoice, PO and vendor; filters cover receipt type and the plain status labels (“On the way”, “Past ETA”, “No ETA”, “No matching PO”, “Invalid data”).
- **Arrived** — Arrived containers created in Plan plus real receipt-export groups with a `ReceiptDate`. Uses the same grouping, search and type filters.

Container detail uses `#containers/<id>`: a drawer on wide screens and a full-page view with a Back button on narrow screens. Closing restores the current view, filters and scroll position. The tracking header shows the container/tracking number, type, vendors, POs, port, sailing date, ETA, warehouse and a computed status message (on schedule, due today, days past ETA, or arrived). A horizontal Draft → Booked → Shipped → Arrived stepper reflects the existing container status values.

Below the stepper, a latest-first activity timeline records container creation, POs added, booking, shipment and arrival actions, plus ETA edits. Activity history is stored in the merged demo state; existing containers do not get invented historical events. Real receipt-export arrivals are dated from `ReceiptDate`. Shipment details, contents/shipped-quantity editing and documents are kept in a collapsed section so the tracking view stays concise. A Booked container ships “as planned” by default; “Shipped differently” can reduce a line before arrival, and any shortfall returns to the PO balance. Marking it Arrived moves shipped units to Received and locks the container.

Shipment details are editable per container with invoice/booking, vessel, port, sailing date, ETA, warehouse and notes; the tracking number stays in the summary header. The old browser-local Vendor updates key is still read for migration, but legacy update rows are no longer shown anywhere in the Containers view.

Documents are attached per container with an **Attach file** control. The list records file name, type and date for packing list, invoice or booking confirmation. Nothing is uploaded, read, OCR'd or parsed.

### Container naming

A real container ID is 4 letters followed by 7 digits after removing a trailing `-W` (for example `TCLU1234567-W` → `TCLU1234567`). Anything else is still shown under a **Container** heading with an **LCL / carrier reference** tag. Grouping uses only the normalised tracking value; no separate carrier-reference field is invented. The current export has 431 distinct normalised tracking IDs (194 in transit, 237 arrived), including 115 standard container IDs; 87 tracking IDs and 64 container IDs are shared across receipts. Fifteen receipts have no real tracking number (eight order notes and seven blanks) and are kept in a separate “Receipts without a real tracking number” table, where the notes appear as references and are not counted as containers. Planner-created containers use the editable **Container ID** field; adding a later real container number does not rename them. Order descriptions such as `ORDER CANCEL in Aug 2026` are rejected as container names.

### Purchase orders

Defaults to the 2,289 POs with lines. Toggle “Include header-only POs (3,422)” to show the rest, tagged “No line items”. Detail-only POs are tagged “PO header missing” (the files contain **11 distinct POs / 14 lines**, not 14 POs). Dashboard KPIs are not repeated on this page. The table adds Received %, Planned and Unplanned units per PO; qualifying balances are tagged “At risk”, while other unplanned balances without an open receipt are tagged “Not yet planned”. Units on a shipped container are tagged “In container”. Search PO/vendor/item/description (200 ms debounce), filter status/port/vendor/buyer, choose 25/50/100 POs per page, and use the single numbered pager above the table. Rows are always sorted by ETA, earliest first, with no-ETA POs last. The status list only includes statuses present in the current filters. The table scrolls inside its card with a sticky header.

Expanded POs show every line in a bounded, independently scrollable table with a sticky header, plus:

- **Vendor confirmation** — Not sent / Sent / Confirmed / Changed / Rejected, free-text notes, and a per-line ready date.
- **Containers** — every block assigned to the PO, with container, type, block labels, units and status.

Both blocks use the merged localStorage state.

### Vendors

All vendors in the current filters, with PO counts, open POs, open value, Received % (the share of POs fully received), Needs action and Next ETA. Vendor names from the vendor master are shown under their codes/IDs. Search by name or code/ID; the search works with the Vendor and Buyer filters and resets to page 1. The pager provides Previous/Next with page/total pages, disabled edge buttons and optional 25/50/100 row pages. Search and filter changes reset to the first page, and an empty state offers Clear search or Reset filters. Select a vendor to open its purchase orders.

### Follow-ups

Ordered by urgency: At risk; Not yet planned; Past ETA; Old / not shipped; Unmatched receipts; Already planned. A category index shows the count in each section. Categories are not grouped by vendor and have no numbered headings or explanatory copy; vendor information is a column in each compact PO table alongside PO, item ID/description, open balance, ETA and action. The vendor column shows the vendor code/name, contact person, email and phone from the Vendors and VendorContacts exports. Each category previews its most urgent three or four records and shows its record and vendor counts. **View all** expands one category at a time inside a scrollable table with a sticky header, and **Show preview** returns to the compact view. The vendor and buyer filters continue to drive every category. The action column provides **Send reminder**; the draft shows the vendor email address in the To field, and clicking Send logs the reminder and recipient in the session. No email is sent. The old follow-up status tags are no longer shown in these tables.

PO rows also get two planning tags: **Ariel needs to plan** when an unplanned line has a ready date, and **Vendor needs a chase** when an unplanned line has no ready date or its ready date has passed. These tags do not create new Follow-ups categories.

## Rules and assumptions

- **AS_OF is fixed at 2026-11-02** (the export date) for every “days late / in N days” calculation.
- **Segment** values are still derived for diagnostics, but the segment dropdown has been removed because all live shipments are imports; every view shows all segments by default:
  - Import = FOB matches `ningbo|xiamen|shenzhen|shanghai|qingdao|guangzhou|yantian|dalian` (case-insensitive)
  - Domestic/custom = `VendorID` is `ACH` or FOB is `LA`
  - Other = everything else, including blank FOB
- **PO status priority**: No lines → Received (all balances ≤ 0) → Overdue (open receipt ETA < AS_OF) → In transit (open receipt ETA ≥ AS_OF, or some open units are on a Shipped container) → Unshipped balance (balance > 0, at least one received receipt, no open receipt) → Partly received → Not shipped yet (plus “Old” when PO age > 90 days).
- **Planned units** = open balance assigned to a **Draft** or **Booked** container in Containers → Plan. Plan only offers POs with no open receipt, including partially received POs. One PO line can be split across multiple containers. Booked is still planned, not in transit.
- **Shipped units** = open units assigned to a **Shipped** container. Marking a container shipped removes those units from Planned and adds them to In transit. Marking it **Arrived** adds them to Received and reduces the PO balance in this browser.
- **Unplanned units** = open balance − planned units − shipped units for a PO with no open receipt. **At risk** = open balance > 0, no open receipt, unplanned units > 0, and (PO age > 90 days or the PO has at least one received receipt). All other unplanned open balance is **Not yet planned**; young POs are not At risk just because they have not shipped yet.
- **Order coverage** = Received + In transit + Planned + Not yet planned + At risk. Each PO is counted once, so the five segments add up to the POs in view. At risk takes precedence for a PO with no open receipt and an unplanned balance; In transit covers POs with an open receipt or shipped units; Planned POs have their remaining balance in Draft/Booked containers; remaining open POs are Not yet planned.
- **ETA** is the earliest ETA among a PO’s open receipts and is never per line.
- **Received qty** = `clamp(ordered − balance, 0, ordered)`. Receipts override the balance when deciding status.
- **Balance anomalies** (balance < 0 or balance > ordered) are tagged “Check data” and excluded from received %.
- **Price** is blank or zero on fee/misc lines; values are labelled “PO value” because no currency is present in the files.
- **Purchaser display aliases**: Vannesa → VannesaM, Susan → SusanG, Jessica → jessicab, Mayra → MayraA. These are marked “assumed duplicate, confirm with client”; raw values remain on hover.
- **Planning quantities** snap down to whole cartons. A final balance smaller than one carton can be planned as a partial quantity so it is not stranded. The claim that 100% of Import quantities are carton multiples is **not true in these files**: 24 Import lines are not exact multiples and 857 have no `BoxQty`. Plan handles this visibly.
- **Real receipt exports carry no line quantities.** A real container can show the matched PO and its balance, but “In this container” is blank and the panel says “Contents are not in the export”. Quantities are never invented. Marking a real receipt arrived changes its receipt status only; it cannot reduce PO balances from this export. Unmatched receipts show “No matching PO” and are never forced onto a PO.

## Persistence

Merged demo state is stored under `ariel.containers.v1`: containers, plans, simulated receipts/quantities, PO confirmations and ready dates, shipment details, document metadata and container activity history. The old `ariel.vendorUpdates.v1` key is read for migration only.

## Code layout

```
index.html               Page shell, toolbar and mount points
css/styles.css           Design tokens, layout, tables, containers and responsive rules
js/data.js               Generated compact CSV bundle (do not edit by hand)
js/app.js                Decoding, derived model, views and interactions
scripts/build_data.py    CSV → js/data.js generator
```

## Theme

- **Tokens:** All visual theme values are defined in one `:root` CSS variable block at the top of `css/styles.css`. Key layout/theme values: `--topbar-h: 64px` (shared by rail header and top bar), `--bg: #ECEEF2` (page background), `--card: #FFFFFF`, `--line: #E1E4EA`, `--muted: #5B6472`, plus brand/status/shadow/radius/chart tokens. Change those tokens to retheme the app.
- **Top bar:** One row at `--topbar-h` (left to right): hamburger, page title, separator, Vendor/Buyer filters, spacer, user chip. Title updates on route change; the page subtitle is shown via the info icon tooltip next to the title. Filters stay as the same global Vendor/Buyer controls (same IDs/behavior) with compact in-control labels. Under 1100px filters move behind a ?Filters? button/popover; under 820px the bar shows hamburger, title (ellipsis), and avatar only.
- **Sidebar:** The left rail is collapsible. On desktop it loads collapsed (60px, icon rail with tooltips) by default; the top-bar hamburger toggles it to expanded (240px, icon + label). The choice is persisted in `localStorage` under `ap.nav.collapsed` (`1` = collapsed, `0` = expanded). On narrow screens (under 820px) the rail becomes an overlay drawer with a dim backdrop and closes on backdrop click, Escape, or nav selection.
- **Logo:** The rail header uses a transparent white logo on the red brand block (no inner box/background behind the logo). Expanded rail shows the ?Ariel? wordmark (inline SVG text, Georgia/Times serif italic, white) left-aligned; collapsed rail shows the ?A? monogram centered. Both swap by the same collapse state class (200ms transition, respects reduced motion) and link to Dashboard. The original PNG assets (`Ariel.png`, `A.png`) remain in the project but are not used by the rail header.
- **User chip:** Rendered from `CURRENT_USER` constant near the top of `js/app.js` (`{ name: "Admin", role: "Super Admin", initials: "AD" }`). Visual only.


## Notes

- No data is imported or invented: container capacities are assumptions (40HC 68 CBM, 40ST 58 CBM, 20GP 28 CBM). There is no packing-list import, file parser, OCR or document ingestion. Attachments keep metadata only.
- There is no live Google Sheets, Forms, Odoo or Ariel integration, no real email or messaging, no login/roles and no shared persistence. Reminders are logged in the session only. Demo state is stored in this browser only and is not shared across buyers or devices.
- The CSV exports do not contain container status, sailing date, port, confirmation status, ready dates or historical tracking activity; those fields exist only in this prototype and its browser-local state. Vendor contact details come from the Vendors and VendorContacts exports. Activity for real receipts is limited to recorded `ReceiptDate` arrivals.
- The sidebar “Back to Ariel Analytics” is a placeholder link.
