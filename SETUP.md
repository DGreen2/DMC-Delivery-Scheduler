# DMC Delivery Scheduler - setup

Same architecture as the FLI Asset Tracker: a single `index.html` in a Cloud Storage bucket, plus an Apps Script
(`Code.gs`) bound to a Google Sheet. No compute resources, no Google sign-in for users.

## Try it first (demo mode)
Open `index.html` through any static server with `SCRIPT_URL` left blank. Data is fake and stays in the browser.
Passcodes: admin = `admin`, drivers = `1111`, `2222`, `3333`, `4444`, `5555`. `sample-deliveries.csv` is a 40-delivery test file.

## Go live
1. Create a new Google Sheet (e.g. "DMC Delivery Scheduler").
2. **Extensions > Apps Script**, replace the contents with `Code.gs`, **Save**.
3. **Project Settings > Script Properties > Add**: `ADMIN_PASSCODE` = your admin passcode.
4. **Deploy > New deployment > Web app**: Execute as **Me**, Who has access **Anyone**. Authorize, copy the `/exec` URL.
5. Paste the URL into `SCRIPT_URL` near the top of the script in `index.html`.
6. Upload `index.html` to the bucket the same way as the other apps (see `FLI-Asset-Tracker/HOSTING.md`).
7. Open the site > Admin Login > **Settings**: set driver names and passcodes, and the store's exact street address
   (click **Locate address**), then **Save settings**. Drivers with a blank passcode cannot log in.

Changing `Code.gs` later: paste it in, **Deploy > Manage deployments > Edit > New version**.

## Using it
- **Import CSV**: pick the file, name the day's tab (e.g. `2026-12-24`), check the column matching, import. Addresses are
  located automatically (about 1 second each). "Make active day" controls what drivers see.
- **Auto-assign drivers**: builds runs of up to 3 orders per driver using real drive times. Fix anything by hand with the
  driver dropdown (that locks the stop), then re-run with "keep each stop on its current driver" to rebuild runs and ETAs.
- Red ETAs are stops that will arrive later than the allowed window; if there are many, add a driver or shorten stop times.
- Each day is its own tab in the Sheet, so history is kept. **Settings > Delete day** removes one.

## Notes
- OSRM public server and OpenStreetMap geocoding are free but have no uptime guarantee and ask for light use; fine at ~40 stops.
- Passcodes are stored in Script Properties and sent with every request. Treat them as a convenience lock, not strong security.
