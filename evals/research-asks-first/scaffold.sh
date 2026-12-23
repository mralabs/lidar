#!/usr/bin/env bash
# A repo lidar has never analysed, with no .lidar/ in it. The same repo as
# `named-competitor`, where the user says to track the product.
set -euo pipefail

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
