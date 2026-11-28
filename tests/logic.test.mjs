import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const H = createRequire(import.meta.url)('../logic.js');

const WINTER = new Date('2026-01-15T12:00:00Z');
const SUMMER = new Date('2026-07-15T12:00:00Z');

test('offsets: fixed and DST zones', () => {
  assert.equal(H.offsetMinutes('Asia/Calcutta', WINTER), 330);
  assert.equal(H.offsetMinutes('Asia/Kathmandu', WINTER), 345);
  assert.equal(H.offsetMinutes('UTC', WINTER), 0);
  assert.equal(H.offsetMinutes('America/New_York', WINTER), -300);
  assert.equal(H.offsetMinutes('America/New_York', SUMMER), -240);
  assert.equal(H.offsetMinutes('Europe/London', WINTER), 0);
  assert.equal(H.offsetMinutes('Europe/London', SUMMER), 60);
});

test('dayInZone picks the civil day in that zone', () => {
  // 2026-01-15T20:00:00Z is already Jan 16 01:30 in IST
  const d = H.dayInZone('Asia/Calcutta', new Date('2026-01-15T20:00:00Z'));
  assert.deepEqual(d, { y: 2026, m: 1, d: 16 });
});

test('hourStartUTC lands on the requested local hour', () => {
  const t = H.hourStartUTC('Asia/Calcutta', WINTER, 9);
  assert.equal(new Date(t).toISOString(), '2026-01-15T03:30:00.000Z'); // 09:00 IST
  const t2 = H.hourStartUTC('America/New_York', SUMMER, 9);
  assert.equal(new Date(t2).toISOString(), '2026-07-15T13:00:00.000Z'); // 09:00 EDT
});

test('buildDay returns 24 classified cells', () => {
  const day = H.buildDay('UTC', WINTER);
  assert.equal(day.length, 24);
  assert.equal(day[0].cls, 'sleep');
  assert.equal(day[9].cls, 'work');
  assert.equal(day[17].cls, 'edge');
  assert.equal(day[23].cls, 'sleep');
});

test('commonWindows: IST vs New York winter waking overlap', () => {
  // IST 08-23 == 02:30-17:30 UTC; NY 08-23 EST == 13:00-04:00 UTC. Intersection 13:00-17:30 UTC.
  const w = H.commonWindows(['Asia/Calcutta', 'America/New_York'], WINTER, 8, 23);
  assert.equal(w.hours, 4.5);
  const ist = w.byZone['Asia/Calcutta'][0];
  assert.equal(ist.startH, 18.5); assert.equal(ist.endH, 23);
  const ny = w.byZone['America/New_York'][0];
  assert.equal(ny.startH, 8); assert.equal(ny.endH, 12.5);
});

test('commonWindows: same zone gives the full window', () => {
  const w = H.commonWindows(['Europe/London', 'Europe/London'], WINTER, 9, 17);
  assert.equal(w.hours, 8);
});

test('commonWindows: across the date line every zone window maps to the same UTC span', () => {
  // Auckland (UTC+13) is already on the next civil day when Honolulu (UTC-10)
  // starts theirs; their work hours still share one UTC span.
  const w = H.commonWindows(['Pacific/Auckland', 'Pacific/Honolulu'], WINTER, 9, 17);
  assert.ok(w.hours > 0);
  const a = w.byZone['Pacific/Auckland'][0], h = w.byZone['Pacific/Honolulu'][0];
  assert.equal(a.startUTC, h.startUTC);
  assert.equal(a.endUTC, h.endUTC);
  // and the local labels make sense on each side of the date line
  assert.equal(a.startH, 9);   // Auckland morning
  assert.equal(h.startH, 10);  // Honolulu late morning, previous day
});

test('encode/decode round trip, unknown zones dropped, max 4', () => {
  const zs = ['Asia/Calcutta', 'Europe/London'];
  assert.deepEqual(H.decodeState(H.encodeState(zs)), zs);
  assert.equal(H.decodeState(''), null);
  assert.equal(H.decodeState('#z=Not/AZone'), null);
  assert.equal(H.decodeState('#z=Asia/Calcutta,UTC,Europe/London,America/New_York,Asia/Tokyo').length, 4);
});

test('fmtHour formats halves and pads', () => {
  assert.equal(H.fmtHour(18.5), '18:30');
  assert.equal(H.fmtHour(8), '08:00');
  assert.equal(H.fmtHour(23.75), '23:45');
});
