#!/usr/bin/env bash
# A repo lidar has never analysed. The README names no competitor: the user
# does, in the prompt.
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
