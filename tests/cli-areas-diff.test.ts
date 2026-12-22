/** Areas: what `diff` says once they move. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd, lidar, git, commitAll, ok, seedAreas } from './cli-repo.ts'

describe('a competitor compared only in part', () => {
  it('diff tells a moved area from news about a product, both ways', () => {
    seedAreas()
    ok('feature', 'add', 'invoices', '--name', 'Invoices', '--area', 'billing')
    ok('record', 'ours', 'invoices', 'missing')
    ok('record', 'theirs', 'invoices', 'acme', 'have', '--evidence', 'https://acme.example', '--basis', 'seen')
    commitAll('one more row')

    ok('competitor', 'areas', 'acme', 'export')
    assert.equal(ok('diff'), 'New gaps (0)\nClosed gaps (1)\n  invoices  Invoices: no-longer-compared\nacme: 2 recorded cells no longer compared\n')
    const json = JSON.parse(ok('diff', '--json'))
    assert.deepEqual(json.theirsChanges, [])
    assert.equal(json.comparisonChanges.length, 2)

    commitAll('narrowed')
    ok('competitor', 'areas', 'acme', '--all')
    assert.equal(ok('diff'), 'New gaps (1)\n  invoices  Invoices: acme  [compared-again]\nClosed gaps (0)\nacme: 2 recorded cells compared again\n')

    ok('record', 'theirs', 'refunds', 'acme', 'missing', '--evidence', 'https://acme.example')
    assert.match(ok('diff'), /\nacme: 2 recorded cells compared again\n {2}refunds: have -> missing\n$/)
    assert.deepEqual(
      JSON.parse(ok('diff', '--json')).comparisonChanges.map((c: { recorded?: object }) => c.recorded),
      [{ from: 'have', to: 'missing' }, undefined]
    )
  })

  it('diff prints a new status under the count its cell belongs to', () => {
    seedAreas()
    ok('competitor', 'areas', 'acme', 'export')
    commitAll('export only')
    // Out: csv, recorded while it still counted. Back: refunds.
    ok('record', 'theirs', 'csv', 'acme', 'missing', '--evidence', 'https://acme.example')
    ok('competitor', 'areas', 'acme', 'billing')
    ok('record', 'theirs', 'refunds', 'acme', 'missing', '--evidence', 'https://acme.example')
    assert.ok(ok('diff').endsWith(
      '\nacme: 1 recorded cell no longer compared\n  csv: have -> missing\nacme: 1 recorded cell compared again\n  refunds: have -> missing\n'
    ))
    assert.deepEqual(JSON.parse(ok('diff', '--json')).comparisonChanges, [
      { feature: 'csv', competitor: 'acme', from: 'have', to: 'not-compared', recorded: { from: 'have', to: 'missing' } },
      { feature: 'refunds', competitor: 'acme', from: 'not-compared', to: 'missing', recorded: { from: 'have', to: 'missing' } }
    ])
  })

  it('diff refuses a corrupt committed list, and reads a missing one as no areas', () => {
    seedAreas()
    const path = join(cwd, '.lidar', 'competitors.json')
    const good = readFileSync(path, 'utf8')
    writeFileSync(path, '{ broken')
    commitAll('broken list')
    writeFileSync(path, good)
    const r = lidar('diff')
    assert.equal(r.status, 1)
    assert.match(r.stderr, /HEAD:\.lidar\/competitors\.json is corrupt/)

    git('rm', '-q', '--cached', '.lidar/competitors.json')
    git('commit', '-q', '-m', 'no list')
    ok('competitor', 'areas', 'acme', 'export')
    assert.match(ok('diff'), /\nacme: 1 recorded cell no longer compared\n$/)
  })
})
