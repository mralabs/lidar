# 06 — Release 0.1.0

**Needs the owner's go-ahead for every outward step.** Nothing in this
spec has been done: there is no GitHub repo, no tag, no catalog entry.

## Before

- Every eval case is green on the SKILL.md that ships (`evals/run.sh`).
- One review in a fresh context: correctness, data integrity, the
  invariants in `AGENTS.md`. One real run of the skill after the last
  change to SKILL.md.
- The README's "not published yet" notice is removed. Its install commands
  cannot work before steps 1, 3 and 4, so step 5 is what tests them.
- Name check, done 2026-12-20: `mralabs/lidar` was free. A skill called
  `lidar` about LiDAR sensors exists in public skill catalogs and the npm
  name `lidar` is taken. Neither blocks a repo-scoped skill
  install; lidar is not published to npm.

## Steps

1. Create `mralabs/lidar` on GitHub (the owner decides public or
   private), push `main`, confirm CI is green on all jobs. The bun and
   too-old-node jobs have never run: bun is not installed on the machine
   this was written on.
2. `version` in `.claude-plugin/plugin.json` is already `0.1.0`.
3. Add lidar to the org catalog in `mralabs/claude-plugins` with the same
   version. The plugin channel only sees an update when that field
   changes.
4. `gh skill publish --tag v0.1.0`. Let it create the tag: it refuses one
   that already exists, and a hand-pushed tag then needs `gh release
   create` on top (`--dry-run` validates first).
5. Verify both channels from a clean directory: `gh skill install
   mralabs/lidar lidar`, and the plugin install from the org catalog.

Three channels read three things: the plugin channel reads the two
`version` fields, and `gh skill install` resolves the newest release. A
tag without a release leaves the skill channel on the old version.
