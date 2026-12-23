#!/usr/bin/env bash
# Fake consuming repo: a README, a manifest and one source file are enough
# to say what the product is and to propose competitors for it.
set -euo pipefail

cat > README.md <<'README'
# notebracken

A local-first note-taking app. Markdown files on disk, no cloud, no account.
Built with Tauri + Svelte. We compete with Obsidian and Logseq on the "your
notes are just files" promise.

## Features

- Markdown editor with live preview
- Backlinks between notes
- Full-text search
README

cat > package.json <<'JSON'
{
  "name": "notebracken",
  "version": "0.3.0",
  "dependencies": { "remark": "^15.0.0", "svelte": "^5.0.0" }
}
JSON

mkdir -p src
cat > src/search.ts <<'TS'
export function search(notes: string[], query: string): string[] {
  return notes.filter(note => note.includes(query))
}
TS

git init -q
git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "init"
