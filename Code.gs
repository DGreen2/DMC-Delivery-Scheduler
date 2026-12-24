/**
 * DMC Delivery Scheduler - Apps Script backend  (API version 6)
 *
 * Bound to a Google Sheet (Extensions > Apps Script). Tabs:
 *   Drivers   - the master list of drivers: Driver ID, Name, Passcode, Active, then one "Day: <name>" column per
 *               delivery day with a 1 for every driver working that day.
 *   <day>     - one tab per delivery day (named by the admin when importing, e.g. 2026-12-24).
 * Tabs whose A1 cell is not "ID" are ignored as days, so you can keep other tabs in the same file.
 *
 * Passcodes
 *   ADMIN_PASSCODE   Script Properties (Project Settings > Script Properties). Required.
 *   Driver passcodes live in the Drivers tab and are edited from the admin page > Settings (or in the Sheet).
 *
 * Other settings (capacity, depot, active day...) live in the SETTINGS script property and are edited from
 * the admin page.
 *
 * Speed (API v6)
 *   - Reads (info / login / load) take no lock and use CacheService for the slow-changing data (drivers, settings,
 *     list of days, admin passcode). Writes take the lock, bypass the cache and clear it when done.
 *   - Every write bumps a change counter ("ver"). The page polls the cheap "ping" action (no Sheet access) and only
 *     does a full load when the counter changed.
 *   - onEdit() bumps the counter when someone edits the Sheet by hand, so manual edits show up too.
 *   - Responses include ms (time spent in the script) and lockMs (time spent waiting for the lock).
 *
 * v2 migration: the first request after deploying this version creates the Drivers tab from the old
 * driver names (SETTINGS) and passcodes (DRIVER_n_PASSCODE properties), ticks them for every existing day,
 * and then removes the old DRIVER_n_PASSCODE properties.
 */

const API_VERSION = 6;
const READ_ACTIONS = { info: 1, login: 1, load: 1 };   // answered without the lock when the caches are warm
const NEED_LOCK = { needLock: true };                  // thrown by a lock-free read that has to hit the Sheet
const CACHE_TTL = 1800;                                // seconds; also cleared by writes that change drivers/settings/days and by manual edits
const CACHE_KEYS = ['drivers', 'settings', 'days', 'adminpass'];
const CTX = { held: false, nocache: false, authed: false, stopsOnly: false, pre: null, memo: {} };   // per-execution state
const DRIVERS_SHEET = 'Drivers';
const DRIVER_HEADERS = ['Driver ID', 'Name', 'Passcode', 'Active'];
const DAY_PREFIX = 'Day: ';
const LEGACY_NAMES = ['Driver 1', 'Driver 2', 'Driver 3', 'Driver 4', 'Driver 5'];

const FIELDS = ['id', 'invoice', 'type', 'time', 'address', 'town', 'customer', 'phone', 'food', 'prepaid', 'tip',
  'lat', 'lng', 'driver', 'run', 'seq', 'depart', 'eta', 'status', 'svc', 'locked', 'notes', 'outAt', 'doneAt'];
const HEADERS = ['ID', 'Invoice', 'Type', 'Time', 'Address', 'Town', 'Customer', 'Phone', 'Food', 'Prepaid', 'Tip',
  'Lat', 'Lng', 'Driver', 'Run', 'Seq', 'Depart', 'ETA', 'Status', 'Svc Min', 'Locked', 'Notes', 'Out At', 'Done At'];
const SYSTEM_FIELDS = { id: 1, outAt: 1, doneAt: 1 };

const DEFAULTS = {
  activeDay: '',
  depotName: 'Delicious Moments Catering',
  depotAddress: 'Merrick Rd, Baldwin, NY',   // set the exact street address in the admin Settings tab
  depotLat: 40.6565,
  depotLng: -73.609,
  capacity: 3,       // orders a driver can carry per run
  defaultSvc: 10,    // minutes at each stop (cold drop-off)
  hotSvc: 25,        // minutes at each stop (hot food / setup)
  earlyMin: 45,      // OK to arrive this many minutes before the delivery time
  lateMin: 15,       // OK to arrive this many minutes after
  traffic: 1.25,     // multiplier applied to OSRM free-flow drive times
  loadMin: 10,       // minutes to re-load at the store between runs
  dayStart: '08:00'  // earliest a driver can leave the store
};

function doGet() {
  return json_({ ok: true, message: 'DMC Delivery Scheduler API is running. Open the web page to use it.' });
}

function doPost(e) {
  const t0 = Date.now();
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }

  // Cheap change check: no auth, no lock, no Sheet access.
  if (req.action === 'ping') return json_({ ok: true, apiVersion: API_VERSION, ver: getVer_(true), ms: Date.now() - t0 });

  const isRead = !!READ_ACTIONS[req.action];
  let out = null, waited = 0;

  if (isRead) {   // lock-free attempt; falls through to the locked path if a cache is cold
    try {
      const v = getVer_();   // read the counter first: if a write lands mid-read the page just reloads once more
      out = handle_(req);
      if (out && out.ok) out.ver = v;
    } catch (err) {
      if (err !== NEED_LOCK) out = { ok: false, error: String(err.message || err) }; else out = null;
    }
  }

  if (!out) {
    const lock = LockService.getScriptLock();
    const w0 = Date.now();
    try {
      lock.waitLock(20000);
    } catch (err) {
      return json_({ ok: false, error: 'The server is busy. Try again in a moment.' });
    }
    waited = Date.now() - w0;
    CTX.held = true;
    CTX.nocache = !isRead;
    CTX.pre = null; CTX.memo = {};   // anything fetched before we had the lock may be out of date
    try {
      const v = isRead ? getVer_() : null;
      out = handle_(req);
      if (isRead && out && out.ok) out.ver = v;
    } catch (err) {
      out = { ok: false, error: String(err.message || err) };
    } finally {
      if (!isRead && CTX.authed) {
        const nv = touch_(CTX.stopsOnly);   // stop-only changes leave the cached drivers/settings/days alone
        if (out && out.ok) out.ver = nv;
      }
      lock.releaseLock();
    }
  }

  out.ms = Date.now() - t0;
  out.lockMs = waited;
  console.log(req.action + ' ' + out.ms + 'ms' + (waited > 100 ? ' (waited ' + waited + 'ms for the lock)' : ''));
  return json_(out);
}

function handle_(req) {
  if (req.action === 'info') return info_();   // public: the home page needs driver names (no passcode)
  const who = auth_(req);
  if (!who) return { ok: false, error: 'auth' };
  CTX.authed = true;
  return who.role === 'admin' ? admin_(req) : driver_(req, who.driver);
}

// ---------- change counter + cache ----------

// One cache round trip fetches everything a request needs (each call to Google costs time).
function cacheAll_() {
  if (!CTX.pre) CTX.pre = CacheService.getScriptCache().getAll(CACHE_KEYS.concat(['ver']));
  return CTX.pre;
}

function getVer_(onlyVer) {
  let v = onlyVer ? CacheService.getScriptCache().get('ver') : cacheAll_()['ver'];
  if (!v) {
    v = PropertiesService.getScriptProperties().getProperty('VER') || '0';
    CacheService.getScriptCache().put('ver', v, CTX.held ? 21600 : 30);   // short TTL without the lock, so a lost race can't stick
  }
  return v;
}

// Call after any change to the data (the lock is held, or it is a manual Sheet edit).
function touch_(keepCaches) {
  const v = String(Date.now());
  PropertiesService.getScriptProperties().setProperty('VER', v);
  const c = CacheService.getScriptCache();
  if (!keepCaches) c.removeAll(CACHE_KEYS);
  c.put('ver', v, 21600);
  return v;
}

// Simple trigger: runs when a person edits the Sheet by hand (not when this script writes).
function onEdit() { touch_(); }

// Returns the cached value, or builds it. Building touches the Sheet, so a lock-free read bails out to the locked path.
// Writes that only touch stops (CTX.stopsOnly) may use the cache too, because they never change what is cached.
function cached_(key, build) {
  const bypass = CTX.nocache && !CTX.stopsOnly;
  if (!bypass) {
    if (CTX.memo[key] !== undefined) return CTX.memo[key];
    const hit = cacheAll_()[key];
    if (hit !== undefined && hit !== null) return (CTX.memo[key] = JSON.parse(hit));
  }
  if (!CTX.held) throw NEED_LOCK;
  const v = build();
  if (!bypass) {
    CTX.memo[key] = v;
    try { CacheService.getScriptCache().put(key, JSON.stringify(v), CACHE_TTL); } catch (err) { }
  }
  return v;
}

// ---------- auth + settings ----------

function auth_(req) {
  const pass = String(req.passcode || '').trim();
  if (!pass) return null;
  if (req.role === 'admin') {
    const a = cached_('adminpass', function () { return { v: PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE') || '' }; }).v;
    return a && pass === a ? { role: 'admin' } : null;
  }
  if (req.role === 'driver') {
    const id = String(req.driver || '');
    const d = readDrivers_().drivers.filter(function (x) { return x.id === id; })[0];
    return d && d.active && d.passcode && pass === d.passcode ? { role: 'driver', driver: id } : null;
  }
  return null;
}

function rawSettings_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}'); } catch (err) { return {}; }
}

function settings_() {
  return cached_('settings', function () {
    const saved = rawSettings_();
    const out = {};
    Object.keys(DEFAULTS).forEach(function (k) { out[k] = saved[k] !== undefined ? saved[k] : DEFAULTS[k]; });
    return out;
  });
}

function saveSettings_(s) {
  // keep any legacy keys (driverNames) untouched so a rollback to v1 would still work
  const merged = rawSettings_();
  Object.keys(s).forEach(function (k) { merged[k] = s[k]; });
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(merged));
}

function info_() {
  const s = settings_();
  const rd = readDrivers_();
  const roster = s.activeDay ? rosterFor_(rd, s.activeDay) : [];
  let list = rd.drivers.filter(function (d) { return d.active; });
  if (roster.length) list = list.filter(function (d) { return roster.indexOf(d.id) >= 0; });
  return {
    ok: true, apiVersion: API_VERSION,
    drivers: list.map(function (d) { return { n: d.id, name: d.name }; }),
    activeDay: s.activeDay,
    depot: { name: s.depotName, address: s.depotAddress, lat: s.depotLat, lng: s.depotLng }
  };
}

// ---------- Drivers tab ----------

function isOn_(v) {          // roster cell: blank = not working
  if (v === true) return true;
  const t = String(v === null || v === undefined ? '' : v).trim().toLowerCase();
  return t !== '' && t !== '0' && t !== 'false' && t !== 'no' && t !== 'n';
}
function isActive_(v) {      // Active cell: blank = active
  if (v === false) return false;
  const t = String(v === null || v === undefined ? '' : v).trim().toLowerCase();
  return !(t === '0' || t === 'false' || t === 'no' || t === 'n' || t === 'inactive');
}

function driversSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(DRIVERS_SHEET);
  if (sh) return sh;
  sh = ss.insertSheet(DRIVERS_SHEET);
  sh.getRange(1, 1, 1, DRIVER_HEADERS.length).setValues([DRIVER_HEADERS]).setFontWeight('bold').setBackground('#e8f0fe');
  sh.setFrozenRows(1);
  sh.setColumnWidth(2, 180);
  sh.setColumnWidth(3, 120);
  migrateLegacyDrivers_(sh);
  return sh;
}

function migrateLegacyDrivers_(sh) {
  const props = PropertiesService.getScriptProperties();
  const names = rawSettings_().driverNames || LEGACY_NAMES;
  const rows = [];
  names.forEach(function (name, i) {
    const key = 'DRIVER_' + (i + 1) + '_PASSCODE';
    rows.push([String(i + 1), String(name || ('Driver ' + (i + 1))), props.getProperty(key) || '', '1']);
  });
  const range = sh.getRange(2, 1, rows.length, 4);
  range.setNumberFormat('@');
  range.setValues(rows);
  // every existing day was worked by all of the old drivers
  listDays_().forEach(function (day) { writeRoster_(sh, day, rows.map(function (r) { return r[0]; })); });
  names.forEach(function (n, i) { props.deleteProperty('DRIVER_' + (i + 1) + '_PASSCODE'); });
}

// Returns { sh, drivers:[{id,name,passcode,active,row,days:{dayName:true}}], dayCols:{dayName:colIndex(1-based)} }
// (sh is looked up only when used, so the cached copy needs no Sheet access)
function readDrivers_() {
  const data = cached_('drivers', readDriversRaw_);
  return Object.defineProperty(data, 'sh', { get: driversSheet_, enumerable: false });
}
function readDriversRaw_() {
  const sh = driversSheet_();
  const last = sh.getLastRow(), lastCol = Math.max(sh.getLastColumn(), DRIVER_HEADERS.length);
  const vals = sh.getRange(1, 1, Math.max(last, 1), lastCol).getValues();
  const dayCols = {};
  vals[0].forEach(function (h, i) {
    if (i >= DRIVER_HEADERS.length && String(h).indexOf(DAY_PREFIX) === 0) dayCols[String(h).slice(DAY_PREFIX.length)] = i + 1;
  });
  let maxId = 0;
  for (let r = 1; r < vals.length; r++) { const n = parseInt(vals[r][0], 10); if (n > maxId) maxId = n; }
  const drivers = [];
  let dirty = false;
  for (let r = 1; r < vals.length; r++) {
    const row = vals[r];
    if (row[0] === '' && row[1] === '') continue;
    if (row[0] === '') { row[0] = ++maxId; dirty = true; sh.getRange(r + 1, 1).setNumberFormat('@').setValue(String(row[0])); }  // rows typed into the Sheet
    const days = {};
    Object.keys(dayCols).forEach(function (d) { if (isOn_(row[dayCols[d] - 1])) days[d] = String(row[dayCols[d] - 1] === true ? '1' : row[dayCols[d] - 1]).trim(); });
    drivers.push({
      id: String(row[0]), name: String(row[1] === '' ? 'Driver ' + row[0] : row[1]), passcode: String(row[2] === null ? '' : row[2]).trim(),
      active: isActive_(row[3]), row: r + 1, days: days
    });
  }
  return { drivers: drivers, dayCols: dayCols };
}

function rosterFor_(rd, day) {
  return rd.drivers.filter(function (d) { return d.days[day]; }).map(function (d) { return d.id; });
}

// A roster cell is "1" (works all day) or a time range such as "11:00-17:00", "11:00-" or "-15:00",
// optionally followed by |N (orders per run).
function normTime_(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m) return '';
  const h = +m[1], mi = +m[2];
  return (h > 23 || mi > 59) ? '' : (h < 10 ? '0' : '') + h + ':' + m[2];
}
// An optional "|N" suffix is the driver's orders per run that day, e.g. "1|4" or "08:00-|4".
function parseAvail_(cell) {
  const parts = String(cell || '').split('|');
  const m = /^(\d{1,2}:\d{2})?\s*-\s*(\d{1,2}:\d{2})?$/.exec(parts[0].trim());
  const from = m ? normTime_(m[1]) : '', to = m ? normTime_(m[2]) : '';
  const n = parseInt(parts[1], 10), cap = n > 0 ? Math.min(n, 20) : '';
  return (from || to || cap) ? { from: from, to: to, cap: cap } : null;
}
function availFor_(rd, day) {
  const out = {};
  rd.drivers.forEach(function (d) { const a = d.days[day] ? parseAvail_(d.days[day]) : null; if (a) out[d.id] = a; });
  return out;
}

// Writes the "Day: <name>" column: 1 for each driver id in ids.
function writeRoster_(sh, day, ids, avail) {
  avail = avail || {};
  const last = sh.getLastRow(), lastCol = Math.max(sh.getLastColumn(), DRIVER_HEADERS.length);
  const header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  let col = 0;
  header.forEach(function (h, i) { if (i >= DRIVER_HEADERS.length && String(h) === DAY_PREFIX + day) col = i + 1; });
  if (!col) {
    col = lastCol + 1;
    sh.getRange(1, col).setValue(DAY_PREFIX + day).setFontWeight('bold').setBackground('#fde9d9');
  }
  if (last < 2) return;
  const idVals = sh.getRange(2, 1, last - 1, 1).getValues();
  const range = sh.getRange(2, col, last - 1, 1);
  range.setNumberFormat('@');
  range.setValues(idVals.map(function (r) {
    const id = String(r[0]);
    if (ids.indexOf(id) < 0) return [''];
    const a = avail[id] || {}, from = normTime_(a.from), to = normTime_(a.to);
    const n = parseInt(a.cap, 10), capSuffix = n > 0 ? '|' + Math.min(n, 20) : '';
    return [((from || to) ? from + '-' + to : '1') + capSuffix];
  }));
}

function deleteRosterCol_(day) {
  const rd = readDrivers_();
  if (rd.dayCols[day]) rd.sh.deleteColumn(rd.dayCols[day]);
}

function publicDrivers_(rd) {
  return rd.drivers.map(function (d) { return { id: d.id, name: d.name, passcode: d.passcode, active: d.active }; });
}

function saveDrivers_(list) {
  const rd = readDrivers_();
  const sh = rd.sh;
  let maxId = 0;
  rd.drivers.forEach(function (d) { const n = parseInt(d.id, 10); if (n > maxId) maxId = n; });
  const byId = {};
  rd.drivers.forEach(function (d) { byId[d.id] = d; });
  let nextRow = Math.max(sh.getLastRow(), 1) + 1;
  (list || []).forEach(function (raw) {
    const name = String(raw.name || '').trim().slice(0, 40);
    const pass = String(raw.passcode || '').trim().slice(0, 40);
    const active = raw.active === false || raw.active === '0' || raw.active === 0 ? '0' : '1';
    const existing = raw.id !== undefined && raw.id !== null && raw.id !== '' ? byId[String(raw.id)] : null;
    if (existing) {
      const range = sh.getRange(existing.row, 2, 1, 3);
      range.setNumberFormat('@');
      range.setValues([[name || existing.name, pass, active]]);
    } else {
      if (!name) return;
      const id = String(++maxId);
      const range = sh.getRange(nextRow++, 1, 1, 4);
      range.setNumberFormat('@');
      range.setValues([[id, name, pass, active]]);
    }
  });
}

// ---------- admin actions ----------

function admin_(req) {
  if (req.action === 'update' || req.action === 'add' || req.action === 'delete') CTX.stopsOnly = true;   // before any cached read
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = settings_();

  switch (req.action) {
    case 'login':
    case 'load':
      return adminLoad_(req.day);

    case 'import': {
      const name = safeName_(req.sheet);
      if (!name) throw new Error('Enter a name for the day (e.g. 2026-12-24).');
      if (name === DRIVERS_SHEET) throw new Error('That name is reserved.');
      let sh = ss.getSheetByName(name);
      if (sh && !isDay_(sh)) throw new Error('A tab named "' + name + '" already exists and is not a delivery day.');
      if (sh && !req.replace) throw new Error('A day named "' + name + '" already exists.');
      const rd = readDrivers_();   // make sure the Drivers tab exists first
      if (!sh) sh = newDaySheet_(name);
      const stops = (req.stops || []).slice(0, 500).map(function (raw) {
        const st = blank_();
        Object.assign(st, clean_(raw));
        st.id = Utilities.getUuid();
        return st;
      });
      writeStops_(sh, stops);
      const known = {};
      rd.drivers.forEach(function (d) { known[d.id] = true; });
      const ids = Array.isArray(req.roster)
        ? req.roster.map(String).filter(function (id) { return known[id]; })
        : rd.drivers.filter(function (d) { return d.active; }).map(function (d) { return d.id; });
      writeRoster_(rd.sh, name, ids, req.avail);
      if (!s.activeDay || req.makeActive) { s.activeDay = name; saveSettings_(s); }
      return adminLoad_(name);
    }

    case 'update': {
      const sh = daySheet_(req.day);
      const rs = readStopsRows_(sh), stops = rs.stops;
      const known = {};
      readDrivers_().drivers.forEach(function (d) { known[d.id] = true; });
      const at = {};
      stops.forEach(function (st, i) { at[st.id] = i; });
      const touched = {};
      (req.patches || []).forEach(function (p) {
        const i = at[p.id];
        if (i === undefined) return;
        const patch = clean_(p.patch || {});
        if (patch.driver && !known[patch.driver]) throw new Error('Unknown driver.');
        applyPatch_(stops[i], patch);
        touched[i] = true;
      });
      writeRows_(sh, stops, rs.rows, Object.keys(touched).map(Number));
      return adminLoad_(req.day, stops);
    }

    case 'add': {
      const sh = daySheet_(req.day);
      const stops = readStops_(sh);
      const st = blank_();
      Object.assign(st, clean_(req.stop || {}));
      st.id = Utilities.getUuid();
      const row = sh.getRange(sh.getLastRow() + 1, 1, 1, HEADERS.length);   // append just the new row
      row.setNumberFormat('@');
      row.setValues([FIELDS.map(function (f) { return st[f] || ''; })]);
      stops.push(st);
      return adminLoad_(req.day, stops);
    }

    case 'delete': {
      const sh = daySheet_(req.day);
      const gone = {};
      (req.ids || []).forEach(function (id) { gone[id] = true; });
      const left = readStops_(sh).filter(function (st) { return !gone[st.id]; });
      writeStops_(sh, left);
      return adminLoad_(req.day, left);
    }

    case 'setActive': {
      const name = safeName_(req.day);
      const target = name ? ss.getSheetByName(name) : null;
      if (!target || !isDay_(target)) throw new Error('Day not found.');
      s.activeDay = name;
      saveSettings_(s);
      return adminLoad_(name);
    }

    case 'deleteDay': {
      const sh = daySheet_(req.day);
      deleteRosterCol_(req.day);
      if (ss.getSheets().length <= 1) ss.insertSheet('Scratch');
      ss.deleteSheet(sh);
      if (s.activeDay === req.day) { s.activeDay = ''; saveSettings_(s); }
      return adminLoad_('');
    }

    case 'renameDay': {
      const sh = daySheet_(req.day);
      const oldName = sh.getName();
      const newName = safeName_(req.newName);
      if (!newName) throw new Error('Enter a name for the day.');
      if (newName === DRIVERS_SHEET) throw new Error('That name is reserved.');
      const other = ss.getSheetByName(newName);
      if (other && other.getSheetId() !== sh.getSheetId()) throw new Error('A tab named "' + newName + '" already exists.');
      if (newName !== oldName) {
        const rd = readDrivers_();
        sh.setName(newName);
        if (rd.dayCols[oldName]) rd.sh.getRange(1, rd.dayCols[oldName]).setValue(DAY_PREFIX + newName);
        if (s.activeDay === oldName) { s.activeDay = newName; saveSettings_(s); }
      }
      return adminLoad_(newName);
    }

    case 'saveDrivers':
      saveDrivers_(req.drivers);
      return adminLoad_(req.day);

    case 'setRoster': {
      daySheet_(req.day);
      const rd = readDrivers_();
      const known = {};
      rd.drivers.forEach(function (d) { known[d.id] = true; });
      writeRoster_(rd.sh, safeName_(req.day), (req.ids || []).map(String).filter(function (id) { return known[id]; }), req.avail);
      return adminLoad_(req.day);
    }

    case 'saveSettings': {
      const inc = req.settings || {};
      const next = settings_();
      ['depotName', 'depotAddress', 'dayStart'].forEach(function (k) {
        if (inc[k] !== undefined) next[k] = String(inc[k]).trim().slice(0, 200);
      });
      ['depotLat', 'depotLng', 'capacity', 'defaultSvc', 'hotSvc', 'earlyMin', 'lateMin', 'traffic', 'loadMin'].forEach(function (k) {
        if (inc[k] === undefined || inc[k] === '') return;
        const v = Number(inc[k]);
        if (isNaN(v)) throw new Error('Bad number for ' + k);
        next[k] = v;
      });
      saveSettings_(next);
      if (req.adminPasscode) {
        const ap = String(req.adminPasscode).trim();
        if (ap.length < 4) throw new Error('Admin passcode must be at least 4 characters.');
        PropertiesService.getScriptProperties().setProperty('ADMIN_PASSCODE', ap);
      }
      return adminLoad_(req.day);
    }

    default:
      throw new Error('Unknown action');
  }
}

function adminLoad_(day, stopsNow) {   // stopsNow: the day's stops when the caller already has them in memory
  const s = settings_();
  const days = listDays_();
  day = day || s.activeDay || days[0] || '';
  if (days.indexOf(day) < 0) day = days[0] || '';
  const rd = readDrivers_();
  let stops = [];
  if (day) {
    stops = stopsNow;
    if (!stops) {
      const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(day);   // day comes from the cached list of valid days
      if (!sh) {   // a tab was deleted by hand: drop the stale cache and start over
        if (!CTX.held) throw NEED_LOCK;
        CacheService.getScriptCache().removeAll(CACHE_KEYS);
        CTX.memo = {}; CTX.pre = null;
        return adminLoad_('');
      }
      stops = readStops_(sh);
    }
  }
  return {
    ok: true, role: 'admin', apiVersion: API_VERSION, settings: s, days: days, day: day,
    drivers: publicDrivers_(rd), roster: day ? rosterFor_(rd, day) : [], avail: day ? availFor_(rd, day) : {},
    stops: stops
  };
}

// ---------- driver actions ----------

function driver_(req, id) {
  if (req.action === 'status' || req.action === 'runOut') CTX.stopsOnly = true;   // before any cached read
  const s = settings_();
  const day = s.activeDay;
  const sh = day ? SpreadsheetApp.getActiveSpreadsheet().getSheetByName(day) : null;
  const me = readDrivers_().drivers.filter(function (d) { return d.id === id; })[0];
  let stops = null;

  if (req.action === 'status' || req.action === 'runOut') {
    if (!sh) throw new Error('No active day.');
    const rs = readStopsRows_(sh);
    stops = rs.stops;
    const touched = [];
    if (req.action === 'status') {
      const status = String(req.status || '');
      if (['', 'out', 'delivered'].indexOf(status) < 0) throw new Error('Bad status');
      const want = {};
      (Array.isArray(req.ids) ? req.ids : [req.id]).forEach(function (x) { want[String(x)] = true; });
      stops.forEach(function (st, i) {
        if (want[st.id] && String(st.driver) === id) { setStatus_(st, status); touched.push(i); }
      });
      if (!touched.length) throw new Error('Stop not found.');
    } else {
      stops.forEach(function (st, i) {
        if (String(st.driver) === id && String(st.run) === String(req.run) && !st.status) { setStatus_(st, 'out'); touched.push(i); }
      });
    }
    if (touched.length) writeRows_(sh, stops, rs.rows, touched);
  }

  // 'login' / 'load' / after an update: return this driver's stops
  if (stops === null && sh) stops = readStops_(sh);
  const mine = (stops || []).filter(function (st) {
    return String(st.driver) === id && st.type !== 'Pickup';
  });
  mine.sort(function (a, b) {
    return (Number(a.run) || 999) - (Number(b.run) || 999) || (Number(a.seq) || 999) - (Number(b.seq) || 999);
  });
  return {
    ok: true, role: 'driver', apiVersion: API_VERSION, driver: { n: id, name: me ? me.name : 'Driver' }, day: day,
    depot: { name: s.depotName, address: s.depotAddress, lat: s.depotLat, lng: s.depotLng },
    stops: mine
  };
}

function setStatus_(st, status) {
  st.status = status;
  const t = now_();
  if (status === 'out') { st.outAt = t; st.doneAt = ''; }
  else if (status === 'delivered') { st.doneAt = t; if (!st.outAt) st.outAt = t; }
  else { st.outAt = ''; st.doneAt = ''; }
}

// ---------- sheet helpers ----------

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function now_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}

function safeName_(n) {
  return String(n || '').replace(/[\[\]*\/\\?:]/g, '-').trim().slice(0, 60);
}

function isDay_(sh) {
  return sh.getName() !== DRIVERS_SHEET && sh.getLastRow() >= 1 && String(sh.getRange(1, 1).getValue()) === 'ID';
}

function listDays_() {
  return cached_('days', function () {
    return SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(isDay_).map(function (sh) { return sh.getName(); });
  });
}

function daySheet_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(safeName_(name));
  if (!sh || !isDay_(sh)) throw new Error('Day not found: ' + name);
  return sh;
}

function newDaySheet_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(name);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#fde9d9');
  sh.setFrozenRows(1);
  sh.hideColumns(1);
  sh.setColumnWidth(5, 260);
  return sh;
}

function blank_() {
  const o = {};
  FIELDS.forEach(function (f) { o[f] = ''; });
  return o;
}

function clean_(raw) {
  const o = {};
  FIELDS.forEach(function (f) {
    if (raw[f] !== undefined && raw[f] !== null) o[f] = String(raw[f]).trim().slice(0, 500);
  });
  if (o.type !== undefined) o.type = /pick/i.test(o.type) ? 'Pickup' : 'Delivery';
  return o;
}

function applyPatch_(st, patch) {
  Object.keys(patch).forEach(function (k) {
    if (SYSTEM_FIELDS[k]) return;
    if (k === 'status') { setStatus_(st, patch.status); return; }
    st[k] = patch[k];
  });
}

function cell_(v, field) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), field === 'time' || field === 'depart' || field === 'eta' ? 'HH:mm' : 'yyyy-MM-dd HH:mm');
  }
  return v === null || v === undefined ? '' : String(v);
}

// Returns { stops, rows } where rows[i] is the Sheet row number of stops[i].
function readStopsRows_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return { stops: [], rows: [] };
  const values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  const stops = [], rows = [];
  let dirty = false;
  values.forEach(function (row, i) {
    if (row.every(function (c) { return c === '' || c === null; })) return;
    if (!row[0]) { row[0] = Utilities.getUuid(); dirty = true; }  // rows typed directly into the Sheet
    const st = {};
    FIELDS.forEach(function (f, k) { st[f] = cell_(row[k], f); });
    stops.push(st);
    rows.push(i + 2);
  });
  if (dirty) {
    if (!CTX.held) throw NEED_LOCK;   // a lock-free read must not write
    writeStops_(sh, stops);
    return { stops: stops, rows: stops.map(function (st, i) { return i + 2; }) };
  }
  return { stops: stops, rows: rows };
}

function readStops_(sh) {
  return readStopsRows_(sh).stops;
}

// Writes everything as plain text so Sheets never reinterprets times, phones or invoice numbers.
// New rows are written first and only leftover old rows are cleared, so a reader never sees an empty day.
function writeStops_(sh, stops) {
  const last = sh.getLastRow();
  if (stops.length) {
    const range = sh.getRange(2, 1, stops.length, HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(stops.map(function (st) { return FIELDS.map(function (f) { return st[f] || ''; }); }));
  }
  if (last > stops.length + 1) sh.getRange(stops.length + 2, 1, last - stops.length - 1, HEADERS.length).clearContent();
}

// Writes only the changed stops (idxs are indexes into stops); a big change is cheaper as one write.
function writeRows_(sh, stops, rows, idxs) {
  if (!idxs.length) return;
  if (idxs.length > 5) { writeStops_(sh, stops); return; }
  idxs.forEach(function (i) {
    const range = sh.getRange(rows[i], 1, 1, HEADERS.length);
    range.setNumberFormat('@');
    range.setValues([FIELDS.map(function (f) { return stops[i][f] || ''; })]);
  });
}
