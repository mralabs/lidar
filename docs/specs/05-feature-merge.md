# 05 — Feature merge

**Parked. Start only if the trigger below is observed.**

## The problem

Two rows for one feature split its history: the diff shows a false new
gap, and the older row goes stale (`docs/decisions.md`, "Feature identity
is the weak point"). Today the only repair is `feature remove`, which
throws away the cells of the removed row.

## Trigger

A duplicate row appeared in spec 03 despite the similar-name
warning and SKILL.md's instruction to read the list first.

## Observed in the first run on this repo (2026-12-21)

27 `feature add` calls, 0 duplicate rows. The similar-rows warning fired
4 times, and all 4 were different features that shared words such as
"repo", "between", "runs", "competitor" or "comparison". Dropping common
words would not have helped: the first pair still shares 3 of 6 words.
The trigger was not met. The warning's precision on this run was 0 of 4,
which cost a second look on 4 of the 27 adds, not a wrong row. Three
competitors, one run, one agent: spec 03 is the better test.

The 0 of 4 was measured with the old rule, which weighed every word the
same. The current one weighs a word less the more rows have it; replayed on
the same 27 rows it warns 3 times.

## Observed in the first outside run (2026-12-22)

86 rows on a real product, 6 competitors: 0 exact duplicates, 1
near-overlap. The trigger was not met. The two overlapping names share one
word, and neither the old rule nor the current one warns about them;
SKILL.md's instruction to read the list first is the only guard there.

The warning itself was too loud, which is why its rule changed. The 86
names in the committed matrix, replayed in file order through each rule:

| Rule | Adds that warned | Rows listed | Most on one add |
| --- | --- | --- | --- |
| old, every word the same | 45 | 98 | 13 |
| current, by rarity | 16 | 16 | 1 |

The second run is the harder test: it adds rows to a list that an earlier
run wrote.

## Sketch

`feature merge <from> <into>`: moves every competitor cell from `<from>`
that `<into>` lacks, keeps the newer of two cells for the same competitor,
keeps `<into>`'s own side unless it is unchecked, removes `<from>`, and
prints what it did cell by cell. Refuses when the two rows disagree on our
side (one `have`, one `missing`): that needs a human to say which is
right.

If duplicates turn out to be frequent, a repair command is the wrong fix.
The better one is to make `feature add` harder to reach: for example
requiring `--new` after the similar-rows warning.
