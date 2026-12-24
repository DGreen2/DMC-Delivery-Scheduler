# DMC Delivery Scheduler - Changelog

The version shows on the sign-in screen, in the admin and driver headers, and in the browser tab title.
It is set by `APP_VERSION` near the top of the script in `index.html`. Any change to `Code.gs` is noted here
and needs a new Apps Script deployment version.

## v1.13 - 2026-12-24
- **Faster and cheaper polling.** Each page now asks the server a tiny "anything changed?" question every 8 seconds
  (it used to reload everything every 20 seconds) and only does a full load when something changed, so a driver's
  Delivered shows up on the admin screen within about 8 seconds.
- **Driver taps feel instant.** Delivered, Undo, "Out - left DMC" and "Undo Out" update the screen immediately and save in
  the background, in order, with a small "Saving..." tag. If a save fails you get a message and the screen goes back to what
  the server has. "Undo Out" now saves all its stops in one call instead of one call each.
- **Less work per call in `Code.gs`:** reads (login, load, info) no longer wait for the script lock and use a cache for the
  drivers, settings, list of days and admin passcode; saves write only the changed rows instead of the whole day; fewer
  repeated Sheet reads. Editing the Sheet by hand clears the cache automatically (`onEdit`); a brand-new tab added by hand
  can take up to 30 minutes to appear in the day list. Stop-only changes (Delivered, Out, editing or assigning stops) keep
  the cache, so the next load stays fast. Those changes also use the cache themselves, and each call fetches the cache in one round trip.
- **Timing log.** Settings > **API timing** shows, per action, the time you waited, the time spent inside Apps Script and the
  time spent waiting for the lock. The same numbers are printed in the browser console and, for the script side, in the
  Apps Script **Executions** page.
- **`Code.gs` changed (API version 6): deploy a new version.** Until then the page shows
  "The Google Sheet script is out of date". No new columns.

## v1.12 - 2026-12-23
- **Import CSV popup:** the day name is pre-filled from the file name (without `.csv`); no drivers are pre-ticked any more,
  with a grey note explaining the driver section; the third column is now called **Capacity per run**.

## v1.11 - 2026-12-23
- **Spinner while the server works.** Every save, update, lock, status change, load or refresh that talks to the Google Sheet
  now shows a "Saving..." / "Loading..." spinner over the page and blocks clicks until the reply arrives, so you know
  when it is really done and can't double-click. It appears after a fraction of a second so quick replies don't flicker.
  The automatic 20-second background refresh stays silent. Front end only: no `Code.gs` change.
- **Popups only close with the X (top right) or the Esc key.** Clicking outside a popup no longer closes it, so nothing
  typed in is lost by a stray click (e.g. beside the scroll bar in older browsers like AOL Desktop Gold).

## v1.10 - 2026-12-23
- **Schedule tab printing:** **Print full schedule** (as before) and **Print each driver (1 page each)**, which prints
  one page per driver with the day name on top (unassigned stops are left out of that version).
- **Orders per run is now per driver, per day.** In **Edit drivers for this day** (and the import / new-day dialogs) each
  ticked driver has a **Per run** box (default is the Settings value, 3). Auto-assign uses each driver's own limit, and the
  driver badges on the Stops tab show it, e.g. "Quinn (from 8:00 AM, 4/run)". The Settings value is now just the default.
- **`Code.gs` changed (API version 5): deploy a new version.** No new columns: the capacity rides in the existing
  `Day: <name>` cell as a `|N` suffix (e.g. `08:00-|4`), so old days keep working.

## v1.9 - 2026-12-23
- **Rename day.** Settings has a **Rename day** button: a popup asks for the new name, pre-filled with the current one.
  Renaming renames the Sheet tab and the day's column on the Drivers tab, and keeps it the active day if it was.
- **`Code.gs` changed (API version 4): deploy a new version.** Until then the page shows
  "The Google Sheet script is out of date".

## v1.8 - 2026-12-23
- **Schedule tab:** each driver's card now shows when they **start** (leave DMC for their first run) and roughly when
  they **end** (the last delivery's ETA plus its time at the stop; the drive back to the store is not included).
- **Schedule tab:** each stop shows **PAID** or **COLLECT $amount**.
- `Code.gs` unchanged.

## v1.7 - 2026-12-23
- **New empty day.** Settings has a **+ New empty day** button: name the day, choose its drivers and whether it is
  the active day, and it is created with no stops, ready for **+ Add stop**. No CSV needed for small days.
- **Easier-to-see locks.** On the Stops tab a locked stop now has a blue "🔒 Locked" button; unlocked stops show a plain grey "🔓 Lock" button.
- Added `USER-GUIDE.md` (admin and driver guides).
- `Code.gs` unchanged (uses the existing import action with an empty stop list).

## v1.6 - 2026-12-22
- **Driver availability.** In **Edit drivers for this day** (and the import dialog) each ticked driver now has optional
  **Available from** and **Until** times. Auto-assign won't send a driver out before their "from" time and wants them
  back at the store by their "until" time; blank means all day.
- The driver badges on the Stops tab show the window, e.g. "Driver 2 (from 11:00 AM)".
- **`Code.gs` changed (API version 3): deploy a new version.** No new columns: the existing `Day: <name>` cell for a driver holds
  `1` (all day) or a range like `11:00-` / `11:00-15:00` / `-15:00`, so old days keep working. The page shows
  "The Google Sheet script is out of date" until the new script is deployed.

## v1.5.2 - 2026-11-27
- Settings: tighter spacing under the Store, Scheduling and Admin passcode headings.
- `Code.gs` unchanged.

## v1.5.1 - 2026-11-27
- Settings: store Name and Address fields are wider and sit side by side; Latitude and Longitude share the next line.
- `Code.gs` unchanged.

## v1.5 - 2026-11-27
- **Drivers are now people with their own list, and each day has its own roster.** New **Drivers** tab in the Sheet
  (Driver ID, Name, Passcode, Active, plus a "Day: <name>" column per day). Renaming a driver updates every day;
  who works a day is chosen per day and never changes other days.
- Admin: Settings > Drivers (add / rename / passcode / Active). **Edit drivers for this day** on the Stops tab.
  The import dialog has a driver checklist, pre-ticked from the last day's drivers.
- Auto-assign uses only the drivers working that day; the home-page driver list shows only the active day's drivers.
- Stops now save a stable driver ID (existing 1-5 keep working).
- **`Code.gs` changed (API version 2): deploy a new version.** The first request after deploying creates the Drivers tab
  from your existing driver names and passcodes, ticks them for every existing day, and removes the old
  `DRIVER_n_PASSCODE` script properties. The page shows a clear message if it ever meets an older script.

## v1.4 - 2026-11-27
- Admin map: choosing a single driver adds a second dropdown (All runs / Run A / Run B / ...). Pins and the
  "Show routes" lines follow both dropdowns, so you can view one driver's single run.
- `Code.gs` unchanged.

## v1.3 - 2026-11-27
- Driver: one **Directions** button per stop. On Android it opens the phone's default map app; elsewhere it asks
  Google or Apple Maps once and can remember the choice (change it from the button at the bottom of the list).
- Driver: the run's **Out - left DMC** button becomes **Undo Out** once every stop in the run is out.
- Runs are now lettered (Run A, B, C) and map pins / stop badges read A1, A2, A3, B1, ... (run letter + stop number).
- Admin Schedule tab shows each stop's status (Out / Delivered with the time), each run's status, and delivered/out totals.
  Admin pages refresh every 20 seconds.
- Add `?demo` to the page address for a practice mode with fake data (separate from the live Sheet).
- Fix: the driver's Map tab failed to draw (pin popups needed admin-only settings). Present since v1.0.
- `Code.gs` unchanged.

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
