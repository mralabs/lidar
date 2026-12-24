/**
 * Changes to the competitor list and the feature matrix.
 *
 * Every function mutates the file object it is given and throws when the
 * change cannot be made; the CLI saves only after a function returns.
 */

import type { Competitor, CompetitorsFile, Feature, FeaturesFile, OursCell, TheirsCell } from './types.ts'
import {
  checkAreas,
  checkId,
  checkCompetitorId,
  checkGroup,
  checkOneLine,
  checkUrl,
  checkOurs,
  checkTheirs,
  normalizeEvidencePath
} from './validate.ts'
import { areaKey, isCompared } from './areas.ts'

function required(label: string, value: string | undefined): string {
  if (value === undefined || value.trim() === '') throw new Error(`${label} is required`)
  return value.trim()
}

// ─────────────────────────────────────────────────────────────
// Competitors
// ─────────────────────────────────────────────────────────────

export interface CompetitorInput {
  id: string
  name?: string
  url?: string
  why?: string
  group?: string
}

export function addCompetitor(file: CompetitorsFile, input: CompetitorInput, today: string): Competitor {
  const id = checkCompetitorId(input.id)
  if (file.competitors.some(c => c.id === id)) {
    throw new Error(`competitor "${id}" is already tracked`)
  }
  const competitor: Competitor = {
    id,
    name: checkOneLine('--name', required('--name', input.name)),
    url: checkUrl(checkOneLine('--url', required('--url', input.url))),
    why: required('--why', input.why),
    addedAt: today
  }
  if (input.group !== undefined) competitor.group = checkGroup(input.group)
  file.competitors.push(competitor)
  return competitor
}

/**
 * Remove a competitor and its column from the matrix. The cells go with
 * it: a column for a competitor nobody tracks would keep counting toward
 * gaps. Returns how many cells were dropped so the CLI can say so.
 */
export function removeCompetitor(file: CompetitorsFile, features: FeaturesFile, id: string): number {
  const index = file.competitors.findIndex(c => c.id === id)
  if (index === -1) throw new Error(`competitor "${id}" is not tracked`)
  file.competitors.splice(index, 1)
  let dropped = 0
  for (const feature of features.features) {
    if (id in feature.theirs) {
      delete feature.theirs[id]
      dropped++
    }
  }
  return dropped
}

function findCompetitor(file: CompetitorsFile, id: string): Competitor {
  const competitor = file.competitors.find(c => c.id === id)
  if (!competitor) {
    throw new Error(`competitor "${id}" is not tracked: the user approves competitors, then "competitor add" records them`)
  }
  return competitor
}

export function setCompetitorGroup(file: CompetitorsFile, id: string, group: string): Competitor {
  const competitor = findCompetitor(file, id)
  competitor.group = checkGroup(group)
  return competitor
}

export interface AreasSet {
  competitor: Competitor
  /** Recorded cells that are now outside its areas: kept, not counted */
  outside: number
  /** The rows among them where it has the feature: a sign the areas are too narrow */
  haveIt: string[]
}

/**
 * Compare a competitor only on rows in these areas, or on every row again
 * (null). Its cells stay as they are, so widening needs no second reading.
 */
export function setCompetitorAreas(
  file: CompetitorsFile,
  features: FeaturesFile,
  id: string,
  areas: string[] | null
): AreasSet {
  const competitor = findCompetitor(file, id)
  if (areas === null) {
    delete competitor.areas
  } else {
    const checked = checkAreas(areas)
    const inUse = new Map<string, string>()
    for (const { area } of features.features) {
      if (area && !inUse.has(areaKey(area))) inUse.set(areaKey(area), area)
    }
    const unused = checked.filter(area => !inUse.has(areaKey(area)))
    if (unused.length > 0) {
      const known = inUse.size > 0 ? `the areas in use are: ${[...inUse.values()].join(', ')}` : 'no row has an area yet'
      throw new Error(`no row has the area ${unused.map(area => JSON.stringify(area)).join(', ')}: ${known}`)
    }
    competitor.areas = checked
  }
  const outside = features.features.filter(f => f.theirs[id] && !isCompared(competitor, f))
  const haveIt = outside.filter(f => f.theirs[id].status === 'have' || f.theirs[id].status === 'partial')
  return { competitor, outside: outside.length, haveIt: haveIt.map(f => f.id) }
}

// ─────────────────────────────────────────────────────────────
// Features
// ─────────────────────────────────────────────────────────────

/**
 * One spelling per name: composed and decomposed forms agree, and so do
 * upper and lower case. "İ" lowercases to "i" plus a combining dot, which
 * would set it apart from a plain "i".
 */
function fold(name: string): string {
  return name.normalize('NFC').toLowerCase().replaceAll('i\u0307', 'i')
}

/**
 * Runs of letters and digits in any script. A combining mark counts only
 * after one of them: emoji carry marks too (U+FE0F). A script written
 * without spaces gives one long word, so a reworded name in it is missed.
 */
function wordsIn(name: string): string[] {
  return fold(name).match(/(?:[\p{L}\p{N}]\p{M}*)+/gu) ?? []
}

function words(name: string): Set<string> {
  return new Set(wordsIn(name).filter(w => w.length > 2))
}

/** What makes two names the same. A name of symbols only is compared as it is written. */
function nameKey(name: string): string {
  return wordsIn(name).join('') || fold(name).trim()
}

/**
 * Existing features whose names share words with `name` that carry at
 * least half the weight of the lighter of the two names, closest first. A
 * word weighs more the fewer existing rows have it: the product's domain
 * words are in many names, and sharing one of those says little. A row's
 * id is its identity across runs, so the same feature entered twice under
 * two names splits its history and shows up as a false new gap. This
 * cannot decide sameness; it only makes the agent look before adding.
 */
export function similarFeatures(features: FeaturesFile, name: string): Feature[] {
  const mine = words(name)
  const rows = features.features.map(feature => ({ feature, theirs: words(feature.name) }))
  const rowsWith = new Map<string, number>()
  for (const { theirs } of rows) {
    for (const w of theirs) rowsWith.set(w, (rowsWith.get(w) ?? 0) + 1)
  }
  const weigh = (ws: string[]) =>
    ws.reduce((sum, w) => sum + Math.log((rows.length + 2) / ((rowsWith.get(w) ?? 0) + 1)), 0)

  return rows
    .map(({ feature, theirs }) => {
      const shared = weigh([...mine].filter(w => theirs.has(w)))
      const myRest = weigh([...mine].filter(w => !theirs.has(w)))
      const theirRest = weigh([...theirs].filter(w => !mine.has(w)))
      // Dividing by the parts, not by a separate total, keeps an even split at exactly 0.5.
      return { feature, score: shared === 0 ? 0 : shared / (shared + Math.min(myRest, theirRest)) }
    })
    .filter(({ score }) => score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .map(({ feature }) => feature)
}

export interface FeatureInput {
  id: string
  name?: string
  area?: string
}

export function addFeature(
  features: FeaturesFile,
  input: FeatureInput,
  today: string
): { feature: Feature; similar: Feature[] } {
  const id = checkId('feature', input.id)
  if (features.features.some(f => f.id === id)) {
    throw new Error(`feature "${id}" already exists: record against it instead of adding it again`)
  }
  const name = checkOneLine('--name', required('--name', input.name))
  const twin = features.features.find(f => nameKey(f.name) === nameKey(name))
  if (twin) {
    throw new Error(`feature "${twin.id}" already has the name "${twin.name}": record against it instead`)
  }
  const similar = similarFeatures(features, name)
  const feature: Feature = { id, name, addedAt: today, ours: null, theirs: {} }
  if (input.area !== undefined && input.area.trim() !== '') feature.area = checkOneLine('--area', input.area)
  features.features.push(feature)
  return { feature, similar }
}

export function removeFeature(features: FeaturesFile, id: string): Feature {
  const index = features.features.findIndex(f => f.id === id)
  if (index === -1) throw new Error(`feature "${id}" does not exist`)
  return features.features.splice(index, 1)[0]
}

function findFeature(features: FeaturesFile, id: string): Feature {
  const feature = features.features.find(f => f.id === id)
  if (!feature) {
    throw new Error(`feature "${id}" does not exist: add it first with "feature add ${id} --name ..."`)
  }
  return feature
}

/** Give a row its area, or change it. Cells stay, also those this puts outside a competitor's areas */
export function setFeatureArea(features: FeaturesFile, id: string, area: string): Feature {
  const feature = findFeature(features, id)
  feature.area = checkOneLine('area', required('area', area))
  return feature
}

export interface RecordInput {
  status: string
  evidence: string[]
  note?: string
  basis?: string
}

export interface OursContext {
  today: string
  /** HEAD, or null outside a git repo */
  commit: string | null
  /** Whether a repo-relative path exists on disk */
  exists: (path: string) => boolean
}

export function recordOurs(features: FeaturesFile, featureId: string, input: RecordInput, ctx: OursContext): OursCell {
  const feature = findFeature(features, featureId)
  if (input.basis !== undefined) {
    throw new Error('--basis describes a competitor claim: it does not apply to our own code')
  }
  const cell = checkOurs({
    status: input.status,
    evidence: input.evidence,
    note: input.note,
    checkedAt: ctx.today,
    commit: ctx.commit
  })
  const gone = cell.evidence.filter(path => !ctx.exists(path))
  if (gone.length > 0) {
    throw new Error(`evidence not found in this repo: ${gone.join(', ')}`)
  }
  feature.ours = cell
  return cell
}

export function recordTheirs(
  features: FeaturesFile,
  competitors: CompetitorsFile,
  featureId: string,
  competitorId: string,
  input: RecordInput,
  today: string
): TheirsCell {
  const feature = findFeature(features, featureId)
  if (competitorId === 'ours') {
    throw new Error(
      'competitor id "ours" is reserved for this repo\'s own side: use "record ours", or leave "competitor" out of a cell in "record --from"'
    )
  }
  checkCompetitorId(competitorId)
  const competitor = findCompetitor(competitors, competitorId)
  // Here and not in validate.ts: a cell kept from before the areas were
  // narrowed is legitimate in a file, so the loader has to accept it.
  if (!isCompared(competitor, feature)) {
    throw new Error(
      `feature "${featureId}" is in the area "${feature.area}", and ${competitorId} is compared only in: ${competitor.areas?.join(', ')}. ` +
        `If the user wants it compared there too, give the full list to "competitor areas ${competitorId} <area>..." first`
    )
  }
  if ((input.status === 'missing' || input.status === 'unknown') && input.basis !== undefined) {
    throw new Error(`--basis says how a feature was established: it does not apply to "${input.status}"`)
  }
  const cell = checkTheirs({
    status: input.status,
    evidence: input.evidence,
    note: input.note,
    basis: input.basis,
    checkedAt: today
  })
  feature.theirs[competitorId] = cell
  return cell
}

export { normalizeEvidencePath }
