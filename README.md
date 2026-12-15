# Purchase Module

## Purchase Orders

- Rows open the PO popup (route `#purchase-orders/<po>`); inline expansion is removed.
- Clicking a row (or pressing Enter/Space on a focused row) opens the popup for that PO. Links inside a row keep their own behavior.
- The popup shows the summary strip, shipments, the flat items table and, for open POs, vendor confirmation and ready dates.
- Browser Back closes the popup and returns to the same list, filters, page, and scroll position.
