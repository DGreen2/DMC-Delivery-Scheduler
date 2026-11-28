# DMC Delivery Scheduler - Changelog

The version shows on the sign-in screen, in the admin and driver headers, and in the browser tab title.
It is set by `APP_VERSION` near the top of the script in `index.html`. Any change to `Code.gs` is noted here
and needs a new Apps Script deployment version.

## v1.2 - 2026-11-27
- Import: pickups in the CSV are skipped; only deliveries are imported. The import dialog shows how many were skipped.
- `Code.gs` unchanged.

## v1.1 - 2026-11-27
- Import: recognizes the real QuickBooks export headers (`Del/PU`, `Paid/Collect`, `Pre-tip`, separate `Town`).
- Import: the town column is added to the address for geocoding (even when the street name contains the town name).
- Import: addresses with no state get ", NY" added; "Collect $45" keeps its amount.
- `Code.gs` unchanged.

## v1.0 - 2026-11-27
- First release: admin and per-driver passcode logins, CSV import into a per-day Sheet tab, active day,
  stops table (sort by time/town/driver), Leaflet map, auto-assign (3 orders per run, OSRM drive times),
  driver phone view (Out / Delivered, directions, pre-paid/collect, advance tip).
- `Code.gs` v1.0 (deploy as a Web app, Execute as Me, access Anyone).
