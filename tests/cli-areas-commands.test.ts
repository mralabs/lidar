/** Areas: the commands that set them, and what they refuse. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd, lidar, state, ok, seedAreas } from './cli-repo.ts'

describe('a competitor compared only in part', () => {
  it('refuses a wrong areas command, and writes nothing', () => {
    seedAreas()
    const before = state()
    for (const [args, message] of [
      [['competitor', 'areas', 'acme'], /^Usage: /],
      [['competitor', 'areas'], /^Usage: /],
      [['competitor', 'areas', 'acme', 'export', '--all'], /^Usage: /],
      [['competitor', 'areas', 'acme', 'exprot'], /no row has the area "exprot": the areas in use are: export, billing/],
      [['competitor', 'areas', 'acme', 'export', 'Export'], /given twice/],
      [['competitor', 'areas', 'nope', 'export'], /not tracked/],
      [['competitor', 'remove', 'acme', '--all'], /--all is only for "competitor areas/],
      [['feature', 'area', 'refunds'], /^Usage: /],
      [['feature', 'area', 'refunds', 'billing', 'plans'], /^Usage: .*quote it/],
      [['feature', 'area', 'nope', 'billing'], /does not exist/]
    ] as [string[], RegExp][]) {
      const r = lidar(...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, message)
    }
    assert.deepEqual(state(), before)
  })

  it('is named when a row lands outside its areas or has none, and only then', () => {
    seedAreas()
    assert.doesNotMatch(ok('feature', 'add', 'theme', '--name', 'Dark theme'), /compared/)
    ok('competitor', 'areas', 'acme', 'export')
    const line = '\n  acme  compared only in: export\n'
    assert.ok(ok('feature', 'add', 'tax', '--name', 'Tax report', '--area', 'exprot').endsWith(`Not compared on this row, its area "exprot" is not one of theirs:${line}`))
    assert.ok(ok('feature', 'add', 'pdf', '--name', 'PDF invoices').endsWith(`also those compared only in part:${line}`))
    assert.equal(ok('feature', 'area', 'pdf', 'export'), 'pdf: area = export\n')
    assert.ok(ok('feature', 'area', 'pdf', 'billing plans').endsWith(`"billing plans" is not one of theirs:${line}`))
    assert.match(ok('plan'), /1 row has no area/)
  })

  it('takes no cell outside its areas, alone or in a batch', () => {
    seedAreas()
    ok('competitor', 'areas', 'acme', 'export')
    const before = state()
    const single = lidar('record', 'theirs', 'refunds', 'acme', 'missing', '--evidence', 'https://acme.example')
    assert.equal(single.status, 1)
    assert.match(single.stderr, /is in the area "billing", and acme is compared only in: export/)
    writeFileSync(join(cwd, 'bad.json'), JSON.stringify([
      { feature: 'refunds', competitor: 'acme', status: 'missing', evidence: ['https://acme.example'] },
      { feature: 'csv', competitor: 'acme', status: 'missing', evidence: ['https://acme.example'] },
      { feature: 'csv', competitor: 'globex', status: 'have', evidence: ['https://globex.example'] }
    ]))
    const batch = lidar('record', '--from', 'bad.json')
    assert.equal(batch.status, 1)
    assert.match(batch.stderr, /2 of 3 cells refused/)
    assert.match(batch.stderr, /\n {2}\[0\] .*compared only in: export/)
    assert.match(batch.stderr, /\n {2}\[2\] .*needs --basis/)
    assert.deepEqual(state(), before)
  })
})
