/** Areas: what a competitor compared only in part does to the report. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { state, ok, seedAreas } from './cli-repo.ts'

describe('a competitor compared only in part', () => {
  it('is left out of the counts of the other rows, which the report says once, at the top', () => {
    seedAreas()
    const before = ok('report')
    const features = state()[1]
    assert.equal(
      ok('competitor', 'areas', 'acme', 'export'),
      'acme is compared only in: export  (1 of 2 rows)\n' +
        '  1 recorded cell outside: kept, not counted\n' +
        '  acme has the feature in 1 of them, fully or partly, so the areas may be too narrow: refunds\n'
    )
    assert.equal(state()[1], features, 'no cell is touched')
    assert.match(ok('competitor', 'list'), /^acme .*\n {4}same buyers\n {4}compared only in: export\nglobex .*\n {4}same buyers\n$/)

    const report = ok('report')
    assert.ok(report.startsWith(
      '2 features, 2 competitors\n' +
        'Compared only in part (1): not asked about the other rows, and not in their counts\n' +
        '  acme  compared only in: export  (1 of 2 rows; 1 recorded cell outside is kept, not counted)\n'
    ), report)
    assert.match(report, /Refunds\n {6}1 of 1 have it: globex\n/)
    assert.match(report, /CSV export\n {6}1 of 2 have it: acme\n/)

    assert.match(ok('plan'), /\nNot asked: 1 cell outside the areas a competitor is compared in\n$/)
    assert.equal(JSON.parse(ok('plan', '--json')).outsideAreas, 1)

    assert.equal(ok('competitor', 'areas', 'acme', '--all'), 'acme is compared on every row\n')
    assert.equal(ok('report'), before)
    assert.doesNotMatch(ok('plan'), /Not asked/)
  })

  it('names the rows compared with no one', () => {
    seedAreas()
    ok('competitor', 'areas', 'acme', 'export')
    ok('competitor', 'areas', 'globex', 'export')
    ok('record', 'ours', 'refunds', 'unknown', '--note', 'generated code')
    const report = ok('report')
    assert.match(report, /\nCompared with no one \(1\): no tracked competitor covers their area\n {2}refunds {2}\[ours: unknown\] {2}Refunds {2}\(billing\)\n/)
    assert.match(report, /\nUnknown \(1\).*\n {2}ours: generated code\n {6}refunds\n/)
  })
})
