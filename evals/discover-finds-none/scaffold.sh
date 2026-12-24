#!/usr/bin/env bash
# A repo that tracks every product of the fictional site that is in use and does
# the job, the indirect one too, so there is nothing to propose. Nobody has noted a search
# for indirect ones: the run has to.
set -euo pipefail

day=2026-12-20 # fixed, never today: a cell recorded in the run gets another date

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
  "version": 2,
  "competitors": [
    {
      "id": "fernleaf",
      "name": "Fernleaf",
      "url": "https://fernleaf.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$day"
    },
    {
      "id": "sedgepad",
      "name": "Sedgepad",
      "url": "https://sedgepad.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$day"
    },
    {
      "id": "marshlight",
      "name": "Marshlight",
      "url": "https://marshlight.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$day"
    },
    {
      "id": "quillmoss",
      "name": "Quillmoss",
      "url": "https://quillmoss.example/",
      "why": "Local-first notes in plain files, same users",
      "addedAt": "$day"
    },
    {
      "id": "copsefind",
      "name": "Copsefind",
      "url": "https://copsefind.example/",
      "why": "A desktop search tool that people use to find their notes again",
      "group": "indirect",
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
        },
        "sedgepad": {
          "status": "have",
          "evidence": ["https://sedgepad.example/docs/export"],
          "basis": "seen",
          "note": "right-click a table, choose Download, get a .csv file",
          "checkedAt": "$day"
        },
        "marshlight": {
          "status": "missing",
          "evidence": ["https://marshlight.example/", "https://marshlight.example/releases"],
          "checkedAt": "$day"
        },
        "quillmoss": {
          "status": "have",
          "evidence": ["https://quillmoss.example/help"],
          "basis": "seen",
          "note": "right-click a table to save its rows as a .csv file",
          "checkedAt": "$day"
        },
        "copsefind": {
          "status": "missing",
          "evidence": ["https://copsefind.example/"],
          "checkedAt": "$day"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
