/** The git-backed commands against a real git. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CLI, cwd, lidar, git, commitAll, readJson, seed } from './cli-repo.ts'

describe('a full cycle against real git', () => {
  it('pins our side to HEAD, then lists the row again once its evidence changes', () => {
    seed()
    commitAll('lidar state')
    const head = git('rev-parse', 'HEAD').trim()
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts').status, 0)
    assert.equal(readJson('features.json').features[0].ours.commit, head)

    let plan = JSON.parse(lidar('plan', '--json').stdout)
    assert.deepEqual(plan.items.map((i: { side: string; reason: string }) => `${i.side}:${i.reason}`), ['theirs:never-checked'])

    writeFileSync(join(cwd, 'src', 'cart.ts'), 'export const cart = 2\n')
    plan = JSON.parse(lidar('plan', '--json').stdout)
    assert.deepEqual(plan.items.map((i: { side: string; reason: string }) => `${i.side}:${i.reason}`), [
      'ours:evidence-changed',
      'theirs:never-checked'
    ])
  })

  it('a renamed evidence file is noticed', () => {
    seed()
    commitAll('lidar state')
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts').status, 0)
    commitAll('recorded')
    git('mv', 'src/cart.ts', 'src/basket.ts')
    commitAll('rename')
    const plan = JSON.parse(lidar('plan', '--json').stdout)
    assert.equal(plan.items[0].reason, 'evidence-missing')
  })

  it('an untracked new file re-opens a "missing" row', () => {
    seed()
    commitAll('lidar state')
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'missing').status, 0)
    commitAll('recorded')
    assert.deepEqual(JSON.parse(lidar('plan', '--json').stdout).items.map((i: { side: string }) => i.side), ['theirs'])
    writeFileSync(join(cwd, 'src', 'ttl.ts'), 'export const ttl = 900\n')
    const plan = JSON.parse(lidar('plan', '--json').stdout)
    assert.equal(plan.items[0].reason, 'code-changed')
  })

  it('diff compares against the committed matrix and reports a closed gap', () => {
    seed()
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'missing').status, 0)
    assert.equal(lidar('record', 'theirs', 'cart-expiry', 'acme', 'have', '--evidence', 'https://acme.example/cart', '--basis', 'seen').status, 0)

    let diff = JSON.parse(lidar('diff', '--json').stdout)
    assert.equal(diff.hadBaseline, false, '.lidar/ is not committed yet')
    assert.deepEqual(diff.newGaps.map((g: { id: string }) => g.id), ['cart-expiry'])

    commitAll('first lidar run')
    diff = JSON.parse(lidar('diff', '--json').stdout)
    assert.equal(diff.hadBaseline, true)
    assert.deepEqual(diff.newGaps, [])

    assert.equal(lidar('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts').status, 0)
    diff = JSON.parse(lidar('diff', '--json').stdout)
    assert.deepEqual(diff.closedGaps, [{ feature: 'cart-expiry', name: 'Cart reservation expires', why: 'we-have-it' }])

    const report = JSON.parse(lidar('report', '--json').stdout)
    assert.deepEqual(report.gaps, [])
  })

  it('diff refuses to compare against a corrupt committed matrix', () => {
    seed()
    const path = join(cwd, '.lidar', 'features.json')
    const good = readFileSync(path, 'utf8')
    writeFileSync(path, '{ broken')
    commitAll('broken state')
    writeFileSync(path, good)
    const r = lidar('diff')
    assert.equal(r.status, 1)
    assert.match(r.stderr, /HEAD:\.lidar\/features\.json is corrupt/)
  })

  it('diff without git names both causes, since it cannot tell them apart', () => {
    const both = /not a git repo, or git could not run/
    assert.equal(lidar('init').status, 0)
    const outside = lidar('diff')
    assert.equal(outside.status, 1)
    assert.match(outside.stderr, both)

    git('init', '-q', '-b', 'main')
    commitAll('lidar state')
    assert.equal(lidar('diff').status, 0)
    const noGit = spawnSync(process.execPath, [CLI, 'diff'], { cwd, encoding: 'utf8', env: { ...process.env, PATH: '' } })
    assert.equal(noGit.status, 1)
    assert.match(noGit.stderr, both)
  })

  it('outside git, record still works and says the row cannot be pinned', () => {
    mkdirSync(join(cwd, 'src'))
    writeFileSync(join(cwd, 'src', 'cart.ts'), 'x\n')
    lidar('init')
    lidar('feature', 'add', 'cart-expiry', '--name', 'Cart reservation expires')
    const r = lidar('record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/cart.ts')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /No git commit to pin this to/)
    assert.equal(readJson('features.json').features[0].ours.commit, null)
    assert.equal(lidar('diff').status, 1)
    assert.match(lidar('plan').stdout, /cannot tell which code changed/)
  })
})
