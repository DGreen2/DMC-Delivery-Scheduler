/**
 * DMC Delivery Scheduler - Apps Script backend
 *
 * Bound to a Google Sheet (Extensions > Apps Script). Each "day" of deliveries is its own
 * tab in the Sheet (named by the admin when importing, e.g. 2026-12-24). Tabs whose A1 cell
 * is not "ID" are ignored, so you can keep other tabs in the same file.
 *
 * Passcodes
 *   ADMIN_PASSCODE        Script Properties (Project Settings > Script Properties). Required.
 *   DRIVER_n_PASSCODE     One per driver (n = 1..8). Set from the admin page > Settings,
 *                         or directly in Script Properties. A driver with no passcode cannot log in.
 *
 * Other settings (driver names, depot, capacity, active day...) live in the SETTINGS script
 * property and are edited from the admin page.
 */

const MAX_DRIVERS = 8;

const FIELDS = ['id', 'invoice', 'type', 'time', 'address', 'town', 'customer', 'phone', 'food', 'prepaid', 'tip',
  'lat', 'lng', 'driver', 'run', 'seq', 'depart', 'eta', 'status', 'svc', 'locked', 'notes', 'outAt', 'doneAt'];
const HEADERS = ['ID', 'Invoice', 'Type', 'Time', 'Address', 'Town', 'Customer', 'Phone', 'Food', 'Prepaid', 'Tip',
  'Lat', 'Lng', 'Driver', 'Run', 'Seq', 'Depart', 'ETA', 'Status', 'Svc Min', 'Locked', 'Notes', 'Out At', 'Done At'];
const SYSTEM_FIELDS = { id: 1, outAt: 1, doneAt: 1 };

const DEFAULTS = {
  activeDay: '',
  driverNames: ['Driver 1', 'Driver 2', 'Driver 3', 'Driver 4', 'Driver 5'],
  depotName: 'Delicious Moments Catering',
  depotAddress: 'Merrick Rd, Baldwin, NY',   // set the exact street address in the admin Settings tab
  depotLat: 40.6565,
  depotLng: -73.609,
  capacity: 3,       // orders a driver can carry per run
  defaultSvc: 10,    // minutes at each stop (cold drop-off)
  hotSvc: 10,        // minutes at each stop (hot food / setup)
  earlyMin: 30,      // OK to arrive this many minutes before the delivery time
  lateMin: 15,       // OK to arrive this many minutes after
  traffic: 1.25,     // multiplier applied to OSRM free-flow drive times
  loadMin: 10,       // minutes to re-load at the store between runs
  dayStart: '07:00'  // earliest a driver can leave the store
};

function doGet() {
  return json_({ ok: true, message: 'DMC Delivery Scheduler API is running. Open the web page to use it.' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }

  // Public: the home page needs driver names (no passcode).
  if (req.action === 'info') return json_(info_());

  const who = auth_(req);
  if (!who) return json_({ ok: false, error: 'auth' });

  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(20000);
    locked = true;
    const out = who.role === 'admin' ? admin_(req) : driver_(req, who.driver);
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}

// ---------- auth + settings ----------

function auth_(req) {
  const pass = String(req.passcode || '').trim();
  if (!pass) return null;
  const props = PropertiesService.getScriptProperties();
  if (req.role === 'admin') {
    const a = props.getProperty('ADMIN_PASSCODE');
    return a && pass === a ? { role: 'admin' } : null;
  }
  if (req.role === 'driver') {
    const n = parseInt(req.driver, 10);
    if (!(n >= 1 && n <= settings_().driverNames.length)) return null;
    const d = props.getProperty('DRIVER_' + n + '_PASSCODE');
    return d && pass === d ? { role: 'driver', driver: n } : null;
  }
  return null;
}

function settings_() {
  const props = PropertiesService.getScriptProperties();
  let saved = {};
  try { saved = JSON.parse(props.getProperty('SETTINGS') || '{}'); } catch (err) { saved = {}; }
  const out = {};
  Object.keys(DEFAULTS).forEach(function (k) { out[k] = saved[k] !== undefined ? saved[k] : DEFAULTS[k]; });
  out.driverNames = out.driverNames.slice(0, MAX_DRIVERS);
  return out;
}

function saveSettings_(s) {
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
}

function info_() {
  const s = settings_();
  return {
    ok: true,
    drivers: s.driverNames.map(function (name, i) { return { n: i + 1, name: name }; }),
    activeDay: s.activeDay,
    depot: { name: s.depotName, address: s.depotAddress, lat: s.depotLat, lng: s.depotLng }
  };
}

// ---------- admin actions ----------

function admin_(req) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = settings_();

  switch (req.action) {
    case 'login':
    case 'load':
      return adminLoad_(req.day);

    case 'import': {
      const name = safeName_(req.sheet);
      if (!name) throw new Error('Enter a name for the day (e.g. 2026-12-24).');
      let sh = ss.getSheetByName(name);
      if (sh && !isDay_(sh)) throw new Error('A tab named "' + name + '" already exists and is not a delivery day.');
      if (sh && !req.replace) throw new Error('A day named "' + name + '" already exists.');
      if (!sh) sh = newDaySheet_(name);
      const stops = (req.stops || []).slice(0, 500).map(function (raw) {
        const st = blank_();
        Object.assign(st, clean_(raw));
        st.id = Utilities.getUuid();
        return st;
      });
      writeStops_(sh, stops);
      if (!s.activeDay || req.makeActive) { s.activeDay = name; saveSettings_(s); }
      return adminLoad_(name);
    }

    case 'update': {
      const sh = daySheet_(req.day);
      const stops = readStops_(sh);
      const byId = {};
      stops.forEach(function (st) { byId[st.id] = st; });
      (req.patches || []).forEach(function (p) {
        const st = byId[p.id];
        if (!st) return;
        applyPatch_(st, clean_(p.patch || {}));
      });
      writeStops_(sh, stops);
      return adminLoad_(req.day);
    }

    case 'add': {
      const sh = daySheet_(req.day);
      const stops = readStops_(sh);
      const st = blank_();
      Object.assign(st, clean_(req.stop || {}));
      st.id = Utilities.getUuid();
      stops.push(st);
      writeStops_(sh, stops);
      return adminLoad_(req.day);
    }

    case 'delete': {
      const sh = daySheet_(req.day);
      const gone = {};
      (req.ids || []).forEach(function (id) { gone[id] = true; });
      writeStops_(sh, readStops_(sh).filter(function (st) { return !gone[st.id]; }));
      return adminLoad_(req.day);
    }

    case 'setActive': {
      const name = safeName_(req.day);
      if (!name || !ss.getSheetByName(name)) throw new Error('Day not found.');
      s.activeDay = name;
      saveSettings_(s);
      return adminLoad_(name);
    }

    case 'deleteDay': {
      const sh = daySheet_(req.day);
      if (ss.getSheets().length <= 1) ss.insertSheet('Scratch');
      ss.deleteSheet(sh);
      if (s.activeDay === req.day) { s.activeDay = ''; saveSettings_(s); }
      return adminLoad_('');
    }

    case 'saveSettings': {
      const inc = req.settings || {};
      const next = settings_();
      if (Array.isArray(inc.driverNames)) {
        const names = inc.driverNames.map(function (n, i) { return String(n || '').trim().slice(0, 40) || ('Driver ' + (i + 1)); });
        if (names.length < 1 || names.length > MAX_DRIVERS) throw new Error('Between 1 and ' + MAX_DRIVERS + ' drivers.');
        next.driverNames = names;
      }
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

      const props = PropertiesService.getScriptProperties();
      const pcs = req.passcodes || {};
      for (let n = 1; n <= MAX_DRIVERS; n++) {
        const key = 'DRIVER_' + n + '_PASSCODE';
        if (n > next.driverNames.length) { props.deleteProperty(key); continue; }
        if (pcs[n] === undefined) continue;
        const code = String(pcs[n]).trim();
        if (code) props.setProperty(key, code); else props.deleteProperty(key);
      }
      if (req.adminPasscode) {
        const ap = String(req.adminPasscode).trim();
        if (ap.length < 4) throw new Error('Admin passcode must be at least 4 characters.');
        props.setProperty('ADMIN_PASSCODE', ap);
      }
      return adminLoad_(req.day);
    }

    default:
      throw new Error('Unknown action');
  }
}

function adminLoad_(day) {
  const s = settings_();
  const days = listDays_();
  day = day || s.activeDay || days[0] || '';
  if (days.indexOf(day) < 0) day = days[0] || '';
  const props = PropertiesService.getScriptProperties();
  const passcodes = {};
  for (let n = 1; n <= s.driverNames.length; n++) passcodes[n] = props.getProperty('DRIVER_' + n + '_PASSCODE') || '';
  return {
    ok: true, role: 'admin', settings: s, days: days, day: day, passcodes: passcodes,
    stops: day ? readStops_(daySheet_(day)) : []
  };
}

// ---------- driver actions ----------

function driver_(req, n) {
  const s = settings_();
  const day = s.activeDay;
  const sh = day ? SpreadsheetApp.getActiveSpreadsheet().getSheetByName(day) : null;

  if (req.action === 'status' || req.action === 'runOut') {
    if (!sh) throw new Error('No active day.');
    const stops = readStops_(sh);
    let changed = false;
    if (req.action === 'status') {
      const status = String(req.status || '');
      if (['', 'out', 'delivered'].indexOf(status) < 0) throw new Error('Bad status');
      stops.forEach(function (st) {
        if (st.id === req.id && String(st.driver) === String(n)) { setStatus_(st, status); changed = true; }
      });
      if (!changed) throw new Error('Stop not found.');
    } else {
      stops.forEach(function (st) {
        if (String(st.driver) === String(n) && String(st.run) === String(req.run) && !st.status) {
          setStatus_(st, 'out');
          changed = true;
        }
      });
    }
    if (changed) writeStops_(sh, stops);
  }

  // 'login' / 'load' / after an update: return this driver's stops
  const mine = sh ? readStops_(sh).filter(function (st) {
    return String(st.driver) === String(n) && st.type !== 'Pickup';
  }) : [];
  mine.sort(function (a, b) {
    return (Number(a.run) || 999) - (Number(b.run) || 999) || (Number(a.seq) || 999) - (Number(b.seq) || 999);
  });
  return {
    ok: true, role: 'driver', driver: { n: n, name: s.driverNames[n - 1] }, day: day,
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
  return sh.getLastRow() >= 1 && String(sh.getRange(1, 1).getValue()) === 'ID';
}

function listDays_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(isDay_).map(function (sh) { return sh.getName(); });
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

function readStops_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  const stops = [];
  let dirty = false;
  values.forEach(function (row) {
    if (row.every(function (c) { return c === '' || c === null; })) return;
    if (!row[0]) { row[0] = Utilities.getUuid(); dirty = true; }  // rows typed directly into the Sheet
    const st = {};
    FIELDS.forEach(function (f, i) { st[f] = cell_(row[i], f); });
    stops.push(st);
  });
  if (dirty) writeStops_(sh, stops);
  return stops;
}

// Writes everything as plain text so Sheets never reinterprets times, phones or invoice numbers.
function writeStops_(sh, stops) {
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, HEADERS.length).clearContent();
  if (!stops.length) return;
  const range = sh.getRange(2, 1, stops.length, HEADERS.length);
  range.setNumberFormat('@');
  range.setValues(stops.map(function (st) { return FIELDS.map(function (f) { return st[f] || ''; }); }));
}
