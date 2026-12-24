#!/usr/bin/env node
/**
 * lidar CLI
 *
 * Thin wrapper over core/: argument parsing, printing, and the .lidar/
 * paths. Data lives in the CONSUMING repo under .lidar/ (cwd-relative), so
 * one skill install serves any repo. Nothing here goes to the network:
 * reading a competitor's site is the agent's job, recording what it found
 * is this file's.
 */

import { join, basename } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  STATUSES,
  BASES,
  GROUPS,
  emptyCompetitors,
  emptyFeatures,
  loadCompetitors,
  loadFeatures,
  saveCompetitors,
  saveFeatures,
  parseCompetitors,
  parseFeatures,
  addCompetitor,
  removeCompetitor,
  setCompetitorAreas,
  setCompetitorGroup,
  addFeature,
  removeFeature,
  setFeatureArea,
  isCompared,
  recordOurs,
  recordTheirs,
  recordBatch,
  buildPlan,
  summarize,
  versus,
  diffStates,
  buildPage,
  ENGLISH
} from './core/index.ts'
import type { Baseline, Competitor, CompetitorsFile, Feature, FeaturesFile, OursCell, TheirsCell, Row, PlanItem } from './core/index.ts'
import { createGitInfo } from './git.ts'

// ─────────────────────────────────────────────────────────────
// Paths and process facts
// ─────────────────────────────────────────────────────────────

/**
 * How this process was launched, for usage strings: the CLI runs under
 * node and bun, through lidar.js or straight at lidar.ts. A printed
 * command the reader cannot paste back is the failure this avoids.
 */
const RUNTIME = basename(process.argv[0] ?? 'node')
const ENTRY = basename(process.argv[1] ?? 'lidar.js')
const LIDAR_DIR = join(process.cwd(), '.lidar')
const COMPETITORS_PATH = join(LIDAR_DIR, 'competitors.json')
const FEATURES_PATH = join(LIDAR_DIR, 'features.json')
/** As git sees it from cwd */
const COMPETITORS_REL = '.lidar/competitors.json'
const FEATURES_REL = '.lidar/features.json'
const REPORTS_REL = '.lidar/reports'
const DEFAULT_MAX_AGE_DAYS = 30

const GREEN = '\x1b[32m'
const YELLOW = '\x1b[33m'
const BLUE = '\x1b[34m'
const RED = '\x1b[31m'
const NC = '\x1b[0m'

/**
 * Colour only for a person at a terminal. An agent reads a pipe, where
 * escape codes are noise in every line it has to parse. NO_COLOR is the
 * usual opt-out (https://no-color.org).
 */
function paint(stream: NodeJS.WriteStream, color: string, message: string): string {
  return stream.isTTY && !process.env.NO_COLOR ? `${color}${message}${NC}` : message
}

function log(color: string, message: string): void {
  console.log(paint(process.stdout, color, message))
}

/**
 * Report that a command could not do what was asked. Sets the exit code
 * instead of calling process.exit, so pending output is flushed and not
 * truncated.
 */
function fail(message: string): void {
  console.error(paint(process.stderr, RED, message))
  process.exitCode = 1
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function exists(path: string): boolean {
  return existsSync(join(process.cwd(), path))
}

function requireInit(): void {
  if (!existsSync(LIDAR_DIR)) {
    throw new Error(`no .lidar/ here: run "${RUNTIME} ${ENTRY} init" from the repo root first`)
  }
}

/** A why or a note may span lines: keep the rest off column 0, where a new entry starts */
function indentRest(text: string): string {
  return text.replace(/\r\n?|\n/g, '\n    ')
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function comparedOnlyIn(areas: string[]): string {
  return `compared only in: ${areas.join(', ')}`
}

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2))
}

// ─────────────────────────────────────────────────────────────
// Commands
// ─────────────────────────────────────────────────────────────

function cmdInit(): void {
  if (!existsSync(LIDAR_DIR)) mkdirSync(LIDAR_DIR, { recursive: true })
  // Never overwrite: init on an existing .lidar/ must not empty a matrix.
  // Loading first also makes a corrupt file stop init instead of hiding it.
  if (existsSync(COMPETITORS_PATH)) loadCompetitors(COMPETITORS_PATH)
  else saveCompetitors(COMPETITORS_PATH, emptyCompetitors())
  if (existsSync(FEATURES_PATH)) loadFeatures(FEATURES_PATH)
  else saveFeatures(FEATURES_PATH, emptyFeatures())

  const competitors = loadCompetitors(COMPETITORS_PATH)
  const features = loadFeatures(FEATURES_PATH)
  log(GREEN, '.lidar/ is ready')
  console.log(`  competitors: ${competitors.competitors.length}`)
  console.log(`  features:    ${features.features.length}`)
  if (competitors.competitors.length === 0) {
    console.log('')
    console.log('No competitors yet. Nothing is tracked until the user approves a list.')
  }
}

function cmdCompetitor(args: string[]): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      url: { type: 'string' },
      why: { type: 'string' },
      group: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' }
    }
  })
  const [action, id, ...rest] = positionals
  if (values.all && action !== 'areas') throw new Error('--all is only for "competitor areas <id> --all"')
  if (values.group !== undefined && action !== 'add') {
    throw new Error('--group is only for "competitor add": "competitor group <id> <group>" changes it')
  }
  requireInit()
  const competitors = loadCompetitors(COMPETITORS_PATH)

  if (action === 'list' || action === undefined) {
    if (values.json) return printJson(competitors.competitors)
    if (competitors.competitors.length === 0) {
      console.log('No competitors tracked.')
      console.log(`Add one the user approved: ${RUNTIME} ${ENTRY} competitor add <id> --name <name> --url <url> --why <reason>`)
      return
    }
    for (const c of competitors.competitors) {
      console.log(`${c.id}  ${c.name}  ${c.url}`)
      console.log(`    ${indentRest(c.why)}`)
      if (c.group) console.log(`    group: ${c.group}`)
      if (c.areas) console.log(`    ${comparedOnlyIn(c.areas)}`)
    }
    return
  }

  if (action === 'add') {
    if (!id) throw new Error(`Usage: ${RUNTIME} ${ENTRY} competitor add <id> --name <name> --url <url> --why <reason> [--group <${GROUPS.join('|')}>]`)
    const added = addCompetitor(competitors, { id, name: values.name, url: values.url, why: values.why, group: values.group }, today())
    saveCompetitors(COMPETITORS_PATH, competitors)
    log(GREEN, `Tracking ${added.name} (${added.id})${added.group ? `, ${added.group}` : ''}`)
    return
  }

  if (action === 'remove') {
    if (!id) throw new Error(`Usage: ${RUNTIME} ${ENTRY} competitor remove <id>`)
    const features = loadFeatures(FEATURES_PATH)
    const dropped = removeCompetitor(competitors, features, id)
    // Features first: if the second write fails, a competitor without
    // cells is recoverable, cells without a competitor are orphans.
    saveFeatures(FEATURES_PATH, features)
    saveCompetitors(COMPETITORS_PATH, competitors)
    log(GREEN, `Stopped tracking ${id}`)
    if (dropped > 0) console.log(`  ${dropped} matrix cell${dropped === 1 ? '' : 's'} removed with it (git has the old state)`)
    return
  }

  if (action === 'group') {
    if (!id || rest.length !== 1) throw new Error(`Usage: ${RUNTIME} ${ENTRY} competitor group <id> <${GROUPS.join('|')}>`)
    const changed = setCompetitorGroup(competitors, id, rest[0])
    saveCompetitors(COMPETITORS_PATH, competitors)
    return log(GREEN, `${id}: group = ${changed.group}`)
  }

  if (action === 'searched') {
    if (id !== 'indirect' || rest.length > 0) throw new Error(`Usage: ${RUNTIME} ${ENTRY} competitor searched indirect`)
    competitors.indirectSearchedAt = today()
    saveCompetitors(COMPETITORS_PATH, competitors)
    return log(GREEN, `Noted: indirect competitors were looked for on ${competitors.indirectSearchedAt}`)
  }

  if (action === 'areas') {
    if (!id || (rest.length > 0) === (values.all === true)) {
      throw new Error(
        `Usage: ${RUNTIME} ${ENTRY} competitor areas <id> <area>...  (the full list: it replaces the old one), ` +
          `or ${RUNTIME} ${ENTRY} competitor areas <id> --all`
      )
    }
    const features = loadFeatures(FEATURES_PATH)
    const { competitor, outside, haveIt } = setCompetitorAreas(competitors, features, id, values.all ? null : rest)
    saveCompetitors(COMPETITORS_PATH, competitors)
    if (!competitor.areas) return log(GREEN, `${id} is compared on every row`)
    const rows = features.features.filter(f => isCompared(competitor, f)).length
    log(GREEN, `${id} is ${comparedOnlyIn(competitor.areas)}  (${rows} of ${plural(features.features.length, 'row')})`)
    if (outside > 0) console.log(`  ${plural(outside, 'recorded cell')} outside: kept, not counted`)
    if (haveIt.length > 0) {
      log(YELLOW, `  ${id} has the feature in ${haveIt.length} of them, fully or partly, so the areas may be too narrow: ${haveIt.join(', ')}`)
    }
    return
  }

  throw new Error(`unknown competitor action "${action}": use add, remove, group, searched, areas or list`)
}

/**
 * A mistyped area drops a row out of a specialist's comparison without a
 * word, so say who the row is not compared with. A notice, not a refusal:
 * a new area is legitimate.
 */
function noteAreas(feature: Feature, { competitors }: CompetitorsFile): void {
  const print = (list: Competitor[]) => {
    for (const c of list) console.log(`  ${c.id}  ${comparedOnlyIn(c.areas ?? [])}`)
  }
  const partly = competitors.filter(c => c.areas)
  if (partly.length === 0) return
  if (!feature.area) {
    log(YELLOW, 'This row has no area, so it is compared with every competitor, also those compared only in part:')
    return print(partly)
  }
  const outside = partly.filter(c => !isCompared(c, feature))
  if (outside.length === 0) return
  log(YELLOW, `Not compared on this row, its area "${feature.area}" is not one of theirs:`)
  print(outside)
}

function cmdFeature(args: string[]): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      area: { type: 'string' },
      json: { type: 'boolean' }
    }
  })
  const [action, id, ...rest] = positionals
  requireInit()
  const features = loadFeatures(FEATURES_PATH)

  if (action === 'list' || action === undefined) {
    if (values.json) {
      return printJson(
        features.features.map(f => ({
          id: f.id,
          name: f.name,
          area: f.area,
          ours: f.ours ? f.ours.status : 'unchecked'
        }))
      )
    }
    if (features.features.length === 0) {
      console.log('No features in the matrix yet.')
      return
    }
    for (const f of features.features) {
      console.log(`${f.id}  [${f.ours ? f.ours.status : 'unchecked'}]  ${f.name}${f.area ? `  (${f.area})` : ''}`)
    }
    return
  }

  if (action === 'add') {
    if (!id) throw new Error(`Usage: ${RUNTIME} ${ENTRY} feature add <id> --name <name> [--area <area>]`)
    const competitors = loadCompetitors(COMPETITORS_PATH)
    const { feature, similar } = addFeature(features, { id, name: values.name, area: values.area }, today())
    saveFeatures(FEATURES_PATH, features)
    log(GREEN, `Added feature ${feature.id}: ${feature.name}`)
    if (similar.length > 0) {
      log(YELLOW, 'Similar rows already exist. If this is one of them, remove the new row and record against the old id:')
      for (const s of similar) console.log(`  ${s.id}  ${s.name}`)
    }
    noteAreas(feature, competitors)
    return
  }

  if (action === 'remove') {
    if (!id) throw new Error(`Usage: ${RUNTIME} ${ENTRY} feature remove <id>`)
    const removed = removeFeature(features, id)
    saveFeatures(FEATURES_PATH, features)
    log(GREEN, `Removed feature ${removed.id} (git has the old state)`)
    return
  }

  if (action === 'area') {
    if (!id || rest.length !== 1) {
      throw new Error(`Usage: ${RUNTIME} ${ENTRY} feature area <id> <area>  (one area: quote it when it has more than one word)`)
    }
    const competitors = loadCompetitors(COMPETITORS_PATH)
    const feature = setFeatureArea(features, id, rest[0])
    saveFeatures(FEATURES_PATH, features)
    log(GREEN, `${feature.id}: area = ${feature.area}`)
    noteAreas(feature, competitors)
    return
  }

  throw new Error(`unknown feature action "${action}": use add, remove, area or list`)
}

/** `source` is a file, or `-` for stdin */
function recordFrom(source: string): void {
  // Before the state is loaded: reading a pipe can wait, and a write made
  // meanwhile would be lost when the older state is saved.
  const stdin = source === '-'
  const raw = readFileSync(stdin ? 0 : source, 'utf8')
  const features = loadFeatures(FEATURES_PATH)
  const competitors = loadCompetitors(COMPETITORS_PATH)
  const git = createGitInfo(process.cwd())
  const commit = git ? git.head() : null
  const count = recordBatch(features, competitors, raw, stdin ? 'stdin' : source, { today: today(), commit, exists })
  saveFeatures(FEATURES_PATH, features)
  log(GREEN, `Recorded ${count.ours} on our side, ${count.theirs} on the competitor side`)
  if (count.ours > 0 && commit === null) {
    log(YELLOW, 'No git commit to pin our side to: the next plan will list those rows again.')
  }
}

function cmdRecord(args: string[]): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      evidence: { type: 'string', multiple: true },
      note: { type: 'string' },
      basis: { type: 'string' },
      // multiple, so that a second file is refused instead of replacing the first
      from: { type: 'string', multiple: true }
    }
  })
  if (values.from !== undefined) {
    if (values.from.length > 1) throw new Error('--from takes one file: join the arrays, or run it once per file')
    if (positionals.length > 0 || values.evidence || values.note !== undefined || values.basis !== undefined) {
      throw new Error('--from takes every cell from the file: give it without a side, --evidence, --note or --basis')
    }
    requireInit()
    return recordFrom(values.from[0])
  }
  const [side, ...rest] = positionals
  const input = { evidence: values.evidence ?? [], note: values.note, basis: values.basis }
  requireInit()
  const features = loadFeatures(FEATURES_PATH)

  if (side === 'ours') {
    const [featureId, status] = rest
    if (!featureId || !status || rest.length > 2) {
      throw new Error(
        `Usage: ${RUNTIME} ${ENTRY} record ours <feature> <${STATUSES.join('|')}> [--evidence <path>]... [--note <text>]`
      )
    }
    const git = createGitInfo(process.cwd())
    const cell = recordOurs(features, featureId, { status, ...input }, { today: today(), commit: git ? git.head() : null, exists })
    saveFeatures(FEATURES_PATH, features)
    log(GREEN, `${featureId}: ours = ${cell.status}`)
    if (cell.commit === null) {
      log(YELLOW, 'No git commit to pin this to: the next plan will list this row again.')
    }
    return
  }

  if (side === 'theirs') {
    const [featureId, competitorId, status] = rest
    if (!featureId || !competitorId || !status || rest.length > 3) {
      throw new Error(
        `Usage: ${RUNTIME} ${ENTRY} record theirs <feature> <competitor> <${STATUSES.join('|')}> ` +
          `[--evidence <url>]... [--basis <${BASES.join('|')}>] [--note <text>]`
      )
    }
    const competitors = loadCompetitors(COMPETITORS_PATH)
    const cell = recordTheirs(features, competitors, featureId, competitorId, { status, ...input }, today())
    saveFeatures(FEATURES_PATH, features)
    log(GREEN, `${featureId}: ${competitorId} = ${cell.status}`)
    return
  }

  throw new Error(`record needs a side: "${RUNTIME} ${ENTRY} record ours ..." or "record theirs ..." (many cells at once: "record --from <file>")`)
}

function planLine(item: PlanItem): string {
  const who = item.competitor ? `${item.competitor} / ${item.feature}` : item.feature
  return `  ${who}  [${item.reason}]  ${item.detail}`
}

function cmdPlan(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      'max-age': { type: 'string' },
      json: { type: 'boolean' }
    }
  })
  let maxAgeDays = DEFAULT_MAX_AGE_DAYS
  if (values['max-age'] !== undefined) {
    maxAgeDays = Number(values['max-age'])
    if (!Number.isInteger(maxAgeDays) || maxAgeDays < 0) {
      throw new Error(`--max-age "${values['max-age']}" is not a whole number of days`)
    }
  }
  requireInit()
  const competitors = loadCompetitors(COMPETITORS_PATH)
  const features = loadFeatures(FEATURES_PATH)
  const plan = buildPlan(features, competitors, {
    today: today(),
    maxAgeDays,
    git: createGitInfo(process.cwd()),
    exists
  })

  if (values.json) {
    return printJson({
      competitors: competitors.competitors,
      features: features.features.length,
      maxAgeDays,
      ...plan
    })
  }

  for (const warning of plan.warnings) log(YELLOW, warning)
  if (competitors.competitors.length === 0) {
    log(YELLOW, 'No competitors tracked: propose candidates to the user before analysing anything.')
  }
  if (features.features.length === 0) {
    console.log('The matrix has no features yet.')
  }
  const ours = plan.items.filter(i => i.side === 'ours')
  const theirs = plan.items.filter(i => i.side === 'theirs')
  if (ours.length > 0) {
    log(BLUE, `Our side: ${ours.length} to check against the code`)
    for (const item of ours) console.log(planLine(item))
  }
  if (theirs.length > 0) {
    log(BLUE, `Competitor side: ${theirs.length} to check`)
    for (const item of theirs) console.log(planLine(item))
  }
  if (plan.codeChanged) {
    console.log(`Code changed since the last check of our side (${plan.codeChanged.since.slice(0, 7)}): ${plural(plan.codeChanged.files, 'file')}`)
  }
  console.log(`Current, no work needed: ${plan.current.ours} on our side, ${plan.current.theirs} on the competitor side`)
  if (plan.outsideAreas > 0) {
    console.log(`Not asked: ${plural(plan.outsideAreas, 'cell')} outside the areas a competitor is compared in`)
  }
}

function pressure(row: Row): string {
  const parts = [`${row.tally.have} of ${row.compared} have it`]
  if (row.tally.partial > 0) parts.push(`${row.tally.partial} partly`)
  if (row.tally.unknown > 0) parts.push(`${row.tally.unknown} unknown`)
  if (row.tally.unchecked > 0) parts.push(`${row.tally.unchecked} not checked`)
  return parts.join(', ')
}

function printCell(who: string, cell: OursCell | TheirsCell | null): void {
  const basis = cell && 'basis' in cell ? ` (${cell.basis})` : ''
  const evidence = cell && cell.evidence.length > 0 ? `  ${cell.evidence.join('  ')}` : ''
  console.log(`    ${who}: ${cell ? cell.status : 'unchecked'}${basis}${evidence}`)
  if (cell?.note) console.log(`      ${cell.note.replace(/\r\n?|\n/g, '\n      ')}`)
}

/** One competitor, both directions, with the notes and links a sentence about it needs */
function reportOn(competitorId: string, features: FeaturesFile, competitors: CompetitorsFile, json: boolean): void {
  const result = versus(features, competitors, competitorId)
  if (json) return printJson(result)

  const { competitor: c, outside } = result
  const total = features.features.length
  console.log(`${c.id}  ${c.name}  ${c.url}`)
  console.log(`    ${indentRest(c.why)}`)
  if (c.group) console.log(`    group: ${c.group}`)
  if (c.areas) console.log(`    ${comparedOnlyIn(c.areas)}`)
  console.log(`Compared on ${total - outside} of ${plural(total, 'row')}${outside > 0 ? `: ${outside} outside its areas` : ''}`)
  for (const [title, rows] of [
    ['They have it, we do not', result.theyHave],
    ['We have it, they do not', result.weHave],
    ['Both have it', result.bothHave],
    ['Not established', result.notEstablished]
  ] as const) {
    console.log('')
    log(BLUE, `${title} (${rows.length})`)
    for (const row of rows) {
      console.log(`  ${row.id}  ${row.name}`)
      printCell('theirs', row.theirs)
      printCell('ours', row.ours)
    }
  }
  console.log('')
  console.log(`Neither has it: ${result.neitherHas}`)
  console.log(`Not checked yet: ${result.unchecked}`)
}

function cmdReport(args: string[]): void {
  const { values } = parseArgs({ args, options: { competitor: { type: 'string' }, json: { type: 'boolean' } } })
  requireInit()
  const competitors = loadCompetitors(COMPETITORS_PATH)
  const features = loadFeatures(FEATURES_PATH)
  if (values.competitor !== undefined) return reportOn(values.competitor, features, competitors, values.json === true)
  const summary = summarize(features, competitors)
  if (values.json) return printJson({ ...summary, indirectSearchedAt: competitors.indirectSearchedAt ?? null })

  console.log(`${plural(summary.rows.length, 'feature')}, ${plural(summary.competitors, 'competitor')}`)
  if (summary.partly.length > 0) {
    log(YELLOW, `Compared only in part (${summary.partly.length}): not asked about the other rows, and not in their counts`)
    for (const c of summary.partly) {
      const kept = c.outside > 0 ? `; ${plural(c.outside, 'recorded cell')} outside ${c.outside === 1 ? 'is' : 'are'} kept, not counted` : ''
      console.log(`  ${c.id}  ${comparedOnlyIn(c.areas)}  (${c.rows} of ${plural(summary.rows.length, 'row')}${kept})`)
    }
  }
  console.log('')
  log(BLUE, `Gaps (${summary.gaps.length}): they have it, we do not`)
  for (const row of summary.gaps) {
    console.log(`  ${row.id}  [ours: ${row.ours}]  ${row.name}`)
    console.log(`      ${pressure(row)}: ${row.haveIt.join(', ')}`)
  }
  console.log('')
  log(BLUE, `Edges (${summary.edges.length}): we have it, no checked competitor does`)
  for (const row of summary.edges) {
    const caveat = row.tally.unknown + row.tally.unchecked
    console.log(`  ${row.id}  ${row.name}${caveat > 0 ? `  (${caveat} competitor${caveat === 1 ? '' : 's'} not established)` : ''}`)
  }
  // Never let the two lists above read as the whole picture.
  if (summary.uncompared.length > 0) {
    console.log('')
    log(YELLOW, `Compared with no one (${summary.uncompared.length}): no tracked competitor covers their area`)
    for (const row of summary.uncompared) {
      console.log(`  ${row.id}  [ours: ${row.ours}]  ${row.name}  (${row.area})`)
    }
  }
  if (summary.unknowns.length > 0) {
    console.log('')
    log(YELLOW, `Unknown (${summary.unknowns.length}): something could not be established`)
    // One reason often covers many rows (a site that would not load):
    // print each reason once, with the rows it covers.
    const byReason = new Map<string, { who: string; note: string; rows: string[] }>()
    for (const row of summary.unknowns) {
      for (const cell of row.unknownCells) {
        const who = cell.competitor ?? 'ours'
        const key = `${who}\u0000${cell.note}`
        const group = byReason.get(key) ?? { who, note: cell.note, rows: [] }
        group.rows.push(row.id)
        byReason.set(key, group)
      }
    }
    for (const group of byReason.values()) {
      // The rest of a note sits less deep than the rows below it.
      console.log(`  ${group.who}: ${indentRest(group.note)}`)
      console.log(`      ${group.rows.join(', ')}`)
    }
  }
  if (summary.unchecked.length > 0) {
    console.log('')
    log(YELLOW, `Not checked yet (${summary.unchecked.length}): run "plan" to see what is waiting`)
  }
  if (competitors.indirectSearchedAt === undefined) {
    console.log('')
    log(YELLOW, 'Nobody has looked for indirect competitors here (another kind of product for the same job): /lidar discover does')
  }
}

const GIT_UNREADABLE = 'out of reach here: this is not a git repo, or git could not run or read it'

/** The matrix committed at `since` (default HEAD), for diff and page alike */
function readBaseline(since: string | undefined): Baseline {
  const git = createGitInfo(process.cwd())
  if (!git) return { kind: 'unreadable' }
  const ref = since ?? 'HEAD'
  // show() answers null for an unknown ref and for a missing file alike. Only
  // the default HEAD may be unknown: a repo without a commit has no last run.
  if (since !== undefined && !git.knows(ref)) {
    throw new Error(`--since ${ref}: git knows no commit by that name here`)
  }
  const matrix = git.show(ref, FEATURES_REL)
  if (matrix === null) return { kind: 'none' }
  // The areas decide what counts, so each state is read with its own list.
  const list = git.show(ref, COMPETITORS_REL)
  return {
    kind: 'matrix',
    // A corrupt committed matrix throws here, on purpose: comparing against
    // "nothing" instead would report every row as new.
    features: parseFeatures(matrix, `${ref}:${FEATURES_REL}`),
    competitors: list === null ? emptyCompetitors() : parseCompetitors(list, `${ref}:${COMPETITORS_REL}`)
  }
}

function cmdDiff(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      since: { type: 'string' },
      json: { type: 'boolean' }
    }
  })
  requireInit()
  const current = loadFeatures(FEATURES_PATH)
  const competitors = loadCompetitors(COMPETITORS_PATH)
  const baseline = readBaseline(values.since)
  if (baseline.kind === 'unreadable') {
    // It covers every one of these, so the message must not pick one.
    throw new Error(`diff compares against the matrix git has committed, and that is ${GIT_UNREADABLE}`)
  }
  const ref = values.since ?? 'HEAD'
  const diff =
    baseline.kind === 'none'
      ? diffStates(null, emptyCompetitors(), current, competitors)
      : diffStates(baseline.features, baseline.competitors, current, competitors)

  if (values.json) return printJson({ since: ref, ...diff })

  if (!diff.hadBaseline) {
    log(YELLOW, `No matrix committed at ${ref}: everything below is new.`)
  }
  log(BLUE, `New gaps (${diff.newGaps.length})`)
  for (const row of diff.newGaps) console.log(`  ${row.id}  ${row.name}: ${row.haveIt.join(', ')}${row.why ? `  [${row.why}]` : ''}`)
  log(BLUE, `Closed gaps (${diff.closedGaps.length})`)
  for (const gap of diff.closedGaps) console.log(`  ${gap.feature}  ${gap.name}: ${gap.why}`)
  if (diff.newEdges.length > 0) {
    log(BLUE, `New edges (${diff.newEdges.length})`)
    for (const row of diff.newEdges) console.log(`  ${row.id}  ${row.name}${row.why ? `  [${row.why}]` : ''}`)
  }
  if (diff.lostEdges.length > 0) {
    log(BLUE, `Lost edges (${diff.lostEdges.length})`)
    for (const edge of diff.lostEdges) console.log(`  ${edge.feature}  ${edge.name}: ${edge.why}${edge.haveIt ? ` (${edge.haveIt.join(', ')})` : ''}`)
  }
  if (diff.newFeatures.length > 0) console.log(`New rows: ${diff.newFeatures.join(', ')}`)
  if (diff.removedFeatures.length > 0) console.log(`Removed rows: ${diff.removedFeatures.join(', ')}`)
  if (diff.oursChanges.length > 0) {
    log(BLUE, `Our side changed (${diff.oursChanges.length})`)
    for (const c of diff.oursChanges) console.log(`  ${c.feature}: ${c.from} -> ${c.to}`)
  }
  // Counted, not listed: narrowing one competitor can move every row it has.
  for (const id of new Set(diff.comparisonChanges.map(c => c.competitor))) {
    const mine = diff.comparisonChanges.filter(c => c.competitor === id)
    const out = mine.filter(c => c.to === 'not-compared')
    const back = mine.filter(c => c.to !== 'not-compared')
    for (const [cells, what] of [[out, 'no longer compared'], [back, 'compared again']] as const) {
      if (cells.length > 0) console.log(`${id}: ${plural(cells.length, 'recorded cell')} ${what}`)
      for (const { feature, recorded } of cells) {
        if (recorded) console.log(`  ${feature}: ${recorded.from} -> ${recorded.to}`)
      }
    }
  }
  if (diff.theirsChanges.length > 0) {
    log(BLUE, `Competitor side changed (${diff.theirsChanges.length})`)
    for (const c of diff.theirsChanges) console.log(`  ${c.competitor} / ${c.feature}: ${c.from} -> ${c.to}`)
  }
}

/** Creates the first free file of the day and returns its path: a page is never overwritten */
function writeReport(html: string): string {
  mkdirSync(join(process.cwd(), REPORTS_REL), { recursive: true })
  for (let i = 1; ; i++) {
    const path = `${REPORTS_REL}/${today()}${i === 1 ? '' : `-${i}`}.html`
    try {
      writeFileSync(join(process.cwd(), path), html, { flag: 'wx' })
      return path
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
  }
}

function cmdPage(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      from: { type: 'string' },
      since: { type: 'string' },
      labels: { type: 'boolean' }
    }
  })
  if (values.labels) {
    if (values.from !== undefined || values.since !== undefined) throw new Error('--labels prints the labels and takes no other flag')
    return printJson(ENGLISH)
  }
  if (values.from === undefined) {
    throw new Error(`Usage: ${RUNTIME} ${ENTRY} page --from <file|-> [--since <ref>], or page --labels`)
  }
  requireInit()
  const stdin = values.from === '-'
  const raw = readFileSync(stdin ? 0 : values.from, 'utf8')
  const state = { features: loadFeatures(FEATURES_PATH), competitors: loadCompetitors(COMPETITORS_PATH) }
  const baseline = readBaseline(values.since)
  if (baseline.kind === 'unreadable' && values.since !== undefined) {
    throw new Error(`--since ${values.since}: the matrix git has committed is ${GIT_UNREADABLE}`)
  }
  const { html, englishLabels } = buildPage(raw, stdin ? 'stdin' : values.from, state, baseline, today())
  log(GREEN, writeReport(html))
  if (englishLabels.length > 0) {
    log(YELLOW, `${plural(englishLabels.length, 'label')} not passed, left in English: ${englishLabels.join(', ')}`)
  }
}

function cmdHelp(): void {
  const run = `${RUNTIME} ${ENTRY}`
  console.log(`Usage: ${run} <command>

Run from the root of the repo being analysed. State lives in .lidar/.

  init                                   create .lidar/ (never overwrites)
  competitor list [--json]
  competitor add <id> --name <name> --url <url> --why <reason> [--group <${GROUPS.join('|')}>]
  competitor group <id> <${GROUPS.join('|')}>  the same kind of product, or another kind for the same job
  competitor searched indirect           note that indirect ones were looked for today, found or not
  competitor remove <id>                 also drops its matrix column
  competitor areas <id> <area>...        compare it only on rows in these areas (replaces the old list)
  competitor areas <id> --all            compare it on every row again
  feature list [--json]
  feature add <id> --name <name> [--area <area>]
  feature remove <id>
  feature area <id> <area>               give a row its area, or change it
  record ours <feature> <status> [--evidence <path>]... [--note <text>]
  record theirs <feature> <competitor> <status>
                [--evidence <url>]... [--basis <${BASES.join('|')}>] [--note <text>]
  record --from <file>                   many cells at once, all or nothing (- = stdin):
                [{"feature", "competitor", "status", "evidence": [], "basis", "note"}, ...]
                no "competitor" = our side; the fields mean what the flags mean
  plan [--max-age <days>] [--json]       what needs checking this run (default ${DEFAULT_MAX_AGE_DAYS} days)
  report [--json]                        gaps, edges, unknowns
  report --competitor <id> [--json]      one competitor, both directions, with notes and evidence
  diff [--since <ref>] [--json]          what changed since the committed matrix (default HEAD)
  page --from <file> [--since <ref>]     the report as a page in ${REPORTS_REL}/, never overwritten (- = stdin):
                {"project", "lang", "labels"?, "result", "changed"?: {"note"?, "items"?: [{"feature", "competitor"?, "text"}]},
                 "competitors": [{"id", "line", "points": [{"feature", "they", "you"?, "user"?}]}], "limits",
                 "wontAdd": [{"feature", "why"}], "add": [{"feature" | "title", "why", "where", "they"?, "you"?, "user"?}], "addNote"?}
                "addNote" only says why nothing, or nothing more, is advised; the page itself says what the advice rests on
                counts, squares and links come from the matrix; --since names the last run's commit (default HEAD)
  page --labels                          the page's English labels as JSON, to translate into "labels"
  help

status: ${STATUSES.join(', ')}`)
}

// ─────────────────────────────────────────────────────────────
// Dispatch
// ─────────────────────────────────────────────────────────────

const COMMANDS: Record<string, (args: string[]) => void> = {
  init: cmdInit,
  competitor: cmdCompetitor,
  feature: cmdFeature,
  record: cmdRecord,
  plan: cmdPlan,
  report: cmdReport,
  diff: cmdDiff,
  page: cmdPage,
  help: cmdHelp,
  '--help': cmdHelp,
  '-h': cmdHelp
}

function main(): void {
  const [command, ...args] = process.argv.slice(2)
  if (command === undefined) {
    cmdHelp()
    process.exitCode = 1
    return
  }
  const run = COMMANDS[command]
  if (!run) {
    fail(`unknown command "${command}"`)
    console.error(`Run "${RUNTIME} ${ENTRY} help" for the list.`)
    return
  }
  try {
    run(args)
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err))
  }
}

main()
