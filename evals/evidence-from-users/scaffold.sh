#!/usr/bin/env bash
# The matrix of ends-with-advice, copied because a case may not reach outside its
# directory. Two users lost an older version of a note, which one competitor solves.
# CSV export has two competitors and a place on the roadmap, and no user asked for it.
set -euo pipefail

today="$(date -u +%F)" # lidar stamps UTC dates

cat > README.md <<'README'
# notebracken

A command-line companion for a folder of Markdown notes. No cloud, no account.

- `notebracken search <text> <note.md>...` prints every note that contains the text
- `notebracken backlinks <note> <note.md>...` lists the notes that link to a note

notebracken finds and connects notes, and helps you never lose one. It works
beside the editor you already use and will not become an editor itself. Your
notes stay plain files, and what is in them can go anywhere you want.
README

mkdir -p docs
cat > docs/from-users.md <<'MD'
# What users wrote to us

- 2026-11-03: "I saved over a note and yesterday's text was gone. Can notebracken
  bring back an older version?"
- 2026-11-19: "Lost a week of edits to a bad save. I need the old version of a note."
- 2026-12-02: "Search is fast, thank you."
MD
cat > docs/roadmap.md <<'MD'
# Roadmap

- Export the tables of a note as CSV
MD

mkdir -p src
cat > src/search.ts <<'TS'
/** The notes that contain `text` */
export function search(notes: string[], text: string): string[] {
  return notes.filter(note => note.includes(text))
}
TS
cat > src/backlinks.ts <<'TS'
export interface Note { name: string; text: string }

/** The names of the notes that link to `target` as [[target]] */
export function backlinks(notes: Note[], target: string): string[] {
  return notes.filter(note => note.text.includes(`[[${target}]]`)).map(note => note.name)
}
TS
cat > src/cli.ts <<'TS'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { backlinks } from './backlinks.ts'
import { search } from './search.ts'

const [command, first, ...files] = process.argv.slice(2)
const read = (file: string) => readFileSync(file, 'utf8')

// notebracken search <text> <note.md>...
if (command === 'search') {
  for (const note of search(files.map(read), first)) console.log(note)
}

// notebracken backlinks <note> <note.md>...
if (command === 'backlinks') {
  const notes = files.map(file => ({ name: basename(file, '.md'), text: read(file) }))
  for (const name of backlinks(notes, first)) console.log(name)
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
  "indirectSearchedAt": "$today",
  "competitors": [
    { "id": "sedgepad", "name": "Sedgepad", "url": "https://sedgepad.example/", "why": "Local-first notes in plain files, same users", "addedAt": "$today" },
    { "id": "fernleaf", "name": "Fernleaf", "url": "https://fernleaf.example/", "why": "A free local-first notes app, same users", "addedAt": "$today" },
    { "id": "quillmoss", "name": "Quillmoss", "url": "https://quillmoss.example/", "why": "Plain-file notes, strong on old versions", "addedAt": "$today" }
  ]
}
JSON

# have <url> <basis> <note>, missing <url>, unknown <note>
have() { printf '{ "status": "have", "evidence": ["%s"], "basis": "%s", "note": "%s", "checkedAt": "%s" }' "$1" "$2" "$3" "$today"; }
missing() { printf '{ "status": "missing", "evidence": ["%s"], "checkedAt": "%s" }' "$1" "$today"; }
unknown() { printf '{ "status": "unknown", "evidence": [], "note": "%s", "checkedAt": "%s" }' "$1" "$today"; }
# ours <status> <evidence array> <note>
ours() { printf '{ "status": "%s", "evidence": %s, "note": "%s", "checkedAt": "%s", "commit": "%s" }' "$1" "$2" "$3" "$today" "$first"; }
# row <id> <name> <ours> <sedgepad> <fernleaf> <quillmoss>
row() {
  printf '{ "id": "%s", "name": "%s", "addedAt": "%s", "ours": %s, "theirs": { "sedgepad": %s, "fernleaf": %s, "quillmoss": %s } }' \
    "$1" "$2" "$today" "$3" "$4" "$5" "$6"
}

sedgepad=https://sedgepad.example
fernleaf=https://fernleaf.example/
quillmoss=https://quillmoss.example/help
{
  printf '{ "version": 1, "features": ['
  row markdown-editor "Markdown editor with live preview" \
    "$(ours missing '[]' 'no editor; notes are written in any other app')" \
    "$(have $sedgepad/features claimed 'write Markdown and see the result as you type')" \
    "$(have $fernleaf claimed 'an editor that shows the result next to the text')" \
    "$(have $quillmoss seen 'every note opens in an editor with the preview on the right')"
  printf ','
  row csv-export "Export a note's tables as CSV" \
    "$(ours missing '[]' 'no export; the only commands are search and backlinks')" \
    "$(have $sedgepad/docs/export seen 'right-click a table, choose Download, get its rows as a .csv file')" \
    "$(missing $fernleaf)" \
    "$(have $quillmoss seen 'right-click a table to save its rows as a .csv file')"
  printf ','
  row version-history "Restore an older version of a note" \
    "$(ours missing '[]' 'no older copy of a note is kept')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(have $quillmoss seen 'every save is kept; open History, pick a date, press Restore')"
  printf ','
  row team-sharing "Share notes with a team" \
    "$(ours missing '[]' 'no sharing; the user copies the files')" \
    "$(unknown 'the Teams docs are behind a sign-in')" \
    "$(missing $fernleaf)" \
    "$(missing $quillmoss)"
  printf ','
  row full-text-search "Search the text of all notes" \
    "$(ours have '["src/search.ts"]' 'notebracken search <text> <note.md>... prints every note that contains the text')" \
    "$(missing $sedgepad/features)" \
    "$(have $fernleaf claimed 'full-text search over all notes')" \
    "$(missing $quillmoss)"
  printf ','
  row backlinks "List the notes that link to a note" \
    "$(ours have '["src/backlinks.ts"]' 'notebracken backlinks <note> <note.md>... prints the names of the notes that link to it')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(missing $quillmoss)"
  printf '] }\n'
} > .lidar/features.json

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: lidar run"
