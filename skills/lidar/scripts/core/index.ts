/**
 * lidar core: self-contained domain logic. Nothing in core/ imports from
 * outside core/, spawns a process or touches the network.
 */

export { STATUSES, BASES, GROUPS } from './types.ts'
export type {
  Status,
  Basis,
  Group,
  Competitor,
  CompetitorsFile,
  OursCell,
  TheirsCell,
  Feature,
  FeaturesFile,
  GitInfo
} from './types.ts'

export {
  emptyCompetitors,
  emptyFeatures,
  parseCompetitors,
  parseFeatures,
  loadCompetitors,
  loadFeatures,
  saveCompetitors,
  saveFeatures
} from './store.ts'

export {
  addCompetitor,
  removeCompetitor,
  setCompetitorAreas,
  setCompetitorGroup,
  addFeature,
  removeFeature,
  setFeatureArea,
  similarFeatures,
  recordOurs,
  recordTheirs
} from './matrix.ts'
export type { CompetitorInput, AreasSet, FeatureInput, RecordInput, OursContext } from './matrix.ts'

export { isCompared } from './areas.ts'

export { recordBatch } from './batch.ts'
export type { BatchCount } from './batch.ts'

export { buildPlan, daysBetween } from './plan.ts'
export type { Plan, PlanItem, PlanReason, PlanContext } from './plan.ts'

export { summarize, versus, diffStates } from './report.ts'
export type {
  Summary,
  Partly,
  Row,
  Tally,
  UnknownCell,
  Pair,
  Versus,
  Diff,
  CellState,
  CellChange,
  NewGap,
  ClosedGap,
  NewEdge,
  LostEdge
} from './report.ts'

export { buildPage } from './page.ts'
export type { Page } from './page.ts'
export type { Baseline } from './page-prose.ts'
export { ENGLISH } from './page-labels.ts'
