# Purchase Module

## Purchase Orders

- Rows open the PO popup (route `#purchase-orders/<po>`); inline expansion is removed.
- Clicking a row (or pressing Enter/Space on a focused row) opens the popup for that PO. Links inside a row keep their own behavior.
- The popup shows the summary strip, shipments, the flat items table and, for open POs, vendor confirmation and ready dates.
- Browser Back closes the popup and returns to the same list, filters, page, and scroll position.

## Dashboard - Product Row

- Below the KPI cards, the Dashboard shows a three-card product row: **Product Actions**, **Stock Status** and **Most Urgent Products**.
- **Product Actions** groups stock status counts (Out Of Stock, Low Stock, Backorder) and quick actions (Plan Items, Review POs). Stock rows link to the Products page (unfiltered, since status is not encoded in the Products route); Plan Items opens Containers (Plan); Review POs opens Purchase Orders with the Open PO filter.
- **Stock Status** shows a donut chart and three status tiles computed from the same product data, plus **Arriving Soon** and **Not Planned** sub-cards with their status breakdowns. The product mock data has no warehouse field, so the two sub-cards use Arriving Soon (In Transit with ETA within 14 days) and Not Planned (products with no container plan) instead of the two warehouse sub-cards.
- **Most Urgent Products** lists the top four priority products with required/short quantities and their action links, plus a View All Products link.
