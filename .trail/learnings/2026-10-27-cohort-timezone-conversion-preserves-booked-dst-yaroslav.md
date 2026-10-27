---
title: Cohort timezone conversion preserves booked DST exceptions
author: Yaroslav
date: 2026-10-27
branch: main
---

## Decided
Cohort management has two separate timezone controls: the viewing zone only formats stored instants; Calendar > Change cohort timezone changes the single scheduling zone shared by plans and sessions. Preserve booked meeting times defaults to true. To keep a teacher's recurring local hour, anchor the cohort in the teacher's named region and review the timetable as well as booked lessons.

## Tried and ruled out
A second timezone conversion engine is unnecessary for basic per-cohort changes. Changing the zone with preservation enabled does not repair already shifted bookings: retimeCohort retains differing DST occurrences as explicit exceptions. Future generated meetings follow the converted weekly rule in the new zone, so preservation is not a promise about every future renewal.

## Watch out
Keeping local wall time uses the old cohort's clock numbers in the new zone; it does not infer the teacher's intended hour. Edit the existing weekly series to set the intended hour, and review explicit lesson exceptions separately. Nine existing domain timezone/DST tests passed during this investigation; no live cohort records or browser flows were changed or verified.
