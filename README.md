# Purchase Module

## Navigation

- Products is accessed from the Dashboard Quick Access row (not the sidebar).

## Purchase Orders

- Rows open the PO popup (route `#purchase-orders/<po>`); inline expansion is removed.
- Clicking a row (or pressing Enter/Space on a focused row) opens the popup for that PO. Links inside a row keep their own behavior.
- The popup shows the summary strip, shipments, the flat items table and, for open POs, vendor confirmation and ready dates.
- Browser Back closes the popup and returns to the same list, filters, page, and scroll position.

## Dashboard - Products Section\n\n- Below the KPI cards and above Top 10 Vendors, the dashboard shows a compact **Products Requiring Attention** section with a clickable **Stock Overview** summary.\n- **Stock Overview** (clickable pills, status-consistent counts): **Out of Stock** (zero available stock, red), **Low Stock** (below required level, amber), **Backorder** (supply cannot cover requirement, blue). Clicking a pill filters the attention list (toggle to clear).\n- **Products Requiring Attention** shows only the top 5-6 urgent products (prioritised by shortage, stock status, and incoming supply). Each row shows product code/name, stock status, required, available, incoming, remaining shortage, and expected arrival (when available).\n- Actions (one per row): **Order Now** (no incoming supply) -> Purchase Orders searched by item ID; **Review Supply** (incoming exists but does not cover shortage) -> Containers Plan/planner search by item ID; **Track Supply** (supply already in transit / covered incoming) -> container detail or in-transit search. **View All Products** links to the Products page.\n- No charts; KPI cards, Quick Access, Top 10 Vendors, and other dashboard/purchasing workflows unchanged.\n- **Products page** keeps the full catalogue with search + pagination and filters: All, Out of Stock, Low Stock, Backorder, Incoming Supply. Table shows stock/supply detail (status, required, available, incoming, remaining shortage, expected arrival); row opens product detail for related PO/vendor/container/shipment access.\n- Mock product data remains additive (warehouse, onHand, dailyUse, inTransitQty, inTransitEta, inTransitContainer, plannedQty, plannedContainer, plannedContainerStatus, plannedPo, plannedEta). Existing product statuses/counts/fields/routes/filters/storage unchanged.\n