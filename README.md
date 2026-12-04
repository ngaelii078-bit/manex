# Manex proof of concept

A local demonstration using fictional data. It brings together the operations map, rep view, CRM and customer portal using one in-memory server.

## Run locally

Install Node.js, then from this folder run:

```sh
node server.js
```

Open <http://127.0.0.1:3000>. No packages or database are required. The server binds to localhost only; it is not available to another device on the network. Stop it with Ctrl+C. The data and sessions are reset when the server restarts. The demo clock and data can also be reset from the application.

The map library and map tiles load from external providers and require an internet connection. To show the rep screen alongside the operations screen locally, open a separate browser or private browsing window and sign in as the rep.

Use **Expand map** on the operations, CRM and customer tracking maps to open a larger view; use the close button or Escape to return. On the operations map, **Focus selected** centres the chosen rep or truck. The locations and routes remain simulated demo data.

Run the automated checks with `npm test`.

## Demo credentials

Everyone signs in with their own login ID and PIN. These demo logins start with PIN `1234` (or `DEMO_PIN`):

| Sign in as | Login ID | Opens |
| --- | --- | --- |
| Operations manager | `manager` | Manex workspace (CRM, live map, Alima back office) |
| Alima field rep | `02` (Robert; `01`–`20` are also set up) | Rep app |
| Manex customer | `MNX-1042` | Customer portal |
| Alima shop | `AL-001` | Alima customer app as Alimentation Maman Nzuzi |
| Alima back office | `grace` (Sales) or `david` (Finance) | Alima back office as that person |

All records, credentials, names, balances, orders and movements are illustrative.

## Alima shop ordering and delivery

On the Manex sign-in page, choose **Alima shop: sign in or create an account**. A new shop supplies an email, password, WhatsApp number, shop details, products sold and location. For this local demo, verification is simulated: enter `123456`; no WhatsApp message is sent. The shop then opens the existing Alima catalogue to place an order and can follow its assigned delivery in the customer app.

In the Alima back office, staff signed in through Manex or the Alima back-office login can confirm shop orders and assign a rep from each order card. The assigned rep signs in to the field app, opens **Deliveries**, starts the confirmed delivery and records who received it. If GPS is available during an active shift, the location is recorded and distances over 75 m are flagged; otherwise the delivery is explicitly recorded without a verified location.

Accounts, orders, assignments and delivery updates are still demo data held in memory and disappear when the server restarts. The original Alima prototype exposes its shared data to any visitor and its messaging is simulated; it is not suitable for real customer information or deployment outside this local demo.

## Logins, records and revenue

**Logins & activity** (key icon at the bottom of the sidebar) lists every login with its type, last sign-in, number of sign-ins and status. From there the manager can:

- **Create missing logins** for every Alima shop, rep and Manex customer that has none, in one go. Each gets its own login ID (`AL-002`, rep number, customer code) and a random 6-digit PIN. The list is shown once, with **Copy all** and **Download CSV**, to hand out in person or by phone.
- **Add staff login** for someone in the Manex office or the Alima back office (Admin, Sales, Finance or Warehouse). Their Alima back office actions are recorded under their own name.
- **Reset PIN** (shows a new PIN once and clears a lock) and **Disable** or **Enable** a login. A disabled login is signed out at once.

PINs are stored only as salted scrypt hashes and never sent to the browser. Five wrong PINs lock a login until the manager resets it. Every sign-in, failed attempt and change is written to the activity log on the same page.

**Add, edit and hide.** Trucks (Deliveries), Manex customers (Clients), Alima reps and Alima shops (Field sales, two tabs) each have **Add** and **Edit** forms and a **Hide** button. Hidden records drop off lists, maps and counts but are kept with their history, and can be shown again from the *Hidden* list under each table. A hidden rep, customer or shop can no longer sign in. New customers, reps and shops can get their login straight from the Add form. A shop with a delivery rep and a GPS position (typed in, or **Use my current location** while standing in the shop) becomes a stop on that rep's route, so the rep can check in there.

**Revenue** (coins icon) shows, for the months with data: revenue, the Manex and Alima shares, cash collected, what customers still owe and the booked pipeline; a monthly chart (hover for figures) with the same numbers in a table below; and the top Manex customers and Alima shops. Manex counts order value in the month the order was placed once it is delivered, invoiced or paid. Alima uses its portal's own rules: orders are invoiced when the truck departs, parcels when they are weighed, and cash when a payment is approved.

These logins and records are demo-only: like the rest of the demo they are kept in memory, so they are lost when the server restarts, and **Reset demo** returns them to the demo logins above.

## Alima portal

`alima.html` is Alima's customer portal prototype, as supplied by the client: a customer phone app, a customer office (website) and a back office, in French, Swahili, Lingala, English, Portuguese and Kinyarwanda. It covers ordering from the catalogue, delivery tracking, invoices and statements as PDF, payment reporting, problem reports with deadlines, parcels, loyalty, reminders, approvals, staff accounts and a permanent activity log. `alima-bridge.js` connects it to Manex and restyles it in the Manex look (violet, lime and ink, the Geist font, soft cards, always light, PDFs with an ink and violet header); the prototype file itself is unchanged apart from the line that loads the bridge, so a newer prototype can replace it as long as that line is kept.

- **From Manex:** the operations manager opens it from **Alima portal** in the sidebar and is signed in to the back office under their own name (the demo `manager` appears as *Opérations Manex*). The badge and the Operations brief count Alima orders to confirm, payments to check, open problems and approvals. Alima back office staff (`grace`, `david`, or staff logins added in Manex) go straight to the back office as themselves.
- **As an Alima shop:** signing in with a shop login (`AL-001` in the demo) opens the customer app as that shop, with the live "your rep is N stops away" card when the shop has a delivery rep. Signing out there also ends the Manex shop session. Shops hidden in Manex cannot sign in with their login, WhatsApp number or email.
- **Directly:** open <http://127.0.0.1:3000/alima.html>. Customers sign in with a sample shop's WhatsApp number and code `123456`; email sign-in uses `marie@tshibangu.test` / `Boutique2026!`. Back office accounts are `admin@alima.test` / `Alima2026!`, `grace@alima.test` / `Ventes2026!` and `david@alima.test` / `Finance2026!`, each with code `123456`.

The portal's data is kept by the demo server, so the customer app and the back office see the same orders, payments and messages in any window while the server runs. Each save names the version it was based on; if another window saved first, the newer data is loaded and the page asks the person to check and redo their last action. **Reset demo** in Manex also resets Alima, and Alima's own **Recommencer la démo** resets only Alima.

Alima limitations: like the prototype it came from, the portal's sign-in and its separation between customers run in the browser, and every visitor of `alima.html` receives the whole Alima dataset; a production build must move these checks and the data access to the server. WhatsApp, email, Zoho Books and Zoho Inventory are simulated. PDFs are built in the browser with jsPDF from cdnjs and the fonts come from Google Fonts, so both need an internet connection. The lines added for Manex (the rep card and sync messages) are in French and English only; the other languages show the French or English text until translated.

## How the demo works

The server keeps the fictional records and the demo clock in memory. The operations view can jump between times or play the clock; the rep and customer views read the same data. The intended walkthrough uses 12:00 for Joel and 13:00 for Robert, then the T-04 / MNX-2291 delivery. The CRM can open a customer's portal through a scoped view-as-client session. Messages, pipeline moves and check-ins are reflected across sessions while the server is running.

On Render, the demo starts and resets at 13:00 so the active Alima reps are visible on the map immediately. The local demo starts and resets at 07:55 for the original walkthrough. Rep locations are shown only during a simulated shift. Alima's fictional catalogue, shops and orders are seeded on startup and restored by demo reset.

The server API uses JSON:

- `POST /api/action` with `{ "type": "login", "role": "operations", "id": "manager", "pin": "1234" }` returns a session token. Roles are `operations`, `alima` (Alima back office), `rep`, `client`, and `shop`; `id` is the person's login ID.
- Operations-only management actions: `truck-save`, `client-save`, `rep-save`, `alima-shop-save` (each adds when no `id` is given; `createLogin: true` also returns a new login and PIN), `record-hide` and `alima-shop-hide`, and for logins `account-create`, `account-bulk`, `account-reset-pin` and `account-active`. The operations state includes `accounts` (without PINs), `hidden` records, `alimaShops` and `alimaRevenue`.
- `GET /api/state?token=...` returns the operations state, or a rep-scoped state for a rep session.
- `GET /api/portal?token=...` returns only that customer account and its orders and associated trucks, or the shop view.
- `GET /api/alima` returns `{version, state}` for the Alima portal (`?since=N` answers 204 when nothing changed). `PUT /api/alima` with `{base, state}` saves it, or answers 409 with the newer state when `base` is out of date. The `alima-sso` action tells the portal who an operations or shop session becomes there.
- Other `POST /api/action` requests include the token. The demo supports `clock`, `reset`, `ping`, `reply`, `clock-in`, `clock-out`, `check-in`, `pipeline`, `language`, and operations-only `view-as-client`. A check-in needs a stop ID and coordinates within 75 metres of the stop.

## POC limitations

This is a local prototype, not a production deployment. State, logins, audit records and sessions are lost on restart; demo resets discard changes. PINs are per person and hashed, with a lock after five wrong PINs, but they are short, sessions have no expiry, there is no encrypted transport, and the server is not hardened for untrusted networks. Use a proper identity provider, authorization, durable audit storage, HTTPS and a security review before exposing any version externally or using real customer data.

Positions, routes, history, orders, financial figures and clock-driven activity are simulated. A browser may provide a location when clocking in or checking in, but this is not continuous background tracking. There is no live Business Central, WhatsApp, routing, payment, document storage or offline sync integration. Geofences here are illustrative and require real-world GPS testing. Real data, workflows, route accuracy and financial reconciliation need validation with Manex after the NDA and discovery.

The map route is illustrative rather than road-routed and markers do not yet move along roads. The sample has five stops per rep rather than the full planned shop and visit history. Several reports and stock figures are illustrative; financial statements are generated demo documents rather than reconciled accounting records. The full set of six staff roles and the requested hosted, password-protected, phone-accessible demo are not implemented.
