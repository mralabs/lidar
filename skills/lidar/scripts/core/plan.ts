/**
 * What needs checking in this run.
 *
 * Our side is scoped by git: each row remembers the commit it was checked
 * at, so a row whose evidence has not been touched since does not need
 * another look. The competitor side is scoped by age, because visiting a
 * site is the slow and flaky half and nothing tells us when it changed.
 */

import type { CompetitorsFile, Feature, FeaturesFile, GitInfo } from './types.ts'
import { areaKey, isCompared } from './areas.ts'

export type PlanReason =
  | 'never-checked'
  | 'evidence-missing'
  | 'evidence-changed'
  | 'code-changed'
  | 'commit-unknown'
  | 'no-git'
  | 'stale'

export interface PlanItem {
  side: 'ours' | 'theirs'
  feature: string
  /** The row's name: a reader who sees only the item needs it */
  name: string
  competitor?: string
  reason: PlanReason
  detail: string
  /** For code-changed and evidence-changed: the commit to diff against */
  since?: string
}

/** What the code gained since the last run: a new feature has no row, so no item says so */
export interface CodeChanged {
  /** The commit of the last check of our side */
  since: string
  /** Files that differ from it now, untracked ones included */
  files: number
}

export interface Plan {
  items: PlanItem[]
  /** null when it cannot be told: no git, a commit git does not know, or our side never checked */
  codeChanged: CodeChanged | null
  /** Cells that are current and need no work */
  current: { ours: number; theirs: number }
  /** Cells not asked for, recorded or not: the row is outside the competitor's areas */
  outsideAreas: number
  warnings: string[]
}

export interface PlanContext {
  today: string
  maxAgeDays: number
  /** null when the repo is not a git repo, or git is unavailable */
  git: GitInfo | null
  exists: (path: string) => boolean
}

const DAY_MS = 24 * 60 * 60 * 1000

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/** lidar's own state changes on every run and says nothing about the code */
function isOwnState(path: string): boolean {
  return path === '.lidar' || path.startsWith('.lidar/')
}

function touches(changed: string[], evidence: string): boolean {
  return changed.some(path => path === evidence || path.startsWith(`${evidence}/`))
}

/**
 * The commit of the last run's checks on our side. Cells of one day can
 * carry several commits; the one with the most changes since is the
 * earliest look, so nothing that came after it is left out.
 */
function lastLook(features: Feature[], changedSince: (commit: string) => string[] | null): CodeChanged | null {
  const cells = features.flatMap(f => (f.ours ? [f.ours] : []))
  const lastDay = cells.reduce((day, c) => (c.checkedAt > day ? c.checkedAt : day), '')
  let widest: CodeChanged | null = null
  for (const commit of new Set(cells.filter(c => c.checkedAt === lastDay).map(c => c.commit))) {
    const changed = commit === null ? null : changedSince(commit)
    if (commit === null || changed === null) return null
    if (widest === null || changed.length > widest.files) widest = { since: commit, files: changed.length }
  }
  return widest
}

export function buildPlan(features: FeaturesFile, competitors: CompetitorsFile, ctx: PlanContext): Plan {
  const items: Array<Omit<PlanItem, 'name'>> = []
  const warnings: string[] = []
  const current = { ours: 0, theirs: 0 }
  let outsideAreas = 0

  const head = ctx.git ? ctx.git.head() : null
  if (!ctx.git || head === null) {
    warnings.push(
      'No git history here, so lidar cannot tell which code changed since the last check: ' +
        'every row on our side is listed for a re-check.'
    )
  }

  const changedCache = new Map<string, string[] | null>()
  const changedSince = (commit: string): string[] | null => {
    if (!changedCache.has(commit)) {
      const changed = ctx.git ? ctx.git.changedSince(commit) : null
      changedCache.set(commit, changed === null ? null : changed.filter(path => !isOwnState(path)))
    }
    return changedCache.get(commit) ?? null
  }

  // A row is pinned to HEAD, but the agent reads the working tree. With
  // uncommitted changes the two differ, so what is recorded now is listed
  // again next run. Safe, but worth saying before the work starts.
  if (ctx.git && head !== null) {
    const dirty = changedSince(head)
    if (dirty !== null && dirty.length > 0) {
      warnings.push(
        `${dirty.length} uncommitted file${dirty.length === 1 ? '' : 's'} in the working tree: rows recorded now are pinned to the last commit ` +
          'and will be listed again next run. Commit first for a clean baseline.'
      )
    }
  }

  const codeChanged = head === null ? null : lastLook(features.features, changedSince)
  if (head !== null && codeChanged === null && features.features.some(f => f.ours)) {
    warnings.push('The last check of our side has no commit git knows, so lidar cannot tell what the code gained since: look for new features by hand.')
  }

  const partly = competitors.competitors.filter(c => c.areas)
  const withoutArea = features.features.filter(f => !f.area).length
  if (partly.length > 0 && withoutArea > 0) {
    warnings.push(
      `${withoutArea} row${withoutArea === 1 ? ' has' : 's have'} no area, so every competitor is asked about ${withoutArea === 1 ? 'it' : 'them'}, ` +
        `also those compared only in part (${partly.map(c => c.id).join(', ')}). "feature area <id> <area>" gives a row its area.`
    )
  }
  const inUse = new Set(features.features.flatMap(f => (f.area ? [areaKey(f.area)] : [])))
  for (const { id, areas = [] } of partly) {
    const unused = areas.filter(area => !inUse.has(areaKey(area)))
    if (unused.length > 0) {
      warnings.push(`${id} is compared only in: ${areas.join(', ')}, and no row has the area ${unused.map(a => JSON.stringify(a)).join(', ')} any more.`)
    }
  }

  for (const feature of features.features) {
    // ── our side ──
    const ours = feature.ours
    if (ours === null) {
      items.push({ side: 'ours', feature: feature.id, reason: 'never-checked', detail: 'not checked against the code yet' })
    } else {
      const gone = ours.evidence.filter(path => !ctx.exists(path))
      if (gone.length > 0) {
        // Checked first and without git: a deleted file is a fact on disk.
        items.push({
          side: 'ours',
          feature: feature.id,
          reason: 'evidence-missing',
          detail: `evidence no longer exists: ${gone.join(', ')}`
        })
      } else if (!ctx.git || head === null) {
        items.push({ side: 'ours', feature: feature.id, reason: 'no-git', detail: 'no git history to compare against' })
      } else if (ours.commit === null) {
        items.push({
          side: 'ours',
          feature: feature.id,
          reason: 'commit-unknown',
          detail: 'recorded outside git, so there is no commit to compare against'
        })
      } else {
        const changed = changedSince(ours.commit)
        const short = ours.commit.slice(0, 7)
        if (changed === null) {
          items.push({
            side: 'ours',
            feature: feature.id,
            reason: 'commit-unknown',
            detail: `checked at ${short}, which git no longer knows (rebased or shallow clone)`
          })
        } else {
          const touched = ours.evidence.filter(path => touches(changed, path))
          if (touched.length > 0) {
            items.push({
              side: 'ours',
              feature: feature.id,
              reason: 'evidence-changed',
              detail: `changed since ${short}: ${touched.join(', ')}`,
              since: ours.commit
            })
          } else if (ours.status !== 'have' && changed.length > 0) {
            // A row that is not "have" has no file that would move when the
            // feature lands: any new code could be it.
            items.push({
              side: 'ours',
              feature: feature.id,
              reason: 'code-changed',
              detail: `${changed.length} file${changed.length === 1 ? '' : 's'} changed since ${short}, and "${ours.status}" could be out of date`,
              since: ours.commit
            })
          } else {
            current.ours++
          }
        }
      }
    }

    // ── competitor side ──
    for (const competitor of competitors.competitors) {
      if (!isCompared(competitor, feature)) {
        outsideAreas++
        continue
      }
      const cell = feature.theirs[competitor.id]
      if (!cell) {
        items.push({
          side: 'theirs',
          feature: feature.id,
          competitor: competitor.id,
          reason: 'never-checked',
          detail: `not checked at ${competitor.name} yet`
        })
        continue
      }
      const age = daysBetween(cell.checkedAt, ctx.today)
      if (age > ctx.maxAgeDays) {
        items.push({
          side: 'theirs',
          feature: feature.id,
          competitor: competitor.id,
          reason: 'stale',
          detail: `last checked ${age} days ago (${cell.checkedAt}), limit is ${ctx.maxAgeDays}`
        })
      } else {
        current.theirs++
      }
    }
  }

  const names = new Map(features.features.map(f => [f.id, f.name]))
  return { items: items.map(item => ({ ...item, name: names.get(item.feature)! })), codeChanged, current, outsideAreas, warnings }
}
