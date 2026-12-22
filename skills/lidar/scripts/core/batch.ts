/**
 * Many cells in one go: the JSON array that `record --from` reads.
 *
 * All or nothing. A half-written batch would leave the agent guessing
 * which cells are in, so one bad cell refuses the lot, and every bad cell
 * is named at once instead of one per attempt.
 */

import type { CompetitorsFile, FeaturesFile } from './types.ts'
import { recordOurs, recordTheirs } from './matrix.ts'
import type { OursContext, RecordInput } from './matrix.ts'

const FIELDS = ['feature', 'competitor', 'status', 'evidence', 'basis', 'note']

export interface BatchCount {
  ours: number
  theirs: number
}

/** The shape of one entry, once shapeProblems() found nothing wrong with it */
interface BatchCell extends Omit<RecordInput, 'evidence'> {
  feature: string
  /** Absent = our side */
  competitor?: string
  evidence?: string[]
}

function parseBatch(raw: string, label: string): unknown[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    throw new Error(`${label} is not JSON (${err instanceof Error ? err.message : 'parse error'})`)
  }
  if (!Array.isArray(parsed)) throw new Error(`${label} is not a JSON array of cells`)
  if (parsed.length === 0) throw new Error(`${label} is an empty array: there is nothing to record`)
  return parsed
}

/**
 * What the flags of the single form rule out by themselves: a field with
 * no such flag, a value of the wrong type, no feature or no status. What a
 * cell may claim is not decided here but in validate.ts.
 */
function shapeProblems(cell: Record<string, unknown>): string[] {
  const problems: string[] = []
  for (const field of Object.keys(cell)) {
    if (!FIELDS.includes(field)) {
      problems.push(`unknown field ${JSON.stringify(field)}: the fields are ${FIELDS.join(', ')}`)
    }
  }
  for (const field of ['feature', 'status']) {
    if (cell[field] === undefined) problems.push(`${field} is required`)
  }
  for (const field of ['feature', 'competitor', 'status', 'basis', 'note']) {
    if (cell[field] !== undefined && typeof cell[field] !== 'string') problems.push(`${field} is not a string`)
  }
  const { evidence } = cell
  if (evidence !== undefined && !(Array.isArray(evidence) && evidence.every(e => typeof e === 'string'))) {
    problems.push('evidence is not a list of strings')
  }
  return problems
}

function describe(cell: Record<string, unknown>): string {
  const feature = cell.feature === undefined ? 'no feature' : `feature ${JSON.stringify(cell.feature)}`
  return `${feature}, ${cell.competitor === undefined ? 'ours' : `competitor ${JSON.stringify(cell.competitor)}`}`
}

/**
 * Record every cell of a batch, or throw naming every bad one and leave
 * `features` as it was. Each cell goes through recordOurs / recordTheirs,
 * so a batch is held to the same rules as single records.
 */
export function recordBatch(
  features: FeaturesFile,
  competitors: CompetitorsFile,
  raw: string,
  label: string,
  ctx: OursContext
): BatchCount {
  const entries = parseBatch(raw, label)
  const draft = structuredClone(features)
  const count: BatchCount = { ours: 0, theirs: 0 }
  const firstAt = new Map<string, number>()
  const refused: string[] = []

  entries.forEach((entry, i) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      refused.push(`[${i}] not an object`)
      return
    }
    const fields = entry as Record<string, unknown>
    const problems = shapeProblems(fields)
    if (problems.length === 0) {
      const { feature, competitor, evidence = [], ...rest } = entry as BatchCell
      const key = JSON.stringify([feature, competitor])
      const first = firstAt.get(key)
      if (first === undefined) firstAt.set(key, i)
      else problems.push(`the same cell as [${first}]: give each cell once`)
      try {
        if (competitor === undefined) {
          recordOurs(draft, feature, { ...rest, evidence }, ctx)
          count.ours++
        } else {
          recordTheirs(draft, competitors, feature, competitor, { ...rest, evidence }, ctx.today)
          count.theirs++
        }
      } catch (err) {
        problems.push(err instanceof Error ? err.message : String(err))
      }
    }
    if (problems.length > 0) refused.push(`[${i}] ${describe(fields)}: ${problems.join('; ')}`)
  })

  if (refused.length > 0) {
    // A line break inside a reason stays off the column where an entry starts.
    const lines = refused.map(line => `  ${line.replace(/\r\n?|\n/g, '\n      ')}`)
    throw new Error(
      `nothing was recorded: ${refused.length} of ${entries.length} cells refused (positions count from 0)\n${lines.join('\n')}`
    )
  }
  features.features = draft.features
  return count
}
