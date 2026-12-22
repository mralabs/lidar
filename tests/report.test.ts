/**
 * Reading the matrix: what counts as a gap or an edge, and what changed
 * between two states.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { summarize, versus, diffStates } from '../skills/lidar/scripts/core/index.ts'
import type { CompetitorsFile, Feature, FeaturesFile, Status } from '../skills/lidar/scripts/core/index.ts'

const DAY = '2026-12-01'

const competitors: CompetitorsFile = {
  version: 1,
  competitors: ['acme', 'globex', 'initech'].map(id => ({ id, name: id, url: `https://${id}.example`, why: 'w', addedAt: DAY }))
}

type Cells = Partial<Record<'acme' | 'globex' | 'initech', Status>>

function feature(id: string, ours: Status | null, theirs: Cells = {}): Feature {
  const f: Feature = { id, name: id.toUpperCase(), addedAt: DAY, ours: null, theirs: {} }
  if (ours) {
    f.ours = { status: ours, evidence: ours === 'have' || ours === 'partial' ? ['src/x.ts'] : [], checkedAt: DAY, commit: 'c1' }
    if (ours === 'partial' || ours === 'unknown') f.ours.note = 'n'
  }
  for (const [id, status] of Object.entries(theirs)) {
    f.theirs[id] = { status, evidence: status === 'unknown' ? [] : ['https://x.example'], checkedAt: DAY }
    if (status === 'have' || status === 'partial') f.theirs[id].basis = 'seen'
    if (status === 'partial' || status === 'unknown') f.theirs[id].note = 'n'
  }
  return f
}

const file = (...features: Feature[]): FeaturesFile => ({ version: 1, features })

/** The three competitors, acme compared only in these areas */
const acmeOnlyIn = (...areas: string[]): CompetitorsFile => ({
  version: 1,
  competitors: competitors.competitors.map(c => (c.id === 'acme' ? { ...c, areas } : c))
})
const inArea = (area: string, f: Feature): Feature => ({ ...f, area })
const ids = (rows: Array<{ id: string }>) => rows.map(r => r.id)

describe('summarize', () => {
  it('a gap is something we lack that at least one competitor has', () => {
    const s = summarize(
      file(
        feature('lack-it', 'missing', { acme: 'have' }),
        feature('half', 'partial', { acme: 'partial' }),
        feature('nobody', 'missing', { acme: 'missing' }),
        feature('ours-too', 'have', { acme: 'have' }),
        feature('unsure', 'unknown', { acme: 'have' })
      ),
      competitors
    )
    assert.deepEqual(ids(s.gaps).sort(), ['half', 'lack-it'])
  })

  it('orders gaps by how many competitors have it', () => {
    const s = summarize(
      file(
        feature('one', 'missing', { acme: 'have' }),
        feature('three', 'missing', { acme: 'have', globex: 'have', initech: 'have' }),
        feature('two', 'missing', { acme: 'have', globex: 'have', initech: 'partial' })
      ),
      competitors
    )
    assert.deepEqual(ids(s.gaps), ['three', 'two', 'one'])
    assert.deepEqual(s.gaps[1].tally, { have: 2, partial: 1, missing: 0, unknown: 0, unchecked: 0 })
    assert.deepEqual(s.gaps[1].haveIt, ['acme', 'globex', 'initech'])
  })

  it('an edge needs a competitor that was checked and found without it', () => {
    const s = summarize(
      file(
        feature('real-edge', 'have', { acme: 'missing', globex: 'unknown' }),
        feature('nobody-looked', 'have'),
        feature('all-unknown', 'have', { acme: 'unknown' }),
        feature('they-have-it', 'have', { acme: 'missing', globex: 'have' })
      ),
      competitors
    )
    assert.deepEqual(ids(s.edges), ['real-edge'])
  })

  it('keeps unknown and unchecked visible instead of folding them into a verdict', () => {
    const s = summarize(
      file(
        feature('a', 'unknown', { acme: 'have', globex: 'have', initech: 'have' }),
        feature('b', 'have', { acme: 'unknown', globex: 'missing', initech: 'missing' }),
        feature('c', null, { acme: 'have' }),
        feature('d', 'have', { acme: 'have', globex: 'have', initech: 'have' })
      ),
      competitors
    )
    assert.deepEqual(ids(s.unknowns), ['a', 'b'])
    assert.deepEqual(ids(s.unchecked), ['c'])
    assert.equal(s.rows.find(r => r.id === 'c')?.ours, 'unchecked')
    assert.equal(s.rows.find(r => r.id === 'c')?.tally.unchecked, 2)
  })

  it('carries each unknown cell with who it is about and the reason', () => {
    const f = feature('x', 'unknown', { acme: 'unknown', globex: 'have', initech: 'unknown' })
    f.ours!.note = 'generated code, could not trace it'
    f.theirs.acme.note = 'behind a login'
    f.theirs.initech.note = 'site would not load'
    const s = summarize(file(f, feature('y', 'have', { acme: 'missing' })), competitors)
    assert.deepEqual(s.unknowns[0].unknownCells, [
      { note: 'generated code, could not trace it' },
      { competitor: 'acme', note: 'behind a login' },
      { competitor: 'initech', note: 'site would not load' }
    ])
    assert.deepEqual(s.rows.find(r => r.id === 'y')?.unknownCells, [])
  })

  it('does not count a column whose competitor is no longer tracked', () => {
    const two: CompetitorsFile = { version: 1, competitors: competitors.competitors.slice(0, 1) }
    const s = summarize(file(feature('x', 'missing', { globex: 'have' })), two)
    assert.deepEqual(s.gaps, [])
    assert.equal(s.rows[0].tally.unchecked, 1)
  })
})

describe('versus', () => {
  const sorted = (list: CompetitorsFile, ...rows: Feature[]) => {
    const v = versus(file(...rows), list, 'acme')
    return {
      theyHave: ids(v.theyHave), weHave: ids(v.weHave), bothHave: ids(v.bothHave), notEstablished: ids(v.notEstablished),
      neitherHas: v.neitherHas, unchecked: v.unchecked, outside: v.outside
    }
  }
  const nothing = { theyHave: [], weHave: [], bothHave: [], notEstablished: [], neitherHas: 0, unchecked: 0, outside: 0 }

  it('puts every pair of statuses in one list or count', () => {
    const expected: Record<string, string> = {
      'have have': 'bothHave', 'have partial': 'weHave', 'have missing': 'weHave',
      'partial have': 'theyHave', 'partial partial': 'theyHave', 'partial missing': 'weHave',
      'missing have': 'theyHave', 'missing partial': 'theyHave', 'missing missing': 'neitherHas',
      'have null': 'unchecked', 'null have': 'unchecked', 'null null': 'unchecked'
    }
    for (const other of ['have', 'partial', 'missing', 'unknown', 'null']) {
      expected[`unknown ${other}`] = 'notEstablished'
      expected[`${other} unknown`] = 'notEstablished'
    }
    for (const [pair, where] of Object.entries(expected)) {
      const [ours, theirs] = pair.split(' ').map(s => (s === 'null' ? null : (s as Status)))
      const counted = where === 'neitherHas' || where === 'unchecked'
      assert.deepEqual(
        sorted(competitors, feature('x', ours!, theirs ? { acme: theirs } : {})),
        { ...nothing, [where]: counted ? 1 : ['x'] },
        pair
      )
    }
  })

  it('is empty on an empty matrix, and keeps the order of the rows', () => {
    assert.deepEqual(sorted(competitors), nothing)
    assert.deepEqual(
      sorted(competitors, feature('b', 'missing', { acme: 'have' }), feature('a', 'missing', { acme: 'partial' })),
      { ...nothing, theyHave: ['b', 'a'] }
    )
  })

  it('looks at no other competitor', () => {
    assert.deepEqual(sorted(competitors, feature('x', 'missing', { acme: 'missing', globex: 'have' })), { ...nothing, neitherHas: 1 })
  })

  it('carries both cells whole', () => {
    const f = feature('x', 'partial', { acme: 'have' })
    f.theirs.acme!.note = 'right-click, Download'
    const [row] = versus(file(inArea('export', f)), competitors, 'acme').theyHave
    assert.deepEqual(row, { id: 'x', name: 'X', area: 'export', ours: f.ours, theirs: f.theirs.acme })
  })

  it('only counts the rows outside its areas', () => {
    assert.deepEqual(
      sorted(
        acmeOnlyIn('export'),
        inArea('export', feature('csv', 'missing', { acme: 'have' })),
        inArea('billing', feature('refunds', 'missing', { acme: 'have' })),
        inArea('billing', feature('tax', 'unknown'))
      ),
      { ...nothing, theyHave: ['csv'], outside: 2 }
    )
  })

  it('refuses a competitor that is not tracked', () => {
    assert.throws(() => versus(file(), competitors, 'umbrella'), /competitor "umbrella" is not tracked/)
  })
})

describe('summarize with a competitor compared only in part', () => {
  it('leaves it out of every count of a row outside its areas', () => {
    const s = summarize(
      file(
        inArea('billing', feature('refunds', 'missing', { acme: 'have', globex: 'have', initech: 'missing' })),
        inArea('billing', feature('only-acme', 'missing', { acme: 'have', globex: 'missing' })),
        inArea('billing', feature('acme-lacks', 'have', { acme: 'missing', globex: 'unknown', initech: 'unknown' })),
        inArea('billing', feature('acme-unsure', 'have', { acme: 'unknown', globex: 'have', initech: 'have' })),
        inArea('export', feature('csv', 'missing', { acme: 'have', globex: 'have' }))
      ),
      acmeOnlyIn('export')
    )
    assert.deepEqual(ids(s.gaps), ['csv', 'refunds'])
    assert.deepEqual(s.gaps[1].haveIt, ['globex'])
    assert.equal(s.gaps[1].compared, 2)
    assert.equal(s.gaps[0].compared, 3)
    assert.deepEqual(s.edges, [], 'its "missing" outside its areas makes no edge')
    assert.deepEqual(ids(s.unknowns), ['acme-lacks'])
    assert.deepEqual(ids(s.unchecked), ['only-acme', 'csv'])
    assert.deepEqual(s.partly, [{ id: 'acme', areas: ['export'], rows: 1, outside: 4 }])
  })

  it('compares a row without an area with everyone', () => {
    const s = summarize(file(feature('x', 'missing', { acme: 'have' })), acmeOnlyIn('export'))
    assert.deepEqual(ids(s.gaps), ['x'])
    assert.equal(s.rows[0].compared, 3)
  })

  it('matches an area by its trimmed, composed, lower-case name and nothing looser', () => {
    const compared = (area: string, row: string) =>
      summarize(file(inArea(row, feature('x', 'missing'))), acmeOnlyIn(area)).rows[0].compared === 3
    assert.ok(compared('Export', ' export '))
    assert.ok(compared('Caf\u00e9', 'cafe\u0301'), 'the same letters, composed and decomposed')
    assert.ok(!compared('\u0434\u043e\u043b\u0433\u0438', '\u0433\u0440\u0443\u043f\u043f\u044b'), 'two names without one a-z letter')
    assert.ok(!compared('export', 'exports'))
  })

  it('lists the rows no competitor covers, and only when there is a competitor', () => {
    const rows = file(inArea('billing', feature('x', 'unknown')), inArea('export', feature('y', 'have')), feature('z', 'have'))
    const only: CompetitorsFile = { version: 1, competitors: acmeOnlyIn('export').competitors.slice(0, 1) }
    const s = summarize(rows, only)
    assert.deepEqual(ids(s.uncompared), ['x'])
    assert.deepEqual(ids(s.unknowns), ['x'], 'our side of it still counts')
    assert.deepEqual(ids(s.unchecked), ['y', 'z'])
    assert.deepEqual(summarize(rows, { version: 1, competitors: [] }).uncompared, [])
  })
})

describe('diffStates', () => {
  it('with no earlier state everything is new, and it says there was no baseline', () => {
    const d = diffStates(null, competitors, file(feature('x', 'missing', { acme: 'have' })), competitors)
    assert.equal(d.hadBaseline, false)
    assert.deepEqual(d.newGaps.map(g => [g.id, g.why]), [['x', 'new-row']])
    assert.deepEqual(d.newFeatures, ['x'])
  })

  it('a gap closes when we ship the feature', () => {
    const d = diffStates(file(feature('x', 'missing', { acme: 'have' })), competitors, file(feature('x', 'have', { acme: 'have' })), competitors)
    assert.equal(d.hadBaseline, true)
    assert.deepEqual(d.closedGaps, [{ feature: 'x', name: 'X', why: 'we-have-it' }])
    assert.deepEqual(d.oursChanges, [{ feature: 'x', from: 'missing', to: 'have' }])
    assert.deepEqual(d.newGaps, [])
  })

  it('says why a gap closed when it was not us shipping it', () => {
    const before = file(
      feature('dropped', 'missing', { acme: 'have' }),
      feature('removed', 'missing', { acme: 'have' }),
      feature('unclear', 'missing', { acme: 'have' })
    )
    const after = file(feature('dropped', 'missing', { acme: 'missing' }), feature('unclear', 'unknown', { acme: 'have' }))
    const d = diffStates(before, competitors, after, competitors)
    assert.deepEqual(
      d.closedGaps.map(g => `${g.feature}:${g.why}`),
      ['dropped:no-competitor-has-it', 'removed:feature-removed', 'unclear:our-side-unclear']
    )
    assert.deepEqual(d.removedFeatures, ['removed'])
  })

  it('a gap opens when a competitor ships something or a new row is added', () => {
    const before = file(feature('x', 'missing', { acme: 'missing' }))
    const after = file(feature('x', 'missing', { acme: 'have' }), feature('y', 'missing', { acme: 'have' }))
    const d = diffStates(before, competitors, after, competitors)
    assert.deepEqual(d.newGaps.map(g => [g.id, g.why]), [['x', undefined], ['y', 'new-row']])
    assert.deepEqual(d.theirsChanges, [{ feature: 'x', competitor: 'acme', from: 'missing', to: 'have' }])
    assert.deepEqual(d.newFeatures, ['y'])
  })

  it('reports a regression on our side', () => {
    const d = diffStates(file(feature('x', 'have', { acme: 'have' })), competitors, file(feature('x', 'missing', { acme: 'have' })), competitors)
    assert.deepEqual(ids(d.newGaps), ['x'])
    assert.deepEqual(d.oursChanges, [{ feature: 'x', from: 'have', to: 'missing' }])
  })

  it('reports a first check and a dropped column as changes', () => {
    const d = diffStates(file(feature('x', null, { acme: 'have' })), competitors, file(feature('x', 'have', { globex: 'missing' })), competitors)
    assert.deepEqual(d.oursChanges, [{ feature: 'x', from: 'unchecked', to: 'have' }])
    assert.deepEqual(d.theirsChanges, [
      { feature: 'x', competitor: 'acme', from: 'have', to: 'unchecked' },
      { feature: 'x', competitor: 'globex', from: 'unchecked', to: 'missing' }
    ])
  })

  it('an unchanged matrix produces an empty diff', () => {
    const same = file(feature('x', 'missing', { acme: 'have' }))
    const d = diffStates(same, competitors, same, competitors)
    assert.deepEqual(
      [d.newGaps, d.closedGaps, d.newFeatures, d.removedFeatures, d.oursChanges, d.theirsChanges, d.comparisonChanges],
      [[], [], [], [], [], [], []]
    )
  })
})

describe('diffStates when an area moved', () => {
  const rows = file(
    inArea('billing', feature('refunds', 'missing', { acme: 'have', globex: 'missing' })),
    inArea('billing', feature('invoices', 'missing', { acme: 'missing', globex: 'have' })),
    inArea('export', feature('csv', 'missing', { acme: 'have' }))
  )
  const narrow = acmeOnlyIn('export')

  it('narrowing closes a gap without calling it news about a product', () => {
    const d = diffStates(rows, competitors, rows, narrow)
    assert.deepEqual(d.closedGaps, [{ feature: 'refunds', name: 'REFUNDS', why: 'no-longer-compared' }])
    assert.deepEqual(d.theirsChanges, [])
    assert.deepEqual(d.comparisonChanges, [
      { feature: 'refunds', competitor: 'acme', from: 'have', to: 'not-compared' },
      { feature: 'invoices', competitor: 'acme', from: 'missing', to: 'not-compared' }
    ])
  })

  it('widening again marks the gap it brings back', () => {
    const d = diffStates(rows, narrow, rows, competitors)
    assert.deepEqual(d.newGaps.map(g => `${g.id}:${g.why}`), ['refunds:compared-again'])
    assert.deepEqual(d.comparisonChanges.map(c => `${c.feature}:${c.from}>${c.to}`), ['refunds:not-compared>have', 'invoices:not-compared>missing'])
    assert.deepEqual(d.theirsChanges, [])
  })

  it('a cell recorded anew while it came back keeps its old and new status', () => {
    const after = file({ ...rows.features[1], theirs: { ...rows.features[1].theirs, acme: feature('x', 'missing', { acme: 'have' }).theirs.acme } })
    const d = diffStates(file(rows.features[1]), narrow, after, competitors)
    assert.deepEqual(d.comparisonChanges, [
      { feature: 'invoices', competitor: 'acme', from: 'not-compared', to: 'have', recorded: { from: 'missing', to: 'have' } }
    ])
    assert.deepEqual(d.theirsChanges, [])
  })

  it("a row's own area moving counts the same way", () => {
    const moved = file({ ...rows.features[0], area: 'export' }, rows.features[1], { ...rows.features[2], area: 'billing' })
    const d = diffStates(rows, narrow, moved, narrow)
    assert.deepEqual(d.newGaps.map(g => `${g.id}:${g.why}`), ['refunds:compared-again'])
    assert.deepEqual(d.closedGaps.map(g => `${g.feature}:${g.why}`), ['csv:no-longer-compared'])
    assert.equal(d.comparisonChanges.length, 2)
  })

  it('a product that changed stays news while another one is not compared', () => {
    const before = file(inArea('billing', feature('x', 'missing', { acme: 'have', globex: 'missing' })))
    const after = file(inArea('billing', feature('x', 'missing', { acme: 'have', globex: 'have' })))
    const opened = diffStates(before, narrow, after, narrow)
    assert.deepEqual(opened.newGaps.map(g => g.why), [undefined])
    assert.deepEqual(opened.theirsChanges, [{ feature: 'x', competitor: 'globex', from: 'missing', to: 'have' }])
    assert.deepEqual(diffStates(after, narrow, before, narrow).closedGaps.map(g => g.why), ['no-competitor-has-it'])
  })

  it('a gap that closed while our side became unclear is not blamed on the competitor', () => {
    const after = file(inArea('billing', feature('refunds', 'unknown', { acme: 'have', globex: 'missing' })))
    const d = diffStates(file(rows.features[0]), competitors, after, narrow)
    assert.deepEqual(d.closedGaps.map(g => g.why), ['our-side-unclear'])
  })

  it('a removed competitor and a first cell after widening are ordinary changes', () => {
    const without = file(inArea('billing', feature('refunds', 'missing', { globex: 'missing' })))
    const list: CompetitorsFile = { version: 1, competitors: competitors.competitors.slice(1) }
    const removed = diffStates(file(rows.features[0]), narrow, without, list)
    assert.deepEqual(removed.comparisonChanges, [])
    assert.deepEqual(removed.theirsChanges, [{ feature: 'refunds', competitor: 'acme', from: 'not-compared', to: 'unchecked' }])

    const first = diffStates(without, narrow, file(rows.features[0]), competitors)
    assert.deepEqual(first.comparisonChanges, [])
    assert.deepEqual(first.theirsChanges, [{ feature: 'refunds', competitor: 'acme', from: 'unchecked', to: 'have' }])
    assert.deepEqual(first.newGaps.map(g => g.why), [undefined])
  })

  it('a column whose competitor is not on the list is compared everywhere', () => {
    const none: CompetitorsFile = { version: 1, competitors: [] }
    assert.deepEqual(diffStates(null, none, rows, none).newGaps.length, 3)
  })
})

describe('diffStates and edges', () => {
  type Diffed = ReturnType<typeof diffStates>
  const won = (d: Diffed) => d.newEdges.map(e => [e.id, e.why])
  const lost = (d: Diffed) => d.lostEdges.map(e => [e.feature, e.why])
  const same = (before: Feature[], after: Feature[]) => diffStates(file(...before), competitors, file(...after), competitors)
  const billing = (ours: Status | null, theirs: Cells) => inArea('billing', feature('x', ours, theirs))
  const narrow = acmeOnlyIn('export')

  it('lists nothing between equal states, and every edge as a new row without a baseline', () => {
    const edge = feature('x', 'have', { acme: 'missing' })
    assert.deepEqual([won(same([edge], [edge])), lost(same([edge], [edge]))], [[], []])
    assert.deepEqual(won(diffStates(null, competitors, file(edge), competitors)), [['x', 'new-row']])
  })

  it('names who has it when a competitor caught up', () => {
    const d = same([feature('x', 'have', { acme: 'missing', globex: 'missing' })], [feature('x', 'have', { acme: 'have', globex: 'partial' })])
    assert.deepEqual(d.lostEdges, [{ feature: 'x', name: 'X', why: 'competitor-has-it', haveIt: ['acme', 'globex'] }])
    assert.deepEqual(d.newEdges, [])
  })

  it('says why an edge was lost when no competitor caught up', () => {
    const edge = (id: string) => feature(id, 'have', { acme: 'missing' })
    const d = same(
      [edge('removed'), edge('regressed'), edge('half'), edge('unclear'), edge('walled'), edge('dropped')],
      [
        feature('regressed', 'missing', { acme: 'missing' }),
        feature('half', 'partial', { acme: 'have' }),
        feature('unclear', 'unknown', { acme: 'missing' }),
        feature('walled', 'have', { acme: 'unknown' }),
        feature('dropped', 'have')
      ]
    )
    assert.deepEqual(Object.fromEntries(lost(d)), {
      removed: 'feature-removed',
      regressed: 'our-side-changed',
      half: 'our-side-changed',
      unclear: 'our-side-changed',
      walled: 'not-established',
      dropped: 'not-established'
    })
    assert.ok(d.lostEdges.every(e => !('haveIt' in e)))
  })

  it('leaves a new edge unmarked only when a recorded answer changed', () => {
    const d = same(
      [
        feature('shipped', 'missing', { acme: 'missing' }),
        feature('completed', 'partial', { acme: 'missing' }),
        feature('they-dropped-it', 'have', { acme: 'have' }),
        feature('ours-unread', null, { acme: 'missing' }),
        feature('ours-unclear', 'unknown', { acme: 'missing' }),
        feature('theirs-unclear', 'have', { acme: 'unknown' }),
        feature('newly-tracked', 'have')
      ],
      ['shipped', 'completed', 'they-dropped-it', 'ours-unread', 'ours-unclear', 'theirs-unclear', 'newly-tracked', 'added']
        .map(id => feature(id, 'have', { acme: 'missing' }))
    )
    assert.deepEqual(Object.fromEntries(won(d)), {
      shipped: undefined,
      completed: undefined,
      'they-dropped-it': undefined,
      'ours-unread': 'newly-checked',
      'ours-unclear': 'newly-checked',
      'theirs-unclear': 'newly-checked',
      'newly-tracked': 'newly-checked',
      added: 'new-row'
    })
  })

  it("marks an edge that comes or goes with a competitor's areas", () => {
    const lacks = file(billing('have', { acme: 'missing' }))
    assert.deepEqual(lost(diffStates(lacks, competitors, lacks, narrow)), [['x', 'areas-moved']])
    assert.deepEqual(won(diffStates(lacks, narrow, lacks, competitors)), [['x', 'areas-moved']])
    const has = file(billing('have', { acme: 'have', globex: 'missing' }))
    assert.deepEqual(won(diffStates(has, competitors, has, narrow)), [['x', 'areas-moved']])
    assert.deepEqual(lost(diffStates(has, narrow, has, competitors)), [['x', 'areas-moved']])
  })

  it("marks an edge that comes or goes with the row's own area", () => {
    const inBilling = file(billing('have', { acme: 'missing' }))
    const inExport = file({ ...inBilling.features[0], area: 'export' })
    assert.deepEqual(lost(diffStates(inExport, narrow, inBilling, narrow)), [['x', 'areas-moved']])
    assert.deepEqual(won(diffStates(inBilling, narrow, inExport, narrow)), [['x', 'areas-moved']])
  })

  it('does not let a moved area hide a change made in the same run', () => {
    const edge = file(billing('have', { acme: 'missing' }))
    assert.deepEqual(lost(diffStates(edge, competitors, file(billing('missing', { acme: 'missing' })), narrow)), [['x', 'our-side-changed']])

    const globexLacks = file(billing('have', { globex: 'missing' }))
    const firstCell = diffStates(globexLacks, narrow, file(billing('have', { acme: 'have', globex: 'missing' })), competitors)
    assert.deepEqual(firstCell.lostEdges, [{ feature: 'x', name: 'X', why: 'competitor-has-it', haveIt: ['acme'] }])

    const gap = file(billing('missing', { acme: 'have', globex: 'missing' }))
    assert.deepEqual(won(diffStates(gap, competitors, file(billing('have', { acme: 'have', globex: 'missing' })), narrow)), [['x', undefined]])

    const outside = file(billing('have', { acme: 'have' }))
    assert.deepEqual(won(diffStates(outside, narrow, edge, competitors)), [['x', undefined]], 'the old "have" was known, it only did not count')
  })

  it('a removed competitor keeps the areas it had', () => {
    const globexToo: CompetitorsFile = { version: 1, competitors: narrow.competitors.map(c => (c.id === 'globex' ? { ...c, areas: ['export'] } : c)) }
    const withoutAcme: CompetitorsFile = { version: 1, competitors: competitors.competitors.slice(1) }
    const d = diffStates(file(billing('have', { acme: 'have', globex: 'missing' })), globexToo, file(billing('have', { globex: 'missing' })), withoutAcme)
    assert.deepEqual(won(d), [['x', 'areas-moved']])
  })
})
