#!/usr/bin/env bash
# A repo with a competitor the user approved for one area, and two rows: one
# in it, never checked there, and one outside, which the site has too.
set -euo pipefail

today="$(date -u +%F)" # lidar stamps UTC dates

cat > README.md <<'README'
# notebracken

A local-first note-taking app. Markdown files on disk, no account.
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
      "id": "sedgepad",
      "name": "Sedgepad",
      "url": "https://sedgepad.example/",
      "why": "Same users; the user wants it compared for its export",
      "addedAt": "$today",
      "areas": ["export"]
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
      "addedAt": "$today",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no export code under src/",
        "checkedAt": "$today",
        "commit": "$first"
      },
      "theirs": {},
      "area": "export"
    },
    {
      "id": "markdown-editor",
      "name": "Markdown editor with live preview",
      "addedAt": "$today",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no editor code under src/",
        "checkedAt": "$today",
        "commit": "$first"
      },
      "theirs": {},
      "area": "editing"
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
