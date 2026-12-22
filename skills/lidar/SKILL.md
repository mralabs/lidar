---
name: lidar
license: MIT
description: Competitive feature gap analysis for this repo — keeps an approved list of competitors and a feature matrix checked against THIS project's code, and on each run reports what is missing, what closed and what could not be verified. Use for "/lidar", "/lidar <product or URL>" (compares with it and asks before tracking it), "/lidar discover" or "find new competitors" (proposes ones not tracked yet), "track X", "what are we missing", "compare us with X", "feature parity", "gap analysis", or when the user names a competitor or pastes a competitor's URL.
---

# lidar

Feature gap analysis for the current repo, kept as state. The bundled CLI
holds the competitor list and the feature matrix, refuses claims without
evidence, and works out what changed. Your job is everything that needs
judgment: reading this project's code, reading competitors' sites, and
deciding what a feature is.

All data lives in the consuming repo under `.lidar/` (git-tracked JSON).
Run every command from the repo root.

```bash
node <skill-dir>/scripts/lidar.js <command>  # or `bun` — needed if node is older than 22.18
```

The CLI never goes to the network. Anything about a competitor comes from a
page you or your subagent opened in this session with a web tool.

## Which flow

Run `lidar.js competitor list --json` first. Do not run `init` yet: when the
answer is `no .lidar/ here`, nothing is tracked, which is all you need to
know now. The rest of that message, to run `init`, is not for this moment;
the flows below say when. If the command fails in any other way, stop and
show the user the message.

Then take the first line that fits the request:

1. **The user asks for new competitors** (`/lidar discover`, "find new
   competitors") → [Propose competitors](#propose-competitors).
2. **The user says to track or add one** ("track X", "add X", a pick from
   your proposal) → that is the approval, so do not ask again:
   [Track a competitor](#track-a-competitor).
3. **The user names a product or gives a URL** (`/lidar X`, "compare us
   with X") → if it is tracked, [the analysis run](#the-analysis-run) for its
   column only. If not, [Research](#research-a-product-that-is-not-tracked):
   a name is a question about the product, not an approval to track it.
4. **The list is empty** → [Propose competitors](#propose-competitors).
5. **Otherwise** → [The analysis run](#the-analysis-run).

A product is tracked when its id, its name or the site of its URL is in the
list. On a host that many products share (a store, a code host), the page has
to match, not the host. With several names, each goes its own way, and the ones
that are not tracked share one comparison and one closing question.

## Propose competitors

For an empty list and for `discover`. If the list is empty, run
`lidar.js init` first; it never overwrites. If it is not, this turn only looks
for new products: no analysis run and no gap report.

1. Read what this project is: README, AGENTS.md/CLAUDE.md, the package
   manifest, the routes or screens. Write down for yourself, in two or
   three sentences, what it does and for whom.
2. Search for competitors with your web tools: `<domain> alternatives`,
   `<product> vs`, and the listing sites for the domain (G2, AlternativeTo,
   Product Hunt, or the niche equivalent). Prefer products with the same
   users over products with the same technology.
3. **Propose three to six candidates and stop.** If some are tracked
   already, there is no minimum: propose the new ones you found, six at most,
   and do not call them few. Leave out the tracked ones and those the user
   turned down in this session, and say first who is tracked. Finding none is
   a valid answer: say what you searched for. For each: name, URL, and
   one line on why it competes with THIS project. A specialist in one part
   of it is a good candidate, often the best at that part: say which part, so
   that the user approves both, and put it in `--why`. Open each URL before
   you propose it: a listing site's link can be dead or point somewhere
   else, and once cells are recorded a competitor's URL cannot be changed
   without dropping its column. The URL is the product's own site; a help
   centre, store page or listing is evidence, cited in the cell it
   supports. If the product has no site, use the page its maker keeps for it
   (a store page, a repository). Ask the user which to track, and whether
   they know one you missed; "none" is an answer too. Say that `/lidar <name>`
   looks at one first without tracking it. End your turn there.

Do not add a competitor, add a feature or record anything in this turn.
The list is curated: a competitor enters it only when the user said so.
Once they answer, [track](#track-a-competitor) each one they picked or named.

If you have no web tool in this session, say so and ask the user for the
names instead. Do not propose competitors from memory as if you had looked.

## Research a product that is not tracked

The user wants to look, and has not said to track it. Compare, save nothing,
then ask. Until they say yes, run none of `init`, `add`, `areas` and `record`,
and write no file in the repo.

1. **Which product.** If they gave a name without a URL, find the product's
   site and say which one you took it to be, so a wrong match is visible. If
   they gave a help, store or listing page, go to the product's own site and
   say so. If you have no web tool in this session, say so and stop.
2. **Their side.** Read the pages that show what the product does: features,
   docs, changelog. The [rules](#rules) and the meanings of status and basis
   in step 3 of the analysis run hold here too. This is a light look, not a
   hunt for every row of the matrix.
3. **Our side.** With a matrix, take our statuses from `feature list --json`,
   then run `plan --json`, which writes nothing: for each of our rows that it
   lists and that you compare, read the code, since the recorded status may be
   old. If a feature of theirs has no row, look for it in the code. A feature
   of ours that only the README promises is not "both have": list it as could
   not be checked on our side, and say that only the README says so. Without a
   matrix, list our capabilities from the code as step 2 of the analysis run
   says, in your answer only.
4. **Answer**, leaving out a list that is empty:
   - the product, its URL, and one line on why it competes with this project;
   - what they have and we do not, each with the URL you read;
   - what both have, each with the URL you read;
   - what we have and you looked for and did not find, as "not found on the
     pages I read", with those pages;
   - what you could not check, and why;
   - with a matrix: how many of its rows you did not look for. Never count
     such a row as something they lack.

   Where one side has a feature only in part, mark it as partial in the list it
   is in and say what is missing.
5. **Ask, and end your turn.** Say that nothing has been saved. Ask one
   question, whether to track it, and say what a yes does: it saves this
   comparison in `.lidar/`, checks the rows you did not look for, and later
   runs keep it up to date. If the product covers only one part of ours, name
   the areas it would be compared in, so that a yes approves them too.

On a no, say that nothing was saved, and stop. On a yes, go on with the next
section.

## Track a competitor

Only for one the user approved. If it is tracked already, `add` refuses it:
go straight to the analysis run for its column. Otherwise:

1. If you do not have the product's own site yet, find it as step 1 of
   Research says.
2. Run `lidar.js init` if there is no `.lidar/`, then:

   ```bash
   lidar.js competitor add <id> --name "<name>" --url <url> --why "<why it competes>"
   ```

3. If the user approved areas for it, set them with `competitor areas` before
   you run `plan`. It refuses an area that no row has, so on an empty matrix
   the rows come first (step 2 of the analysis run), with the area names the
   user approved.
4. Do the analysis run: our side as step 2 says, their side for the columns
   added now only.

After a research in this session, what you read is the evidence: record it
with the URLs you opened, and do not open those pages again. Then look for the
rows you had not looked for. If the findings are no longer in this
conversation (a later session, a summary of this one), read the pages again:
a summary is memory, not evidence.

## The analysis run

### 1. See what needs work

```bash
lidar.js plan --json
```

`items` is the work list, each with a `reason`. `current` is what needs no
work this run. Relay any `warnings` to the user before you start: they say
when the plan could not tell what changed.

For our side, run `plan` once, at the start: recording does not shrink that
part reliably within a session (see the dirty-tree warning), so do not loop
on it. Step 3 runs it again, for the competitors' side only.

When the user asks for a fresh look at the competitors, run this first plan
as `plan --json --max-age 0`: it lists every competitor cell not checked
today. Read the rows checked today as well if the user means those too. The
plan in step 3 stays without the flag.

If the matrix has no features yet, this is the first analysis: build the
feature list in step 2 before anything else.

### 2. Our side: check the code

For a first analysis, list every user-facing capability this project has
that is a row by "Same grain on both sides" in the [rules](#rules), and word
it concretely: "CSV export of orders", not "exports". Read routes or
endpoints, screens and components, models, and service logic. Add each:

```bash
lidar.js feature add <id> --name "<name>" --area "<area>"
lidar.js competitor areas <id> "<area>" ["<area>"]...   # the full list; `--all` lifts it
```

Every row gets an area: few and broad, the parts of the product as the user
would name them, spelled as in `feature list`. Once the rows exist, limit
each specialist to the part the user approved. **Only the user sets or widens
areas**, and a row's area is never changed or left out to get a cell recorded.

On a later run, one for a single competitor too, look first for what this
project gained: no item in the plan says so. `codeChanged` has the commit of
the last check (`since`) and how many `files` changed. Read `git diff <since>
--stat` and `git status --short`, open what could hold something new, and add
a row for each new user-facing capability that `feature list` does not have
and that is a row by the same rule; an improvement goes into the row it
improves. With 0 files there is nothing to look for; with `null`, go over the
routes, screens and commands instead.

**Do this before you record anything of ours, outside a full run too**: the
user says "we shipped X, mark it", or says yes to an area on a later day. Run
`plan --json` first. One recorded cell can move `since` forward, and a
later plan may no longer point at what was shipped before it.

For each `ours` item in the plan, and each row you added, read the code and
record what is true now. `since` on an item is the commit it was last checked
at: `git diff <since> --stat` shows where to look first.

```bash
lidar.js record ours <feature> have    --evidence <path> [--evidence <path>]... [--note "<...>"]
lidar.js record ours <feature> partial --evidence <path> --note "<what is missing>"
lidar.js record ours <feature> missing [--note "<where you looked>"]
lidar.js record ours <feature> unknown --note "<what stopped you>"
```

Evidence is a file or directory in this repo, relative to the root, with
no line number. Record only what you read: if you did not open the code,
the status is `unknown`.

Record more than a few cells, of either side, in one call:

```bash
lidar.js record --from - <<'JSON'
[
  { "feature": "csv-export", "status": "have", "evidence": ["src/export.ts"] },
  { "feature": "csv-export", "competitor": "acme", "status": "partial", "evidence": ["https://…"], "basis": "seen", "note": "<what is missing>" }
]
JSON
```

No `competitor` means our side; the other fields are the flags above and in
step 3, under the same rules. One bad cell and nothing is recorded: the
output names each one, so fix those and send the whole array again. If you
use a file instead (`--from <file>`), keep it outside the repo: `plan` reads
a new file in it as changed code.

### 3. Their side: read the product

If you read with subagents, give each one competitor, its items in `plan`
(`feature` is the row id, `name` its name), the meanings of status and basis
below, what to do with a page that ends early, and the rules "Unknown",
"Nothing from memory" and "Do not get past a wall": it does not see this
file. It records nothing and hands back a JSON array, one object per finding
on an existing row: `feature` (row id), `competitor` (id), `status`,
`evidence` (the exact URLs it opened), `basis` (only with `have` and
`partial`), `note`; a field with nothing to say is left out. That is the
array `record --from` reads (step 2). Outside the array,
two lists: findings that match none of its rows (a proposed name and the same facts),
and rows it did not look for. You match names to rows, add rows and record;
without a URL a finding is at most `unknown`. Before the report, open the
page yourself where one cell decides the outcome: the only `have` or
`partial` behind a gap, the only `missing` behind an edge. Where the agent tool
lets you choose, these subagents may run on a cheaper model than yours.

For each `theirs` item, fetch the competitor's own pages: features, docs,
help centre, pricing, changelog. Then record:

```bash
lidar.js record theirs <feature> <competitor> have    --evidence <url> --basis <seen|claimed|reported> [--note "<...>"]
lidar.js record theirs <feature> <competitor> partial --evidence <url> --basis <...> --note "<what is missing>"
lidar.js record theirs <feature> <competitor> missing --evidence <url-you-checked> [--evidence <url>]... [--note "<...>"]
lidar.js record theirs <feature> <competitor> unknown --note "<what stopped you>"
```

`--basis` says how you know:

- `seen` — you saw the feature itself: the product's UI, its docs or help
  pages describing how it works, a screenshot.
- `claimed` — the vendor says so on a marketing or pricing page.
- `reported` — someone else says so: a review, a forum, a comparison site.

When the docs of a feature are behind a sign-in and a page you could read says
that the product does what the row names, that is `have` with `claimed`. If the
page gives only a name or a slogan ("Automations: work less"), it
is `unknown`: nobody told you what it does.

If the original page or source is gone, a mirror or an archived copy may stand
in for it. The basis is then `reported`, whatever the copy shows, and the note
says which copy it is and from when; `missing` takes no basis, so there the
note alone says it. A fork that went on by itself is another product, and no
evidence for the original. Tell the user that the original is gone.

A cell you read again, on either side, is recorded again even when nothing
changed: its date says when somebody last looked.

A page that ends early has not been read yet. Before you record `unknown` or
`missing` from it, look for the rest: your tool's next part, the text behind
a "show more", the raw source, the page's own sub-pages. A sign-in is still a
wall.

While reading, you will find features the competitor has that are not in
the matrix. For each, **look at `lidar.js feature list` first** and map it
to an existing row if one means the same thing, or if it only improves what
that row is about. Only when none does, add a row, then record both sides: the
competitor's, and ours after checking the code.

A feature outside a competitor's areas is not recorded, and gets no row for
its sake: report it with its URL and ask whether to add the area. After a
yes, in this order: on a later day, step 2's look at what we gained; the row
with its area, `competitor areas` with the full list, the cell.

When a competitor turns out to cover one part only and nobody has said so,
do not stop to ask: read the rows of that part, leave its others unrecorded,
not `missing`, and ask in the report whether to limit it.

A row added on the way is still empty at the other competitors. When the
listed items are done, run `plan --json` again, look for each `theirs` item
with reason `never-checked` on that competitor's pages, and record what you
find. Repeat until none is left; in a run for one competitor, none of its own.
Rows of a part it does not cover stay unrecorded, as said above.

Leave a competitor cell nobody looked for unrecorded, never `unknown`: the
next `plan` lists it again, while `unknown` counts as checked. The note of
an `unknown` says what you looked at and what stopped you. If you have to
stop early, tell the user how many cells were not checked.

### 4. Report

```bash
lidar.js diff      # what changed since the matrix git has committed
lidar.js report    # gaps, edges, unknowns
```

Tell the user, in this order:

1. **What changed since last time**: new gaps, gaps that closed and why, edges
   won, and edges lost: say who has it now, or what else ended it.
   On a first run there is no "last time"; skip this and say so.
   `no-longer-compared`, `compared-again` and `areas-moved`: the areas moved,
   no product did.
   But a status change printed under such a count (`recorded` in the JSON) is
   news about the product: report it.
   `new-row`: the last matrix did not have the row, so nobody is known to have
   shipped anything. List these gaps and edges apart from those on known
   rows. `newly-checked`: the reading got fuller, no product changed.
   A changed competitor cell, or a gap or an edge it opened or closed, is news
   about the product only when the page shows that the product changed;
   otherwise say that the reading got fuller.
2. **Gaps**, most widespread first: the feature, how many competitors have
   it and which, how many were not checked, and where it would go here.
   Counts are out of the competitors compared on that row: say who is
   compared only in part, and that "1 of 1" is weak pressure.
3. **Edges**: what this project has that no checked competitor does.
4. **What could not be verified**, as its own list, with the reason for
   each. Never leave this out and never fold it into the lists above.
   When no cell is `unknown`, still name the limits of the reading: what rests
   only on `claimed` or `reported`, a copy read in place of the original, a
   page that did not open.
5. **Commit `.lidar/`**: ask the user to. The next run's diff is measured
   against what git has, so an uncommitted run is invisible to it.
6. **Competitors you came across** that are not tracked: name, URL, why.
   Ask whether to add them. Do not add them yourself, and do not search for
   them here: that is what `discover` is for.
   Then the features you found outside a competitor's areas, asked likewise.
7. **Last line, when the user asked for a plain run** (no product named, no
   proposal just before): "To look for competitors you do not track yet:
   `/lidar discover`", written the way this agent calls a skill (`$lidar
   discover` in Codex).

## Rules

- **Unknown is not partial and not missing.** A page behind a login, a
  checkout you cannot reach, a site that would not load, code you could not
  make sense of: `unknown`, with the reason. `partial` means you saw part
  of the feature. `missing` means you read the pages where it would be and
  it was not there. If the product hands the feature to another page,
  module or tool, read that too before you call it missing; if you
  cannot, it is `unknown`.
- **Areas say what a product is about**, never "could not tell". A single row
  inside them that makes no sense for one product (importing from a product,
  asked of that product) is `missing`, with the page you read and a note on
  why it does not apply. Word new rows to fit all: "import from another app".
- **Nothing from memory.** What you remember about a product is not
  evidence, and may be years old. A competitor cell comes from a page you
  or your subagent opened in this session. Without one it is `unknown` if
  the site stopped you or you could not tell, unrecorded if nobody tried or
  the block is on our side (no web tool, a sandbox).
- **Do not get past a wall.** No signing up, no logging in, no placing an
  order, no submitting forms on a competitor's site. What is behind the
  wall is `unknown`.
- **One row, one meaning, forever.** A row's id is its identity across
  runs. Reuse the existing row when the feature is the same; never rename
  an id, and never add a second row for the same thing under a new name.
  If `feature add` prints similar rows, check them before you go on.
- **Same grain on both sides.** Write competitor features at the same
  level of detail as ours. A row is something a user would choose a product
  for. An improvement or an option of a feature that has a row goes into that
  row, its evidence, note and status, and gets none of its own. Split a row
  that is a category; merge nothing the user would see as two features. There
  is no limit on how many rows a run adds.
- **User-facing only.** CI, monitoring, hosting and internal tooling are
  not rows.
- **Never edit `.lidar/*.json` by hand.** Use the CLI: it is what refuses
  a claim without evidence. If a command refuses, fix the claim, not the
  file.
- **Not every gap should be closed.** Say which gaps look like table
  stakes (most competitors have it) and which are one competitor's
  speciality. Do not turn the list into a roadmap unless asked.

## Out of scope

Pricing, tech stacks, positioning and effort estimates. If the user asks
for one of these, answer it as a normal question, outside the matrix.
This limits what you analyse, not which rows exist: when a competitor's
product offers one of these to its users, that is a feature row like any
other.
