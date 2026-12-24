# DMC Delivery Scheduler - Admin Guide

This guide is for the office staff who plan each delivery day. It covers signing in, creating a day, choosing drivers, assigning stops and watching progress. Drivers have their own separate guide.

**Want to practice first?** Add `?demo` to the end of the web address. Demo mode uses fake data that lives only in your browser. Demo admin passcode: `admin`.

---


## Signing in
1. Open the site and tap **Admin Login**.
2. Enter the admin passcode and tap **Sign in**.

You stay signed in on that device until you tap **Log out** (top right). The **Full screen** button next to it is handy on a desktop.

## The screen at a glance
- **Day picker** (top left) - choose which delivery day you are looking at. Every day is its own tab in the Google Sheet.
- **ACTIVE DAY badge** - shows when the day you are viewing is the one drivers see. If it is not active, a **Make active day** button appears.
- **Refresh** - reloads from the Sheet. The page also checks for changes every 8 seconds and updates itself when something changed, for example when a driver marks a stop delivered (except on Settings, so you don't lose what you're typing). While a save is running a spinner covers the page; wait for it to disappear.
- **Tabs:** Stops, Schedule, Map, Settings.
- **Spinner:** whenever the page is saving or loading from the Google Sheet, a "Saving..." or "Loading..." spinner covers the screen and clicks are paused. Wait for it to disappear: that means the change is done. It can take a few seconds.
- **Popups** close only with the **x** at the top right or the **Esc** key. Clicking outside a popup does nothing, so you will not lose what you typed.

## A typical day, start to finish
1. **Create the day** - import a CSV (big days) or create an empty day (small days).
2. **Check who is working** - set the day's drivers and when each is available.
3. **Locate addresses** so every stop has a map position.
4. **Auto-assign drivers** to split the stops into runs.
5. **Review and tweak** on the Stops, Schedule and Map tabs.
6. **Make it the active day** so drivers can see it.
7. **Watch progress** on the Schedule tab as drivers mark runs Out and stops Delivered.

## Step 1a - Create a day from a CSV
On the **Stops** tab tap **Import CSV**, then:
1. Choose the invoice export file. (In demo mode you can also use the sample data.)
2. Check the **column matching**. The app guesses which column is which (it recognizes the QuickBooks export headers).
   If a guess is wrong, pick the right column from the drop-down. A preview of the first rows is shown.
3. Set the **name for the day**. It is pre-filled from the CSV file name (without `.csv`); change it if you like (for example `2026-12-24`). This becomes the Sheet tab name.
4. Tick the **drivers working this day**. No one is pre-ticked, so you choose each time. Set their available hours (leave blank for no restriction) and their **Capacity per run** (how many orders they can take at once).
5. Leave **Locate addresses on the map after importing** ticked (it takes about 1 second per address).
6. Tick **Make this the active day** if drivers should see it right away.
7. Tap **Import**.

Notes:
- **Pickups are skipped.** Only deliveries are imported; the dialog tells you how many pickups were left out.
- Addresses with no state get ", NY" added, and the town column is added to the address.
- If you import using a name that already exists, you are asked whether to **replace** that day's stops.

## Step 1b - Create an empty day (small days)
For a day with just a couple of deliveries, skip the CSV:
1. Go to **Settings** and tap **+ New empty day**.
2. Enter the day's name, tick the drivers working, and choose whether to make it the active day.
3. Tap **Create day**. You land on the Stops tab with an empty list.
4. Tap **+ Add stop** for each delivery (see "Adding and editing a stop" below).

A day name that already exists is refused.

## Step 2 - Who is working this day
Drivers are a master list (set up under Settings), and **each day has its own roster**.
On the Stops tab, tap **Edit drivers for this day**:
- Tick each driver who is working.
- Optionally set **Available from** and **Until**. Ticking a driver pre-fills "from 8:00 AM" with no end time.
  Auto-assign will not send a driver out before their "from" time and wants them back at the store by their "until" time.
  Clear a box to leave that side open.
- Set **Capacity per run**: how many orders that driver's car holds in one run. Ticking a driver pre-fills 3 (the default from
  Settings); change it for a driver with a bigger or smaller vehicle. Auto-assign never gives that driver a run longer than this.
  It is set per driver **per day**, so a driver can carry 4 on one day and 2 on another.
- Tap **Save**.

The drivers working the day show as coloured badges above the stop list, with their availability window and orders per run (for example "Quinn (from 8:00 AM, 4/run)").

## The Stops tab
The main working list. Each row shows time, invoice, customer and phone, address, hot/cold and minutes at stop,
paid/collect and tip, driver, run and stop number, ETA and status.

**Buttons across the top**
| Button | What it does |
|---|---|
| Import CSV | Creates or replaces a day from a file. |
| + Add stop | Adds one stop by hand to the current day. |
| Locate addresses (n) | Finds map positions for stops that don't have one. The number is how many are missing. |
| Auto-assign drivers | Splits the deliveries among the day's drivers (see below). |
| Clear assignments | Removes every driver, run and ETA for the day (asks first). |

**Sort, filter and search** - sort by Time, Town, Driver/run or Customer; show all stops, deliveries or pickups; filter by driver
or Unassigned; search by customer, address, invoice, town or phone.

**Summary line** - counts of deliveries, pickups, unassigned, not located and delivered.

**Warnings to watch for**
- A row highlighted with **not located** needs an address lookup (use **Locate addresses**, or edit the stop).
- A red **+N min** under the ETA means that stop will arrive later than your allowed lateness.
- A yellow notice about stops assigned by hand with no run/ETA: run Auto-assign and choose to keep stops on their current driver.
- A notice about stops assigned to a driver no longer on the day's list: reassign them or add the driver back.

## Adding and editing a stop
Tap **+ Add stop**, or **Edit** on any row. Fields: type (Delivery/Pickup), time, invoice #, customer, phone,
address (with a **Locate** button), town, lat/lng, food (Hot/Cold), prepaid/collect, advance tip, minutes at stop,
driver, status and notes. **Delete** (when editing) removes the stop after a confirmation.

Tips:
- Leave **Minutes at stop** blank to use your default (hot food uses the longer hot-food time).
- If you change an address, the old map position is cleared so it gets located again.
- After adding a delivery by hand, tap **Locate addresses** so it has a place on the map and can be auto-assigned.
- Pickups cannot be given a driver.

## Assigning drivers
**By hand:** use the driver drop-down on a row. A hand-assigned stop is **locked**: its button turns blue and says **🔒 Locked**. Auto-assign leaves it with that driver.
Click **🔒 Locked** to unlock it, or **🔓 Lock** to lock any assigned stop.

**Automatically:** tap **Auto-assign drivers**. It splits the deliveries among that day's drivers in runs (up to each
driver's own **Capacity per run** limit), using real drive times, your early/late window, minutes at each stop, reload
time at the store, and each driver's availability. Only stops that have both a **location** and a **time** can be assigned.
Two options:
- **Keep stops I assigned by hand (🔒) on their driver** - re-running respects your locks.
- **Only rebuild runs/order - keep every stop on its current driver** - use this after hand-assigning to get runs and ETAs without changing who drives what.

When it finishes it switches to the Schedule tab and tells you how many stops will arrive later than the allowed window.
You can run it as many times as you like.

## The Schedule tab
One card per driver, with a line showing when they **start** (leave the store for their first run) and roughly when they
**end** (the last delivery's ETA plus its time at the stop; the drive back is not included). Below that are their lettered runs
(Run A, Run B...). Each run shows when to leave the store, and each stop shows its code (A1, A2, B1...), requested time, ETA,
hot/cold, **PAID** or **COLLECT $amount**, and customer. Start and end times appear once auto-assign has run. Live status shows **OUT** with the time a run left,
**DELIVERED** with the time of delivery, and totals for delivered, out now and waiting. Unassigned stops are listed at the bottom.

**Printing:** **Print full schedule** prints every driver's card together. **Print each driver (1 page each)** prints one page
per driver, headed with the day name, ready to hand out. (Unassigned stops are left off the per-driver pages.)

## The Map tab
Every located delivery as a pin (colour = driver, label = stop code), with the store marked **DMC**.
- Pick **All stops**, **Unassigned only** or a single driver. Choosing a driver adds a second drop-down to pick one of their runs.
- Tick **Show routes** to draw the road route for each run.
- Tap a pin for the customer, time, address, driver and run.

## The Settings tab
- **Drivers** - the master list. For each driver: name, passcode (blank means they can't sign in) and **Active**.
  Use **+ Add driver** for new people. **Untick Active instead of deleting** a driver, so old days keep their names.
  Renaming a driver updates every day.
- **Store** - name and address of the start/return point, with a **Locate address** button for its latitude/longitude.
- **Scheduling** - default orders per run (used to pre-fill each driver's **Capacity per run** box), minutes per stop (cold and hot), how early/late is acceptable, traffic factor
  (multiplies map drive times), reload time at the store, and earliest departure.
- **Admin passcode** - type a new one (at least 4 characters) to change it, or leave blank to keep the current one.
- **Save settings** - saves drivers, store, scheduling and passcode. Remember to tap it.
- **+ New empty day** - see Step 1b.
- **Rename day** - opens a popup, pre-filled with the current name, to rename the selected day. Its stops, drivers and active-day status carry over.
- **Delete day** - permanently deletes the selected day and all its stops (asks first; this cannot be undone).

Existing stops keep the "minutes at stop" they were imported with; new scheduling settings apply to future imports and runs of auto-assign.

## Choosing what drivers see
Drivers only see the **active day**. To switch, select a day and tap **Make active day**. Do this when the day is ready.

---

### Quick reference

| I want to... | Where |
|---|---|
| Start a big day from an invoice file | Stops > Import CSV |
| Start a small day by hand | Settings > + New empty day, then Stops > + Add stop |
| Choose who is working and when | Stops > Edit drivers for this day |
| Add a new driver | Settings > Drivers > + Add driver > Save settings |
| Split stops into runs | Stops > Auto-assign drivers |
| Set a driver's car capacity for a day | Stops > Edit drivers for this day > Capacity per run |
| Let drivers see a day | Day picker > Make active day |
| See who has delivered what | Schedule tab |
