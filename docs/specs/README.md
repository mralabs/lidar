# Specs

The next pieces of work, one file each. Every spec stands on its own: an
agent that has read `AGENTS.md` and one spec has what it needs.

| # | Spec | Needs | State |
| --- | --- | --- | --- |
| 03 | [Pilot on an outside project](03-pilot.md) | 06, then a date from the owner | first run done 2026-12-22; second not before 2027-01-05 |
| 04 | [Evidence hashes](04-evidence-hashes.md) | data from 03 | not yet: has a trigger |
| 05 | [Feature merge](05-feature-merge.md) | data from 03 | not yet: has a trigger |
| 06 | [Release 0.1.0](06-release.md) | owner's go-ahead | done 2026-12-22; kept for its release steps |

The first real run on this repo is done; what it found is in
`docs/decisions.md` ("The first real run") and in 04 and 05. The first run
on an outside project is done too: "The first outside run" there, and 05.

04 and 05 are deliberately parked. Each names the observation that would
start it. Do not build them because they are next in the list.

When a spec is finished, delete its file and its row in the same commit as
the work. What was decided along the way goes into `docs/decisions.md`.
