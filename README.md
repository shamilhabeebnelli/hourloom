# hourloom

Find shared waking and working hours across time zones. One HTML page, one
logic file, no dependencies, no account, no server - it runs entirely in your
browser, straight from the file system if you want.

![hourloom logo](logo.svg)

## Use

Open `index.html` in any modern browser. Or serve the folder statically.

- Pick up to four time zones.
- Each zone shows its current civil day as 24 colored hours: night
  (23:00-07:00), early/late (07:00-09:00, 17:00-23:00), work (09:00-17:00),
  with a line marking the current time.
- The summary panel gives the hours when everyone is awake (08:00-23:00
  local) and when everyone is inside work hours (09:00-17:00 local), shown in
  each zone's own local time.
- Copy link puts the current setup on your clipboard; the zones live in the
  URL hash (`#z=Asia/Calcutta,Europe/London`), so a shared link restores the
  same view. Nothing is ever sent anywhere.

## Correctness

All zone math goes through the browser's `Intl` timezone database, so DST
transitions and odd offsets (India +5:30, Kathmandu +5:45) are handled by the
platform, not by hand-rolled tables. Overlap windows are clipped to the UTC
span that is the current civil day in every selected zone, so a window never
mixes one zone's today with another's tomorrow. Tests cover fixed and DST
zones, date-line pairs, and the share-link round trip:

```
node --test
```

## Limits

- A curated list of about 40 common zones, not every IANA zone.
- "Awake" and "work" windows are fixed (08:00-23:00 and 09:00-17:00 local);
  there is no per-person schedule editing.
- It answers "when are we all up / working today", not full meeting
  scheduling with invites.

## Alternatives

hourloom is not the first tool here and does not try to replace the
established ones: [World Time Buddy](https://www.worldtimebuddy.com/),
[timeanddate's meeting planner](https://www.timeanddate.com/worldclock/meeting.html),
[OverlapTime](https://overlaptime.com/) and others do this and more. The point
of hourloom is to be a page you can save and use with zero accounts, zero
network and zero tracking - and small enough to read.

## License

Fork-and-Use License (permission required to modify). See LICENSE.
