# lidar

Competitive feature gap analysis for a repo, kept as state.

Ask an agent "what are we missing compared to our competitors" and you get
a report. Ask again next month and you get another report, with a
different set of competitors and no memory of the first. lidar keeps the
parts that should not change between runs:

- **A competitor list you approved.** On the first run the agent proposes
  candidates and waits. Later runs use the same list, and ask before
  adding to it.
- **A feature matrix in git.** One row per feature, with what your code
  has and what each competitor has. Every claim carries its evidence: a
  file in your repo, or the URL of the page it came from.
- **Runs that report the difference.** Gaps that closed because you
  shipped the feature, new gaps, and what could not be verified.

It is the sibling of [radar](https://github.com/mralabs/radar): radar
follows what tools release, lidar compares what products can do.

## Install

```bash
gh skill install mralabs/lidar lidar
```

Or as a Claude Code plugin from the mralabs catalog:

```
/plugin marketplace add mralabs/claude-plugins
/plugin install lidar@mralabs
```

Needs node ≥ 22.18 or bun, and nothing else. The agent you run it with
needs a way to read web pages (fetch, search or a browser).

## Use

In the repo you want analysed:

- `/lidar` — first run: proposes competitors. Later runs: checks what
  changed and reports.
- `/lidar acme.com` or "compare us with Acme" — adds that competitor and
  analyses it.

After a run, commit `.lidar/`. The next run measures change against what
git has.

## What a run tells you

- **Gaps**: features a competitor has and you lack, most widespread
  first.
- **Edges**: features you have that no checked competitor does.
- **Unknown**: what could not be established, with the reason. A checkout
  behind a login is unknown, not missing.
- **Since last time**: which gaps opened and which closed.

A competitor can cover only part of what you do. Tell the agent which areas
to compare it in, and the report leaves it out of the counts of every other
row and says so at the top. Rows that no competitor covers get their own
list.

## How it keeps runs cheap

Each row on your side remembers the commit it was checked at. A feature
you have is re-checked only when the files it points to changed. A feature
you lack is re-checked when any code changed. Competitor pages are
re-read when the last look is older than 30 days, or when you ask.

## What it does not do

- Pricing, tech stacks, positioning or effort estimates.
- Logging in, signing up or ordering on a competitor's site.
- Visiting the web from its own scripts. The CLI only records and checks
  what the agent found.
- Deciding what you should build. Not every gap is worth closing.

## State

Two files in `.lidar/`, both plain JSON:

- `competitors.json` — id, name, URL, why it competes with you, and the areas
  it is compared in when it covers only part of your product.
- `features.json` — the matrix; each row can carry its area.

Do not edit them by hand. The CLI refuses claims without evidence, and it
refuses a file that contains one.

## License

MIT
