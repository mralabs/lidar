/**
 * lidar data model.
 *
 * Two git-tracked files in the consuming repo's .lidar/ directory:
 * competitors.json (the curated list) and features.json (the matrix).
 */

export const STATUSES = ['have', 'partial', 'missing', 'unknown'] as const
export type Status = (typeof STATUSES)[number]

/**
 * How a competitor claim was established.
 * seen     — the agent saw the feature itself (product UI, docs, a screenshot)
 * claimed  — the vendor says so (marketing or pricing page)
 * reported — a third party says so (review, forum, comparison site)
 */
export const BASES = ['seen', 'claimed', 'reported'] as const
export type Basis = (typeof BASES)[number]

/**
 * direct   — the same kind of product for the same users
 * indirect — another kind of product that people use for the same job
 */
export const GROUPS = ['direct', 'indirect'] as const
export type Group = (typeof GROUPS)[number]

export interface Competitor {
  id: string
  name: string
  url: string
  /** Why this is a competitor of THIS project, in one line */
  why: string
  /** The only areas it is compared in. Absent = every row (core/areas.ts) */
  areas?: string[]
  /** Absent = nobody has said, and it counts as direct */
  group?: Group
  addedAt: string
}

export interface CompetitorsFile {
  /** In memory only: what the file on disk says is decided in core/store.ts */
  version: 1
  /** The day of the last search for indirect competitors. Absent = nobody has looked */
  indirectSearchedAt?: string
  competitors: Competitor[]
}

/** Our side of a feature row: what the code says */
export interface OursCell {
  status: Status
  /** Repo-relative paths. Required for have/partial, refused for missing */
  evidence: string[]
  note?: string
  checkedAt: string
  /** HEAD when this was checked; null when recorded outside a git repo */
  commit: string | null
}

/** One competitor's side of a feature row */
export interface TheirsCell {
  status: Status
  /** http(s) URLs. For missing: the pages that were checked */
  evidence: string[]
  basis?: Basis
  note?: string
  checkedAt: string
}

export interface Feature {
  /** Stable slug. The identity of the row across runs — never reuse or rename */
  id: string
  name: string
  area?: string
  addedAt: string
  ours: OursCell | null
  /** Keyed by competitor id */
  theirs: Record<string, TheirsCell>
}

export interface FeaturesFile {
  version: 1
  features: Feature[]
}

/**
 * What core needs to know from git. The spawn lives in git.ts; core only
 * sees this interface, so every test can fake it.
 */
export interface GitInfo {
  /** Current HEAD commit, or null when there is none */
  head(): string | null
  /**
   * Paths that differ between `commit` and the working tree, untracked
   * files included. null when git does not know the commit.
   */
  changedSince(commit: string): string[] | null
  /** Whether git can resolve `ref` to a commit */
  knows(ref: string): boolean
  /** Contents of `path` at `ref`, or null when it does not exist there */
  show(ref: string, path: string): string | null
}
