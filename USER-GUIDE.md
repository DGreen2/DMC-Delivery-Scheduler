# DMC Delivery Scheduler - User Guide

This guide covers the two ways to sign in: **Admin** (the office, who plan the day) and **Driver** (who deliver it).
The version number shows on the sign-in screen and in the header of every page.

**Want to practice first?** Add `?demo` to the end of the web address. Demo mode uses fake data that lives only in
your browser. Demo passcodes: admin = `admin`, drivers = `1111`, `2222`, `3333`, `4444`, `5555`.

---

## Part 1 - Admin guide

### Signing in
1. Open the site and tap **Admin Login**.
2. Enter the admin passcode and tap **Sign in**.

You stay signed in on that device until you tap **Log out** (top right). The **Full screen** button next to it is handy on a desktop.

### The screen at a glance
- **Day picker** (top left) - choose which delivery day you are looking at. Every day is its own tab in the Google Sheet.
- **ACTIVE DAY badge** - shows when the day you are viewing is the one drivers see. If it is not active, a **Make active day** button appears.
- **Refresh** - reloads from the Sheet. The page also refreshes itself every 20 seconds (except on Settings, so you don't lose what you're typing).
- **Tabs:** Stops, Schedule, Map, Settings.

### A typical day, start to finish
1. **Create the day** - import a CSV (big days) or create an empty day (small days).
2. **Check who is working** - set the day's drivers and when each is available.
3. **Locate addresses** so every stop has a map position.
4. **Auto-assign drivers** to split the stops into runs.
5. **Review and tweak** on the Stops, Schedule and Map tabs.
6. **Make it the active day** so drivers can see it.
7. **Watch progress** on the Schedule tab as drivers mark runs Out and stops Delivered.

### Step 1a - Create a day from a CSV
On the **Stops** tab tap **Import CSV**, then:
1. Choose the invoice export file. (In demo mode you can also use the sample data.)
2. Check the **column matching**. The app guesses which column is which (it recognizes the QuickBooks export headers).
   If a guess is wrong, pick the right column from the drop-down. A preview of the first rows is shown.
3. Set the **name for the day** (defaults to today's date, e.g. `2026-12-24`). This becomes the Sheet tab name.
4. Tick the **drivers working this day** (pre-ticked from the previous day) and optionally set their availability.
5. Leave **Locate addresses on the map after importing** ticked (it takes about 1 second per address).
6. Tick **Make this the active day** if drivers should see it right away.
7. Tap **Import**.

Notes:
- **Pickups are skipped.** Only deliveries are imported; the dialog tells you how many pickups were left out.
- Addresses with no state get ", NY" added, and the town column is added to the address.
- If you import using a name that already exists, you are asked whether to **replace** that day's stops.

### Step 1b - Create an empty day (small days)
For a day with just a couple of deliveries, skip the CSV:
1. Go to **Settings** and tap **+ New empty day**.
2. Enter the day's name, tick the drivers working, and choose whether to make it the active day.
3. Tap **Create day**. You land on the Stops tab with an empty list.
4. Tap **+ Add stop** for each delivery (see "Adding and editing a stop" below).

A day name that already exists is refused.

### Step 2 - Who is working this day
Drivers are a master list (set up under Settings), and **each day has its own roster**.
On the Stops tab, tap **Edit drivers for this day**:
- Tick each driver who is working.
- Optionally set **Available from** and **Until**. Ticking a driver pre-fills "from 8:00 AM" with no end time.
  Auto-assign will not send a driver out before their "from" time and wants them back at the store by their "until" time.
  Clear a box to leave that side open.
- Tap **Save**.

The drivers working the day show as coloured badges above the stop list, with their availability window.

### The Stops tab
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

### Adding and editing a stop
Tap **+ Add stop**, or **Edit** on any row. Fields: type (Delivery/Pickup), time, invoice #, customer, phone,
address (with a **Locate** button), town, lat/lng, food (Hot/Cold), prepaid/collect, advance tip, minutes at stop,
driver, status and notes. **Delete** (when editing) removes the stop after a confirmation.

Tips:
- Leave **Minutes at stop** blank to use your default (hot food uses the longer hot-food time).
- If you change an address, the old map position is cleared so it gets located again.
- After adding a delivery by hand, tap **Locate addresses** so it has a place on the map and can be auto-assigned.
- Pickups cannot be given a driver.

### Assigning drivers
**By hand:** use the driver drop-down on a row. A hand-assigned stop is **locked** (🔒) so auto-assign leaves it with that driver.
Click the lock to unlock it.

**Automatically:** tap **Auto-assign drivers**. It splits the deliveries among that day's drivers in runs (up to the
"orders per run" setting, 3 by default), using real drive times, your early/late window, minutes at each stop, reload
time at the store, and each driver's availability. Only stops that have both a **location** and a **time** can be assigned.
Two options:
- **Keep stops I assigned by hand (🔒) on their driver** - re-running respects your locks.
- **Only rebuild runs/order - keep every stop on its current driver** - use this after hand-assigning to get runs and ETAs without changing who drives what.

When it finishes it switches to the Schedule tab and tells you how many stops will arrive later than the allowed window.
You can run it as many times as you like.

### The Schedule tab
One card per driver, split into lettered runs (Run A, Run B...). Each run shows when to leave the store, and each stop
shows its code (A1, A2, B1...), requested time, ETA, hot/cold and customer. Live status shows **OUT** with the time a run left,
**DELIVERED** with the time of delivery, and totals for delivered, out now and waiting. Unassigned stops are listed at the bottom.
Tap **Print** for a paper copy.

### The Map tab
Every located delivery as a pin (colour = driver, label = stop code), with the store marked **DMC**.
- Pick **All stops**, **Unassigned only** or a single driver. Choosing a driver adds a second drop-down to pick one of their runs.
- Tick **Show routes** to draw the road route for each run.
- Tap a pin for the customer, time, address, driver and run.

### The Settings tab
- **Drivers** - the master list. For each driver: name, passcode (blank means they can't sign in) and **Active**.
  Use **+ Add driver** for new people. **Untick Active instead of deleting** a driver, so old days keep their names.
  Renaming a driver updates every day.
- **Store** - name and address of the start/return point, with a **Locate address** button for its latitude/longitude.
- **Scheduling** - orders per run, minutes per stop (cold and hot), how early/late is acceptable, traffic factor
  (multiplies map drive times), reload time at the store, and earliest departure.
- **Admin passcode** - type a new one (at least 4 characters) to change it, or leave blank to keep the current one.
- **Save settings** - saves drivers, store, scheduling and passcode. Remember to tap it.
- **+ New empty day** - see Step 1b.
- **Delete day** - permanently deletes the selected day and all its stops (asks first; this cannot be undone).

Existing stops keep the "minutes at stop" they were imported with; new scheduling settings apply to future imports and runs of auto-assign.

### Choosing what drivers see
Drivers only see the **active day**. To switch, select a day and tap **Make active day**. Do this when the day is ready.

---

## Part 2 - Driver guide

### Signing in
1. Open the site on your phone and tap **Driver Login**.
2. Pick **your name** from the list and enter **your personal passcode**, then tap **Sign in**.

If your name isn't listed, you are not on today's list: ask the office. If the passcode is rejected, ask the office to check it.
You stay signed in on your phone until you tap **Log out**.

### Your screen
- Your name and the **day** are at the top. If it says "no active day", the office hasn't published the day yet.
- **Refresh** reloads your stops (it also refreshes on its own every 20 seconds). Use it if the office has changed something.
- Two tabs: **Stops** (your list) and **Map**.
- You only see **your own** stops.

### Your stops
Stops are grouped into **runs** (Run A, Run B...). Each stop has a code: the run letter plus its number, so **A1, A2, A3**, then **B1, B2**...
Do them in that order. The run header shows when to **leave DMC**.

Each stop card shows:
- The requested delivery **time** and your **ETA**.
- **HOT** or **COLD** food.
- Customer, invoice number and address.
- **PRE-PAID** (nothing to collect) or **COLLECT: $amount** (collect payment at the door).
- **ADVANCE TIP** if the customer has already tipped.
- Extra time needed at the stop, if more than usual, and any **notes** from the office (in orange).

### Doing a run
1. **Load the vehicle**, then tap **Out - left DMC** at the top of the run. All stops in that run show **OUT** and the office sees it live.
   Tapped by mistake? Tap **Undo Out** (available while the run's stops are still just "out").
2. For each stop, tap **Directions** to open your phone's map app.
   - On Android it opens your default map app.
   - On iPhone/other the first time, choose **Google Maps** or **Apple Maps** and leave "Remember my choice" ticked.
     To change it later, tap the "Directions open in... - change" button at the bottom of the list.
3. Need to call the customer? Tap **Call**.
4. After handing over the order, tap **Delivered**. The card greys out and shows **DELIVERED**.
   Tapped by mistake? Tap **Undo** to put it back to out.
5. **Whole run in Maps** (shown for runs with more than one stop) opens the entire run as one multi-stop route in Google Maps.

### The Map tab
Shows the store and all your stops as pins labelled with the stop codes (colour per run), with the route for each run.
Tap a pin for details and a **Directions** link.

### If something looks wrong
- **No deliveries assigned to you yet** - the office hasn't assigned your stops. Check back or tap **Refresh**.
- **A stop is under "Not yet scheduled"** - it was assigned to you but has no run or ETA yet. The office will sort it out.
- **A stop has the wrong address or details** - call the office; they can edit it and it will appear after a refresh.

---

## Quick reference

| I want to... | Who | Where |
|---|---|---|
| Start a big day from an invoice file | Admin | Stops > Import CSV |
| Start a small day by hand | Admin | Settings > + New empty day, then Stops > + Add stop |
| Choose who is working and when | Admin | Stops > Edit drivers for this day |
| Add a new driver | Admin | Settings > Drivers > + Add driver > Save settings |
| Split stops into runs | Admin | Stops > Auto-assign drivers |
| Let drivers see a day | Admin | Day picker > Make active day |
| See who has delivered what | Admin | Schedule tab |
| Leave the store | Driver | Out - left DMC (top of the run) |
| Finish a stop | Driver | Delivered (on the stop's card) |
