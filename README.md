# lidar

[![CI](https://github.com/mralabs/lidar/actions/workflows/ci.yml/badge.svg)](https://github.com/mralabs/lidar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Agent skill for competitive feature gap analysis of a repo, kept as state.

Works with any agent supporting the [Agent Skills spec](https://agentskills.io):
Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode and more. So far
it has been run in Claude Code and Codex; the others install the same files.

Ask an agent "what are we missing compared to our competitors" and you get
a report. Ask again next month and you get another report, with a
different set of competitors and no memory of the first. lidar keeps the
parts that should not change between runs:

- **A competitor list you approved.** On the first run the agent proposes
  up to six direct and four indirect candidates, each with a sign that people
  use it, and waits.
  Later runs use the same list, and ask before adding to it.
- **A feature matrix in git.** One row per feature, with what your code
  has and what each competitor has. Every claim carries its evidence: a
  file in your repo, or the URL of the page it came from.
- **Runs that report the difference.** Gaps that closed because you
  shipped the feature, new gaps, and what could not be verified.

It is the sibling of [radar](https://github.com/mralabs/radar): radar
follows what tools release, lidar compares what products can do.

## Install

lidar runs on your machine, inside a repo. It needs Node ≥ 22.18 or
[bun](https://bun.sh), whichever is already installed, and an agent that
can run shell commands and read web pages (fetch, search or a browser).
Find your app below.

| You use | Install |
|---|---|
| Claude Code (terminal or desktop app) | Plugin, see [Claude Code](#claude-code) |
| Codex (CLI or desktop app) | `gh skill install mralabs/lidar lidar --agent codex` |
| Cursor, Gemini CLI, GitHub Copilot, OpenCode | `gh skill install mralabs/lidar lidar --agent <agent>`, see [Other agents](#other-agents) |
| An app that runs Claude Code or Codex for you | Install for the agent it runs |

### Claude Code

```
/plugin marketplace add mralabs/claude-plugins
/plugin install lidar@mralabs
```

Local sessions in the Claude desktop app read the same `~/.claude` as the
terminal, so a plugin installed there is already available.

### Other agents

Through the GitHub CLI:

```bash
gh skill install mralabs/lidar lidar                       # interactive, pick your agent
gh skill install mralabs/lidar lidar --agent codex
gh skill install mralabs/lidar lidar --agent cursor
gh skill install mralabs/lidar lidar --agent gemini-cli
gh skill install mralabs/lidar lidar --agent github-copilot
gh skill install mralabs/lidar lidar --agent opencode
gh skill install mralabs/lidar lidar --agent claude-code   # skill only, no plugin
# gh skill install --help lists the other agents
```

This installs into the current repo; add `--scope user` to install for
every repo. In a repo, Codex, Cursor, Gemini CLI, Copilot and OpenCode all
read `.agents/skills/`, so one install there serves all of them.

Requires `gh` ≥ 2.90, the release that introduced `gh skill`. Before you
run `gh skill update`, get ≥ 2.106: older versions could update a skill
from a different repository with the same skill name
([GHSA-q2rq-2r2v-2jm5](https://github.com/cli/cli/security/advisories/GHSA-q2rq-2r2v-2jm5)).
No `gh`? In Codex, ask its built-in installer:

```
$skill-installer https://github.com/mralabs/lidar/tree/main/skills/lidar
```

It installs from `main` for every repo. In any agent, copying this repo's
`skills/lidar/` into the skills directory works the same.

Not supported: uploading lidar as a skill to claude.ai chat. It needs a
local repo for `.lidar/` and node or bun to run.

## Use

In the repo you want analysed:

- `/lidar`: the first time, it proposes competitors and you pick.
  Then it reports what they have and you do not, what only you have, and
  what it would add. Later runs report what changed.
- `/lidar acme.com` or "compare us with Acme": compares you with Acme, both
  ways. If you do not track it yet, nothing is saved unless you say yes.
- `/lidar discover`: proposes more competitors that you do not track yet, up to
  six direct and four indirect ones. You pick. There is no limit on how many you
  track.
- `/lidar discover direct` or `/lidar discover indirect`: only that group. "Only
  find indirect competitors" does the same.
- "Show the full lists", after a report: every gap, and everything that
  could not be verified.
- "Yes" to the question at the end of a report, or "make the last report a
  page" later: writes the report as a page you can keep and show to others.
  "Run lidar and give me a page" does both at once.

**Direct** competitors are the same kind of product for the same users.
**Indirect** ones are another kind of product, or a feature inside a larger tool,
that your user could choose instead for the same job: for a notes app, a search
tool that finds text in any folder of files. Sharing only the topic or the
audience does not make a product a competitor. As long as nobody has looked for
indirect ones in your repo, the last line of a plain run's report says so.

A proposal can be short, or empty. A product it looked at and found no sign of
use for, or no release for about a year, is named with the reason but not
proposed, unless other evidence shows that people use it. You can still ask for
it.

In Codex, type `$lidar` instead of `/lidar`. In any agent, asking "what are
we missing compared to our competitors?" should start it too.

After a run, commit `.lidar/`. The next run measures change against what
git has.

## What a run tells you

One answer, in this order:

- **The result**, in two or three sentences.
- **What changed since last time**: which gaps opened and which closed, and
  which things only you had no longer are, with the reason. Later runs only.
- **Each competitor**: what it has and you do not, and what you have and it
  does not, at most three points each way. A point says what they do, with
  the link, what you do today, and what the difference means for your user.
  The direct ones come first, the indirect ones under a heading of their own.
  Every count includes both.
- **The counts**: how many gaps there are, and how many features could not be
  verified. A checkout behind a login is unknown, not missing.
- **What it would not add**, and why.
- **What it would add**: at most five things, in order, each with a reason
  and a place in your code.

To see every gap and everything that could not be verified, say "show the
full lists".

The page holds the same report, with every feature in it: a file in
`.lidar/reports/`, named after the day, that opens in any browser. It needs no
network and has no script. A second page on the same day gets a file of its own,
so an earlier one is never overwritten.

A competitor can cover only part of what you do. Tell the agent which areas
to compare it in. The report leaves it out of the counts of every other
feature and says so, with that competitor and next to the counts.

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
- Deciding what you build. It recommends, from the comparison and your own
  docs; you decide. It knows what your users ask for only from what
  your repo and its issues say.

## State

Two files in `.lidar/`, both plain JSON:

- `competitors.json` — id, name, URL, why it competes with you, its `group`
  (`direct` or `indirect`; without one it counts as direct), and the areas it is
  compared in when it covers only part of your product. `indirectSearchedAt` is
  the day somebody last looked for indirect competitors.
- `features.json` — the matrix; each row can carry its area.

A page you ask for lands next to them, as `.lidar/reports/<date>.html`. lidar
does not commit it: it goes along when you commit `.lidar/`. It names your gaps
and files of your code, and holds the advice: in a public repo, everyone can read
that once it is pushed. lidar reads no page back, so you can delete one whenever
you like.

Once you track an indirect competitor, everyone who runs lidar in the repo needs
a version that knows the two groups. 0.2.2 and 0.3.0 would drop the group without
a word, so they refuse `competitors.json` with "Update the lidar skill" and leave
it as it is. Without an indirect competitor they keep working, but when they save
the file they drop `indirectSearchedAt` and a `direct` group, so the last line of
the report, or a question about an older competitor, can come back.

Do not edit the two JSON files by hand. The CLI refuses claims without evidence, and it
refuses a file that contains one.

## License

MIT
