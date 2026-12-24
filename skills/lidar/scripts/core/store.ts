/**
 * Load and save the two .lidar/ files.
 *
 * A file that does not parse, or parses into the wrong shape, fails loud.
 * Returning a default instead would let the next save wipe the user's
 * matrix.
 */

import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import type { Competitor, CompetitorsFile, Feature, FeaturesFile, TheirsCell } from './types.ts'
import { checkAreas, checkId, checkCompetitorId, checkDate, checkGroup, checkOneLine, checkOurs, checkTheirs, checkUrl } from './validate.ts'

/** tmp + rename, so an interrupted process never leaves half a JSON file */
function writeFileAtomic(path: string, data: string): void {
  const tmp = `${path}.tmp`
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}

function parseJson(text: string, label: string): unknown {
  try {
    return JSON.parse(text)
  } catch (err) {
    throw new Error(
      `${label} is corrupt (${err instanceof Error ? err.message : 'parse error'}). ` +
        'Fix it or restore it from git before continuing.'
    )
  }
}

function text(label: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} is missing or empty`)
  }
  return value
}

/**
 * A file written by a later lidar may hold fields this one would drop on
 * the next save. Refuse it instead of quietly rewriting it in an older format.
 */
function checkVersion(parsed: Record<string, unknown>, label: string, readable: number[]): void {
  if (parsed.version !== undefined && !readable.includes(parsed.version as number)) {
    throw new Error(
      `${label} is format version ${JSON.stringify(parsed.version)}, and this lidar reads version ${readable.join(' and ')}. Update the lidar skill.`
    )
  }
}

// ─────────────────────────────────────────────────────────────
// Competitors
// ─────────────────────────────────────────────────────────────

export function emptyCompetitors(): CompetitorsFile {
  return { version: 1, competitors: [] }
}

export function parseCompetitors(raw: string, label: string): CompetitorsFile {
  const parsed = parseJson(raw, label) as Record<string, unknown> | null
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray(parsed.competitors)) {
    throw new Error(`${label} is not a competitors file: expected { competitors: [...] }`)
  }
  checkVersion(parsed, label, [1, 2])
  const seen = new Set<string>()
  const competitors = parsed.competitors.map((entry: unknown, i: number): Competitor => {
    const where = `${label} competitors[${i}]`
    try {
      if (typeof entry !== 'object' || entry === null) throw new Error('not an object')
      const e = entry as Record<string, unknown>
      const id = checkCompetitorId(e.id)
      if (seen.has(id)) throw new Error(`duplicate id "${id}"`)
      seen.add(id)
      const competitor: Competitor = {
        id,
        name: checkOneLine('name', text('name', e.name)),
        url: checkUrl(checkOneLine('url', text('url', e.url))),
        why: text('why', e.why),
        addedAt: checkDate('addedAt', e.addedAt)
      }
      if (e.areas !== undefined) competitor.areas = checkAreas(e.areas)
      if (e.group !== undefined) competitor.group = checkGroup(e.group)
      return competitor
    } catch (err) {
      throw new Error(`${where}: ${err instanceof Error ? err.message : String(err)}`)
    }
  })
  const file: CompetitorsFile = { version: 1, competitors }
  if (parsed.indirectSearchedAt !== undefined) {
    try {
      file.indirectSearchedAt = checkDate('indirectSearchedAt', parsed.indirectSearchedAt)
    } catch (err) {
      throw new Error(`${label}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return file
}

export function loadCompetitors(path: string): CompetitorsFile {
  if (!existsSync(path)) return emptyCompetitors()
  return parseCompetitors(readFileSync(path, 'utf8'), path)
}

/**
 * Version 2 only while a competitor is indirect. A lidar that reads version 1
 * alone drops `group` when it saves, which would make that one a direct
 * competitor without a word, so it has to refuse the file. Losing the other
 * new fields tells nothing wrong, and forces nobody to update.
 */
export function saveCompetitors(path: string, { indirectSearchedAt, competitors }: CompetitorsFile): void {
  const version = competitors.some(c => c.group === 'indirect') ? 2 : 1
  writeFileAtomic(path, JSON.stringify({ version, indirectSearchedAt, competitors }, null, 2) + '\n')
}

// ─────────────────────────────────────────────────────────────
// Features
// ─────────────────────────────────────────────────────────────

export function emptyFeatures(): FeaturesFile {
  return { version: 1, features: [] }
}

export function parseFeatures(raw: string, label: string): FeaturesFile {
  const parsed = parseJson(raw, label) as Record<string, unknown> | null
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray(parsed.features)) {
    throw new Error(`${label} is not a features file: expected { features: [...] }`)
  }
  checkVersion(parsed, label, [1])
  const seen = new Set<string>()
  const features = parsed.features.map((entry: unknown, i: number): Feature => {
    let where = `${label} features[${i}]`
    try {
      if (typeof entry !== 'object' || entry === null) throw new Error('not an object')
      const e = entry as Record<string, unknown>
      const id = checkId('feature', e.id)
      where = `${label} feature "${id}"`
      if (seen.has(id)) throw new Error('duplicate id')
      seen.add(id)

      if (typeof e.theirs !== 'object' || e.theirs === null || Array.isArray(e.theirs)) {
        throw new Error('theirs is not an object keyed by competitor id')
      }
      const theirs: Record<string, TheirsCell> = {}
      for (const [competitorId, cell] of Object.entries(e.theirs as Record<string, unknown>)) {
        try {
          theirs[checkCompetitorId(competitorId)] = checkTheirs(cell)
        } catch (err) {
          throw new Error(`theirs.${competitorId}: ${err instanceof Error ? err.message : String(err)}`)
        }
      }

      const feature: Feature = {
        id,
        name: checkOneLine('name', text('name', e.name)),
        addedAt: checkDate('addedAt', e.addedAt),
        ours: null,
        theirs
      }
      if (e.area !== undefined) feature.area = checkOneLine('area', text('area', e.area))
      if (e.ours !== null && e.ours !== undefined) {
        try {
          feature.ours = checkOurs(e.ours)
        } catch (err) {
          throw new Error(`ours: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
      return feature
    } catch (err) {
      throw new Error(`${where}: ${err instanceof Error ? err.message : String(err)}`)
    }
  })
  return { version: 1, features }
}

export function loadFeatures(path: string): FeaturesFile {
  if (!existsSync(path)) return emptyFeatures()
  return parseFeatures(readFileSync(path, 'utf8'), path)
}

export function saveFeatures(path: string, data: FeaturesFile): void {
  writeFileAtomic(path, JSON.stringify(data, null, 2) + '\n')
}
