# DMC Delivery Scheduler

A small web app for planning and tracking a busy day of catering deliveries (about 40 stops, a handful of drivers).
It runs entirely in the browser, with a Google Sheet as the database and a Google Apps Script as the backend, so
there is no server to pay for or maintain.

**Try it with fake data:** open the site with `?demo` on the end of the address (for example
`https://dmc.djgreen.org/?demo`). Demo data lives only in your browser. Demo passcodes: admin = `admin`,
drivers = `1111`, `2222`, `3333`, `4444`, `5555`. The sample file [`sample-deliveries.csv`](sample-deliveries.csv)
has 40 made-up deliveries you can import.

## What it does

**Admin**
- Imports the day's invoices from a CSV (pickups are skipped), with automatic column matching.
- One Sheet tab per delivery day; choose which day is *active* (what drivers see).
- Sort the stop list by time, town, driver or customer; filter and search.
- Finds each address on the map (OpenStreetMap) and shows every stop on a map, filterable by driver and run, with real road routes.
- **Auto-assign:** splits stops among that day's drivers in runs of up to each driver's own capacity (default 3, set per driver per day), using real drive times, a
  "30 minutes early / 15 minutes late" window per delivery, per-stop time (hot food can take longer), and reload time at the store.
  Hand-assign any stop (it locks) and re-run to keep your choices.
- Schedule view with live status: which runs are out and which stops are delivered.
- A master list of drivers, with a separate roster for each day.

**Drivers** (phone friendly)
- Sign in with a personal passcode and see only their own stops, in order: Run A, Run B, ... with stop codes A1, A2, B1, ...
- Time, ETA, customer, address, hot or cold, pre-paid or collect, advance tip, notes, tap-to-call.
- One **Directions** button (opens the phone's map app), **Out - left the store** per run, **Delivered** per stop, with undo for both.

## How it is built

| Piece | What it is |
|---|---|
| [`index.html`](index.html) | The whole front end: plain HTML, CSS and JavaScript in one file. [Leaflet](https://leafletjs.com/) draws maps. |
| [`Code.gs`](Code.gs) | Google Apps Script bound to a Google Sheet. Checks a passcode on every request and reads and writes the Sheet. |
| Google Sheet | The database: a `Drivers` tab plus one tab per delivery day. |
| Hosting | GitHub Pages (or any static host or Cloud Storage bucket). |
| Routing and geocoding | [OSRM](https://project-osrm.org/) public server for drive times and [Nominatim](https://nominatim.org/) for addresses. Both are free, with no API keys. |

The auto-assign step is an ordinary optimization (simulated annealing) running in the browser. It does not use AI or a paid service.

## Setting it up

See [`SETUP.md`](SETUP.md) for the step-by-step: create the Sheet, paste in `Code.gs`, set the admin passcode,
deploy it as a web app, put the web app URL in `index.html`, and publish the page. Every release is logged in
[`CHANGELOG.md`](CHANGELOG.md), including whether `Code.gs` changed and needs a new deployment.

## Privacy and security notes

- **Customer data never goes in this repository.** The `.gitignore` excludes CSV and Excel files (except the fake sample).
  Real deliveries live only in your own Google Sheet.
- The web app URL in `index.html` is useless without a passcode.
- Passcodes are simple shared codes sent with each request, and driver passcodes are stored in the Sheet's `Drivers` tab.
  They are a convenience lock, not strong security. Share the Sheet only with people who should see customer details.

## Credits

Map data (c) [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
