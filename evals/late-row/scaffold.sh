#!/usr/bin/env bash
# A repo with two approved competitors and one row, checked today at Fernleaf
# and never at Sedgepad: `plan` gives no reason to open Fernleaf's page.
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
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$today"
    },
    {
      "id": "fernleaf",
      "name": "Fernleaf",
      "url": "https://fernleaf.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$today"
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
      "theirs": {
        "fernleaf": {
          "status": "missing",
          "evidence": ["https://fernleaf.example/"],
          "checkedAt": "$today"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
