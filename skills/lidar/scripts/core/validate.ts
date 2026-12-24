/**
 * Validation shared by `record` (what an agent may write) and the loaders
 * (what a file may contain). One rule set, so a hand-edited features.json
 * is held to the same bar as the CLI.
 */

import { posix } from 'node:path'
import { STATUSES, BASES, GROUPS } from './types.ts'
import type { Status, Basis, Group, OursCell, TheirsCell } from './types.ts'
import { areaKey } from './areas.ts'

const ID = /^[a-z0-9][a-z0-9-]*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function checkId(kind: string, id: unknown): string {
  if (typeof id !== 'string' || !ID.test(id)) {
    throw new Error(
      `${kind} id ${JSON.stringify(id)} is not a slug: lowercase letters, digits and dashes, e.g. "cart-expiry"`
    )
  }
  return id
}

/** "ours" labels our own side in the report, so no competitor may carry it */
export function checkCompetitorId(id: unknown): string {
  const checked = checkId('competitor', id)
  if (checked === 'ours') {
    throw new Error('competitor id "ours" is reserved for this repo\'s own side: pick another id')
  }
  return checked
}

export function checkStatus(value: unknown): Status {
  if (typeof value !== 'string' || !(STATUSES as readonly string[]).includes(value)) {
    throw new Error(`status ${JSON.stringify(value)} is not one of: ${STATUSES.join(', ')}`)
  }
  return value as Status
}

export function checkBasis(value: unknown): Basis {
  if (typeof value !== 'string' || !(BASES as readonly string[]).includes(value)) {
    throw new Error(`basis ${JSON.stringify(value)} is not one of: ${BASES.join(', ')}`)
  }
  return value as Basis
}

export function checkGroup(value: unknown): Group {
  if (typeof value !== 'string' || !(GROUPS as readonly string[]).includes(value)) {
    throw new Error(`group ${JSON.stringify(value)} is not one of: ${GROUPS.join(', ')}`)
  }
  return value as Group
}

export function checkDate(label: string, value: unknown): string {
  if (typeof value !== 'string' || !DATE.test(value)) {
    throw new Error(`${label} ${JSON.stringify(value)} is not a YYYY-MM-DD date`)
  }
  return value
}

/**
 * A name, an area or a URL sits on one line of the lists an agent reads,
 * where column 0 starts a new entry. Whitespace at the ends is trimmed
 * first, so only a break inside the value is refused.
 */
export function checkOneLine(label: string, value: string): string {
  const trimmed = value.trim()
  if (/[\r\n]/.test(trimmed)) {
    throw new Error(`${label} ${JSON.stringify(trimmed)} has a line break: give it on one line`)
  }
  return trimmed
}

/**
 * The areas a competitor is compared in. An empty list is refused: it
 * would compare the competitor with nothing while it still looks tracked.
 */
export function checkAreas(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error('areas is not a list')
  if (value.length === 0) throw new Error('areas is empty: a competitor compared on every row has no areas field')
  const seen = new Set<string>()
  return value.map((raw: unknown) => {
    if (typeof raw !== 'string') throw new Error(`area ${JSON.stringify(raw)} is not a string`)
    const area = checkOneLine('area', raw)
    if (area === '') throw new Error('an area is blank')
    const key = areaKey(area)
    if (seen.has(key)) throw new Error(`area ${JSON.stringify(area)} is given twice`)
    seen.add(key)
    return area
  })
}

/**
 * Normalize a path given as evidence for our side.
 *
 * Repo-relative only: an absolute path or one that climbs out of the repo
 * means nothing on another machine. A `:line` suffix is refused instead
 * of stripped, because line numbers drift with every edit and the row
 * would then point at the wrong code while still looking precise.
 */
export function normalizeEvidencePath(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new Error('evidence path is empty')
  }
  const slashed = raw.trim().replace(/\\/g, '/')
  if (slashed.startsWith('/') || /^[A-Za-z]:/.test(slashed)) {
    throw new Error(`evidence path "${raw}" is absolute: give it relative to the repo root`)
  }
  if (/:\d+(-\d+)?$/.test(slashed)) {
    throw new Error(
      `evidence path "${raw}" carries a line number: lines drift, so give the file and put the detail in --note`
    )
  }
  const normalized = posix.normalize(slashed).replace(/\/$/, '')
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    throw new Error(`evidence path "${raw}" is outside the repo`)
  }
  return normalized
}

export function checkUrl(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('evidence URL is not a string')
  // Before parsing: new URL() drops line breaks instead of refusing them.
  const url = checkOneLine('evidence', raw)
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error(`evidence "${raw}" is not a URL: competitor evidence is the page it came from`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`evidence "${raw}" is not an http(s) URL`)
  }
  return url
}

function checkNote(note: unknown): string | undefined {
  if (note === undefined) return undefined
  if (typeof note !== 'string') throw new Error('note is not a string')
  const trimmed = note.trim()
  return trimmed === '' ? undefined : trimmed
}

function checkEvidenceList(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('evidence is not a list')
  return value
}

/**
 * Our side. The rules, and why each exists:
 * - have/partial need a file: a claim about the code names the code.
 * - partial needs a note: "partial" alone does not say what is missing.
 * - missing takes no evidence: there is no file for an absence, and a
 *   path on a missing row reads as if the feature lived there.
 * - unknown needs a note: it must say what stopped the check.
 */
export function checkOurs(cell: unknown): OursCell {
  if (typeof cell !== 'object' || cell === null) throw new Error('ours is not an object')
  const c = cell as Record<string, unknown>
  const status = checkStatus(c.status)
  const evidence = checkEvidenceList(c.evidence).map(normalizeEvidencePath)
  const note = checkNote(c.note)

  if ((status === 'have' || status === 'partial') && evidence.length === 0) {
    throw new Error(`"${status}" needs at least one --evidence path in this repo`)
  }
  if (status === 'missing' && evidence.length > 0) {
    throw new Error('"missing" takes no evidence: say where you looked in --note')
  }
  if (status === 'partial' && !note) {
    throw new Error('"partial" needs a --note saying what is missing')
  }
  if (status === 'unknown' && !note) {
    throw new Error('"unknown" needs a --note saying what stopped the check')
  }
  if (c.commit !== null && typeof c.commit !== 'string') {
    throw new Error('commit is neither a string nor null')
  }

  const out: OursCell = {
    status,
    evidence: [...new Set(evidence)],
    checkedAt: checkDate('checkedAt', c.checkedAt),
    commit: c.commit as string | null
  }
  if (note) out.note = note
  return out
}

/**
 * A competitor's side. The rules:
 * - have/partial need a URL and a basis: where it was seen, and whether
 *   it was seen, claimed by the vendor or reported by someone else.
 * - missing needs the URLs that were checked: an absence is only as good
 *   as the pages that were read.
 * - unknown needs a note (login wall, page would not load, …).
 */
export function checkTheirs(cell: unknown): TheirsCell {
  if (typeof cell !== 'object' || cell === null) throw new Error('theirs cell is not an object')
  const c = cell as Record<string, unknown>
  const status = checkStatus(c.status)
  const evidence = checkEvidenceList(c.evidence).map(checkUrl)
  const note = checkNote(c.note)

  if (status !== 'unknown' && evidence.length === 0) {
    throw new Error(
      status === 'missing'
        ? '"missing" needs the --evidence URLs you checked: an absence is only as good as the pages read'
        : `"${status}" needs at least one --evidence URL`
    )
  }
  if ((status === 'have' || status === 'partial') && c.basis === undefined) {
    throw new Error(`"${status}" needs --basis: ${BASES.join(', ')}`)
  }
  if (status === 'partial' && !note) {
    throw new Error('"partial" needs a --note saying what is missing')
  }
  if (status === 'unknown' && !note) {
    throw new Error('"unknown" needs a --note saying what stopped the check')
  }

  const out: TheirsCell = {
    status,
    evidence: [...new Set(evidence)],
    checkedAt: checkDate('checkedAt', c.checkedAt)
  }
  if ((status === 'have' || status === 'partial') && c.basis !== undefined) {
    out.basis = checkBasis(c.basis)
  }
  if (note) out.note = note
  return out
}
