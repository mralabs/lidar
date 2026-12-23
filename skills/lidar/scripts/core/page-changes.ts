/**
 * One changed cell as the page shows it: the two squares and the heading,
 * both from the two states and never from the prose.
 */

import type { CompetitorsFile, FeaturesFile } from './types.ts'
import type { LabelKey } from './page-labels.ts'
import type { CellState, Diff } from './report.ts'
import { isCompared } from './areas.ts'

export interface Change {
  from: CellState
  to: CellState
  heading: LabelKey
}

const hasIt = (state: CellState) => state === 'have' || state === 'partial'
const lacksIt = (state: CellState) => state === 'missing' || state === 'partial'

function stateNow(features: FeaturesFile, competitors: CompetitorsFile, featureId: string, competitorId?: string): CellState {
  const feature = features.features.find(f => f.id === featureId)!
  if (competitorId === undefined) return feature.ours?.status ?? 'unchecked'
  const competitor = competitors.competitors.find(c => c.id === competitorId)!
  if (!isCompared(competitor, feature)) return 'not-compared'
  return feature.theirs[competitorId]?.status ?? 'unchecked'
}

/**
 * The heading names a gap or an edge only where this very cell opened or
 * closed it: another product's change on the same row does not count as one here.
 */
function heading(diff: Diff, feature: string, competitor: string | undefined, from: CellState, to: CellState): LabelKey {
  if (to === 'not-compared') return 'noLongerCompared'
  if (from === 'not-compared') return 'newInComparison'
  const ours = competitor === undefined
  const gotIt = hasIt(to) && !hasIt(from)

  const opened = diff.newGaps.find(g => g.id === feature)
  if (opened && !opened.why && (ours ? lacksIt(to) : gotIt)) return 'newGap'
  const closed = diff.closedGaps.find(g => g.feature === feature)
  if (closed?.why === 'we-have-it' && ours) return 'gapClosed'
  if (closed?.why === 'no-competitor-has-it' && !ours && hasIt(from)) return 'gapClosed'
  const won = diff.newEdges.find(e => e.id === feature)
  if (won && !won.why && (ours || hasIt(from))) return 'onlyYoursNow'
  const lost = diff.lostEdges.find(e => e.feature === feature)
  if (lost?.why === 'our-side-changed' && ours) return 'noLongerOnlyYours'
  if (lost?.why === 'competitor-has-it' && !ours && gotIt) return 'noLongerOnlyYours'
  return ours ? 'changedYours' : 'changedAt'
}

/** null when the cell is the same in both states */
export function changeOf(
  diff: Diff,
  features: FeaturesFile,
  competitors: CompetitorsFile,
  feature: string,
  competitor?: string
): Change | null {
  if (diff.newFeatures.includes(feature)) {
    return { from: 'unchecked', to: stateNow(features, competitors, feature, competitor), heading: 'newInComparison' }
  }
  const cell = [...diff.oursChanges, ...diff.theirsChanges, ...diff.comparisonChanges].find(
    c => c.feature === feature && c.competitor === competitor
  )
  return cell ? { from: cell.from, to: cell.to, heading: heading(diff, feature, competitor, cell.from, cell.to) } : null
}
