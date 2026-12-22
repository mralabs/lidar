/** What is refused in an argument and in a hand-edited .lidar/. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd, lidar, readJson, seed } from './cli-repo.ts'

describe('a line break in a name, an area or a URL', () => {
  const files = () => ['competitors.json', 'features.json'].map(f => readFileSync(join(cwd, '.lidar', f), 'utf8'))

  it('is refused by every command that takes one, naming the field, and nothing is written', () => {
    seed()
    const before = files()
    for (const br of ['\n', '\r']) {
      for (const [field, args] of [
        ['--name', ['competitor', 'add', 'beta', '--name', `B${br}name`, '--url', 'https://g.example/', '--why', 'x']],
        ['--url', ['competitor', 'add', 'beta', '--name', 'B', '--url', `https://g.example/${br}second`, '--why', 'x']],
        ['--name', ['feature', 'add', 'x', '--name', `X${br}second`]],
        ['--area', ['feature', 'add', 'x', '--name', 'X', '--area', `A${br}area`]],
        ['evidence', ['record', 'theirs', 'cart-expiry', 'acme', 'have', '--basis', 'seen', '--evidence', `https://g.example/${br}second`]]
      ] as [string, string[]][]) {
        const r = lidar(...args)
        assert.equal(r.status, 1, JSON.stringify(args))
        assert.ok(r.stderr.startsWith(`${field} "`), r.stderr)
        assert.match(r.stderr, /has a line break/)
      }
    }
    assert.deepEqual(files(), before)
  })

  it('is refused in a hand-edited file, which is left as it was', () => {
    seed()
    const [competitors, features] = files()
    const list = JSON.parse(competitors)
    list.competitors[0].url = 'https://acme.example/\nsecond'
    writeFileSync(join(cwd, '.lidar', 'competitors.json'), JSON.stringify(list))
    const matrix = JSON.parse(features)
    matrix.features[0].name = 'Cart\nsecond'
    writeFileSync(join(cwd, '.lidar', 'features.json'), JSON.stringify(matrix))
    const edited = files()
    for (const args of [
      ['init'],
      ['competitor', 'list'],
      ['competitor', 'add', 'beta', '--name', 'Beta', '--url', 'https://beta.example', '--why', 'x'],
      ['feature', 'list'],
      ['feature', 'add', 'x', '--name', 'X'],
      ['record', 'ours', 'cart-expiry', 'missing'],
      ['report']
    ]) {
      const r = lidar(...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, /has a line break/, args.join(' '))
    }
    assert.deepEqual(files(), edited)
  })
})

describe('a hand-edited .lidar/', () => {
  it('with a competitor called "ours" is refused by every command that reads the list, and left as it was', () => {
    seed()
    const list = readJson('competitors.json')
    list.competitors[0].id = 'ours'
    const edited = JSON.stringify(list)
    writeFileSync(join(cwd, '.lidar', 'competitors.json'), edited)
    const features = readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8')
    for (const args of [
      ['init'],
      ['competitor', 'list'],
      ['competitor', 'add', 'globex', '--name', 'Globex', '--url', 'https://globex.example', '--why', 'same buyers'],
      ['competitor', 'remove', 'ours'],
      ['record', 'theirs', 'cart-expiry', 'ours', 'unknown', '--note', 'behind a login'],
      ['plan'],
      ['report']
    ]) {
      const r = lidar(...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, /competitor id "ours" is reserved/, args.join(' '))
    }
    assert.equal(readFileSync(join(cwd, '.lidar', 'competitors.json'), 'utf8'), edited)
    assert.equal(readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8'), features)
  })
})
