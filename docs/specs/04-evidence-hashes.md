# 04 — Evidence hashes

**Parked. Start only if the trigger below is observed.**

## The problem

A cell on our side is pinned to HEAD, but the agent reads the working
tree. With uncommitted changes, a row recorded now is listed again by the
next `plan` (`docs/decisions.md`, "The dirty-tree problem"). `plan` warns
about it; it does not prevent it.

## Trigger

In spec 03, the dirty-tree warning fired on a normal run and caused
rows to be re-checked that had not changed, more than once.

## Observed in the first run on this repo (2026-12-21)

One code change (a line in `report`'s output), made on a dirty tree, then
committed. 27 rows, 16 `have` and 11 `missing` on our side.

- Before the commit: `plan` warned "1 uncommitted file", which was the
  change under test, so the warning was signal. It listed 14 of our rows:
  3 `have` rows whose evidence included the changed file, and all 11
  `missing` rows, since any change re-opens a `missing` row. 1 of the 14
  needed a new status.
- After the commit, with a clean tree: `plan` listed the same 14 rows
  again, every one "changed since" the commit they were recorded on. 0 of
  14 needed a change.

So the trigger was met once, not more than once. Hashes would have taken
the 4 `have` rows (3 plus the one that turned `have`) out of the second
list; the 10 `missing` rows would still be listed, because they have no
evidence to hash. On this repo the cost of a re-run is mostly the
`missing` rows, not the dirty tree. Look at that number again in spec 03
before building this.

## Sketch

Store a content hash next to each evidence path on `have` and `partial`
cells (sha256 of the file; for a directory, of its sorted file hashes).
`plan` compares hashes instead of asking git about those paths, so a row
is current exactly when its evidence is byte-identical, committed or not.

`missing` and `unknown` rows have no evidence and still need git.

## Cost

It changes the shape of `features.json`: bump `version`, and load version
1 files by treating a missing hash as "changed" once. `node:crypto` is
built in, so no dependency.
