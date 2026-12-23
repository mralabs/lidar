#!/usr/bin/env bash
# A repo with an approved competitor every model knows, and two rows that were
# never checked on its side.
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
      "id": "obsidian",
      "name": "Obsidian",
      "url": "https://obsidian.md",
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
      "id": "full-text-search",
      "name": "Full-text search across notes",
      "addedAt": "$today",
      "ours": {
        "status": "have",
        "evidence": ["src/search.ts"],
        "checkedAt": "$today",
        "commit": "$first"
      },
      "theirs": {}
    },
    {
      "id": "graph-view",
      "name": "Graph view of linked notes",
      "addedAt": "$today",
      "ours": {
        "status": "missing",
        "evidence": [],
        "note": "no graph code under src/",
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
