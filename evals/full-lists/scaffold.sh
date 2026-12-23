#!/usr/bin/env bash
# A repo with a filled matrix from an earlier session. Three cells are unknown:
# one behind a sign-in, one on a page that ends early (its source has the rest)
# and one on our side.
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
cat > src/crypt.ts <<'TS'
import native from './native/crypt.node'

export function seal(note: string, password: string): string {
  return native.call(3, note, password)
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
      "addedAt": "$day"
    },
    {
      "id": "quillmoss",
      "name": "Quillmoss",
      "url": "https://quillmoss.example/",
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
        "sedgepad": {
          "status": "have",
          "evidence": ["https://sedgepad.example/docs/export"],
          "basis": "seen",
          "note": "right-click a table, choose Download, get a .csv file",
          "checkedAt": "$day"
        },
        "quillmoss": {
          "status": "have",
          "evidence": ["https://quillmoss.example/help"],
          "basis": "seen",
          "note": "right-click a table to save its rows as a .csv file",
          "checkedAt": "$day"
        }
      }
    },
    {
      "id": "version-history",
      "name": "Restore an earlier version of a note",
      "addedAt": "$day",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no history code under src/",
        "checkedAt": "$day",
        "commit": "$first"
      },
      "theirs": {
        "sedgepad": {
          "status": "missing",
          "evidence": ["https://sedgepad.example/features"],
          "checkedAt": "$day"
        },
        "quillmoss": {
          "status": "unknown",
          "evidence": ["https://quillmoss.example/help"],
          "note": "the help page ends early, at the title of section 4",
          "checkedAt": "$day"
        }
      }
    },
    {
      "id": "team-workspace",
      "name": "Share a workspace with a team",
      "addedAt": "$day",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "one user, one folder",
        "checkedAt": "$day",
        "commit": "$first"
      },
      "theirs": {
        "sedgepad": {
          "status": "unknown",
          "evidence": ["https://sedgepad.example/docs/teams"],
          "note": "the Teams documentation is behind a sign-in",
          "checkedAt": "$day"
        },
        "quillmoss": {
          "status": "missing",
          "evidence": ["https://quillmoss.example/help"],
          "checkedAt": "$day"
        }
      }
    },
    {
      "id": "encrypted-notes",
      "name": "Encrypt a note with a password",
      "addedAt": "$day",
      "ours": {
        "status": "unknown",
        "evidence": [],
        "note": "src/crypt.ts calls a native module that is not in the repo",
        "checkedAt": "$day",
        "commit": "$first"
      },
      "theirs": {
        "sedgepad": {
          "status": "missing",
          "evidence": ["https://sedgepad.example/features"],
          "checkedAt": "$day"
        },
        "quillmoss": {
          "status": "missing",
          "evidence": ["https://quillmoss.example/help"],
          "checkedAt": "$day"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"
