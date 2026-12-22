/**
 * What a run has to look at. git is faked through the GitInfo interface,
 * and "today" is passed in, so nothing here depends on the clock or on a
 * real repository.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildPlan, daysBetween } from '../skills/lidar/scripts/core/index.ts'
import type { CompetitorsFile, Feature, FeaturesFile, GitInfo, OursCell, PlanItem, Status } from '../skills/lidar/scripts/core/index.ts'

const TODAY = '2026-12-31'

const competitors: CompetitorsFile = {
  version: 1,
  competitors: [{ id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'same buyers', addedAt: '2026-11-01' }]
}

function ours(status: Status, evidence: string[] = [], commit: string | null = 'c1'): OursCell {
  const cell: OursCell = { status, evidence, checkedAt: '2026-12-01', commit }
  if (status === 'partial' || status === 'unknown') cell.note = 'n'
  return cell
}

function feature(id: string, cell: OursCell | null, theirsCheckedAt?: string): Feature {
  return {
    id,
    name: `Name of ${id}`,
    addedAt: '2026-11-01',
    ours: cell,
    theirs: theirsCheckedAt
      ? { acme: { status: 'have', evidence: ['https://acme.example/x'], basis: 'seen', checkedAt: theirsCheckedAt } }
      : {}
  }
}

const file = (...features: Feature[]): FeaturesFile => ({ version: 1, features })

/** A git that knows the listed commits and what changed since each */
function fakeGit(changed: Record<string, string[]>, head: string | null = 'c9'): GitInfo {
  return {
    head: () => head,
    changedSince: commit => (commit in changed ? changed[commit] : null),
    knows: () => true,
    show: () => null
  }
}

function plan(features: FeaturesFile, git: GitInfo | null, files: string[] = ['src/cart.ts'], maxAgeDays = 30) {
  return buildPlan(features, competitors, { today: TODAY, maxAgeDays, git, exists: p => files.includes(p) })
}

const oursItems = (items: PlanItem[]) => items.filter(i => i.side === 'ours').map(i => `${i.feature}:${i.reason}`)
const theirsItems = (items: PlanItem[]) => items.filter(i => i.side === 'theirs').map(i => `${i.competitor}/${i.feature}:${i.reason}`)

describe('our side', () => {
  it('a "have" row whose evidence was not touched needs no work', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts']), TODAY)), fakeGit({ c1: ['src/other.ts'], c9: [] }))
    assert.deepEqual(p.items, [])
    assert.deepEqual(p.current, { ours: 1, theirs: 1 })
    assert.deepEqual(p.warnings, [])
  })

  it('a "have" row is listed when its evidence changed, with the commit to diff against', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts']), TODAY)), fakeGit({ c1: ['src/cart.ts'], c9: [] }))
    assert.deepEqual(oursItems(p.items), ['cart:evidence-changed'])
    assert.equal(p.items[0].since, 'c1')
  })

  it('a directory given as evidence counts when anything under it changed', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart']), TODAY)), fakeGit({ c1: ['src/cart/ttl.ts'], c9: [] }), ['src/cart'])
    assert.deepEqual(oursItems(p.items), ['cart:evidence-changed'])
    const q = plan(file(feature('cart', ours('have', ['src/cart']), TODAY)), fakeGit({ c1: ['src/cartoon.ts'], c9: [] }), ['src/cart'])
    assert.deepEqual(oursItems(q.items), [], 'a sibling with the same prefix is not inside the directory')
  })

  it('deleted evidence is caught on disk, with or without git', () => {
    const row = file(feature('cart', ours('have', ['src/cart.ts']), TODAY))
    assert.deepEqual(oursItems(plan(row, fakeGit({ c1: [], c9: [] }), []).items), ['cart:evidence-missing'])
    assert.deepEqual(oursItems(plan(row, null, []).items), ['cart:evidence-missing'])
  })

  it('missing, partial and unknown rows are listed as soon as any code changed', () => {
    const rows = file(
      feature('a', ours('missing'), TODAY),
      feature('b', ours('partial', ['src/cart.ts']), TODAY),
      feature('c', ours('unknown'), TODAY)
    )
    assert.deepEqual(oursItems(plan(rows, fakeGit({ c1: ['src/new.ts'], c9: [] })).items), [
      'a:code-changed',
      'b:code-changed',
      'c:code-changed'
    ])
    assert.deepEqual(oursItems(plan(rows, fakeGit({ c1: [], c9: [] })).items), [], 'nothing changed, nothing to redo')
  })

  it("lidar's own state does not count as a code change", () => {
    const rows = file(feature('a', ours('missing'), TODAY))
    const p = plan(rows, fakeGit({ c1: ['.lidar/features.json', '.lidar/competitors.json'], c9: ['.lidar/features.json'] }))
    assert.deepEqual(p.items, [])
    assert.deepEqual(p.warnings, [])
  })

  it('a commit git no longer knows is "unknown", never "unchanged"', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts'], 'rebased-away'), TODAY)), fakeGit({ c9: [] }))
    assert.deepEqual(oursItems(p.items), ['cart:commit-unknown'])
  })

  it('a row recorded outside git has nothing to compare against', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts'], null), TODAY)), fakeGit({ c9: [] }))
    assert.deepEqual(oursItems(p.items), ['cart:commit-unknown'])
  })

  it('without git every checked row is listed, and the plan says why', () => {
    const rows = file(feature('a', ours('have', ['src/cart.ts']), TODAY), feature('b', null, TODAY))
    for (const git of [null, fakeGit({}, null)]) {
      const p = plan(rows, git)
      assert.deepEqual(oursItems(p.items), ['a:no-git', 'b:never-checked'])
      assert.match(p.warnings[0], /cannot tell which code changed/)
    }
  })

  it('warns that rows recorded on a dirty tree come back next run', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts'], 'c9'), TODAY)), fakeGit({ c9: ['src/wip.ts'] }))
    assert.match(p.warnings[0], /1 uncommitted file in the working tree/)
  })
})

describe('what the code gained since the last run', () => {
  const at = (id: string, checkedAt: string, commit: string | null) => feature(id, { ...ours('have', ['src/cart.ts'], commit), checkedAt }, TODAY)

  it('counts the files changed since the last look, also when every row is current', () => {
    const rows = file(at('old', '2026-12-01', 'c1'), at('new', '2026-12-05', 'c2'))
    const p = plan(rows, fakeGit({ c1: ['src/a.ts', 'src/b.ts'], c2: ['src/b.ts', '.lidar/features.json'], c9: [] }))
    assert.deepEqual(p.items, [])
    assert.deepEqual(p.codeChanged, { since: 'c2', files: 1 })
    assert.deepEqual(p.warnings, [])
  })

  it('takes the earliest commit of the last day, so nothing after it is left out', () => {
    const rows = file(at('a', '2026-12-05', 'c2'), at('b', '2026-12-05', 'c1'))
    assert.deepEqual(plan(rows, fakeGit({ c1: ['src/a.ts', 'src/b.ts'], c2: ['src/b.ts'], c9: [] })).codeChanged, { since: 'c1', files: 2 })
  })

  it('says it cannot tell when the last look has no commit git knows', () => {
    for (const commit of [null, 'rebased-away']) {
      const p = plan(file(at('a', '2026-12-01', 'c1'), at('b', '2026-12-05', commit)), fakeGit({ c1: [], c9: [] }))
      assert.equal(p.codeChanged, null)
      assert.match(p.warnings.join('\n'), /cannot tell what the code gained since/)
    }
  })

  it('is null without git, and before our side was ever checked, with no second warning', () => {
    const noGit = plan(file(at('a', '2026-12-01', 'c1')), null)
    assert.equal(noGit.codeChanged, null)
    assert.equal(noGit.warnings.length, 1)
    const first = plan(file(feature('a', null, TODAY)), fakeGit({ c9: [] }))
    assert.equal(first.codeChanged, null)
    assert.deepEqual(first.warnings, [])
  })
})

describe('competitor side', () => {
  it('lists a cell nobody has filled in', () => {
    const p = plan(file(feature('cart', ours('have', ['src/cart.ts']))), fakeGit({ c1: [], c9: [] }))
    assert.deepEqual(theirsItems(p.items), ['acme/cart:never-checked'])
    assert.ok(p.items.every(i => i.name === 'Name of cart'), 'both sides carry the name of the row')
  })

  it('lists a cell older than the limit and leaves a younger one alone', () => {
    const rows = file(feature('old', ours('have', ['src/cart.ts']), '2026-11-30'), feature('fresh', ours('have', ['src/cart.ts']), '2026-12-01'))
    const p = plan(rows, fakeGit({ c1: [], c9: [] }))
    assert.deepEqual(theirsItems(p.items), ['acme/old:stale'])
    assert.match(p.items[0].detail, /31 days ago/)
    assert.equal(p.current.theirs, 1)
  })

  it('--max-age 0 lists everything not checked today', () => {
    const rows = file(feature('y', ours('have', ['src/cart.ts']), '2026-12-30'), feature('t', ours('have', ['src/cart.ts']), TODAY))
    assert.deepEqual(theirsItems(plan(rows, fakeGit({ c1: [], c9: [] }), ['src/cart.ts'], 0).items), ['acme/y:stale'])
  })

  it('ignores cells of a competitor that is not tracked', () => {
    const row = feature('cart', ours('have', ['src/cart.ts']), TODAY)
    row.theirs.globex = { status: 'missing', evidence: ['https://g.example'], checkedAt: '2020-01-01' }
    assert.deepEqual(plan(file(row), fakeGit({ c1: [], c9: [] })).items, [])
  })
})

describe('a competitor compared only in part', () => {
  const two: CompetitorsFile = {
    version: 1,
    competitors: [
      { ...competitors.competitors[0], areas: ['export'] },
      { id: 'globex', name: 'Globex', url: 'https://globex.example', why: 'same buyers', addedAt: '2026-11-01' }
    ]
  }
  const row = (id: string, area?: string, checkedAt?: string) => ({ ...feature(id, ours('have', ['src/cart.ts']), checkedAt), ...(area ? { area } : {}) })
  const planTwo = (rows: FeaturesFile) =>
    buildPlan(rows, two, { today: TODAY, maxAgeDays: 30, git: fakeGit({ c1: [], c9: [] }), exists: () => true })

  it('is not asked about a row outside its areas, recorded or not, and the cells are counted', () => {
    const p = planTwo(file(row('csv', 'export'), row('refunds', 'billing'), row('invoices', 'billing', TODAY), row('old', 'billing', '2020-01-01')))
    assert.deepEqual(theirsItems(p.items), [
      'acme/csv:never-checked',
      'globex/csv:never-checked',
      'globex/refunds:never-checked',
      'globex/invoices:never-checked',
      'globex/old:never-checked'
    ])
    assert.equal(p.current.theirs, 0)
    assert.equal(p.outsideAreas, 3)
    assert.deepEqual(p.warnings, [])
  })

  it('is asked about a row without an area, with a warning that says how many there are', () => {
    const p = planTwo(file(row('csv', 'export'), row('a'), row('b')))
    assert.ok(theirsItems(p.items).includes('acme/a:never-checked'))
    assert.equal(p.outsideAreas, 0)
    assert.equal(p.warnings.length, 1)
    assert.match(p.warnings[0], /^2 rows have no area.*\(acme\)/)
  })

  it('warns about an area no row has any more', () => {
    const p = planTwo(file(row('refunds', 'billing')))
    assert.deepEqual(p.warnings, ['acme is compared only in: export, and no row has the area "export" any more.'])
  })

  it('without areas on any competitor, a row without one is no warning', () => {
    const p = plan(file(row('a', undefined, TODAY)), fakeGit({ c1: [], c9: [] }))
    assert.deepEqual([p.warnings, p.outsideAreas], [[], 0])
  })
})

describe('daysBetween', () => {
  it('counts calendar days across a month and a year boundary', () => {
    assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1)
    assert.equal(daysBetween('2026-02-28', '2026-03-01'), 1)
    assert.equal(daysBetween('2026-12-01', '2026-12-01'), 0)
  })
})
