# Delivery tracking: a short guide

Three new screens. Here is what each one shows you.


## 1. Delivery page

In the left menu under Analytics. Three tabs at the top: **Delivery** is the
figures below, with the shop and date filters as usual; **Unmatched parcels**
and **Recent imports** are the two daily chores, one tab each, and the
filters do not apply to them.

Four numbers at the top:

- **Median days to delivery.** The typical wait, from order placed to parcel
  with the customer.
- **On-time rate.** How many delivered orders met the promise you set.
- **Late right now.** Past their promise and still not delivered. This is your
  to-do list.
- **No tracking.** We expected a parcel and do not have one. Usually the
  warehouse never booked it.

If a number is not known yet, you see a dash, never a zero. A zero would look
like good news when the truth is that we have no data.

Underneath:

- **In the warehouse, and In transit.** The wait split in two. This tells you
  whether to talk to the warehouse or to Bring.
- **How long orders took.** A bar per day count, so you see the slow tail.
- **By country.** Median days and on-time rate for each country.
- **Late list.** Exactly the orders behind "Late right now", worst first,
  with links to the order and to whichever carrier is holding the parcel. An
  order leaves this list the moment its parcel reaches the customer, whether
  that is their door or their pickup point. It still counts against the
  on-time rate, and it is still in "Where everything is now" - there is
  simply nothing left to chase.
- **Unmatched parcels tab.** "Parcels that need a person": parcels are attached to orders on their
  own: by the customer's email when the carrier gives one, else by the name
  the warehouse printed on the label. This list is what is left: each
  parcel with its carrier, destination, booked date, weight, status, the
  name on the label, and the reason no rule could place it. Choose the
  order from the dropdown (orders with the same name come first), or press
  "Other order" to type a number, or mark it "Not a customer parcel". A
  growing list means parcels waiting for a decision, not a broken file.
- **Files are kept.** Every warehouse file is stored with its import row,
  exactly as it arrived. When the reading rules improve, the sync reads
  every kept file again by itself, a few per tick, and attaches what the
  new rule can. Nobody has to find or re-send a file. The "Recent imports"
  line then says "read again <date>, N more linked". Files that arrived
  before 2026-09-11 were not kept, so those days can only be read again by
  sending the file once more.
- **Which order gets the parcel.** The customer's email first, then the name
  on the label. An order counts only if it was placed in the 30 days before
  the parcel was booked, is not cancelled, and does not already hold another
  parcel. When nothing fits in 30 days, the same test is run over 120 days
  (chairs are often ordered months before they ship). In both cases exactly
  one order must fit; two or more are refused and listed for a person.
- **Refusals from before 11 Sept 2026.** Older imports wrote refused parcels
  down only as a line in the import list. The sync now stores those numbers
  as parcels, a few imports a tick, and the ordinary check identifies and
  attaches them under today's rules. Nothing needs to be sent again.
- **Re-reading old files by hand.** Uploading a day's warehouse file again
  is also safe. It never moves a parcel that is already attached; it fills in
  names for parcels stored before names were read, and attaches the ones
  that can be. The "Recent imports" line shows how many names each file gave.
- **Recent imports tab.** The box to send a warehouse file by hand, and
  every file read with how many parcels it linked.


## 2. Delivery column on Orders

One new column. Each order says one of:

- **3 days.** Delivered. Red if it was late.
- **In transit, day 4.** On its way.
- **At the warehouse, day 2.** Not handed to Bring yet.
- **Not shipped yet.** No parcel at all. Red once past the promise.
- **Returned** or **Cancelled.**
- **A dash.** Not judged. Refunded, or before tracking started, or the shop is
  not tracked. Hover to see which.


## 3. Delivery settings

In the left menu under Setup.

**Bring.** Your Mybring email and API key. Bring calls the email an API UID,
but it is just your login. Press Test connection after saving.

**Slack.** The webhook address for alerts. Create it at
https://api.slack.com/messaging/webhooks and paste it here. Press Send test
message once so you know what an alert looks like.

**Delivery promises.** Days per country. Business days by default, so a Friday
order with a three day promise is not late on Monday. Changing a promise never
rewrites past figures.

**Which shops are tracked.** One date per shop. Leave it blank and that shop is
not tracked at all. This is the on and off switch. The date also means do not
judge anything older, so switching on will not flood Slack with old orders.

**Recent imports.** A record of every file read.


## Press both test buttons

They are the only way to tell the difference between nothing is late this week
and the alerting broke three weeks ago.


## To switch it on we still need

1. One sample file from the warehouse.
2. One tracking number for a parcel the warehouse booked.
3. Your delivery promise in days, per country.

Until then it runs but says Bring is not connected. Nothing breaks.

## Customer tracking emails

New S3PL end-of-day Excel reports arriving at the connected warehouse inbox automatically queue one tracking email per order reference. The importer checks the warehouse sender and its Postmark SPF result. A worker runs every five minutes and uses the parcel IDs to find the webshop order. All parcel rows for a reference must match the same order. Unresolved references are retried for up to seven days. Manual uploads and previously stored reports do not initiate customer emails.

In **Delivery → Warehouse file → Tracking email**, open **View sample email** to see the design. Enter the webshop domain, webshop order number and S3PL order reference. Panetti selects Bring for panetti.no, panetti.se, panetti.dk and panetti.fi. It selects DHL Freight for panetti.de, mazzetti.no, mazzetti.se, mazzetti.dk and mazzetti.fi. For other domains, select the carrier. Preview the recipient and email, then choose **Send tracking email**. The reference opens all parcels assigned to it at Bring or DHL. Norwegian webshops use Norwegian copy. Other domains use English.

For automatic delivery, configure S3PL or its relay to POST a single UTF-8 NYCE delivery XML to `/api/webhooks/s3pl/tracking` with `Authorization: Bearer <S3PL_TRACKING_SECRET>`. The receiver reads one `Data/CustomerOrderDelivery` with one `CustomerOrders/CustomerOrder`. It reads named `Name` and `Value` pairs under `CustomProperties/CustomerOrderDeliveryCustomProperty`. The required properties for the nine listed webshops are **Webshop** (domain), **Webshop order number** and **Tracking reference**. Other webshops also require **Carrier** (Bring or DHL). Map the property names with the `S3PL_*_FIELD` settings in `.env.example` and confirm them against a current delivery export before connecting the live feed.

The webhook and manual form share one send reservation per order. A repeated accepted delivery returns `already-sent`. A missing or conflicting match returns an error to the caller. An uncertain Postmark response leaves the order reserved. Check the recipient, subject and time in Postmark activity before reconciling that reservation. Use a verified shop sender and the existing Postmark outbound configuration.
