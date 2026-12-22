/** What a later run is told: what the code gained, which gaps are news, and nothing from node on stderr. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CLI, cwd, git, commitAll, ok, seed } from './cli-repo.ts'

describe('a later run', () => {
  it('plan says how much code changed since the last check of our side', () => {
    seed()
    const head = git('rev-parse', 'HEAD').trim()
    ok('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts')
    commitAll('lidar state')
    assert.deepEqual(JSON.parse(ok('plan', '--json')).codeChanged, { since: head, files: 0 })

    writeFileSync(join(cwd, 'src', 'share.ts'), 'export const share = 1\n')
    commitAll('feat: share links')
    writeFileSync(join(cwd, 'src', 'wip.ts'), 'export const wip = 1\n')
    const plan = JSON.parse(ok('plan', '--json'))
    assert.deepEqual(plan.codeChanged, { since: head, files: 2 })
    assert.deepEqual(plan.items.map((i: { side: string }) => i.side), ['theirs'], 'the only row we have is current')
    assert.match(ok('plan'), new RegExp(`^Code changed since the last check of our side \\(${head.slice(0, 7)}\\): 2 files$`, 'm'))
  })

  it('diff marks a gap on a new row apart from one that opened on a known row', () => {
    seed()
    const theirs = (feature: string, status: string, ...rest: string[]) => ok('record', 'theirs', feature, 'acme', status, '--evidence', 'https://acme.example', ...rest)
    ok('record', 'ours', 'cart-expiry', 'missing')
    theirs('cart-expiry', 'missing')
    commitAll('lidar state')

    theirs('cart-expiry', 'have', '--basis', 'seen')
    ok('feature', 'add', 'gift-cards', '--name', 'Gift cards')
    ok('record', 'ours', 'gift-cards', 'missing')
    theirs('gift-cards', 'have', '--basis', 'seen')

    assert.deepEqual(
      JSON.parse(ok('diff', '--json')).newGaps.map((g: { id: string; why?: string }) => [g.id, g.why]),
      [['cart-expiry', undefined], ['gift-cards', 'new-row']]
    )
    assert.match(ok('diff'), /^New gaps \(2\)\n {2}cart-expiry {2}Cart reservation expires: acme\n {2}gift-cards {2}Gift cards: acme {2}\[new-row\]\nClosed gaps \(0\)\n/)
  })
})

describe('installed in a repo whose package.json has no "type"', () => {
  it('node prints no warning', () => {
    writeFileSync(join(cwd, 'package.json'), '{ "name": "shop" }\n')
    const installed = join(cwd, '.claude', 'skills', 'lidar', 'scripts')
    cpSync(dirname(CLI), installed, { recursive: true })
    const r = spawnSync(process.execPath, [join(installed, 'lidar.js'), 'help'], { cwd, encoding: 'utf8' })
    assert.equal(r.status, 0)
    assert.equal(r.stderr, '')
  })
})
