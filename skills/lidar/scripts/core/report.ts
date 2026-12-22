/**
 * Read the matrix: gaps, edges, what is unknown, and what changed
 * between two states of it.
 */

import type { Competitor, CompetitorsFile, Feature, FeaturesFile, OursCell, Status, TheirsCell } from './types.ts'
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
// One competitor
// ─────────────────────────────────────────────────────────────

/** A row with both cells in full: what a sentence about it is written from */
export interface Pair {
  id: string
  name: string
  area?: string
  ours: OursCell
  theirs: TheirsCell
}

/** Every row is in exactly one of the lists and counts below */
export interface Versus {
  competitor: Competitor
  /** We lack it, fully or partly, and they have it, fully or partly */
  theyHave: Pair[]
  /** The other way round: they lack it, or have a part of what we have in full */
  weHave: Pair[]
  bothHave: Pair[]
  /** Unknown on a side. The cell on the other side may be missing altogether */
  notEstablished: Array<Omit<Pair, 'ours' | 'theirs'> & { ours: OursCell | null; theirs: TheirsCell | null }>
  neitherHas: number
  /** A side nobody has looked at yet, and nothing unknown on the other */
  unchecked: number
  /** Rows outside the areas it is compared in */
  outside: number
}

export function versus(features: FeaturesFile, competitors: CompetitorsFile, competitorId: string): Versus {
  const competitor = competitors.competitors.find(c => c.id === competitorId)
  if (!competitor) throw new Error(`competitor "${competitorId}" is not tracked`)
  const result: Versus = {
    competitor,
    theyHave: [],
    weHave: [],
    bothHave: [],
    notEstablished: [],
    neitherHas: 0,
    unchecked: 0,
    outside: 0
  }
  for (const feature of features.features) {
    if (!isCompared(competitor, feature)) {
      result.outside++
      continue
    }
    const { id, name, area, ours } = feature
    const theirs = feature.theirs[competitorId] ?? null
    const row = { id, name, ...(area ? { area } : {}) }
    if (ours?.status === 'unknown' || theirs?.status === 'unknown') result.notEstablished.push({ ...row, ours, theirs })
    else if (!ours || !theirs) result.unchecked++
    else if (weLack(ours.status) && hasIt(theirs)) result.theyHave.push({ ...row, ours, theirs })
    else if (ours.status === 'missing') result.neitherHas++
    else if (theirs.status === 'have') result.bothHave.push({ ...row, ours, theirs })
    else result.weHave.push({ ...row, ours, theirs })
  }
  return result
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

export interface NewEdge extends Row {
  /**
   * Set when no product is known to have changed. new-row: the earlier state
   * did not have the row. areas-moved: the recorded cells made no difference,
   * the areas did. newly-checked: nothing recorded before spoke against the
   * edge, a side had only not been established. Two of these causes at once can
   * leave it unset (docs/decisions.md, "Edges in the diff").
   */
  why?: 'new-row' | 'areas-moved' | 'newly-checked'
}

export interface LostEdge {
  feature: string
  name: string
  /** not-established: nobody has it, but no checked competitor is left that lacks it */
  why: 'feature-removed' | 'areas-moved' | 'our-side-changed' | 'competitor-has-it' | 'not-established'
  /** With competitor-has-it: who */
  haveIt?: string[]
}

export interface Diff {
  /** False when there was no earlier state to compare against */
  hadBaseline: boolean
  newGaps: NewGap[]
  closedGaps: ClosedGap[]
  newEdges: NewEdge[]
  lostEdges: LostEdge[]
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

/** The same cells, each row in the area it has in the other state */
function withAreasOf(features: FeaturesFile, other: Map<string, Feature>): FeaturesFile {
  return {
    version: 1,
    features: features.features.map(f => {
      const twin = other.get(f.id)
      return twin ? { ...f, area: twin.area } : f
    })
  }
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

  // Each state's cells judged by the other state's areas. Only when both give
  // the other state's answer did the areas alone make the difference: one of
  // them would hide a real change made in the same run. A competitor that is
  // no longer listed keeps the areas it had.
  const eitherList: CompetitorsFile = { version: 1, competitors: [...curCompetitors.competitors, ...prevCompetitors.competitors] }
  const oldCellsNewAreas = new Map(
    summarize(withAreasOf(before, afterById), allCompetitors(before, eitherList)).rows.map(r => [r.id, r])
  )
  const newCellsOldAreas = new Map(
    summarize(withAreasOf(cur, beforeById), allCompetitors(cur, prevCompetitors)).rows.map(r => [r.id, r])
  )
  const beforeRows = new Map(beforeSummary.rows.map(r => [r.id, r]))
  const beforeEdgeIds = new Set(beforeSummary.edges.map(r => r.id))
  const afterEdgeIds = new Set(afterSummary.edges.map(r => r.id))
  /** Only for a row that both states have */
  const onlyAreasMoved = (id: string) =>
    isEdge(oldCellsNewAreas.get(id)!) === afterEdgeIds.has(id) && isEdge(newCellsOldAreas.get(id)!) === beforeEdgeIds.has(id)

  const newEdges = afterSummary.edges
    .filter(r => !beforeEdgeIds.has(r.id))
    .map((r): NewEdge => {
      const old = beforeRows.get(r.id)
      if (!old) return { ...r, why: 'new-row' }
      if (onlyAreasMoved(r.id)) return { ...r, why: 'areas-moved' }
      // By either areas: a "have" that only counts since they moved was known too.
      const knownToHaveIt = old.haveIt.length > 0 || oldCellsNewAreas.get(r.id)!.haveIt.length > 0
      return weLack(old.ours) || knownToHaveIt ? r : { ...r, why: 'newly-checked' }
    })

  const lostEdges = beforeSummary.edges
    .filter(r => !afterEdgeIds.has(r.id))
    .map((r): LostEdge => {
      const lost = { feature: r.id, name: r.name }
      const row = afterRows.get(r.id)
      if (!row) return { ...lost, why: 'feature-removed' }
      if (onlyAreasMoved(r.id)) return { ...lost, why: 'areas-moved' }
      if (row.ours !== 'have') return { ...lost, why: 'our-side-changed' }
      if (row.haveIt.length > 0) return { ...lost, why: 'competitor-has-it', haveIt: row.haveIt }
      return { ...lost, why: 'not-established' }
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
    newEdges,
    lostEdges,
    newFeatures: cur.features.filter(f => !beforeById.has(f.id)).map(f => f.id),
    removedFeatures: before.features.filter(f => !afterById.has(f.id)).map(f => f.id),
    oursChanges,
    theirsChanges,
    comparisonChanges
  }
}
