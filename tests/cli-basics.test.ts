/** Exit codes, `init` and `competitor add`. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { cwd, lidar, readJson, seed } from './cli-repo.ts'

describe('exit codes', () => {
  it('help exits 0 and names the interpreter that ran it', () => {
    const r = lidar('help')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /Usage: node(\.exe)? lidar\.js/)
  })

  it('no command, an unknown command and an unknown flag all exit non-zero', () => {
    assert.equal(lidar().status, 1)
    assert.equal(lidar('bogus').status, 1)
    seed()
    assert.equal(lidar('plan', '--nope').status, 1)
  })

  it('every state command refuses to run before init', () => {
    for (const args of [['plan'], ['report'], ['diff'], ['competitor', 'list'], ['feature', 'list'], ['record', 'ours', 'x', 'missing']]) {
      const r = lidar(...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, /run "node(\.exe)? lidar\.js init"/)
    }
    assert.equal(existsSync(join(cwd, '.lidar')), false, 'a refused command creates nothing')
  })

  it('a refused record exits non-zero and writes nothing', () => {
    seed()
    const before = readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8')
    for (const args of [
      ['record', 'ours', 'cart-expiry', 'have'],
      ['record', 'ours', 'cart-expiry', 'have', '--evidence', 'src/nope.ts'],
      ['record', 'ours', 'no-such-feature', 'missing'],
      ['record', 'theirs', 'cart-expiry', 'acme', 'have', '--evidence', 'https://acme.example/x'],
      ['record', 'theirs', 'cart-expiry', 'globex', 'missing', '--evidence', 'https://g.example'],
      ['record', 'sideways', 'cart-expiry', 'have']
    ]) {
      assert.equal(lidar(...args).status, 1, args.join(' '))
    }
    assert.equal(readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8'), before)
  })
})

describe('competitor add', () => {
  it('refuses the id "ours", which the report uses for our own side, and writes nothing', () => {
    seed()
    const before = readFileSync(join(cwd, '.lidar', 'competitors.json'), 'utf8')
    const r = lidar('competitor', 'add', 'ours', '--name', 'Ours', '--url', 'https://ours.example', '--why', 'same buyers')
    assert.equal(r.status, 1)
    assert.match(r.stderr, /competitor id "ours" is reserved/)
    assert.equal(readFileSync(join(cwd, '.lidar', 'competitors.json'), 'utf8'), before)
  })
})

describe('init', () => {
  it('creates two empty files and says nothing is tracked yet', () => {
    const r = lidar('init')
    assert.equal(r.status, 0)
    assert.deepEqual(readJson('competitors.json'), { version: 1, competitors: [] })
    assert.deepEqual(readJson('features.json'), { version: 1, features: [] })
    assert.match(r.stdout, /Nothing is tracked until the user approves/)
  })

  it('run again, it keeps what is there', () => {
    seed()
    assert.equal(lidar('init').status, 0)
    assert.equal(readJson('competitors.json').competitors.length, 1)
    assert.equal(readJson('features.json').features.length, 1)
  })

  it('stops on a corrupt file instead of replacing it', () => {
    seed()
    writeFileSync(join(cwd, '.lidar', 'features.json'), '{ broken')
    const r = lidar('init')
    assert.equal(r.status, 1)
    assert.match(r.stderr, /is corrupt/)
    assert.equal(readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8'), '{ broken')
  })
})
