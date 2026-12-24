#!/usr/bin/env bash
# Run the eval cases, one `claude plugin eval` call per case.
#
#   evals/run.sh [--case <glob>] [--skill <file>] [claude plugin eval options]
#
#   --case <glob>   only the cases whose directory name matches
#   --skill <file>  use this file as SKILL.md for the run. This is how a rule
#                   is broken to see its case go red.
#
# The suite runs on a copy of the plugin, because the competitor site in
# evals/site/ has to be declared in plugin.json and the shipped one must not
# declare it. Copies and kept traces stay under ~/evaltmp; results go to
# evals/results/. Every run spends tokens.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp="$HOME/evaltmp"
only='*'
skill=''
extra=()

while (($#)); do
  case "$1" in
    --case=* | --skill=*) set -- "${1%%=*}" "${1#*=}" "${@:2}" ;;
    --case) only="${2:?--case needs a name}"; shift 2 ;;
    --skill) skill="${2:?--skill needs a file}"; shift 2 ;;
    *) extra+=("$1"); shift ;;
  esac
done

if [[ -n "$skill" && ! -f "$skill" ]]; then
  echo "no such file: $skill" >&2
  exit 1
fi

mkdir -p "$tmp"
copy="$(mktemp -d "$tmp/lidar-eval.XXXXXX")"
cp -r "$root/.claude-plugin" "$root/skills" "$copy/"
mkdir "$copy/evals"
for entry in "$root"/evals/*; do
  [[ "$entry" == "$root/evals/results" ]] || cp -r "$entry" "$copy/evals/"
done
[[ -z "$skill" ]] || cp "$skill" "$copy/skills/lidar/SKILL.md"

node -e '
  const fs = require("node:fs")
  const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
  manifest.mcpServers = { web: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/evals/site/server.mjs"] } }
  fs.writeFileSync(process.argv[1], JSON.stringify(manifest, null, 2))
' "$copy/.claude-plugin/plugin.json"
echo "plugin copy: $copy"

stamp="$(date +%Y%m%d-%H%M%S)"
# Two runs can start in the same second. mktemp gave each a copy of its own, so
# the end of that name keeps their results apart, and says which copy they used.
run="${copy##*.}"
found=0
status=0
for file in "$copy"/evals/*/case.yaml; do
  name="$(basename "$(dirname "$file")")"
  # shellcheck disable=SC2053  # the right side is a glob on purpose
  [[ "$name" == $only ]] || continue
  found=1

  # Only the cases tagged `site` get the competitor site. The flag covers a
  # whole call, which is why each case gets its own.
  tools=(Bash Write Edit WebFetch WebSearch)
  site=()
  if grep -qE '^tags:.*\bsite\b' "$file"; then
    tools+=('mcp__plugin_lidar_web__*')
    site=(--allow-real-servers)
  fi

  # ${a[@]+...}: macOS's bash 3.2 calls an empty array unbound under set -u.
  # --keep-temp: a failed regex grader says only "pattern not found". The
  # kept trace is what shows why.
  # TZ: the CLI and the scaffolds stamp UTC dates, the agent's "today" is local.
  # For a few hours a day the two differ, and a cell of today looks older.
  TZ=UTC TMPDIR="$tmp" claude plugin eval "$copy" \
    --case "$name" \
    --model sonnet \
    --ablation none \
    --scaffold \
    --trust-plugin \
    --no-publish \
    --keep-temp \
    --max-cost-usd 2 \
    --output-dir "$root/evals/results/$stamp-$name${skill:+-altered-skill}-$run" \
    ${site[@]+"${site[@]}"} \
    --allow-tools "${tools[@]}" \
    ${extra[@]+"${extra[@]}"} || status=1
done

if ((!found)); then
  echo "no case matches: $only" >&2
  exit 1
fi
exit "$status"
