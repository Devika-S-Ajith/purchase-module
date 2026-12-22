# **Ariel Purchase Module**

## **1\. The current process**

**Step 1\. Buyers decide what to order.** Buyers write the product and quantity needed in an Excel or Google Sheet.

**Step 2\. The PO is created.** The sheet is imported into Ariel's system, which produces the PO as a PDF or file.

**Step 3\. The vendor confirms.** The PO is sent to the vendor to check and confirm.

**Step 4\. The vendor checks with the factory.** The vendor works with their factory to find the ready date and ship date, then tells Ariel.

**Step 5\. Containers are planned.** Ariel combines goods from several vendors into shared containers. This is done in a very large Google Sheet and a large Google Form. A typical container may hold goods from about 10 vendors and 20 POs.

**Step 6\. Export paperwork is collected.** Once a shipment is confirmed, vendors send the export documents. This part is already automated with a Gmail robot account.

**Step 7\. Receipt information is prepared.** Vendors send the packing list and commercial invoice. Someone reformats them into Excel and imports them into Ariel's system as the inventory receipt information. This one import acts as both the inventory record and the invoice record.

**Step 8\. Goods are received in Odoo.** The receipt record is pushed to Odoo. The warehouse confirms what arrived, and the received quantities flow back into Ariel's inventory numbers and the large inventory Excel sheet.

**Step 9\. The cycle repeats.** Buyers look at inventory and decide what to order next.

**Payments (separate from the above).** Ariel's system does not track payments. It only produces an invoice register. A buyer reconciles it in Excel and pays vendors by entering wire transfers into the bank portal one at a time. Only one person uses Ariel's system for invoices, and all other buyers work in Excel.

## **The problems with the current process**

### **Container planning lives in a spreadsheet and a form**

The consolidation sheet is huge and manual. It is disconnected from the PO data, so every number has to be copied or checked by hand. It depends on people keeping it up to date.

### **Balance checking is manual and slow**

After each receipt import, one shipping document can cover 5 or 6 POs. The person must open each PO and check the balance. If a balance is not zero, she must open the Google Sheet to see whether the rest is already planned in another container. Then she may need to chase the vendor.

### **Forgotten balances cause wrong inventory**

Sometimes a vendor forgets to arrange the remaining shipment. If nobody notices, the inventory report assumes goods are coming that never will. Buyers may then skip reordering a product that is really short.

### **Data is copied between too many places**

The same information moves between Excel, Google Sheets, Google Forms, PDFs, Ariel's system and Odoo. Every copy is a chance for a typing mistake, and there is no single place that shows the true status of an order.

### **Reformatting documents by hand**

Vendor packing lists and invoices arrive in different formats and have to be converted into Excel before import. This is repetitive and error-prone.

### **Little visibility**

It is hard to answer simple questions quickly: Which POs have not been confirmed? Which items are in which container? What is late? What is at risk of running out? The answers sit in different files.

### **Payments and invoices are disconnected**

Payments are tracked in Excel and made one by one by hand. There is no link between what was received, what was invoiced and what was paid, so reconciliation takes time. (We treat this as a later phase, see section 9.)

### **Dependence on a few people**

Only one person uses Ariel's system for invoices, and the container knowledge sits in one large sheet. If those people are away, work slows down.

### **Summary of problems**

| Problem | Effect on Ariel |
| ----- | ----- |
| Container planning in Google Sheets | Slow, hard to keep accurate |
| Manual balance checks across 5 or 6 POs per document | Hours of repeated checking |
| Forgotten vendor balances | Wrong inventory and missed reorders |
| Data copied between many tools | Typing errors and no single truth |
| Manual reformatting of vendor documents | Wasted time |
| Poor visibility | Late discovery of delays and shortages |
| Manual payments | Reconciliation effort and risk |

## **How we can improve it**

The main idea is simple: **keep one connected record from PO to container to receipt, and let the system do the checking instead of people.**

1. **Bring container planning into the system.** Replace the Google Sheet and Form with a planner where users drag parts of POs into containers.  
2. **Split POs into blocks.** A PO line can be divided into parts (blocks), and each block goes into a container. This is what the client asked for, and it matches how real shipments work.  
3. **Track three numbers on every PO line.** Ordered, planned and shipped. From these, the system works out what is missing.  
4. **Let the system flag problems.** If a balance is above zero and nothing is planned for it, the system raises a flag automatically.  
5. **Read receipts automatically.** On import, show the result for every PO in the document at once, so nobody opens POs one by one.  
6. **Give a clear dashboard.** One screen showing what is ordered, planned, in transit, received and at risk.  
7. **Add alerts and reminders** so that follow-ups with vendors are not forgotten.

## **What the purchase module should include**

| Feature | What it does | Problem it solves |
| ----- | ----- | ----- |
| **Container planner** | Drag PO blocks into containers, with the container's fill level shown live | Replaces the Google Sheet and Form |
| **PO blocks** | Split a PO line into parts that go into different containers | Handles large orders that do not fit in one container |
| **Balance and discrepancy check** | Automatically finds POs with a balance and no container planned | Removes the manual check of every PO |
| **Receipt import with instant results** | After importing a receipt, shows each PO affected: fully shipped, balance planned, or balance unplanned | Removes opening each PO one by one |

### **Extra features that can be included**

These were not requested, but they make the whole process smoother.

**PO management**

* Import the buyer's sheet and create the PO with validation, for example catching missing prices, duplicate lines or wrong units before the PO is created.  
* Generate the PO PDF from a standard template.  
* Track PO status: Draft, Sent, Confirmed by vendor, In production, Ready, Shipped, Received, Closed.  
* Keep a history of every change to a PO (who changed what, and when).

**Vendor coordination**

* Record the vendor's confirmed ready date and ship date on each PO line, so dates are no longer buried in emails.  
* Flag POs that the vendor has not confirmed within a set number of days.  
* Show the vendor's date changes, so delays are noticed early.

**Smarter container planning**

* Show each container's capacity by volume (CBM) and weight, with a warning when it is nearly full or overloaded.  
* Suggest which blocks could fill the remaining space, based on ready dates.  
* Show how many vendors and POs are in each container.  
* Let the user mark a container as Planned, Booked, Shipped or Arrived.

**Receipt and document handling**

* Template-based or assisted import for packing lists and invoices, so reformatting by hand is reduced.  
* Check each receipt line against the PO (right item, right price, not more than the balance) and warn about differences before importing.  
* Keep the vendor's documents attached to the container and PO.

**Alerts and follow-up**

* Alert when a PO balance has no container planned.  
* Alert when a container's ship date is close but goods are not ready.  
* Alert when a vendor has not confirmed a PO or has not sent documents.  
* A follow-up list showing which vendor to chase, for which PO, and for how many units.

**Visibility and reporting**

* Dashboard with counts of open POs, containers in planning, in transit and received.  
* A single PO view showing its blocks, containers, receipts and balance in one timeline.  
* Reports that replace parts of the large Excel files, for example open balances by vendor.

**Connection to Odoo (later phase)**

* Push the receipt record to Odoo when a container ships, with a status showing "Sent to Odoo" and "Received".  
* Pull received quantities back so the inventory numbers update automatically.

**Landed cost and compliance (later phase)**

* Track freight, duty and tariffs per container and share them across items, so Ariel can see the true cost and margin of each product.  
* Keep HS codes and compliance details on items.

## **How the core logic works**

Every PO line carries three numbers:

* **Ordered:** the quantity on the PO  
* **Planned:** the quantity placed in containers  
* **Shipped:** the quantity confirmed by receipts

From these:

* **Balance** \= Ordered minus Shipped  
* **Unplanned** \= Ordered minus Planned

**The discrepancy rule:** if a PO line has a balance above zero and nothing planned for it, the system flags it as "needs vendor follow-up".

### **Worked example**

Ariel orders 3,000 units from Vendor A on one PO. Only 1,800 fit in the first container.

* Block A (1,800 units) goes to Container 1\.  
* Block B (1,200 units) goes to Container 2\.

When Container 1 ships, the balance is 1,200, but it is planned in Container 2, so there is no problem. If Container 2 is never planned, the system flags the 1,200 units as unplanned and shows who to follow up with.

This also answers a common question: a large order from one vendor does not need a second PO. One PO can ship in several containers. A new PO is only needed for business reasons such as a different delivery period, price, or destination.

## **Before and after**

| Area | Today | With the purchase module |
| ----- | ----- | ----- |
| Container planning | Google Sheet and Form | Drag and drop planner inside the system |
| Splitting large POs | Tracked by hand | Blocks tracked automatically |
| Balance check after import | Open each PO, then check the sheet | Instant per-PO result with flags |
| Forgotten vendor balances | Found by chance | Flagged automatically with follow-up list |
| Vendor dates | In emails and chats | Recorded on each PO line |
| Receipt documents | Reformatted by hand | Template or assisted import with checks |
| Visibility | Several files | One dashboard and one PO timeline |
| Odoo link | Manual push | Planned for a later phase |

## **Scope**

**Included in the module**

* PO management and status tracking  
* Vendor date coordination  
* Container planner with blocks  
* Receipt import with automatic balance checks  
* Discrepancy alerts and follow-up list  
* Dashboard

**Not included at this stage**

* The Gmail robot that requests documents (already built)  
* Payment tracking and bank wires (stays in Excel for now, possible later phase)  
* The US supplies and consumables accounting project  
* The Mexico Odoo purchasing pilot


## **Phase 2 ideas**

* Odoo integration for receiving and inventory  
* Vendor portal to confirm POs and update ready dates  
* Auto-suggested container consolidation  
* Landed cost and margin tracking  
* Invoice and payment tracking, so reconciliation no longer lives in Excel  
* Supplier scorecards (on-time delivery, fill rate)

