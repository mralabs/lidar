/**
 * The prose of a page: the JSON that `page --from` reads, held against the
 * matrix.
 *
 * It has no field for a count or a link, because those come from the cells.
 * All or nothing, like batch.ts: every problem is named in one message.
 */

import type { CompetitorsFile, FeaturesFile } from './types.ts'
import type { Change } from './page-changes.ts'
import type { Labels } from './page-labels.ts'
import type { Pair } from './report.ts'
import { changeOf } from './page-changes.ts'
import { readLabels } from './page-labels.ts'
import { diffStates, versus } from './report.ts'

/** The state an earlier run left, as far as it can be read */
export type Baseline =
  /** git is out of reach, so what changed is unknown */
  | { kind: 'unreadable' }
  /** Nothing committed yet: a first run */
  | { kind: 'none' }
  | { kind: 'matrix'; features: FeaturesFile; competitors: CompetitorsFile }

export interface ProsePoint extends Pair {
  they: string
  /** Absent only when an earlier competitor's point tells the same feature */
  you?: string
  user?: string
}

export interface ProseCompetitor {
  id: string
  line: string
  they: ProsePoint[]
  we: ProsePoint[]
}

export interface ProseAdvice {
  /** Exactly one of feature and title */
  feature?: string
  title?: string
  why: string
  where: string
  they?: string
  you?: string
  user?: string
}

export interface Prose {
  project: string
  lang: string
  labels: Labels
  result: string
  /** Absent on a first run */
  changed?: { note?: string; items: Array<Change & { feature: string; competitor?: string; text: string }> }
  competitors: ProseCompetitor[]
  limits: string
  wontAdd: Array<{ feature: string; why: string }>
  add: ProseAdvice[]
  addNote?: string
}

const MAX_POINTS = 3
const MAX_WONT_ADD = 3
const MAX_ADD = 5
const COMMITTED_SINCE = 'if .lidar/ was committed after the report, pass --since with the commit before that one'

type Fields = Record<string, unknown>

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseObject(raw: string, label: string): Fields {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    throw new Error(`${label} is not JSON (${err instanceof Error ? err.message : 'parse error'})`)
  }
  if (!isObject(parsed)) throw new Error(`${label} is not a JSON object`)
  return parsed
}

/** A structurally valid tag whose language is a real code: "turkish" parses, but names no language */
function isLanguageTag(tag: string): boolean {
  try {
    return new Intl.Locale(tag).language.length <= 3
  } catch {
    return false
  }
}

/** Throws one error with every problem, or returns prose that fits the matrix */
export function readProse(
  raw: string,
  label: string,
  features: FeaturesFile,
  competitors: CompetitorsFile,
  baseline: Baseline
): Prose {
  const problems: string[] = []

  const onlyFields = (at: string, value: Fields, fields: string[]) => {
    for (const field of Object.keys(value)) {
      if (!fields.includes(field)) {
        problems.push(`${at}unknown field ${JSON.stringify(field)}: the fields are ${fields.join(', ')}`)
      }
    }
  }
  const optional = (at: string, value: Fields, field: string): string | undefined => {
    const text = value[field]
    if (text === undefined) return undefined
    if (typeof text === 'string' && text.trim() !== '') return text.trim()
    problems.push(`${at}${field} is not a text`)
    return undefined
  }
  const required = (at: string, value: Fields, field: string): string => {
    if (value[field] === undefined) problems.push(`${at}${field} is required`)
    return optional(at, value, field) ?? ''
  }
  /** The objects of a list, each with the place to name in a message */
  const list = (at: string, value: Fields, field: string, max = Infinity): Array<[string, Fields]> => {
    const items = value[field]
    if (items === undefined) problems.push(`${at}${field} is required`)
    else if (!Array.isArray(items)) problems.push(`${at}${field} is not a list`)
    if (!Array.isArray(items)) return []
    if (items.length > max) problems.push(`${at}${field} has ${items.length} items: at most ${max}`)
    return items.flatMap((item, i): Array<[string, Fields]> => {
      const place = `${at}${field}[${i}]`
      if (isObject(item)) return [[`${place} `, item]]
      problems.push(`${place} is not an object`)
      return []
    })
  }
  const knownFeature = (at: string, id: string | undefined): id is string => {
    if (!id) return false
    if (features.features.some(f => f.id === id)) return true
    problems.push(`${at}feature ${JSON.stringify(id)} is not in the matrix`)
    return false
  }
  const knownCompetitor = (at: string, id: string | undefined): id is string => {
    if (!id) return false
    if (competitors.competitors.some(c => c.id === id)) return true
    problems.push(`${at}competitor ${JSON.stringify(id)} is not tracked`)
    return false
  }
  const once = (at: string, seen: Set<string>, key: string, what: string) => {
    if (seen.has(key)) problems.push(`${at}${what} is given twice`)
    seen.add(key)
  }

  const root = parseObject(raw, label)
  onlyFields('', root, ['project', 'lang', 'labels', 'result', 'changed', 'competitors', 'limits', 'wontAdd', 'add', 'addNote'])

  const project = required('', root, 'project')
  let lang = required('', root, 'lang')
  if (lang && !isLanguageTag(lang)) {
    problems.push(`lang ${JSON.stringify(lang)} is not a language tag: use one like "en", "tr" or "pt-BR"`)
    lang = ''
  }
  if (root.labels !== undefined && !isObject(root.labels)) problems.push('labels is not an object')
  const labels = readLabels(isObject(root.labels) ? root.labels : {}, lang || null, problems)

  const readChanged = (): Prose['changed'] => {
    if (baseline.kind === 'none') {
      if (root.changed !== undefined) {
        problems.push('changed: no earlier matrix is committed, so nothing can have changed: leave it out')
      }
      return undefined
    }
    if (root.changed === undefined) {
      problems.push(
        baseline.kind === 'unreadable'
          ? 'changed.note is required: git could not be read, so say that what changed is unknown'
          : `changed is required: say what changed since the committed matrix, or in its note that nothing did; ${COMMITTED_SINCE}`
      )
      return undefined
    }
    if (!isObject(root.changed)) {
      problems.push('changed is not an object')
      return undefined
    }
    const { changed } = root
    onlyFields('changed ', changed, ['note', 'items'])
    const note = optional('changed.', changed, 'note')
    const entries = changed.items === undefined ? [] : list('changed.', changed, 'items')
    if (baseline.kind === 'unreadable') {
      if (changed.note === undefined) problems.push('changed.note is required: git could not be read, so say that what changed is unknown')
      if (entries.length > 0) problems.push('changed.items: git could not be read, so no change can be shown: use the note')
      return { note, items: [] }
    }
    if (changed.note === undefined && Array.isArray(changed.items ?? []) && entries.length === 0) {
      problems.push('changed has neither items nor a note')
    }
    const diff = diffStates(baseline.features, baseline.competitors, features, competitors)
    const seen = new Set<string>()
    const items: NonNullable<Prose['changed']>['items'] = []
    for (const [at, entry] of entries) {
      onlyFields(at, entry, ['feature', 'competitor', 'text'])
      const feature = required(at, entry, 'feature')
      const competitor = optional(at, entry, 'competitor')
      const text = required(at, entry, 'text')
      const known = knownFeature(at, feature)
      if (entry.competitor !== undefined && !knownCompetitor(at, competitor)) continue
      if (!known) continue
      once(at, seen, `${feature} ${competitor ?? ''}`, 'the same cell')
      const change = changeOf(diff, baseline, { features, competitors }, feature, competitor)
      if (change) items.push({ feature, ...(competitor ? { competitor } : {}), text, ...change })
      else {
        const side = competitor ? `at ${competitor}` : 'on our side'
        problems.push(`${at}feature ${JSON.stringify(feature)} did not change ${side} since the committed matrix: ${COMMITTED_SINCE}`)
      }
    }
    return { note, items }
  }
  const changed = readChanged()

  const result = required('', root, 'result')

  const told = new Set<string>()
  const toldCompetitors = new Set<string>()
  let indirectAbove = false
  const proseCompetitors = list('', root, 'competitors').flatMap(([at, entry]): ProseCompetitor[] => {
    onlyFields(at, entry, ['id', 'line', 'points'])
    const id = required(at, entry, 'id')
    const line = required(at, entry, 'line')
    const points = list(at, entry, 'points')
    if (!knownCompetitor(at, id)) return []
    once(at, toldCompetitors, id, `competitor ${JSON.stringify(id)}`)
    // The page shows the direct ones first, and a short point refers to a full one above it.
    const isIndirect = competitors.competitors.find(c => c.id === id)!.group === 'indirect'
    if (indirectAbove && !isIndirect) {
      problems.push(`${at}competitor ${JSON.stringify(id)} is direct and stands after an indirect one: put the direct ones first`)
    }
    indirectAbove ||= isIndirect
    const both = versus(features, competitors, id)
    const out: ProseCompetitor = { id, line, they: [], we: [] }
    const here = new Set<string>()
    for (const [place, point] of points) {
      onlyFields(place, point, ['feature', 'they', 'you', 'user'])
      const feature = required(place, point, 'feature')
      // Told in full above, it takes one line here.
      const read = told.has(feature) ? optional : required
      const words = {
        they: required(place, point, 'they'),
        you: read(place, point, 'you'),
        user: read(place, point, 'user')
      }
      if (!knownFeature(place, feature)) continue
      once(place, here, feature, `feature ${JSON.stringify(feature)}`)
      const theirs = both.theyHave.find(p => p.id === feature)
      const mine = both.weHave.find(p => p.id === feature)
      if (theirs) out.they.push({ ...theirs, ...words })
      else if (mine) out.we.push({ ...mine, ...words })
      else problems.push(`${place}feature ${JSON.stringify(feature)}: the matrix puts neither side ahead of the other here`)
    }
    for (const feature of here) told.add(feature)
    for (const [side, what] of [[out.they, 'they have'], [out.we, 'you have']] as const) {
      if (side.length > MAX_POINTS) problems.push(`${at}${side.length} points on what ${what}: at most ${MAX_POINTS}`)
    }
    return [out]
  })

  const limits = required('', root, 'limits')

  const weHaveIt = (at: string, id: string) => {
    if (features.features.find(f => f.id === id)!.ours?.status === 'have') {
      problems.push(`${at}feature ${JSON.stringify(id)}: the matrix says that your side has it, so there is nothing to add`)
    }
  }
  const refusedFeatures = new Set<string>()
  const wontAdd = list('', root, 'wontAdd', MAX_WONT_ADD).map(([at, entry]) => {
    onlyFields(at, entry, ['feature', 'why'])
    const feature = required(at, entry, 'feature')
    if (knownFeature(at, feature)) {
      once(at, refusedFeatures, feature, `feature ${JSON.stringify(feature)}`)
      weHaveIt(at, feature)
    }
    return { feature, why: required(at, entry, 'why') }
  })

  const advised = new Set<string>()
  const add = list('', root, 'add', MAX_ADD).map(([at, entry]): ProseAdvice => {
    onlyFields(at, entry, ['feature', 'title', 'why', 'where', 'they', 'you', 'user'])
    const feature = optional(at, entry, 'feature')
    const title = optional(at, entry, 'title')
    if ((entry.feature === undefined) === (entry.title === undefined)) {
      problems.push(`${at}needs a feature of the matrix or a title of its own, one of the two`)
    }
    if (knownFeature(at, feature)) {
      once(at, advised, feature, `feature ${JSON.stringify(feature)}`)
      weHaveIt(at, feature)
      if (refusedFeatures.has(feature)) problems.push(`${at}feature ${JSON.stringify(feature)} is in wontAdd too: it is one or the other`)
    }
    return {
      feature,
      title,
      why: required(at, entry, 'why'),
      where: required(at, entry, 'where'),
      they: optional(at, entry, 'they'),
      you: optional(at, entry, 'you'),
      user: optional(at, entry, 'user')
    }
  })
  const addNote = optional('', root, 'addNote')
  if (Array.isArray(root.add) && root.add.length === 0 && root.addNote === undefined) {
    problems.push('addNote is required when add is empty: say why nothing fits')
  }

  if (problems.length > 0) {
    // A line break inside a problem stays off the column where one starts.
    const lines = problems.map(p => `  ${p.replace(/\r\n?|\n/g, '\n      ')}`)
    throw new Error(`no page was written: ${label} has ${problems.length} problem${problems.length === 1 ? '' : 's'}\n${lines.join('\n')}`)
  }
  return { project, lang, labels, result, changed, competitors: proseCompetitors, limits, wontAdd, add, addNote }
}
