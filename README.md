# Purchase Module

## Navigation

- Products is accessed from the Dashboard Quick Access row (not the sidebar).

## Purchase Orders

- Rows open the PO popup (route `#purchase-orders/<po>`); inline expansion is removed.
- Clicking a row (or pressing Enter/Space on a focused row) opens the popup for that PO. Links inside a row keep their own behavior.
- The popup shows the summary strip, shipments, the flat items table and, for open POs, vendor confirmation and ready dates.
- Browser Back closes the popup and returns to the same list, filters, page, and scroll position.

## Dashboard - Product Row

- Below the KPI cards, the Dashboard shows a two-card product row: **Stock Status** and **Most Urgent Products**.
- **Stock Status** shows a donut chart of Out Of Stock, Low Stock and In Stock (with the Backorder share in matching blue) with the total product count in the centre and proportional progress bars with each category's count and percentage beside it, plus an unhighlighted Backorder progress bar below.
- **Most Urgent Products** lists the top four priority products with their stock status and required/shortage quantity on the right; the View All Products link is in the panel header.
