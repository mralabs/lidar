/** `report --competitor`: one competitor, both directions. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { lidar, ok, seed, seedAreas, state } from './cli-repo.ts'

describe('report --competitor', () => {
  it('prints both cells of each row, with note, basis and evidence', () => {
    seed()
    ok('feature', 'add', 'gift-wrap', '--name', 'Gift wrapping')
    ok('feature', 'add', 'coupons', '--name', 'Coupons')
    ok('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts', '--note', 'freed after an hour')
    ok('record', 'theirs', 'cart-expiry', 'acme', 'missing', '--evidence', 'https://acme.example/docs', '--evidence', 'https://acme.example/help')
    ok('record', 'ours', 'gift-wrap', 'missing')
    ok('record', 'theirs', 'gift-wrap', 'acme', 'have', '--evidence', 'https://acme.example/gifts', '--basis', 'claimed', '--note', 'a box to tick\nat checkout')
    ok('record', 'theirs', 'coupons', 'acme', 'unknown', '--note', 'behind a login')
    const before = state()
    assert.equal(
      ok('report', '--competitor', 'acme'),
      `acme  Acme  https://acme.example
    same buyers
Compared on 3 of 3 rows

They have it, we do not (1)
  gift-wrap  Gift wrapping
    theirs: have (claimed)  https://acme.example/gifts
      a box to tick
      at checkout
    ours: missing

We have it, they do not (1)
  cart-expiry  Cart reservation expires
    theirs: missing  https://acme.example/docs  https://acme.example/help
    ours: have  src/cart.ts
      freed after an hour

Both have it (0)

Not established (1)
  coupons  Coupons
    theirs: unknown
      behind a login
    ours: unchecked

Neither has it: 0
Not checked yet: 0
`
    )
    const json = JSON.parse(ok('report', '--competitor', 'acme', '--json'))
    assert.equal(json.competitor.name, 'Acme')
    assert.equal(json.theyHave[0].theirs.note, 'a box to tick\nat checkout')
    assert.deepEqual(json.weHave[0].ours.evidence, ['src/cart.ts'])
    assert.equal(json.notEstablished[0].ours, null)
    assert.deepEqual(state(), before, 'it only reads')
  })

  it('leaves out the rows outside its areas and says how many', () => {
    seedAreas()
    ok('competitor', 'areas', 'acme', 'export')
    const report = ok('report', '--competitor', 'acme')
    assert.match(report, /\n {4}compared only in: export\nCompared on 1 of 2 rows: 1 outside its areas\n/)
    assert.match(report, /They have it, we do not \(1\)\n {2}csv {2}/)
    assert.doesNotMatch(report, /refunds/i)
    assert.equal(JSON.parse(ok('report', '--competitor', 'acme', '--json')).outside, 1)
  })

  it('refuses a competitor that is not tracked', () => {
    seed()
    const r = lidar('report', '--competitor', 'globex')
    assert.equal(r.status, 1)
    assert.equal(r.stdout, '')
    assert.match(r.stderr, /competitor "globex" is not tracked/)
  })
})

describe('report --json', () => {
  it('names every row that is unknown or not checked, for the full lists', () => {
    seed()
    ok('feature', 'add', 'team-use', '--name', 'Buying as a team')
    // Unknown here, and neither a gap nor an edge: no other list names it.
    ok('record', 'ours', 'team-use', 'missing')
    ok('record', 'theirs', 'team-use', 'acme', 'unknown', '--note', 'behind a login')
    const report = JSON.parse(ok('report', '--json'))
    assert.deepEqual([report.gaps, report.edges], [[], []])
    assert.deepEqual(
      report.unknowns.map((row: { name: string; unknownCells: unknown }) => [row.name, row.unknownCells]),
      [['Buying as a team', [{ competitor: 'acme', note: 'behind a login' }]]]
    )
    assert.deepEqual(report.unchecked.map((row: { name: string }) => row.name), ['Cart reservation expires'])
  })
})
