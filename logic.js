/* hourloom logic - pure functions, no DOM, no network. Tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Hourloom = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Curated zones: label shown in the UI, value is the IANA name. */
  var ZONES = [
    ['Pacific/Honolulu', 'Honolulu'], ['America/Anchorage', 'Anchorage'],
    ['America/Los_Angeles', 'Los Angeles'], ['America/Denver', 'Denver'],
    ['America/Chicago', 'Chicago'], ['America/New_York', 'New York'],
    ['America/Toronto', 'Toronto'], ['America/Vancouver', 'Vancouver'],
    ['America/Mexico_City', 'Mexico City'], ['America/Sao_Paulo', 'São Paulo'],
    ['Atlantic/Reykjavik', 'Reykjavik'], ['Europe/London', 'London'],
    ['Europe/Dublin', 'Dublin'], ['Europe/Paris', 'Paris'], ['Europe/Berlin', 'Berlin'],
    ['Europe/Madrid', 'Madrid'], ['Europe/Helsinki', 'Helsinki'], ['Europe/Athens', 'Athens'],
    ['Europe/Moscow', 'Moscow'], ['Africa/Lagos', 'Lagos'], ['Africa/Cairo', 'Cairo'],
    ['Africa/Johannesburg', 'Johannesburg'], ['Asia/Dubai', 'Dubai'],
    ['Asia/Karachi', 'Karachi'], ['Asia/Calcutta', 'India (IST)'], ['Asia/Kathmandu', 'Kathmandu'],
    ['Asia/Dhaka', 'Dhaka'], ['Asia/Bangkok', 'Bangkok'], ['Asia/Jakarta', 'Jakarta'],
    ['Asia/Shanghai', 'Shanghai'], ['Asia/Singapore', 'Singapore'], ['Asia/Hong_Kong', 'Hong Kong'],
    ['Asia/Tokyo', 'Tokyo'], ['Asia/Seoul', 'Seoul'], ['Australia/Perth', 'Perth'],
    ['Australia/Sydney', 'Sydney'], ['Pacific/Auckland', 'Auckland'], ['UTC', 'UTC']
  ];

  /* Minutes ahead of UTC for `zone` at instant `date` (Date or ms). DST-safe:
     formats the instant in the zone, re-reads those fields as UTC, diffs. */
  function offsetMinutes(zone, date) {
    var d = new Date(date);
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    var p = {};
    fmt.formatToParts(d).forEach(function (part) { p[part.type] = part.value; });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return Math.round((asUTC - d.getTime()) / 60000);
  }

  /* The civil date (y, m, d) in `zone` containing instant `date`. */
  function dayInZone(zone, date) {
    var off = offsetMinutes(zone, date);
    var local = new Date(new Date(date).getTime() + off * 60000);
    return { y: local.getUTCFullYear(), m: local.getUTCMonth() + 1, d: local.getUTCDate() };
  }

  /* UTC instant (ms) of local hour h (0-23) on the civil day of `date` in `zone`. */
  function hourStartUTC(zone, date, h) {
    var day = dayInZone(zone, date);
    var guess = Date.UTC(day.y, day.m - 1, day.d, h, 0, 0);
    var off = offsetMinutes(zone, guess);
    var t = guess - off * 60000;
    /* DST gap/overlap correction: verify the instant lands on the requested local hour. */
    var check = new Date(t + offsetMinutes(zone, t) * 60000);
    if (check.getUTCHours() !== h) t = guess - offsetMinutes(zone, guess + 3600000) * 60000;
    return t;
  }

  /* Class of a local hour: sleep 23-6, work 9-16 (9am-5pm), else edge. */
  function hourClass(h) {
    if (h >= 23 || h < 7) return 'sleep';
    if (h >= 9 && h < 17) return 'work';
    return 'edge';
  }

  /* For each zone, 24 cells for its civil day containing `date`:
     { h, cls, utc } where utc is the UTC ms when that local hour starts. */
  function buildDay(zone, date) {
    var cells = [];
    for (var h = 0; h < 24; h++) cells.push({ h: h, cls: hourClass(h), utc: hourStartUTC(zone, date, h) });
    return cells;
  }

  /* Contiguous local-hour windows (on the day of `date`, per zone) during which
     ALL zones are within hours [from, to). Returns per-zone local windows:
     { byZone: { zone: [{startH, endH, startUTC, endUTC}] }, hours: N } */
  function commonWindows(zones, date, from, to) {
    if (!zones.length) return { byZone: {}, hours: 0 };
    /* Candidate instants: every local-hour boundary of every zone on its day,
       clipped to the UTC span that is the current civil day in ALL zones, so a
       window never mixes one zone's today with another's tomorrow. */
    var marks = {};
    var days = {};
    var rangeStart = -Infinity, rangeEnd = Infinity;
    zones.forEach(function (z) {
      days[z] = buildDay(z, date);
      rangeStart = Math.max(rangeStart, days[z][0].utc);
      rangeEnd = Math.min(rangeEnd, days[z][23].utc + 3600000);
      days[z].forEach(function (c) { marks[c.utc] = 1; marks[c.utc + 3600000] = 1; });
    });
    if (rangeStart >= rangeEnd) return { byZone: {}, hours: 0 };
    marks[rangeStart] = 1; marks[rangeEnd] = 1;
    var ts = Object.keys(marks).map(Number)
      .filter(function (t) { return t >= rangeStart && t <= rangeEnd; })
      .sort(function (a, b) { return a - b; });
    var good = []; /* intervals [a,b) in UTC where every zone is inside [from,to) */
    for (var i = 0; i < ts.length - 1; i++) {
      var a = ts[i], b = ts[i + 1], mid = (a + b) / 2, ok = true;
      for (var j = 0; j < zones.length; j++) {
        var lh = new Date(mid + offsetMinutes(zones[j], mid) * 60000).getUTCHours();
        if (lh < from || lh >= to) { ok = false; break; }
      }
      if (ok) good.push([a, b]);
    }
    /* merge adjacent */
    var merged = [];
    good.forEach(function (g) {
      if (merged.length && merged[merged.length - 1][1] === g[0]) merged[merged.length - 1][1] = g[1];
      else merged.push(g);
    });
    var hours = merged.reduce(function (s, g) { return s + (g[1] - g[0]) / 3600000; }, 0);
    /* express each UTC window in each zone's local time */
    var byZone = {};
    zones.forEach(function (z) {
      byZone[z] = merged.map(function (g) {
        var sa = new Date(g[0] + offsetMinutes(z, g[0]) * 60000);
        var sb = new Date(g[1] + offsetMinutes(z, g[1]) * 60000);
        return { startH: sa.getUTCHours() + sa.getUTCMinutes() / 60, endH: sb.getUTCHours() + sb.getUTCMinutes() / 60, startUTC: g[0], endUTC: g[1] };
      });
    });
    return { byZone: byZone, hours: hours };
  }

  /* Shareable state in the URL hash: #z=Zone/One,Zone/Two */
  function encodeState(zones) {
    return '#z=' + zones.map(encodeURIComponent).join(',');
  }
  function decodeState(hash) {
    var m = /^#?z=(.*)$/.exec(hash || '');
    if (!m) return null;
    var zs = m[1].split(',').map(decodeURIComponent).filter(Boolean);
    var known = {};
    ZONES.forEach(function (z) { known[z[0]] = 1; });
    zs = zs.filter(function (z) { return known[z]; });
    return zs.length ? zs.slice(0, 4) : null;
  }

  function fmtHour(h) {
    var hh = Math.floor(h) % 24, mm = Math.round((h - Math.floor(h)) * 60);
    if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  return {
    ZONES: ZONES, offsetMinutes: offsetMinutes, dayInZone: dayInZone,
    hourStartUTC: hourStartUTC, hourClass: hourClass, buildDay: buildDay,
    commonWindows: commonWindows, encodeState: encodeState,
    decodeState: decodeState, fmtHour: fmtHour
  };
});
