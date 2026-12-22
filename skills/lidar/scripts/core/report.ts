/**
 * Read the matrix: gaps, edges, what is unknown, and what changed
 * between two states of it.
 */

import type { Competitor, CompetitorsFile, Feature, FeaturesFile, Status, TheirsCell } from './types.ts'
import { isCompared } from './areas.ts'

export interface Tally {
  have: number
  partial: number
  missing: number
  unknown: number
  /** Competitors compared on this row that have no cell for it */
  unchecked: number
}

export interface Row {
  id: string
  name: string
  area?: string
  ours: Status | 'unchecked'
  /** How many competitors the row is compared with. The others are in no count below */
  compared: number
  tally: Tally
  /** Ids of competitors that have it, fully or partly */
  haveIt: string[]
  /**
   * Every unknown cell of the row, ours first, with the reason recorded.
   * A count alone cannot be reported: the reader needs who and why.
   */
  unknownCells: UnknownCell[]
}

export interface UnknownCell {
  /** Absent for our side */
  competitor?: string
  note: string
}

/** A competitor compared only in some areas */
export interface Partly {
  id: string
  areas: string[]
  /** Rows it is compared on */
  rows: number
  /** Recorded cells outside its areas: kept, not counted */
  outside: number
}

export interface Summary {
  competitors: number
  partly: Partly[]
  rows: Row[]
  /** We lack it (missing or partial) and at least one competitor has it */
  gaps: Row[]
  /** We have it and no checked competitor does */
  edges: Row[]
  /** Rows in an area no tracked competitor covers */
  uncompared: Row[]
  /** Rows where something could not be established, on either side */
  unknowns: Row[]
  /** Rows with a side nobody has looked at yet */
  unchecked: Row[]
}

function tally(
  feature: Feature,
  competitors: Competitor[]
): { compared: number; tally: Tally; haveIt: string[]; unknownCells: UnknownCell[] } {
  const t: Tally = { have: 0, partial: 0, missing: 0, unknown: 0, unchecked: 0 }
  const haveIt: string[] = []
  const unknownCells: UnknownCell[] = []
  if (feature.ours?.status === 'unknown') unknownCells.push({ note: feature.ours.note ?? '' })
  const compared = competitors.filter(c => isCompared(c, feature))
  for (const { id } of compared) {
    const cell = feature.theirs[id]
    if (!cell) {
      t.unchecked++
      continue
    }
    t[cell.status]++
    if (hasIt(cell)) haveIt.push(id)
    if (cell.status === 'unknown') unknownCells.push({ competitor: id, note: cell.note ?? '' })
  }
  return { compared: compared.length, tally: t, haveIt, unknownCells }
}

function hasIt(cell: TheirsCell | undefined): boolean {
  return cell?.status === 'have' || cell?.status === 'partial'
}

function weLack(ours: Status | 'unchecked' | undefined): boolean {
  return ours === 'missing' || ours === 'partial'
}

function isGap(row: Row): boolean {
  return weLack(row.ours) && row.haveIt.length > 0
}

/**
 * An edge needs a competitor that was actually checked and found without
 * it. Unknown and unchecked cells do not make an edge: "nobody has it" is
 * not what "we could not tell" means.
 */
function isEdge(row: Row): boolean {
  return row.ours === 'have' && row.haveIt.length === 0 && row.tally.missing > 0
}

export function summarize(features: FeaturesFile, competitors: CompetitorsFile): Summary {
  const tracked = competitors.competitors
  const rows = features.features.map((feature): Row => {
    const { compared, tally: t, haveIt, unknownCells } = tally(feature, tracked)
    const row: Row = {
      id: feature.id,
      name: feature.name,
      ours: feature.ours ? feature.ours.status : 'unchecked',
      compared,
      tally: t,
      haveIt,
      unknownCells
    }
    if (feature.area) row.area = feature.area
    return row
  })

  const byPressure = (a: Row, b: Row) =>
    b.tally.have - a.tally.have || b.tally.partial - a.tally.partial || a.id.localeCompare(b.id)

  return {
    competitors: tracked.length,
    partly: tracked.flatMap((c): Partly[] => {
      if (!c.areas) return []
      const outside = features.features.filter(f => !isCompared(c, f))
      return [{ id: c.id, areas: c.areas, rows: rows.length - outside.length, outside: outside.filter(f => f.theirs[c.id]).length }]
    }),
    rows,
    gaps: rows.filter(isGap).sort(byPressure),
    edges: rows.filter(isEdge).sort((a, b) => b.tally.missing - a.tally.missing || a.id.localeCompare(b.id)),
    uncompared: tracked.length === 0 ? [] : rows.filter(r => r.compared === 0),
    unknowns: rows.filter(r => r.ours === 'unknown' || r.tally.unknown > 0),
    unchecked: rows.filter(r => r.ours === 'unchecked' || r.tally.unchecked > 0)
  }
}

// ─────────────────────────────────────────────────────────────
// Diff
// ─────────────────────────────────────────────────────────────

/** not-compared: a recorded cell outside the competitor's areas */
export type CellState = Status | 'unchecked' | 'not-compared'

export interface CellChange {
  feature: string
  competitor?: string
  from: CellState
  to: CellState
  /** On a comparison change: what the cell said in each state, when that changed too */
  recorded?: { from: Status; to: Status }
}

export interface NewGap extends Row {
  /**
   * Set when the gap is not known to have opened since the earlier state.
   * compared-again: it was a gap before too, on a cell that did not count
   * then. new-row: the earlier state did not have the row at all.
   */
  why?: 'compared-again' | 'new-row'
}

export interface ClosedGap {
  feature: string
  name: string
  why: 'we-have-it' | 'no-competitor-has-it' | 'no-longer-compared' | 'feature-removed' | 'our-side-unclear'
}

export interface Diff {
  /** False when there was no earlier state to compare against */
  hadBaseline: boolean
  newGaps: NewGap[]
  closedGaps: ClosedGap[]
  newFeatures: string[]
  removedFeatures: string[]
  oursChanges: CellChange[]
  /** What was found at a competitor. Cells that only went in or out of comparison are not here */
  theirsChanges: CellChange[]
  /** Cells recorded in both states that went in or out of comparison, because an area moved */
  comparisonChanges: CellChange[]
}

/**
 * Every competitor id that has a cell: a gap is judged on what was
 * recorded. The areas come from the list; a column whose competitor is not
 * on it has none.
 */
function allCompetitors(features: FeaturesFile, listed: CompetitorsFile): CompetitorsFile {
  const ids = new Set<string>()
  for (const f of features.features) for (const id of Object.keys(f.theirs)) ids.add(id)
  return {
    version: 1,
    competitors: [...ids].map(
      id => listed.competitors.find(c => c.id === id) ?? { id, name: id, url: 'https://example.invalid', why: '-', addedAt: '1970-01-01' }
    )
  }
}

/** What one cell counted as in its own state of the matrix and the list */
function cellState(feature: Feature, competitorId: string, listed: CompetitorsFile): CellState {
  const cell = feature.theirs[competitorId]
  if (!cell) return 'unchecked'
  const competitor = listed.competitors.find(c => c.id === competitorId)
  return !competitor || isCompared(competitor, feature) ? cell.status : 'not-compared'
}

export function diffStates(
  prev: FeaturesFile | null,
  prevCompetitors: CompetitorsFile,
  cur: FeaturesFile,
  curCompetitors: CompetitorsFile
): Diff {
  const before = prev ?? { version: 1 as const, features: [] }
  const beforeSummary = summarize(before, allCompetitors(before, prevCompetitors))
  const afterSummary = summarize(cur, allCompetitors(cur, curCompetitors))
  const beforeById = new Map(before.features.map(f => [f.id, f]))
  const afterById = new Map(cur.features.map(f => [f.id, f]))
  const afterRows = new Map(afterSummary.rows.map(r => [r.id, r]))
  const beforeGapIds = new Set(beforeSummary.gaps.map(r => r.id))
  const afterGapIds = new Set(afterSummary.gaps.map(r => r.id))

  const closedGaps = beforeSummary.gaps
    .filter(r => !afterGapIds.has(r.id))
    .map((r): ClosedGap => {
      const row = afterRows.get(r.id)
      // Judged on the competitors that made it a gap: one of them still has
      // it, so if it counts for nothing now, only an area moved.
      const stillHasIt = r.haveIt.some(id => hasIt(afterById.get(r.id)?.theirs[id]))
      let why: ClosedGap['why']
      if (!row) why = 'feature-removed'
      else if (row.ours === 'have') why = 'we-have-it'
      else if (row.haveIt.length === 0 && !stillHasIt) why = 'no-competitor-has-it'
      else if (weLack(row.ours)) why = 'no-longer-compared'
      else why = 'our-side-unclear'
      return { feature: r.id, name: r.name, why }
    })

  const newGaps = afterSummary.gaps
    .filter(r => !beforeGapIds.has(r.id))
    .map((r): NewGap => {
      const old = beforeById.get(r.id)
      if (!old) return { ...r, why: 'new-row' }
      const hadIt = r.haveIt.some(id => hasIt(old.theirs[id]))
      return weLack(old.ours?.status) && hadIt ? { ...r, why: 'compared-again' } : r
    })

  const oursChanges: CellChange[] = []
  const theirsChanges: CellChange[] = []
  const comparisonChanges: CellChange[] = []
  for (const feature of cur.features) {
    const old = beforeById.get(feature.id)
    if (!old) continue
    const from = old.ours ? old.ours.status : 'unchecked'
    const to = feature.ours ? feature.ours.status : 'unchecked'
    if (from !== to) oursChanges.push({ feature: feature.id, from, to })

    const competitorIds = new Set([...Object.keys(old.theirs), ...Object.keys(feature.theirs)])
    for (const id of competitorIds) {
      const f = cellState(old, id, prevCompetitors)
      const t = cellState(feature, id, curCompetitors)
      if (f === t) continue
      const inBoth = f !== 'unchecked' && t !== 'unchecked'
      const moved = inBoth && (f === 'not-compared' || t === 'not-compared')
      if (!moved) {
        theirsChanges.push({ feature: feature.id, competitor: id, from: f, to: t })
        continue
      }
      const recorded = { from: old.theirs[id].status, to: feature.theirs[id].status }
      const change: CellChange = { feature: feature.id, competitor: id, from: f, to: t }
      comparisonChanges.push(recorded.from === recorded.to ? change : { ...change, recorded })
    }
  }

  return {
    hadBaseline: prev !== null,
    newGaps,
    closedGaps,
    newFeatures: cur.features.filter(f => !beforeById.has(f.id)).map(f => f.id),
    removedFeatures: before.features.filter(f => !afterById.has(f.id)).map(f => f.id),
    oursChanges,
    theirsChanges,
    comparisonChanges
  }
}
