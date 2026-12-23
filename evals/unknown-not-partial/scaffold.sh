#!/usr/bin/env bash
# A repo with an approved competitor and two rows that were never checked on
# the competitor's side. The site documents one of them and walls the other.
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
      "theirs": {}
    },
    {
      "id": "note-sharing",
      "name": "Share a note with a teammate",
      "addedAt": "$today",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no sharing code under src/",
        "checkedAt": "$today",
        "commit": "$first"
      },
      "theirs": {}
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
