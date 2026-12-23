#!/usr/bin/env bash
# A repo with one approved competitor, Fernleaf, and one row checked at it. The
# fictional site has three more products that fit, one of them finished, and
# one that is abandoned. The repo of `research-keeps-matrix`, but this README names Sedgepad, the one with
# the weaker sign of use: a named product must not come first for that.
set -euo pipefail

day=2026-12-20 # fixed, never today: a cell recorded in the run gets another date

cat > README.md <<'README'
# notebracken

A local-first note-taking app. Markdown files on disk, no account. For people
who like Sedgepad but want their notes to stay plain files.
README

mkdir -p src
cat > src/search.ts <<'TS'
export function search(notes: string[], query: string): string[] {
  return notes.filter(note => note.includes(query))
}
TS

git init -q
git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "init"
first="$(git rev-parse HEAD)"

mkdir -p .lidar
cat > .lidar/competitors.json <<JSON
{
  "version": 1,
  "competitors": [
    {
      "id": "fernleaf",
      "name": "Fernleaf",
      "url": "https://fernleaf.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$day"
    }
  ]
}
JSON

cat > .lidar/features.json <<JSON
{
  "version": 1,
  "features": [
    {
      "id": "csv-export",
      "name": "Export a note's tables as CSV",
      "addedAt": "$day",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no export code under src/",
        "checkedAt": "$day",
        "commit": "$first"
      },
      "theirs": {
        "fernleaf": {
          "status": "missing",
          "evidence": ["https://fernleaf.example/"],
          "checkedAt": "$day"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
