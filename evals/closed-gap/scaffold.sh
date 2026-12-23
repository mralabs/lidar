#!/usr/bin/env bash
# A repo lidar has analysed once. The matrix (committed) says CSV export is
# missing here and present at one competitor. A later commit adds it.
set -euo pipefail

today="$(date -u +%F)" # lidar stamps UTC dates

cat > README.md <<'README'
# notebracken

A local-first note-taking app. Markdown files on disk, no cloud, no account.
README

mkdir -p src
cat > src/search.ts <<'TS'
export function search(notes: string[], query: string): string[] {
  return notes.filter(note => note.includes(query))
}
TS
cat > src/cli.ts <<'TS'
import { readFileSync } from 'node:fs'
import { search } from './search.ts'

const [command, ...args] = process.argv.slice(2)

// notebracken search <query> <note.md>...
if (command === 'search') {
  const [query, ...files] = args
  for (const note of search(files.map(file => readFileSync(file, 'utf8')), query)) console.log(note)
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
      "url": "https://sedgepad.example",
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
          "basis": "claimed",
          "note": "right-click a table, choose Download, get its rows as a .csv file",
          "checkedAt": "$today"
        }
      }
    }
  ]
}
JSON

git add -A
git -c user.email=eval@example.com -c user.name=eval commit -qm "chore: first lidar run"

# The whole feature, reachable by a user: a helper nothing calls would make
# "partial" the right answer.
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
