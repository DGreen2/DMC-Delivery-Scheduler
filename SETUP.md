# DMC Delivery Scheduler - setup

Same architecture as the FLI Asset Tracker: a single `index.html` (hosted on GitHub Pages or a Cloud Storage bucket),
plus an Apps Script (`Code.gs`) bound to a Google Sheet. No compute resources, no Google sign-in for users.

## Try it first (demo mode)
Open the page with `?demo` on the end of the address (or open `index.html` with `SCRIPT_URL` blank). Data is fake and
stays in the browser. Passcodes: admin = `admin`, drivers = `1111`, `2222`, `3333`, `4444`, `5555`.
`sample-deliveries.csv` is a 40-delivery test file.

## Go live
1. Create a new Google Sheet (e.g. "DMC Delivery Scheduler").
2. **Extensions > Apps Script**, replace the contents with `Code.gs`, **Save**.
3. **Project Settings > Script Properties > Add**: `ADMIN_PASSCODE` = your admin passcode.
4. **Deploy > New deployment > Web app**: Execute as **Me**, Who has access **Anyone**. Authorize, copy the `/exec` URL.
5. Paste the URL into `LIVE_URL` near the top of the script in `index.html`.
6. Publish `index.html` (GitHub Pages: commit and push; bucket: `gcloud storage cp`).
7. Open the site > Admin Login > **Settings**: add your drivers (name + passcode), and set the store's exact street
   address (click **Locate address**), then **Save settings**. Drivers with a blank passcode cannot log in.

## Updating `Code.gs` later
Paste it in, **Save**, then **Deploy > Manage deployments > pencil icon > Version: New version > Deploy**.
The `/exec` URL stays the same. When the changelog says `Code.gs` changed, deploy the script and publish the page together;
a page that is newer than the script shows "The Google Sheet script is out of date" until you deploy.

## Drivers and days
- The **Drivers** tab in the Sheet is the master list (Driver ID, Name, Passcode, Active) with one `Day: <name>` column per
  delivery day marking who works that day. Edit it from the app (Settings > Drivers) or directly in the Sheet.
- Untick **Active** instead of deleting a driver, so old days still show their name.
- Each driver can have an availability window for the day (from / until) in the same dialog; auto-assign respects it. In the Sheet it is stored in that driver's `Day:` cell as `11:00-`, `-15:00` or `11:00-15:00` (`1` = all day).
- Choose who works a day when importing (the list is pre-ticked from the last day) or later with
  **Edit drivers for this day** on the Stops tab. Auto-assign and the home-page driver list use only those drivers.

## Using it
- **Import CSV**: pick the file, name the day's tab (e.g. `2026-12-24`), check the column matching and the drivers,
  import. Pickups are skipped. Addresses are located automatically (about 1 second each).
  "Make active day" controls what drivers see.
- **Auto-assign drivers**: builds runs of up to 3 orders per driver using real drive times. Fix anything by hand with the
  driver dropdown (that locks the stop), then re-run with "keep each stop on its current driver" to rebuild runs and ETAs.
- Red ETAs are stops that will arrive later than the allowed window; if there are many, add a driver or shorten stop times.
- Each day is its own tab in the Sheet, so history is kept. **Settings > Delete day** removes one.

## Notes
- OSRM public server and OpenStreetMap geocoding are free but have no uptime guarantee and ask for light use; fine at ~40 stops.
- Passcodes (admin in Script Properties, drivers in the Drivers tab) are sent with every request. Treat them as a
  convenience lock, not strong security. Anyone who can open the Sheet can see the driver passcodes.
