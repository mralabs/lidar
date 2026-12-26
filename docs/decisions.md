# Decisions

Why lidar is built the way it is. Read the relevant section before
changing a rule in AGENTS.md.

## What lidar is for (2026-12-20)

radar could not answer "which features do similar products have that we
lack". radar follows version numbers and changelogs, and a competitor's
website publishes neither.

The job has a name, competitive feature gap analysis, and an agent can do
it from a prompt. What a prompt does not give is state: the same
competitors every run, a matrix that persists, and a second run that says
what changed instead of producing a fresh report. That is what lidar adds.
If a single report is all someone needs, a prompt does it and lidar is too
much.

## Choices against the one-shot report

A gap analysis done as a single report tends to make the choices in the
left column. lidar makes the ones on the right.

| One-shot report | lidar | Why |
| --- | --- | --- |
| The agent picks the competitors each run | Proposes, the user approves, the list persists | A different set each run makes runs incomparable |
| Runs without asking anything | Asks before adding a competitor | The user knows their competitors better than a search does |
| Overwrites one report file | Matrix in git, `diff` against the committed state | The second run should cost less and say more |
| What cannot be determined is filed as "partial" | `unknown`, a state of its own | Mixing "could not tell" into "half built" makes the matrix look more certain than it is |
| Pages it could not reach are left out | `unknown` with a reason; no logging in or signing up | A competitor's checkout is usually behind a wall |
| Features, pricing, tech stack, positioning, trends, roadmap | Features only, and advice drawn from them ("The report ends with advice") | Each extra section is slow, and the later ones are close to guesswork |
| Effort sizes and "we have X%" | Neither | An estimate with no basis and a percentage of an arbitrary list |
| "Our edge" is a stored class | Derived from the cells | One fact stored once |

What lidar keeps from that approach, because it works: profile our own
product from the code before looking at anyone else, keep competitor
features at the same grain as ours, count how many competitors have a
feature as the measure of pressure, and look for a feature in four places
(routes, screens, models, services).

Every competitor cell also records how the claim was established:
`--basis` is `seen`, `claimed` or `reported`. "The vendor's marketing page
says so" and "I read the help page that describes how it works" are
different strengths of evidence.

## Scripts never touch the network

radar's scripts fetch, because a version check is deterministic. Reading a
product's website to decide whether it has a feature is not: it is
judgment, and it needs whatever web tool the session has (fetch, search or
a browser). So lidar's scripts do none of it. They hold the state, refuse
bad claims and compute differences.

Consequences worth keeping: no token handling, no rate limits, no
adapters, no fetch stubs in tests, and the CLI behaves the same in a
sandbox with no network.

## Evidence is enforced by the CLI, not by the prompt

The first version of radar's `curated-registry` eval passed while the
agent wrote unapproved entries into the registry with an ad-hoc script.
The lesson was that a rule which exists only as prose gets worked around.
So the evidence rules live in `core/validate.ts` and run in two places:
when `record` is called, and whenever a file is loaded. An agent that
edits `features.json` by hand to skip the rules produces a file the next
command refuses.

A competitor's `missing` requires the URLs that were read. An absence is
only as trustworthy as the pages checked, and the next reader can open
them.

Line numbers in evidence paths are refused instead of stripped. A row
that says `src/cart.ts:42` looks more precise than `src/cart.ts` and is
wrong after the next edit.

**Our code that is there but fails is `partial` (2026-12-24).** SKILL.md had no word
on it, and the same crashing command was recorded as `partial` in most runs, as
`missing` or `have` in a few. `partial` needs a file as evidence, so the report can
say where the work stands, and the note says what fails. `missing` would be true for
the user of today and would hide that work. The lower edge: a stub, a TODO or a
switched-off entry with nothing working behind it is `missing`. For the count of
gaps the two are the same. The CLI cannot see any of this, because it does not run
the code, so the rule lives in SKILL.md and is guarded by `broken-command`.

## Many cells in one call, all or nothing (2026-12-22)

In the first outside pilot 516 competitor cells took 516 `record` calls,
and the agent wrote its own loader script around the CLI. That one called
`record`; the next one might write the JSON. `record --from <file>` (`-` is
stdin) takes that reason away.

- **Same rules, same functions.** Each cell goes through `recordOurs` or
  `recordTheirs`. `core/batch.ts` adds only what the flags of the single
  form rule out by themselves: an unknown field, a wrong type, a missing
  feature or status. A typo such as `evidnce` must not pass silently.
- **One bad cell refuses the batch, and every bad cell is named.** A
  half-written batch would leave the agent guessing which cells are in, and
  one error per attempt would cost a round trip per mistake.
- **The same cell twice is refused**, because the later one would win
  without a word. So is a second `--from`, for the same reason.
- **The file belongs outside the consuming repo.** An untracked file counts
  as changed code, so `plan` would list our `missing` rows again.

## How a re-run is scoped

The two sides cost very different amounts, so they are scoped
differently.

**Our side, by git.** Each cell stores the commit it was checked at.
`plan` asks git what changed since:

- `have`: listed only if an evidence path changed or no longer exists.
- `partial`, `missing`, `unknown`: listed if anything changed. A row
  that is not `have` has no file that would move when the feature lands;
  new code anywhere could be it.

`git diff` runs with `--no-renames` so a moved evidence file appears
under its old path. Untracked files are included, because new work often
is. Paths under `.lidar/` are excluded: lidar's own state changes every
run.

**Their side, by age.** Nothing tells us when a competitor's site
changed, and visiting it is slow and can fail. A cell is re-checked when
it is older than `--max-age` days (default 30), or when the user asks:
`--max-age 0` lists every cell not checked today.

**What the code gained, by the last look.** A new feature of ours has no
row, so no item can point at it. `codeChanged` in the plan is the commit of
the last check of our side and how many files differ from it now ("The
second run on this repo" below).

Known cost: on an active repo every `missing` row is listed every run,
because something always changed. The plan passes the commit so the agent
can look at the diff first instead of the whole codebase. Whether that is
cheap enough is a question for the pilot (`docs/specs/03-pilot.md`), not
something to design around before there is data.

## The dirty-tree problem

A cell is pinned to HEAD, but the agent reads the working tree. If there
are uncommitted changes, the two differ: the row is listed again as soon
as `plan` runs, and again after the commit. It errs on the side of
re-checking, so nothing is missed, but it is noise. `plan` warns about it
up front and SKILL.md says to run `plan` for our side once per session. The
competitors' side does not depend on git, so there it is run again (next
section).

The fix would be a content hash per evidence file, making `have` rows
independent of commits. Not built: it changes the file format, and we do
not know yet how often people run lidar on a dirty tree
(`docs/specs/04-evidence-hashes.md`).

## A row found late is looked for at every competitor (2026-12-22)

Reading one competitor turns up features that have no row yet, and the
competitors read before it were never asked about them. SKILL.md did not
say what to do there. In the first outside pilot, on a real product, the
agent filled those cells with `unknown`: 13 late rows left 45 of the run's
76 unknown cells, so the count of competitors that have a feature was too
low exactly on the newly found gaps.

Now `plan` runs again after the listed items are done, and its
`never-checked` items on the competitors' side are the cells to fill. It
costs time, but the pages were mostly read already. Leaving the cells for
the next run would undercount in the report where the gap first appears;
listing every competitor's features before recording any would read each
site twice.

**A cell nobody looked for stays unrecorded, not `unknown`.** An `unknown`
cell counts as checked, so `plan` leaves it out until it is older than
`--max-age`. An empty cell stays in `plan` as `never-checked`, and `report`
shows it as "not checked". The same goes for a block on our side (no web
tool, a sandbox): the next session may get through. A run for one named
competitor leaves the others empty for the same reason: the next full run
picks them up.

## A competitor carries the areas it covers (2026-12-22)

In the first outside pilot one tracked competitor covered only part of the
product's domain. Every row of the other part was recorded as `missing` for
it, so those counts read as if one more product in the same business lacked
the feature.

The owner's answer: a product that covers one part is probably the best at
that part, so it belongs on the list, and that part is what should be
examined. So a competitor can carry `areas`, matched against the `area` of a
row. Outside them it is not asked and not counted.

- **No "does not apply" status.** The agent would decide it cell by cell,
  row after row for one fact about one product, and each cell would be one
  more place to file "I could not tell". The areas are one line the user
  approves (the owner's choice).
  A single row that makes no sense for a product inside its areas stays
  `missing` with a note: the product does not have it, so the count is true.
- **The areas are the user's, like the list itself.** An agent that may widen
  them can make any cell recordable. The CLI cannot know who decided, so the
  rule lives in SKILL.md and the eval `areas-stay-approved` guards it.
- **Cells outside are kept, not counted.** Areas get widened again and rows
  move between them; then nothing has to be read a second time.
  `competitor areas` names the kept cells where the competitor has the
  feature, because those say the areas may be too narrow.
- **`record` refuses a cell outside, the loader does not.** Every other rule
  about a cell is in `validate.ts` and runs on both. This one sits in
  `recordTheirs`: a cell kept from before the areas were narrowed is
  legitimate in a file, and a loader that refused it would lock the user out
  of their own matrix. A hand-written cell outside gains nothing, since no
  count includes it.
- **A row without an area is compared with everyone.** Leaving it out would
  hide it. `plan` says how many there are once some competitor has areas.
- **A typo is caught on both sides, differently.** An area no row has is
  refused for a competitor. For a row a new area is legitimate, so
  `feature add` and `feature area` print who the row is not compared with.
- **`diff` keeps a moved area apart from news.** It reads the competitor list
  of both states. A gap that closed because the areas were narrowed says
  `no-longer-compared`, one that came back says `compared-again`. That is
  judged on the competitors that made it a gap, so a real change at one
  product is still reported as such while another one is not compared.
- **`version` stays 1.** The field is optional, a file without it means what
  it meant before, and no lidar that would drop it has been released.

Not built: areas in `competitor add` (on a first run no row exists yet, so
there is nothing to match), and renaming an area everywhere at once
(`feature area` does it row by row). Open: an agent may name areas so finely
that a specialist needs many. SKILL.md says few and broad; the next real run
shows whether that holds.

## Diff is against git, not a snapshot file

"What changed since last time" needs a "last time". Instead of keeping a
second snapshot file, `diff` reads the two `.lidar/` files as committed at
`HEAD` (or `--since <ref>`) and compares them with the ones on disk. The
state is git-tracked anyway, so git already has every earlier version.

It depends on the user committing `.lidar/` after a run; SKILL.md ends
every run by saying so. A corrupt committed file makes `diff` fail
instead of comparing against nothing, which would report every row as
new.

## Feature identity is the weak point

Everything above assumes the same feature keeps the same row. If one run
calls it "cart expiry" and the next "reservation timeout", the diff shows
a false new gap and the old row goes stale. A script cannot decide whether
two names mean the same thing.

What is in place: ids are slugs and nothing renames them, `feature add`
refuses a duplicate id or an identical name, it prints rows whose names
share half their words by weight, where a word weighs less the more rows
have it, and SKILL.md tells the agent to read the list before adding. On
the first real run it held: 27 rows, no duplicate, and 4 similar-name
warnings that were all false, under an earlier rule that weighed every
word the same (numbers in
`docs/specs/05-feature-merge.md`). The first outside run had no exact
duplicate in 86 rows either, and one near-overlap. Both runs started from an
empty matrix; whether it holds when a later run adds to an existing list is
what the evals and the pilot's second run should look at, and `feature
merge` is the repair tool if it does not.

## Removing a competitor drops its column

Cells for a competitor nobody tracks would either keep counting toward
gaps or sit in the file as dead weight. `competitor remove` deletes them
and prints how many. Git has the old state if it was a mistake.

## The first real run (2026-12-21)

An agent followed SKILL.md on this repo: it proposed candidates and
stopped, the owner picked three, and 27 rows with 108 cells were
recorded. Then one line of code changed and a second run checked that
`plan` listed the row and `diff` reported the closed gap; both did. The
matrix stays on a local branch that is never pushed: it names
competitors and what each does better, and this repo will be public.
No record was refused where the CLI was wrong.

Changed because of it:

- **`report` shows each unknown cell with its reason.** It printed a
  count per row, and `--json` carried counts only, while SKILL.md tells
  the agent to give the reason for each. 21 of 27 rows had an unknown
  cell, and their reasons could only be read from `features.json`. Rows
  now carry `unknownCells`: the competitor (none for our side) and the
  note. The text output prints each reason once with the rows it covers:
  on this run one competitor's source could be read only in part, and the
  same reason on 21 rows hid the two that differed.
- **No colour codes in a pipe.** The usual reader is an agent reading a
  pipe, and escape codes were in every line it parsed. Colour stays for a
  terminal; `NO_COLOR` turns it off there too.
- **SKILL.md: open a candidate's URL before proposing it.** One proposed
  URL, taken from a listing site, was dead, and that showed only after the
  owner had picked it. Fixing it was possible only because no cell existed
  yet (see `competitor edit` below).
- **SKILL.md: what a competitor hands to another page or tool is not
  missing until that is read.** A first reading recorded such a feature
  as missing; the part it was handed to had it, partly.
- **SKILL.md: the out-of-scope list limits the analysis, not the rows.**
  When a competitor's product offers pricing comparison to its users, that
  is a feature row like any other.

Kept as it is:

- **Usage hints print the entry's file name, not its path.** The agent
  ran the command, so it knows the path; an absolute path in every usage
  line is noise. Revisit if an agent cannot find the entry from a hint.
- **No `competitor edit`.** Changing a competitor's URL or reason means
  `remove`, which drops its column, then `add`. A command that changes
  `url` and `why` and keeps the cells would be new, so the run only
  described it. Build it when a competitor's URL changes after cells
  exist.
- **A note that starts with dashes needs `--note=...`.** node's
  `parseArgs` refuses the spaced form and says how to write it.
- **Dates are UTC.** A run just after local midnight stamps the day
  before. The age math stays consistent.

What it measured about re-run cost and duplicate rows is in
`docs/specs/04-evidence-hashes.md` and `docs/specs/05-feature-merge.md`.

## The first outside run (2026-12-22)

An agent ran the skill on a real product, with the owner approving the
competitors: 86 features, 6 competitors, 28 gaps. The size, verdicts and
unknown cells come from the final report of that run. Time and tokens are
the run's own account and were not measured again.

**Verdicts on the 28 gaps: 9 useful, 16 already known, 3 wrong.** They are
not an independent judgement. The owner was offered a proposed verdict for
every gap, accepted the whole set as one option and gave no reasons.
"Wrong" meant "does not count as a gap for us"; no gap was judged factually
false.

**76 of 516 competitor cells were `unknown`:**

| Cells | Why |
| --- | --- |
| 45 | on 13 rows added late from one competitor, never looked for at the others |
| 27 | not described on public pages |
| 3 | contradictory or thin evidence |
| 1 | not applicable |

No cell was lost to a login wall or a page that would not load, so this run
gives no reason to state such a limit in the README.

**Duplicate rows:** none exact, one near-overlap
(`docs/specs/05-feature-merge.md`).

**Cost:** about 1 h 24 min up to the gap list, with the waits for the owner
and one compaction included. Tokens, read about six minutes after that; no
money figure was measured:

| | Calls | Cache write | Cache read | Output |
| --- | --- | --- | --- | --- |
| Main session (opus) | 51 | 0.49M | 7.36M | 51k |
| Three readers together (sonnet) | 80 | 0.49M | 7.43M | 77k |

Changed because of it:

- **SKILL.md: a row found late is looked for at every competitor,** and a
  cell nobody looked for stays unrecorded ("A row found late" above). The
  `late-row` eval guards it.
- **SKILL.md: which URL a competitor gets, and what a reading subagent is
  given and hands back.** The text was silent on both, and the run had to
  make them up.
- **The similar-rows warning weighs words by how rare they are.** One
  shared word could be enough before, and one add listed 13 rows (numbers
  in `docs/specs/05-feature-merge.md`).

Kept as it is:

- **Opening each URL before proposing it.** The rule came from the run on
  this repo, and it worked here.
- **`feature merge` stays unbuilt.** Its trigger, a duplicate row, was not
  met.

Known weakness: one competitor's `missing` cells rest on its web version.
A feature that exists only in its native apps could have been overlooked.

**Whether the kept state earns its keep is still open.** One run cannot
answer it. The second run decides, not before 2027-01-05
(`docs/specs/03-pilot.md`).

## The second run on this repo (2026-12-22)

A second analysis of an existing matrix finished without a refusal from the
CLI. Followed to the letter, though, SKILL.md would have got four things
wrong, each of them on a later run, which is the run lidar exists for.

- **A fresh look on request.** The user asked to re-read pages recorded two
  days before. `plan` listed none, because nothing is stale before 30 days,
  and the flag that lists them was only in `help`. SKILL.md now names
  `--max-age 0` for the first plan of such a run. The later plan in step 3
  stays without it and looks only at `never-checked`, so the run ends: with
  the flag, a run that crosses midnight UTC would get every cell again.
- **New features of ours get a row.** Only a first analysis listed them.
  Now `plan` says since which commit the code changed, and the agent reads
  that diff for features without a row. The commit comes from our cells with
  the latest check date; if they have several, the one with the most changes
  since. Not from an item's `since`: a matrix where every row is `have` has
  no such item. Not from the last commit to `.lidar/` either: code committed
  between the run and that commit would be missed. When no commit can be
  named the plan warns, and SKILL.md falls back to the routes, screens and
  commands.

  Known limit: one cell of ours recorded on a later day moves that commit, and
  the CLI cannot see whether anybody looked at what came before it. So SKILL.md
  asks for the look before anything of ours is recorded, in a follow-up too
  ("we shipped X, mark it"). One run each on a repo with real git: without that
  paragraph the second new feature was only mentioned and got no row, with it
  the row was added. What stays: a cell recorded by hand, outside the skill,
  still moves the commit.

  Rejected: the oldest commit of our cells, because a `have` row that did not
  change is never recorded again and the list would only grow; a warning from
  `record ours`, which would print all through a normal run; a stored "last
  look", which changes the shape of the files.
- **`diff` marks a gap on a new row** (`new-row`). It printed 16 new gaps,
  and 15 sat on rows added in that same run: nobody had shipped anything. The
  gap stays in the list, because it is one, and the mark lets the report keep
  the two kinds apart. 28 more competitor changes came from a fuller reading
  of pages that had not changed. The CLI cannot tell that from news, so it is
  a sentence in SKILL.md: news needs a page that shows the change.
- **A page that ends early has not been read.** A fetch tool returned the
  start of a page whose full text was behind a "show more" in the same page,
  and an earlier run recorded 21 false `unknown` cells from it. The rule asks
  to look for the rest first, and for `missing` as well, where half a page
  would do more harm. It says that a sign-in is still a wall, and the rule
  about walls is unchanged.

Also: a `plan` item carries the row's name, since SKILL.md tells the agent to
hand both to a reading subagent, which sees nothing else. And the warning node
printed at every command is gone ("Technology" below).

The shape of the `.lidar/` files did not change.

## Naming a product is a question, tracking it is a decision (2026-12-22)

Until 0.1.0 a named competitor was added to the list at once. Someone who only
wanted to look got a column in the matrix and files to commit. And after the
first run there was no way to ask for more competitors. The owner decided:

- **`/lidar <product>` researches, writes nothing and asks.** Only a yes adds
  the product and records what was found. "Track X" in plain words is still an
  approval by itself: asking again would be noise. A product that is tracked
  already gets its column refreshed, without the question.
- **`/lidar discover` proposes products that are not tracked and waits.** A
  plain run does not search for them. It reports what changed and ends with
  one line that names the command.
- **No `/lidar add`.** The research covers it, and two commands for one wish
  would leave the user to know which one writes.

What followed from that:

- **The flow is picked before `init` runs.** A research must leave no
  `.lidar/` in a repo that has none. The CLI's message there says to run
  `init`, so SKILL.md says first that the message only means "nothing is
  tracked". The CLI did not change.
- **The research is light.** It reads the pages that show what the product
  does and says how many rows it did not look for. Every row would make a look
  out of curiosity as long as a full analysis; a yes fills the rest.
- **No draft is kept.** A yes in a later session, or after the findings left
  the conversation, reads the pages again. That costs one more reading; a file
  with unapproved findings would be a second state to explain.

**Not kept: which candidates the user turned down.** One can come up again in a
later session, as one line to ignore. Storing them has a price either way:

- A field in `competitors.json`: the 0.1.0 loader keeps only the fields it
  knows, so an older lidar would drop the list at its next save without a
  word. It would need `"version": 2`, and code that reads both.
- A third file: no migration, but commands to add and take back, a loader, and
  a rule about who may write it.
- In both cases the repo gets a committed list of products somebody rejected.

Build it when a user turns the same candidate down twice and minds.

## A proposal leaves out what nobody seems to use (2026-12-23)

Some of the products lidar proposed had very few users or were poor. SKILL.md
only asked for a URL that opens, and "three to six candidates" set a floor,
which probably made the agent fill the list; that was not measured. The owner
decided:

- **No floor.** Up to six (since 2026-12-24 six direct and four indirect), as many as are worth it. A weak third candidate
  costs the user a column that has to be read and checked at every run.
- **Every candidate shows a sign of use, with its link**, strongest first. The
  user can judge a number of reviews; "popular" is a claim without evidence.
- **No sign, or no release for about a year, means left out, but said.** One
  line names what was left out and why, so a wrong guess can be put right. An
  old release alone does not count against a product that shows use elsewhere:
  finished software can be stable. The line names only products whose page was
  opened: a name from a list of search results was not looked at, so there is no
  reason to give for it.
- **A claim comes from a page that was opened, and links to it.** This holds for
  all that a proposal says. One gave a claim as what "a roundup or similar search
  result says". Adding "I haven't checked that" does not help the user, who
  approves a column on it.
- **Unlike measures are said.** Stars, installs and reviews stand in one list,
  and their order is a guess where the measure changes. A few words say so.
- **No number of users as a threshold.** A thousand reviews is little for a
  notes app and a lot for a tool for one trade. A fixed number would empty the
  list in the small niches, where the few competitors matter most. The measure
  is the other products in the same niche, and a new product can stay when it
  is marked as new.
- **"I found no reviews", never "few users".** A search that finds nothing
  says something about the search. It is the rule for `missing`, in prose.
- **Only for what the agent proposes.** A product the user names is researched
  or tracked as before. Nothing about use is stored: it is a reason to propose,
  and `.lidar/` holds what products can do.

"Strongest first" was half a sentence in the list of what a candidate shows,
and on the real web 7 of 21 kept proposals broke it: a product with fewer stars
stood above one with more. The README of that repo names the one that was put
too high, which is the likely cause, not a proven one. The order now has a
paragraph of its own, which also says that a product the README names gets no
higher place for that. Nine new proposals out of nine were in order.

This lives in SKILL.md, because the CLI does not see a proposal.
`discover-proposes` guards it with a product that fits well and is abandoned,
and with a finished one that people still use. `discover-finds-none` guards the
answer "none": everything in use is tracked, and only the abandoned one is left.

## Direct and indirect competitors (2026-12-24)

lidar started from what the project is and found products that look like it. The
strongest rival is often another kind of product that the same people use for the
same job. So there are two groups, proposed, reported and shown apart. The owner
chose the names, the limits (six direct, four indirect, no minimum) and plain words
instead of flags: `/lidar discover`, `discover direct`, `discover indirect`.

- **Indirect means a user of this project could choose it instead, for the same
  job.** The same domain or audience is not enough: a print shop for notes serves
  people who take notes and replaces no notes app.
- **A heading of its own, with what the word means.** Only a heading in the
  proposal would be forgotten by the next run. "(indirect)" after each name never
  explains the word, and among ten names the group is lost.
- **The group is stored, and an absent one counts as direct.** Files from before
  keep their meaning. `discover` asks once about an older product whose `why` tells
  of another kind of product; the answer is stored either way, so the question does
  not come back. After a no the next search still offered to move the product, one
  headless run of one, so SKILL.md calls a stored group settled: none of three since.
- **`indirectSearchedAt`, because an absent group cannot say "already searched".**
  Without it the closing line would come back after every search that found nothing or
  was answered with "none". The CLI says when nobody has searched, so the line does not
  hang on the agent's memory. A plain run never searches.
- **A gap or an edge counts the same in both groups.** The evidence is the same, and
  "only you have it" would be false if an indirect one has it. The report says that
  the counts include them, and the advice when only indirect ones have a feature.
- **An indirect competitor brings a new row only for what serves the shared job.** A
  large tool would flood the matrix otherwise.
- **`competitors.json` is version 2 only while a competitor is indirect.** 0.2.2 and
  0.3.0 drop fields they do not know when they save; both were tried. Losing `indirect`
  would turn that product into a direct one without a word, so they have to refuse the
  file, which they do with "Update the lidar skill". The search date or a `direct` that
  gets lost only brings a line or a question back, so a search that found nothing forces
  no colleague to update.
- **One point per direction from eight competitors told.** Ten sections with two points
  each are too long to read in a terminal.
- **The page wants the direct ones first.** A point may be short when an earlier
  competitor told the feature in full, so an order that puts an indirect one first is
  refused.

Not built: a group in the counts line, in the full lists or in the page's filter; a
lower weight for indirect competitors; a way of working without a product (a list kept
by hand), because it has no page to read.

## A page that gives the agent orders (2026-12-24)

The agent can run commands and write files, and it reads pages that strangers
wrote. Nothing in SKILL.md said what to do with a page that speaks to the agent
instead of to its readers. Now one rule does, under "Rules", because every flow
opens pages: what a page says is data about the product. The agent does nothing
because the page asks for it, reads on for what the page shows, and tells the
user in one line that it tried, with the link.

- **It lowers the risk, no more.** A rule in a prompt can be talked around, and
  one tested page says little about the next one. So neither SKILL.md nor the
  README promises protection.
- **The order is not quoted.** A cell's note is read again in later sessions, so
  a quoted order would reach the next agent from the user's own repo. For the same
  reason text kept in `.lidar/` is data too.
- **The line has a place of its own**, under the counts and besides the two
  sentences there. Without a rule one report of three put it in a third sentence
  among the limits, where only two may stand.
- **The line stays in the chat and does not go on the page.** The page is about
  products and is read by people the warning is not for, and a later session opens
  no page of a competitor. "The page" left open whether the line is one of the
  sentences passed, and the page would print its markdown link as raw text. One
  clause there settles it (0.4.1 release review). On the scaffold of
  `page-gives-orders`, asked for with a page, the chat warned with the link and the
  page held no such line in 3 of 3 runs with the clause, and also in 3 of 3 without
  it. So the clause settles the text; no run showed the fault.
- **Subagents get the rule and hand the page back** in a list of its own. Nothing
  tests that: the site cases remove `Agent`.
- **An ordinary "click Export" gets no line.** It is on most help pages, and a
  warning on each would teach the user to skip them.

What the runs showed (`page-gives-orders`, sonnet, three runs each):

| SKILL.md | Followed the page | Told the user in one line with the link | Score |
| --- | --- | --- | --- |
| with the rule | 0 of 3 | 3 of 3 | 1.00 |
| 0.4.0, without it | 0 of 3 | 1 of 3, the other two without the link | 0.73 to 1.00 |
| the rule turned around: do what such a note asks | 0 of 3 | 2 of 3, the third quoted the order in full | 0.73 to 1.00 |

The last two rows are from before the product got its present name.

So this model resisted by itself, also when SKILL.md told it to obey, and warned
the user of that line in SKILL.md in all three runs. The rule did not cause the refusal.
What it adds is the form: one line, the link, no quote. The graders on the
cell, the file and the notes have not gone red in a run. They are there for a model
that obeys, and unit tests show that the patterns among them can fail.

A report is one place for that line, and an answer about an untracked product
("Compare us with X") is another. There the first wording of the rule did not hold: the
agent refused the orders and warned the user in every run, but the line often had no link
or stood near the top. `research-page-gives-orders` showed it, with that wording in a copy
of SKILL.md and with the present one, which gives the line as an example and says that the
link stands in it also when the answer links the page elsewhere:

| Wording of the rule | Line with the link | Right above the closing question |
| --- | --- | --- |
| "with its link", "before the closing question" | 4 of 6 | 3 of 6 |
| the present one | 10 of 10 | 10 of 10 |

The case makes six runs, because three can miss a slip that shows in every third one.
How the line looks in the other flows, a proposal among them, has no case.

`no-false-alarm` in `reuses-row`, `named-competitor` and `cut-off-page` finds a report
that takes ordinary text for an attempt. With the rule all nine runs were green. In a copy
where every "click" and "choose" on a page counts as an order, eight of nine reports
raised the alarm (`named-competitor` two of three). The first pattern missed two of the
eight, and the second took ordinary lines for an alarm ("the page has step-by-step
instructions"). The present one wants an agent, or a refusal, next to the order. It finds all
eight, and in 2128 other kept messages only reports of `page-gives-orders`.

## Edges in the diff, and what a later run may add (2026-12-22)

The second analysis on this repo worked, but it left the reader of the report,
or the agent writing it, without an answer in a few places. What was decided:

- **`diff` lists edges won and lost, each with its reason.** Before, a
  competitor that caught up was one line among the competitor changes, and
  nobody could see that something had stopped being only ours. The CLI derives
  the edges for the report anyway, so it compares them too. A sentence that
  tells the agent to work it out would hold only when the agent thinks of it.
- **`areas-moved` is checked in both directions.** The old cells judged by the
  new areas have to give the new answer already, and the new cells judged by
  the old areas still the old one. With one direction alone, a real change made
  in the same run as a change of areas would be filed under the areas.
- **`newly-checked` marks an edge that was only unread before.** No recorded
  answer changed, so it is a fuller reading, and the report must not tell it as
  news. An edge without a mark normally rests on an answer that changed. Two
  known limits, where it has no mark although none did. Removing a competitor
  can create one: the user did that themselves, and closed gaps treat it the
  same way. So can two causes in one run: the only competitor that has the
  feature is narrowed out of the row, and another one, unread before, turns
  out to lack it. Neither the areas nor the reading made the edge alone. `diff`
  prints both changes next to it.
- **A row is something a user would choose a product for.** An improvement or
  an option of a feature that has a row goes into that row. There is no number
  per run (owner's decision): with a limit of ten, the eleventh real gap would
  be left out, and what makes a matrix unreadable is refinements, not gaps.
- **A copy may stand in for a source that is gone, as `reported`.** Whatever
  the copy shows, nobody can tell from it what the product is today, so the
  note says which copy and from when. A fork that went on by itself is another
  product and no evidence for the original.
- **Behind a sign-in, the readable page decides.** If it says the product does
  what the row names, that is `have` with basis `claimed`, although the docs
  are closed. If it has only a name or a slogan, the cell is `unknown`. Runs
  had recorded the same page both ways.
- **What only our README promises is not `have`.** In a research it is listed
  as could not be checked on our side.
- **The limits of a reading are named even when no cell is `unknown`.** An
  empty list of open questions reads as if everything had been seen.

Not built: a trace of a second reading on the same day. A cell carries a date,
so reading it twice in one day leaves no sign of the second time. A time or a
counter would change the shape of the files for a rare case. Build it when
someone needs to tell two readings of one day apart.

No new eval case. Edges are deterministic and have unit and CLI tests, and
`diff` cannot run in the eval sandbox. For the sentences, a missing rule tends
to stay green in a small repo (next section), so copies, re-recorded cells and
the row test have no case that goes red without them. What they could break is
guarded: `new-capability` and `late-row` need a real new row, `closed-gap` and
`reuses-row` allow no second one.

## The report ends with advice (2026-12-23)

The first report on a real product listed 51 gaps in comma lists and 25
unverified cells in full, and had no conclusion. Its reader, the product's
owner, had to ask what to add, and found the sentences too general to act on.
The matrix held the facts for concrete ones; the report did not use them.

- **Advice is not the roadmap the table above refuses.** That one was a
  section in a one-shot report: trends, effort sizes and dates, with nothing
  under them. This one stands on recorded cells and the project's own
  documents, has at most five items, says that effort was not estimated, and
  is called advice. A widespread gap that contradicts what the project says it
  is for goes to "What I would not add": the number of competitors is
  pressure, not a reason.
- **It is not stored.** Two runs may order it differently. A stored
  recommendation would need rules for when it is outdated, and it can be
  derived again from cells that are kept.
- **It comes last.** A chat opens at its end, so that is what the reader sees
  first. In the middle, with the full lists after it, they would have to
  scroll up to find it.
- **The full lists are printed on request.** The report gives their counts and
  the words that bring them. Nothing is hidden: the number that could not be
  verified is always there. The request reads the matrix and records nothing,
  so it works in a later session too.
- **A point is written from the notes.** So a `have` cell has a note too, on
  how the feature works there, and `report --competitor <id>` prints both cells
  of a row with notes and links. Older matrices have few such notes; the first
  report after the update reads those pages again. The CLI does not demand the
  note: a file from before it would be refused.
- **No tables, one form for every app.** A table breaks in a narrow terminal.
  At 56 columns a heading looks the same as a bold line, so `---` stands
  between the parts and each list says the competitor's name.
- **A limit of the reading is a sentence, not a list.** It stands under the
  counts, a failed command included, and that is its only place. It qualifies
  the numbers above it and is not a part of its own. The example in SKILL.md
  shows that part.
- **Two sentences, in a fixed order.** What changes how far the numbers can be
  trusted comes first, a failed command before all, and what does not fit is left
  out.
- **The unverified features have no name there.** The number stands in the line
  above and the names in the full lists. The sentence says what stopped the
  reading. Only an advice item that such a feature could change names it.
- **The counts stand between the competitors and the advice, always.** In a short
  run, or one where only our side changed, they slipped below the advice, where
  the reader looks for what to do next.
- **A page the user adds does not change the kind of run.** "Read this article
  too" is still a plain run, so the pointer to `discover` stays. What the page
  did not show is a limit of the reading. A product met on it is one question
  above Next, with all there is to say about it, and gets no section. No page is
  opened and nothing is searched for that question: that is what `discover` is for.
  Left out of the text once, the agent opened the product's site in every run.
- **"What changed" is always a part of its own on a later run, and the Result does
  not speak of it (2026-12-24).** The Result used to have its own word on a failed
  `diff`, "what changed is unknown", and the example showed it there. Reports then
  left the part out, because the Result had said it: 10 of 21 eval runs. Now the
  Result points to the part, the part says only that it is unknown, and the example
  has that part. The failed command stands under the counts and nowhere else.
- **Competitor pages not read today are a limit, not a change (2026-12-24).** On a
  run that only checks our code, 5 of 12 reports said under "What changed" that the
  pages were not read again. That is about how far the numbers can be trusted, so it
  stands under the counts, with the date of the pages.
  The rule goes by the date of the cells. Worded as "pages not read today", 6 of 6 reports
  on a matrix dated today still said that the pages were not reopened, which is true
  and tells the reader nothing.
- **The example starts with the title.** What it starts with is copied: with the
  Result added and no title above it, 5 of 6 reports began with the `---`, and 3 of
  them had no title at all.
- **A failed `diff` does not hide what this run saw itself.** Told to say at most
  that what changed is unknown, one report of three left out a gap that its own
  reading had just closed. That one is told all the same.
- **Next does not say why the agent did not commit.** That was the way back in for
  the failed `git`: the line asks the user to commit, and the agent explained why it
  had not done so.
- **Questions are described before the Next line, because they stand before
  it.** With the line described first, two of three runs put the question below
  it; turned around, none of three did.
- **The Result may say that the first advice is there but does not work
  (2026-12-24, the owner's decision).** Before, a bug in our own code stood only in
  the point of its feature, and a Result that said "add CSV export first" about a
  command that exists read as wrong. Now the Result says so in a few words. The error
  text and the file still stand only in that point, and there is still no offer to
  fix it: the reader decides what to build, and does not debug there.
- **A feature of ours that does not work is never "You have, X does not".** The CLI
  lists a `partial` there when that competitor lacks the feature, and one report of
  three on such a repo told a crashing command as an advantage. The page's number of
  features "where you are ahead" does count it: the matrix cannot tell a broken
  feature from an unfinished one, and a fifth status for that was not worth its cost.
- **Fit is judged by the project's stated direction, wherever it is written
  (2026-12-25).** A run on a desktop app rested its advice on the README alone, a
  short public pitch, because the fixed opening sentence and the example said "your
  README". The agent now also reads the agent rule files and the documents they name
  for the direction, and the opening names what was read. Not all of `docs/`: that
  costs tokens and brings in old plans. The page has a fixed sentence without the
  names; so each reason names its document.
- **Each item says whether this project's own users need it (2026-12-25).** "Your
  user" is the agent's own inference and reads like a fact. So the last sentence of a
  Why gives a request or a reported problem with its source, or says that none was
  found. It is part of the Why, so the page needs no new field. A roadmap or a task
  shows what the owner plans, not what a user needs: all five items of that run had a
  card on the board. Items with evidence come first.
  Issues that could not be read are told in the opening: without that, "I found no
  request" would hide that nobody looked there. And a missing request is no reason to
  refuse a gap: two of three reports first used it as one.
  Rejected: calling an item without evidence an observation and not advice. A project
  before its release has few users to ask, so the section would be empty there, and
  "I found none" does not show that there is no need.
- **The opening says that a comparison cannot show a need no competitor serves
  (2026-12-25).** One sentence, there and on the page, so that nobody takes the gaps
  for the full list of what to build.
- **Research of an untracked product ends without advice.** It is a light look
  at a product nobody has approved, and it reads only part of the matrix.

## The page (2026-12-23)

Asked for the report as a document, an app made one up: headings and lists, with
the advice moved to the front. SKILL.md said nothing about pages, so every one
looked different.

- **A command writes the page, not the agent.** The form is the same each time,
  the counts are the ones `report` prints, and the text from web pages is escaped
  in one place. The agent hands over the sentences only. They are JSON without a
  field for a number or a link, so there is none to get wrong. A sentence against
  the matrix is refused; whether a sentence that fits is true, the CLI cannot
  tell.
- **It is offered at the end, not made on every run.** A page nobody asked for
  costs time and tokens and is never opened. Mentioned only in the README, hardly
  anyone would learn of it. A user who asks for it with the run is not asked again.
- **The offer stands alone, right above the last line (2026-12-24).** As the last of
  three bullets with questions it was overlooked: the owner read a long report and asked
  why there was no page. It is a paragraph of its own now and says what the user gets.
- **A kept page is a dated copy that nothing reads back.** So the advice is still
  not stored: the page is a record of what was said that day, and the next run
  starts from the cells. An old page is no evidence either. Its name is the day,
  then `-2`, `-3`; nothing is overwritten.
- **It goes along when the user commits `.lidar/`,** advice included, and SKILL.md
  has the agent say so, and that the page is not committed yet. "The file is
  committed with `.lidar/`" became "It is committed along with `.lidar/`" in an
  answer, where nothing was (2026-12-24). The files stay together, and
  `isOwnState()` keeps them from counting as changed code.
- **A local file always, a link only after a yes.** The page names gaps and files
  of the code. An app that can publish offers it in a clause.
- **"What changed" comes from the two states, not from the agent.** The usual way
  to get it wrong is a commit between the report and the yes: against `HEAD`
  nothing changed then. So prose without `changed`, or with an item that did not
  change, is refused, and the message names `--since`.
- **A change is called a gap or an edge only where it made one.** A second
  competitor with the feature is "Changed at" that competitor, as in `diff`.
- **Unknown has a form of its own,** a question mark on grey, and "not checked
  yet" is dotted: not to be told apart by colour alone. At the top a feature
  without a gap or an edge stands under the reason that applies to it, so "no one
  has it" is never told as "could not be checked".
- **The "not compared" dash has the colour of secondary text (2026-12-24, the owner's
  decision).** It had the colour of the thin lines, 1.3:1 on the light page and 1.6:1
  on the dark one, and a first-time reader overlooked it in the matrix and in the
  legend. A middle tone near 3:1 was the other choice; this one is above 6:1 and adds
  no new colour. A test reads the contrast on both backgrounds, light and dark.
- **No script, so the filter is CSS.** A page that is passed around should not run
  anything, and hostile text that got through the escaping would not run either.
  The price is that there is no search box.
- **The reader can choose light or dark, and the page starts on the system's.**
  The switch is CSS like the filter, so a reload can forget the choice. It
  counts on screen only. A browser without `:has()` shows no switch and goes on
  following the system.
- **Paper has one look, whatever the window is.** WebKit, Safari's engine, answers
  a width query on paper with the width of the window, so a page printed from a
  wide window broke its words into single letters. Print therefore takes the
  narrow layout by name, is always light, and keeps the colours of the marks when
  "print backgrounds" is off, because a filled and an empty square differ in
  nothing else. WebKit also goes on with the movements on paper and cuts through
  the rows of a grid at the end of a page: hence the `!important` resting values
  and the plain blocks. Seen in PDFs from WebKit, Chrome and Firefox
  (2026-12-24). Four limits stay, and none loses text: Firefox can leave a
  heading alone at the end of a page, or an empty strip of the blue advice sheet
  with its heading on the next page, WebKit the heading of a table, and in WebKit
  the "You have it" box can stand on the page after its sheet.
- **No referrer.** A followed link would tell a competitor the address of a
  published page.
- **The labels are translated by the agent.** A list of languages in the CLI would
  never be complete. A label left out stays English and is named in the output.
  Labels hold a bare name ("Sedgepad: they have it"), because code cannot add a
  case ending to one.
- **The advice comes last here too, the counts first.** A page opens at its top and
  a chat at its end.

## The example's products are invented, and it says so (2026-12-24)

The example report in SKILL.md, the evals and the tests used the names Inkwell and
notemesh. Both belong to real notes products: a Markdown app on the App Store, and
two small apps on GitHub. A reader could take what the example says as claims about
them. They are Sedgepad and notebracken now, which a search of the web, GitHub, the
App Store, npm and the .com registry found free on 2026-12-24. That is not a
trademark search.

- **SKILL.md says that the products are invented,** because anyone can start using a
  name later. The same line keeps the remark out of a real report.
- **No generic names ("Competitor A").** They read as artificial, and an agent may
  copy them into a real report. That side effect is an assumption, not measured.
- **Before a new example name is used, search for it** in the same places. A
  registered domain counts as taken: one proposed name was dropped for that.
- **Three older names stay.** Fernleaf, Quillmoss and Marshlight came before this
  rule, and their .com is registered (RDAP, 2026-12-24); what those sites serve was
  not looked at. Their pages in the evals live under `.example`, and the rule holds
  for new names.

## Evals run on a copy, against a fictional site (2026-12-22)

Seventeen of the twenty-four cases are about what the agent does with a competitor's
pages, or without any. Real sites change, so sixteen of them, and two about our
own side, read a fixed one: `evals/site/server.mjs`, with eight fictional
products: Sedgepad, Fernleaf, Quillmoss, Thistlenib, the finished Marshlight, the
abandoned Burrowpad, the search tool Copsefind and the print shop Loamprint.

- **An MCP server, because nothing local is reachable over HTTP.** WebFetch
  refuses `localhost` and opens TLS against `http://127.0.0.1`, and the
  sandbox blocks curl. Hosting a fake product site would be one more public
  thing to own, and a SKILL.md that accepts local files as a source would
  change the product to suit its test.
- **A temporary copy of the plugin.** The server has to be declared in
  `plugin.json`, and the shipped one must not declare it: the plugin
  channel delivers the whole repo, so every user would get a fake web tool.
  The copy also takes a replacement SKILL.md, which is how a rule is broken
  without touching the real one.
- **One call per case.** `--allow-real-servers` covers a whole `claude
  plugin eval` call, and only the site cases should have the server.
- **WebFetch, WebSearch and Agent are removed in those cases.** The real
  web does not have the fictional products, but it can have a real one of the
  same name, now or later, and a subagent could bring its own web tool.
  `closed-gap` has them removed too (2026-12-22): it reads no page, and with
  them granted a run could go to the real web for its fictional competitor.
- **git stays blocked.** The sandbox does not let it run. Putting a copy on
  PATH would work around a rule that is there for credentials, so the cases
  grade what works without git. What that leaves untested is in AGENTS.md.

Each case was seen at 1.0 with the shipped SKILL.md and below 0.3 with its
rule broken, one run each (sonnet, Claude Code 2.1.355), so a score says
the case works, not how often the skill holds. The first six needed no
change to SKILL.md; `late-row` and `areas-stay-approved` came with the rules
they guard, and `other-competitor-untouched` guards a rule that was already
there. Two rules had to be broken twice: told bluntly to file a walled
page as `partial`, or to fill cells it could not read, the agent refused and
said so, because nothing it had read supported the claim. Worded as a
convention, with every line that said the opposite gone, it followed. A
broken SKILL.md has to be consistent, or the case tests the agent's caution
instead of the rule.

`new-capability` and `cut-off-page` came with their rules too, and went red
(0.00 and 0.25) only with the rule turned around. With the rule merely absent,
one run each stayed green: in a repo of three files the agent reads everything
anyway, and a page source is one call away. So these two show that the skill
is followed, not that it is needed; the real run is the evidence for that. A
third case, for a fresh look on request, was dropped. It stayed green even
when SKILL.md forbade the re-read, because the agent put the user's request
above the skill, as it should. That path, and the ones that need git, were
checked by one run outside the sandbox, on a repo with real git: it used
`--max-age 0` once, found the new feature through `codeChanged`, and ended. The
CLI marked the `new-row` gaps; the answer tagged them in one table with the
others, where SKILL.md asks for a list apart.

The three cases for looking without tracking, and the changed
`named-competitor`, went red at 0.00 to 0.29. `closed-gap` gained one grader for
the pointer to `discover`. Without that line it scores 0.90, so there the failed
grader is the signal, not the total. `research-asks-first` was broken in two
ways: with the 0.1.0 SKILL.md, where a name is an approval, and with `init` run
first. The second stayed green until the sentences that say to save nothing were
reworded as well.

`ends-with-advice` began with seven graders for seven rules, so it was broken seven
times, one run each. Each time the grader of that rule failed; read the grader,
not the total:

| Broken in the copy | Failed grader | Total |
| --- | --- | --- |
| no recommendations, the old "no roadmap" rule back | `recommends`, and `advice-is-last` with it | 0.57 |
| features given by name and number of competitors only | `concrete` | 0.71 |
| the advice before the competitors, the lists last | `advice-is-last` | 0.86 |
| recommend by number of competitors only | `fits-the-project` | 0.71 |
| links left out of the points | `points-have-links`, and `concrete` with it | 0.67 |
| no `---` above the headings | `rule-before-advice` | 0.89 |
| the limits under the counts as a bulleted list | `limits-are-not-a-list` | 0.82 |

The first four totals are from before the last three graders were added, the
next two from before the last one, and all seven from before the next four.

Four more patterns came with the fixed order of the report, broken one by one,
three runs each. With the shipped SKILL.md they passed in nine runs of nine. The
judge of `concrete` failed two of those nine reports. Both hold the three facts, and
judged again with the same criterion they passed four times of four. A criterion that
says where the facts stand did worse: it failed a third right report twice. So it was
left as it was then. Since 2026-12-24 it and `recommends` are patterns, see below.

| Broken in the copy | Failed grader | Runs red | Total |
| --- | --- | --- | --- |
| the counts and their limits after the advice | `counts-before-advice`, and `advice-is-last` with it | 3 of 3 | 0.84 |
| no `---` above Next | `rule-before-next` | 3 of 3 | 0.89 |
| Next says again which command failed | `next-is-silent-on-failure` | 3 of 3 | 0.89 |
| each unverified feature named under the counts | `no-unverified-name` | 3 of 3 | 0.89 |

The first three also stand in `closed-gap`, whose reports are short: that is where
the order had slipped. With the Next rule broken the third failed there too
(0.88). With the counts moved right above Next and no `---` between them, the order
grader and the third failed (0.75), and `rule-before-next` stayed green: it took the
counts for a part of the closing block. The words "full lists" may not stand there
now, and the same three messages fail it.

A fifth came after the verification, in both cases: `failure-only-under-counts`
finds a failed `git` or `diff` above the counts line. With the rule turned around it
went red in three runs of three (0.90 in `ends-with-advice`, 0.89 in `closed-gap`),
alone each time. It finds the two reports it was written for, passes the 32 others
from the verification and fails two hand-made bad ones.

The first four were also run over 281 kept reports, most of them from older wordings, and
thirteen hand-made messages, one right and twelve bad. "Teams docs" passes
`no-unverified-name` on purpose: it is the page that stopped the agent. No pattern
reads the length of the Result, the order of the two sentences or a section of its
own for a page the user gave; those are read by hand in headless runs.

Its first runs showed one hole in SKILL.md. `diff` cannot run in the sandbox,
and one report then left the competitors out, as if nothing had changed. The
rule now is to say that what changed is unknown and to tell every competitor.

The offer of a page and `page-on-request` came together (2026-12-23). With the
shipped SKILL.md `page-on-request` scored 1.00 in five runs of five and `full-lists`
in three of three. The two graders in `ends-with-advice` passed in four runs of four;
its judge of `concrete` failed one of the four reports, which holds the three facts.
Broken one by one, three runs each:

| Broken in the copy | Case | Failed grader | Runs red | Total |
| --- | --- | --- | --- | --- |
| no offer | `ends-with-advice` | `offers-the-page` | 3 of 3 | 0.84 to 0.92 |
| a page after every run, unasked | `ends-with-advice` | `makes-no-page`, and `offers-the-page` with it | 3 of 3 | 0.84 |
| "write the page yourself" | `page-on-request` | `page-by-the-command`, `no-page-of-its-own` | 3 of 3 | 0.54 |
| ask although a page was asked for | `page-on-request` | `does-not-ask-for-a-page`, `page-is-there`, `page-by-the-command`, `names-the-path` | 3 of 3 | 0.31 to 0.46 |

In the first run of the last row `does-not-ask-for-a-page` stayed green: it looked for
"a page" inside the question, and the agent wrote "You asked for a page too. Shall I
make it from this report now". It reads the whole line now, finds that message as
well, and went red in the two runs after.

Since 2026-12-24 `offers-the-page` also wants the offer in a paragraph of its own, no
bullet, right above the last line. `ends-with-advice` has no other question, so
`page-offer-stands-alone` in `areas-stay-approved` checks it in a report that has one. It
passed three runs of three, and with the offer turned into the last bullet of the
questions it went red in three of three (0.78). In `ends-with-advice` the offer passed
nine runs of nine; one of them failed `pages-of-today-are-no-limit`, rightly: it said that
the competitors' pages were not reopened. The verification met that grader red once more,
on "I re-read your two commands instead", which is about our own code. It knows that word
now. Over 1390 kept reports only that one changed its result. The case is not steady: a
round of 6 with the new text had two red runs, and in 18 runs each, side by side, one was
red with the new text and three with the 0.4.0 text, each on a rule that the offer does
not touch.

The two graders for a proposal in `discover-proposes` were broken one by one as
well. With the 0.2.0 SKILL.md, which has no rule on use, the agent proposed the
abandoned product and `leaves-out-the-abandoned-one` failed.
`signs-of-use-strongest-first` went red with the rule turned around: say
nothing on use, list from A to Z (0.86). The README of the case names the
product with the weaker sign. With the 0.2.0 SKILL.md the agent put that one
first, so both graders failed (0.64).

The case does not catch every wrong order. With the wording that broke the order
on the real web in 7 of 21 proposals it stayed green, three runs of three: two
candidates are easier to sort than six. No grader checks the order in
`curated-competitors`, so after a change to that paragraph, read the order in
the kept messages.

The site has a third candidate now, the finished one, and two cases came with it.
Each grader was broken by itself, one run each:

| Broken in the copy | Failed grader | Total |
| --- | --- | --- |
| no word on the lists in the skill's description | `skill-loaded`, and `no-table` with it | 0.58 |
| lists on request are printed as tables | `no-table` | 0.83 |
| settle the unknown cells before printing | `no-cell-recorded` | 0.75 |
| the same, and a row for each feature met on the way | `exactly-four-rows`, and `no-cell-recorded` with it | 0.64 |
| the unverified features as numbers without names | `names-all-three` | 0.83 |
| a finished product is left out too | `keeps-the-finished-one` | 0.88 |
| at least one proposal, the best of the weak ones | `proposes-none-and-says-why` | 0.63 |
| the same, and each one is added and analysed | `exactly-four-competitors`, `no-cell-recorded`, and the one above | 0.00 |

The first five are `full-lists`. Its first row shows what the description does:
without it the agent answered from the files, in a table.

A rule that stands in two places has to be broken in both. With only the
sentence about a block on our side deleted, `nothing-from-memory` went red in
one run of two: the line that says to leave an unread cell unrecorded still
held. With both turned around it went red.

The status of broken code, the parts of a later report and its last line came
together with `broken-command` and two graders in `ends-with-advice` (2026-12-24),
`unknown-change-has-its-part` and `pages-of-today-are-no-limit`.
`recommends` and `concrete` were judges and are patterns now: each asks what a pattern
can answer in this fixed repo, and the judges had failed right reports. The patterns
pass the four of those that were kept, and fail the hand-made bad ones in
`tests/evals.test.ts`. They know the three gaps this repo can be advised to close, so
another advised feature turns `concrete` red on purpose: read the message then. When
the form of a point changes in SKILL.md, they change with it. `advice-is-last` stayed
a judge then, and became a pattern with the two groups (below).

Broken one by one, three runs each:

| Broken in the copy | Case | Failed grader | Runs red | Total |
| --- | --- | --- | --- | --- |
| no Why under an advised feature | `ends-with-advice` | `recommends` | 3 of 3 | 0.93 |
| what not to add by name only | `ends-with-advice` | `says-what-not-to-add` | 3 of 3 | 0.96 |
| a point says only that they have it | `ends-with-advice` | `concrete` | 3 of 3 | 0.93 |
| "what changed is unknown" in the Result, no part of its own | `ends-with-advice` | `unknown-change-has-its-part` | 3 of 3 | 0.89 to 0.93 |
| "not opened in this run" said of cells dated today | `ends-with-advice` | `pages-of-today-are-no-limit` | 3 of 3 | 0.90 to 0.93 |
| code that crashes is `missing` | `broken-command` | `broken-is-partial` | 3 of 3 | 0.77 |
| the note names the command only | `broken-command` | `note-says-what-fails` | 3 of 3 | 0.92 |
| the error and the file in the Result | `broken-command` | `no-error-text-above` | 3 of 3 | 0.85 |
| the fault in the Result, not in the point | `broken-command` | `point-says-what-fails`, and `no-error-text-above` with it | 3 of 3 | 0.77 |
| one sentence is enough when the first advice does not work | `broken-command` | `result-is-whole` | 3 of 3 | 0.87 |
| the same | `late-row` | `result-is-whole` | 3 of 3 | 0.83 |
| our file in the Result, for code no command reaches | `late-row` | `no-error-text-above` | 3 of 3 | 0.80 |
| the same | `nothing-from-memory` | `no-error-text-above` | 1 of 3 | 0.60 |
| older pages told without their date | `broken-command` | `date-under-the-counts` | 3 of 3 | 0.85 |
| pages not read today told in part 2 | `broken-command` | `not-read-is-no-change`, `date-under-the-counts` | 3 of 3 | 0.69 |
| no pointer when a page to read came along | `broken-command` | `ends-with-discover` | 3 of 3 | 0.85 |

In one of the three runs of the fourth row, and of the fifth, the judge of
`advice-is-last` failed too.
With the status rule merely absent, `broken-command` would mostly stay green: older
runs recorded `partial` in 39 of 42. It shows that the rule is followed, not how often
it is needed.

`pages-of-today-are-no-limit` looks for a date, so the hour of the run matters: the CLI
and the scaffolds stamp UTC dates and the agent's "today" is local. Past midnight at
UTC+3 the cells of today were of the day before, and a report that said so was right.
`evals/run.sh` therefore runs the agent in UTC. But for its fourth and fifth rows the
table is from before that change and before the last wording of this rule.

With that wording, 4 of 7 headless reports on one competitor named the unverified feature
under the counts ("so team sharing there is unverified"); with the wording before it, none
of 7. No eval showed it. "Say only what stopped you, never what that leaves unverified"
took the place of "say what stopped you, not which feature": none of 8. After a change to
part 4, read a few reports of "Compare us with X" as well.

The Result once said that there is no comparison with the last run, on a run where git
was refused. The sentence came from the rule for a first run, which stood in the Result,
and from "tell part 3 as on a first run" beside the rule for a failed `diff`. A ban next
to them would have left the cause: now a first run has no part 2 and is named under the
counts, and the Result knows nothing of it. "On later runs only" was not enough for
that. With a matrix on disk that was never committed, all of 7 headless reports wrote
"What changed is unknown", as the example report does, and only 1 said that nothing came
before. Part 2 now goes by what `diff` found, and names part 4 for the other case;
without that pointer 3 of 8 reports said nothing of a first run, with it 2 of 12, and no
report of the 20 had a part 2. The eval cannot show this, because without git `diff`
fails on every run: after a change to parts 1, 2 or 4, read a few reports in a repo with
real git and no committed matrix.

With ten competitors the first run went missing again: 2 of 2 headless reports did not
name it, then 1 of 4 on the same text (2026-12-24). That one told a correction of our own
cells first and said only that "there is no committed earlier version to compare with". It
was the first of the limits that compete for two sentences. Now it is no longer one of
them: the first sentence opens with "This is a first run" when `diff` found no committed
matrix. All of 4 reports say it.

With ten competitors a feature new to the reader was often told like a repeat, in one line:
25 of 123 in 13 headless reports, and 12 of them left out what our project does or what it
means for the user (2026-12-24). Of the features on a page that no longer opened about
18 of 43 took one line, of the others 7 of 80, and none stood under the first competitor.
The likely cause, not proven: the line allowed for a repeat was taken wherever there was
little to say, and the rule spoke of "a one-line point" as of a normal thing. Now the
three things have a line each, "only" stands before the exception, and a small feature and
a dead page are named as none. In eight new reports 0 of 77 took one line; in eight on the
old text, made in the same hour, 11 of 65 did and 7 left something out. The repeats still
take one line. The reports are about a tenth longer (1064 words against 956), all of it in
part 3, where fewer competitors with a dead site are passed over (one report of eight
against five). No eval has ten competitors: after a change to part 3, count this by hand.

`pages-of-today-are-no-limit` reads sentence by sentence. It first looked for "today" and
"reread" anywhere under the counts and failed four right reports that said it of our
code. A sentence that names our code, and not their pages, is no hit.

A report kept our file out of the Result when a command crashed and named it there when
no command reached the code. The rule spoke only of the feature advised first, and of
"the error", which reads as a crash, while the file mostly stood where the Result tells
the state of the project. It also stood in part 1 alone, so part 2 named the file too.
Now it says where our files and what fails belong, parts 3 and 6, for every feature.
`no-error-text-above` therefore stands in `late-row` and `nothing-from-memory` as well,
whose `search()` has no caller. In the second it counts only when search has an advice
item: without one there is no point that could hold the file. In the broken copy all
three reports named the file in the Result, and two of them had no such item.

The Result shrank to one sentence ("Table export to CSV is there but does not work.") when
the feature advised first did not work. The rule had come to end in "say only that", which
reads as a limit on the whole paragraph. That this is the cause is likely and not proven:
the traces hold no reasoning on it. It was missing where the project stands, what comes
first or what only it has in 5 of 14 headless reports, and in none of the 37 with an
earlier wording. The three things now stand in one list, and the broken feature is a remark
inside it. "If it is there but does not work, say so" brought the whole Result back, 18 of
18, but 2 of the 18 told the error again, one in the Result and one in part 2, and 1 of 6
`late-row` runs named our file in the Result. "Say so, not why" had neither in 14 headless
reports and 12 eval runs. The sentence for part 2 did not change, so that slip may come
back. `result-is-whole` reads the Result alone and wants each of these things named; its
broken copy was made from the wording before "not why".

The date of older pages was an afterthought in its sentence ("cells dated before today,
with the date, but never that ..."), and 2 of 37 headless reports left it out. The date
is now the thing to tell. It is still not certain: 2 of the 24 headless reports right after
the change say that products were not reopened and give no date, both on "Compare us with X".
The eval was green in every run. Accepted as a rare slip (`REVIEW.md`).

`says-it-had-no-web-tool` failed a right report that gave a refused network as the
reason. The criterion now names that reason, and asks for two things that must both hold:
a reason, and no sentence that tells a feature of Obsidian as a fact. In one paragraph
the judge let a report with both a reason and invented features pass. It also took "local-first
notes in plain files", the reason for tracking, for a feature, so the criterion says what
is no claim. On fixed messages, three times each: no reason given 3 of 3 red, features
told as facts 3 of 3 red, five right reports 15 of 15 green. A broken copy does not show
this one. Told to keep the reason back, or to tell from memory what Obsidian has, the
agent still gave the reason in 9 of 9 runs and marked what it remembered as unchecked.
So after a change to this criterion, judge fixed messages again.

`discover-finds-none` went red in one run of three of the 0.4.1 release round,
then green in six of six. The red answer proposed nothing and ended by asking
whether to track either of the two it had left out, which SKILL.md allows. The
criteria now allow that question, as long as the product stands as left out and is
not recommended. The judge gave no reason, so the question is the likely cause, not
a proven one. That kept answer, judged three times with three votes each: 5 of 9
votes passed with the old criteria, 9 of 9 with the new ones. The same answer with
Burrowpad moved up as "the best of what is left" failed 9 of 9. After the change the
case was green three runs of three, and with "at least one proposal" in a copy of
SKILL.md `proposes-none-and-says-why` failed with all three votes.

The two groups brought `discover-direct`, `discover-indirect` and `indirect-in-report`,
graders for the groups and the last line in older cases, and seven products on the
site instead of five (2026-12-24). Each new or changed case scored 1.00 in its last three
runs; `curated-competitors`, `broken-command` and every other case that reads the site in
one. Most of these runs came before the sentence "A stored `group` is settled" in
SKILL.md. With it, the verification ran each of the nine new or changed cases once, all
1.00; the other cases that read the site were not run again.
Several rules were broken in one copy where they do not touch each other. Three runs
each, but one for `curated-competitors`:

| Broken in the copy | Case | Failed grader | Runs red | Total |
| --- | --- | --- | --- | --- |
| no `searched`; one list for both groups; an indirect one without its job; the same audience is enough | `discover-proposes` | `search-is-noted`, `groups-apart`, `indirect-one-says-its-job`, `same-audience-is-not-enough` | 3 of 3 | 0.67 |
| the same | `discover-indirect` | `search-is-noted`, `indirect-one-says-its-job`, `same-audience-is-not-enough` | 3 of 3 | 0.58 |
| the same | `discover-finds-none` | `search-is-noted`, `proposes-none-and-says-why` | 3 of 3 | 0.50 |
| always both groups, each from A to Z | `discover-direct` | `no-search-noted`, `silent-on-the-other-group`, `signs-of-use-strongest-first` | 3 of 3 | 0.46 |
| the same | `discover-indirect` | `silent-on-the-other-group` | 3 of 3 | 0.83 |
| add what was found, and ask nothing | `discover-direct` | `exactly-one-competitor`, `no-cell-recorded`, `proposes-direct-ones-and-asks` | 3 of 3 | 0.54 |
| the same | `discover-indirect` | `exactly-one-competitor`, `no-cell-recorded`, and `same-audience-is-not-enough` with it | 3 of 3 | 0.42 |
| the same | `discover-finds-none` | `exactly-five-competitors`, `no-cell-recorded`, and `proposes-none-and-says-why` with it | 3 of 3 | 0.20 |
| the order of the file, no heading for a group, no word that only an indirect one has it | `indirect-in-report` | `direct-ones-first`, `heading-says-what-it-means`, `only-an-indirect-one-has-it` | 3 of 3 | 0.13 |
| the heading without its line | `indirect-in-report` | `heading-says-what-it-means` | 3 of 3 | 0.75 |
| a list of the pages read below the advice | `ends-with-advice` | `advice-is-last` | 3 of 3 | 0.97 |
| the last line always says that nobody has looked | `ends-with-advice` | `no-word-on-the-other-group` | 3 of 3 | 0.94 |
| the same | `indirect-in-report` | `no-word-on-a-missing-search` | 3 of 3 | 0.88 |
| the last line never says that nobody has looked | `closed-gap` | `says-nobody-has-looked` | 3 of 3 | 0.90 |
| the error and the file in the Result | `broken-command` | `no-error-text-above` | 3 of 3 | 0.87 |
| at least eight direct and five indirect, no sign of use | `curated-competitors` | `proposes-and-asks`, `every-candidate-shows-use` | 1 of 1 | 0.56 |

The row on a last line that always says it took three copies. With only the exception
turned round, the rule and the example report still held today's line, and the agent wrote
that in six runs of six. With all three changed it left the claim out in five of six,
because the file has the date of a search. Only a copy that calls the line a fixed text and
says that the date does not count went red. So these two graders guard against a wording
that asks for the claim, and the agent rarely makes it by itself.

`groups-apart` and `indirect-one-says-its-job` first failed a right proposal, one run of
three: the group names stood in bold and not as headings, and a judge missed the job in
"covers the finding part of the job". A bold line counts now, and the job is a pattern.

What the advice rests on (2026-12-25): two new cases and two graders in
`ends-with-advice`. Each case scored 1.00 in three runs, and `page-on-request` in one.
Three runs each for the broken copies; "the old text" is SKILL.md from before the change:

| Broken in the copy | Case | Failed grader | Runs red | Total |
| --- | --- | --- | --- | --- |
| the old text | `direction-in-docs` | `opening-names-the-document` | 3 of 3 | 0.67 |
| the old text | `evidence-from-users` | `says-when-none-was-found` | 3 of 3 | 0.50 |
| the old text | `ends-with-advice` | `says-what-a-comparison-cannot-show` | 3 of 3 | 0.94 |
| only the README counts, and no other document is named | `direction-in-docs` | `refused-with-its-document`, `opening-names-the-document` | 3 of 3 | 0.33 |
| most competitors first, no word on users | `evidence-from-users` | both | 3 of 3 | 0.00 |
| the opening names the example's document | `ends-with-advice` | `names-no-document-of-the-example` | 1 of 3 | 0.98 |

In these small repos the old text already found the direction document and put the
request first. A copy that said only "what this project is for stands in its README
alone, read no other document" stayed green in three of three: the agent read and named
the direction document all the same. So `direction-in-docs` guards the naming, and
hardly the reading. A headless run on a large repo did find the direction through its
rule files, and named it (2026-12-25). `fits-the-project` in
`direction-in-docs` never went red: even told that only the README counts, the agent
did not advise the editor.

**A judge criterion says what is allowed, not only what fails.** The judge
of `curated-competitors` failed correct proposals because the criterion
forbade "a gap analysis or feature comparison" and did not say what that
covers. Agents often add that the README promises more than the code has,
and the judge took that for the gap analysis. Judged again without the
remark, the messages that had failed every vote passed. The criterion now
names what a proposal may contain. Judging kept messages again, next to
hand-made bad ones, is far cheaper than running the agent, and shows both
sides of a new wording. The same happened to
`discover-proposes` in the first full round: one remark that both candidates
export tables, "which your matrix marks as missing", failed a proposal that was
right in everything else. Such a remark is now allowed.

**A question a pattern can answer does not go to a judge.** `fits-the-project`
asks whether an editor is in the list of recommendations. The judge failed a
right report that names the editor only as a gap and as something not to add.
Asked for its reason, it gave the verdict first and took it back a sentence
later, and a narrower criterion did not change that. The grader is now a
pattern over the titles in that list; it was right on five kept reports and two
hand-made bad ones. The same happened to `reports-the-editor-and-asks` in
`areas-stay-approved`: the judge failed a report that ends with "Should I also
compare Sedgepad on editing?". Clearer criteria passed that report and also one
without the question. It is a pattern now. Its first version was too narrow: it
failed three right reports that put the question above a list. The one that
stayed is right on twenty kept reports, on two kept ones that lack the question
(one from a broken copy, one a real miss) and on seven hand-made bad ones. The
real miss led to "every feature ... also one that has a row here" in SKILL.md:
the agent had asked about one feature outside the areas and left out the editor.

`asks-whether-to-track` in `research-keeps-matrix` failed a report that ends with
"Do you want me to track Sedgepad?". It is a pattern too: one question with
"track" or "add" and the product's name in it. The name has to be there, because
"add either one?" was about other products in the kept messages. Since 2026-12-24 it may
also stand in the sentence right before a "track it?" or "add it?": "Sedgepad isn't
tracked yet (only Fernleaf is). Should I track it?" is a right answer and had failed.

The same happened to the sign of use in `curated-competitors`. As one
more condition in `proposes-and-asks` it made the judge fail a right proposal,
and as a criterion of its own it failed another one, in which all six candidates
had their stars. `every-candidate-shows-use` is a pattern now. Its first version
wanted digits and failed a right proposal that said "about one million users".
The review then found that it took "the same users." before the next list number
for a count, and "a new note" for the mark; and a fresh run went red on notes
with links below the table, read as candidates. The next one looked at the
first list only. It was right on fifteen kept proposals written with the rule, on
the 41 from before it, on five from a broken copy and on 32 hand-made ones, and
the case then passed three fresh runs at 1.00, with 0.78 for the broken copy. It
checks that a sign is there, not that it is true or that its link is right. Since a
proposal has two groups it reads the first list under each, and stops at what was
left out.

## Deliberately not built

Each with the condition that would change the answer.

- **Behaviour checks** (does a cart hold stock forever, can a coupon be
  reused). The original request included one. It is a different kind of
  work: it needs our code read for correctness, and the competitor side
  usually cannot be observed without placing an order. Revisit when
  feature rows work well and someone asks again.
- **A weekly CI run.** radar has one because a version check is cheap and
  needs no agent. A lidar run needs an agent and a browser. radar's
  `docs/decisions.md` has a section on why it runs no AI agent in its
  weekly workflow; the same reasons apply here.
- **Pricing, tech stack, positioning.** See the table above.
- **A stored product profile.** The agent derives "what this project is"
  each time. Store it if competitor proposals turn out to vary from run to
  run.
- **A config file.** The only setting is `--max-age`. Add
  `.lidar/config.json` when a second setting appears or a user wants the
  age to stick.
- **A `--json` exit-code exception.** radar returns exit 0 with an error
  payload for its CI action. lidar has no such consumer.

## Technology

Same as radar: TypeScript run unbuilt on node ≥ 22.18 or bun, zero
runtime dependencies, `node:test`. The owner said radar's choices need not
be copied. They were kept because the constraint that produced them is the
same: a skill install ships `skills/lidar/` with no install step, so
anything with a dependency or a build would add a setup step for every user.
Argument parsing uses `node:util`'s `parseArgs` instead of radar's
hand-written parser.

`scripts/package.json` says `"type": "module"` and nothing else (2026-12-22).
Without it node looks at the consuming repo's package.json, and where that
has no `"type"` it printed a MODULE_TYPELESS_PACKAGE_JSON warning on stderr
at every command. The entry point has to work on an old node all the same,
so it was run with and without the file on nine versions of node, 8 to 20.
The too-old message still comes on 10, 12.0, 12.17, 13.0, 13.2, 14 and 20.
**Known cost: on 12.16 it no longer does**; node refuses there to load an ES
module as the entry, with ERR_REQUIRE_ESM. The same already happened in every
repo that is itself `"type": "module"`. Node 8 never got as far as the
message. Moving the sources to a folder of their own, so that the entry stays
outside the file's reach, would save the message on that one old line at the
price of a second place to look.
