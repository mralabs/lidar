# 03 — Pilot on an outside project

**First run done 2026-12-22; the second is open, not before 2027-01-05.**
What the first run showed is in `docs/decisions.md` ("The first outside
run"). This file stays until the second run is done.

## Why

lidar on itself is a small repo analysed by its own authors. A pilot on a
real product, with real competitor sites, answers what the first run on
this repo cannot: does it find things the owner did not know, and is the second run
worth having.

## Needs from the owner

A date for the second run. It uses the published 0.1.0, so
`docs/specs/06-release.md` comes first.

## What to do

1. Done: the skill was copied into the project from this local repo.
2. Done: competitor proposal, approval, full analysis. `.lidar/` is
   committed on a branch there, which is kept for the second run.
3. The second run, on the same project: install the published 0.1.0 there
   and take only `.lidar/` from that branch, not the old skill copy.

The first run recorded 45 cells as `unknown` that nobody had looked for,
and `plan` leaves an `unknown` cell out until it is older than `--max-age`
(30 days). Two weeks later it would skip them. Give the second run a lower
`--max-age`, or name those 13 rows in the prompt.

## What to record

- Gaps the project's owner called useful, and gaps they called obvious or
  wrong.
- How many competitor cells ended up `unknown`, and why. If most of a
  competitor is behind a login, that is a limit to state in the README.
- Second run: rows listed by `plan` against rows that changed; duplicate
  rows; time and token cost compared with the first run.
- Whether the owner looked at the diff or wanted the full report again.

## The decision this feeds

If the second run finds nothing the first did not, lidar's state is not
earning its keep and the honest outcome is a good prompt in the README.
Say so plainly in `docs/decisions.md` either way.
