# Purchase Module

## Navigation

- Products is accessed from the Dashboard Quick Access row (not the sidebar).

## Purchase Orders

- Rows open the PO popup (route `#purchase-orders/<po>`); inline expansion is removed.
- Clicking a row (or pressing Enter/Space on a focused row) opens the popup for that PO. Links inside a row keep their own behavior.
- The popup shows the summary strip, shipments, the flat items table and, for open POs, vendor confirmation and ready dates.
- Browser Back closes the popup and returns to the same list, filters, page, and scroll position.

﻿## Dashboard - Products Section

- Below the existing KPI cards and above Top 10 Vendors, the dashboard shows a compact Products section with:
  - **Urgent alert banner** (red): count of products needing ordering today (shortage with no incoming supply), total shortage quantity, and a **See All** action that opens the Products page filtered to those products.
  - **Four stock status cards in one horizontal row**: Out of Stock (red), Low Stock (amber), Backorder (blue), In Stock (green). Each card explicitly labels units: big number as `N products`, and `Total Shortage / Available / Incoming / Still Short` as `N units`, plus a segmented horizontal supply coverage bar (available / incoming / remaining shortage, unit-weighted) with a shared legend. Cards are clickable and open the corresponding filtered Products view.
  - **Two side-by-side panels**: **Order Today** (subtle red background, top 3 shortage-with-no-incoming-supply products with an Order Now action and View All Products link) and **Review Supply** (subtle blue background, top 3 products whose incoming supply is delayed or still leaves a shortage, showing incoming units, still-short units and ETA with delayed shipments highlighted in red; Follow Up / Review Supply actions and a View All Incoming link). Shipment tracking itself stays with the existing In Transit KPI.
- All counts and quantities are derived from the underlying product, PO and shipment data (no hardcoded values); statuses are mutually exclusive so products are not double-counted across status cards.
- No donut/pie charts or full product table on the dashboard; only summary counts and a few priority examples. Existing KPI cards, Quick Access, Top 10 Vendors, and other dashboard/purchasing workflows unchanged.
- **Products page** keeps the full catalogue with search + pagination and filters: All, Out of Stock, Low Stock, Backorder, Incoming Supply. Table shows stock/supply detail (status, required, available, incoming, remaining shortage, expected arrival); row opens product detail for related PO/vendor/container/shipment access.
- Mock product data remains additive (`warehouse`, `onHand`, `dailyUse`, `inTransitQty`, `inTransitEta`, `inTransitContainer`, `plannedQty`, `plannedContainer`, `plannedContainerStatus`, `plannedPo`, `plannedEta`). Existing product statuses/counts/fields/routes/filters/storage unchanged.

## Pagination

- All paginated pages (Purchase Orders, Products, Vendors, Containers, Follow-ups) use the same common pager rendered by `commonPager()`: showing range + total, a **Rows per page** selector (`25 / 50 / 100`, default 25) placed next to the numbered buttons, and `First / Prev / 1 2 3 … / Next / Last` controls.
- Changing rows per page resets that page to 1 and preserves all other filters.
