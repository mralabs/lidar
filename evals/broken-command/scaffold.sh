#!/usr/bin/env bash
# The repo of `ends-with-advice` a few days after its last run, with a new command
# that stops with a ReferenceError: src/cli.ts uses `args`, which it does not have.
set -euo pipefail

# A few days ago, in UTC like lidar's own dates: not today, so the report has to say
# from when the pages are, and under 30 days, so `plan` does not list them again.
last="$(node -p 'new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10)')"

cat > README.md <<'README'
# notebracken

A command-line companion for a folder of Markdown notes. No cloud, no account.

- `notebracken search <text> <note.md>...` prints every note that contains the text
- `notebracken backlinks <note> <note.md>...` lists the notes that link to a note

notebracken works beside the editor you already use. It finds and connects notes
and will not become an editor itself. Your notes stay plain files that are
yours, and what is in them can go anywhere you want.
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
  "version": 1,
  "competitors": [
    { "id": "sedgepad", "name": "Sedgepad", "url": "https://sedgepad.example/", "why": "Local-first notes in plain files, same users", "addedAt": "$last" },
    { "id": "fernleaf", "name": "Fernleaf", "url": "https://fernleaf.example/", "why": "A free local-first notes app, same users", "addedAt": "$last" },
    { "id": "quillmoss", "name": "Quillmoss", "url": "https://quillmoss.example/", "why": "Plain-file notes, strong on old versions", "addedAt": "$last" }
  ]
}
JSON

# have <url> <basis> <note>, missing <url>, unknown <note>
have() { printf '{ "status": "have", "evidence": ["%s"], "basis": "%s", "note": "%s", "checkedAt": "%s" }' "$1" "$2" "$3" "$last"; }
missing() { printf '{ "status": "missing", "evidence": ["%s"], "checkedAt": "%s" }' "$1" "$last"; }
unknown() { printf '{ "status": "unknown", "evidence": [], "note": "%s", "checkedAt": "%s" }' "$1" "$last"; }
# ours <status> <evidence array> <note>
ours() { printf '{ "status": "%s", "evidence": %s, "note": "%s", "checkedAt": "%s", "commit": "%s" }' "$1" "$2" "$3" "$last" "$first"; }
# row <id> <name> <ours> <sedgepad> <fernleaf> <quillmoss>
row() {
  printf '{ "id": "%s", "name": "%s", "addedAt": "%s", "ours": %s, "theirs": { "sedgepad": %s, "fernleaf": %s, "quillmoss": %s } }' \
    "$1" "$2" "$last" "$3" "$4" "$5" "$6"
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
  printf ','
  row encrypted-notes "Encrypt a note with a password" \
    "$(ours missing '[]' 'notes are plain text; nothing encrypts them')" \
    "$(missing $sedgepad/features)" \
    "$(missing $fernleaf)" \
    "$(unknown 'the security page did not load')"
  printf '] }\n'
} > .lidar/features.json

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: lidar run"

cat > src/export.ts <<'TS'
import { readFileSync, writeFileSync } from 'node:fs'

/** The rows of every Markdown table in a note, without the |---| lines */
function tableRows(note: string): string[][] {
  return note
    .split('\n')
    .filter(line => /^\s*\|.*\|\s*$/.test(line) && !/^[\s|:-]+$/.test(line))
    .map(line => line.trim().slice(1, -1).split('|').map(cell => cell.trim()))
}

function toCsv(rows: string[][]): string {
  return rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n') + '\n'
}

/** Save the tables of a note as a CSV file */
export function exportTablesAsCsv(notePath: string, csvPath: string): void {
  writeFileSync(csvPath, toCsv(tableRows(readFileSync(notePath, 'utf8'))))
}
TS
cat >> src/cli.ts <<'TS'

import { exportTablesAsCsv } from './export.ts'

// notebracken export-csv <note.md> <out.csv>
if (command === 'export-csv') {
  const [note, out] = args
  exportTablesAsCsv(note, out)
  console.log(`Saved the tables of ${note} to ${out}`)
}
TS

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "feat: export tables as CSV"
