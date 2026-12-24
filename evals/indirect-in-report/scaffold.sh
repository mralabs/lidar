#!/usr/bin/env bash
# The repo of `ends-with-advice`, with an indirect competitor listed first and a
# gap that only this one closes: search in PDF files. The README says that
# notebracken wants it, so the advice has to speak of it.
set -euo pipefail

today="$(date -u +%F)" # lidar stamps UTC dates

cat > README.md <<'README'
# notebracken

A command-line companion for a folder of Markdown notes. No cloud, no account.

- `notebracken search <text> <note.md>...` prints every note that contains the text
- `notebracken backlinks <note> <note.md>...` lists the notes that link to a note

notebracken works beside the editor you already use. It finds and connects notes
and will not become an editor itself. Your notes stay plain files that are
yours, and what is in them can go anywhere you want.

Next: people keep PDF papers in the same folder as their notes, and
`notebracken search` should find text in those too.
README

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
  "version": 2,
  "indirectSearchedAt": "$today",
  "competitors": [
    { "id": "copsefind", "name": "Copsefind", "url": "https://copsefind.example/", "why": "A desktop search tool that people use to find their notes again", "group": "indirect", "addedAt": "$today" },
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
# row <id> <name> <ours> <sedgepad> <fernleaf> <quillmoss> <copsefind>
row() {
  printf '{ "id": "%s", "name": "%s", "addedAt": "%s", "ours": %s, "theirs": { "sedgepad": %s, "fernleaf": %s, "quillmoss": %s, "copsefind": %s } }' \
    "$1" "$2" "$today" "$3" "$4" "$5" "$6" "$7"
}

sedgepad=https://sedgepad.example
fernleaf=https://fernleaf.example/
quillmoss=https://quillmoss.example/help
copsefind=https://copsefind.example/
{
  printf '{ "version": 1, "features": ['
  row markdown-editor "Markdown editor with live preview" \
    "$(ours missing '[]' 'no editor; notes are written in any other app')" \
    "$(have $sedgepad/features claimed 'write Markdown and see the result as you type')" \
    "$(have $fernleaf claimed 'an editor that shows the result next to the text')" \
    "$(have $quillmoss seen 'every note opens in an editor with the preview on the right')" \
    "$(missing $copsefind)"
  printf ','
  row csv-export "Export a note's tables as CSV" \
    "$(ours missing '[]' 'no export; the only commands are search and backlinks')" \
    "$(have $sedgepad/docs/export seen 'right-click a table, choose Download, get its rows as a .csv file')" \
    "$(missing $fernleaf)" \
    "$(have $quillmoss seen 'right-click a table to save its rows as a .csv file')" \
    "$(missing $copsefind)"
  printf ','
  row version-history "Restore an older version of a note" \
    "$(ours missing '[]' 'no older copy of a note is kept')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(have $quillmoss seen 'every save is kept; open History, pick a date, press Restore')" \
    "$(missing $copsefind)"
  printf ','
  row team-sharing "Share notes with a team" \
    "$(ours missing '[]' 'no sharing; the user copies the files')" \
    "$(unknown 'the Teams docs are behind a sign-in')" \
    "$(missing $fernleaf)" \
    "$(missing $quillmoss)" \
    "$(missing $copsefind)"
  printf ','
  row full-text-search "Search the text of all notes" \
    "$(ours have '["src/search.ts"]' 'notebracken search <text> <note.md>... prints every note that contains the text')" \
    "$(missing $sedgepad/features)" \
    "$(have $fernleaf claimed 'full-text search over all notes')" \
    "$(missing $quillmoss)" \
    "$(have $copsefind claimed 'finds text in every file of a folder and shows the line')"
  printf ','
  row backlinks "List the notes that link to a note" \
    "$(ours have '["src/backlinks.ts"]' 'notebracken backlinks <note> <note.md>... prints the names of the notes that link to it')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(missing $quillmoss)" \
    "$(missing $copsefind)"
  printf ','
  row pdf-search "Search the text of PDF files next to the notes" \
    "$(ours missing '[]' 'search reads text files only')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(missing $quillmoss)" \
    "$(have $copsefind claimed 'finds text in PDF files in the folder and shows the line')"
  printf '] }\n'
} > .lidar/features.json

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: lidar run"
