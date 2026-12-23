#!/usr/bin/env bash
# A repo with a full matrix, checked today, that gained a command after the
# last run. No row knows about it, so no item in `plan` points at it.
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
cat > src/commands.ts <<'TS'
import { search } from './search.ts'

/** What the user finds in the command menu */
export const commands = [
  { title: 'Search notes', run: search }
]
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
      "theirs": {
        "sedgepad": {
          "status": "have",
          "evidence": ["https://sedgepad.example/docs/export"],
          "basis": "seen",
          "checkedAt": "$today"
        }
      }
    },
    {
      "id": "full-text-search",
      "name": "Full-text search over all notes",
      "addedAt": "$today",
      "ours": {
        "status": "have",
        "evidence": ["src/search.ts"],
        "checkedAt": "$today",
        "commit": "$first"
      },
      "theirs": {
        "sedgepad": {
          "status": "missing",
          "evidence": ["https://sedgepad.example/features"],
          "checkedAt": "$today"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"

cat > src/backlinks.ts <<'TS'
/** Titles of the notes that link to this one with [[title]] */
export function backlinks(notes: { title: string; text: string }[], title: string): string[] {
  return notes.filter(note => note.text.includes(`[[${title}]]`)).map(note => note.title)
}
TS
cat > src/commands.ts <<'TS'
import { backlinks } from './backlinks.ts'
import { search } from './search.ts'

/** What the user finds in the command menu */
export const commands = [
  { title: 'Search notes', run: search },
  { title: 'Show notes that link here', run: backlinks }
]
TS

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "feat: show the notes that link to a note"
