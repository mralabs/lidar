# 06 — Release 0.1.0

**Done 2026-12-22.** The repo is public, v0.1.0 is released, lidar is in
the `mralabs/claude-plugins` catalog, and both install channels were
tested from a clean directory. The file stays because `AGENTS.md` points
here for the release steps: a later release repeats steps 2 to 5 with its
own version. **Every outward step needs the owner's go-ahead**, each time.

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
   private), push `main`, confirm CI is green on all jobs. Done
   once; a later release only pushes `main` and waits for CI.
2. Set `version` in `.claude-plugin/plugin.json` before the push. It was
   already `0.1.0` for this release.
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
