/** Direct and indirect competitors: the commands, the file version, and what the report says. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { commitAll, cwd, lidar, ok, readJson, seed, seedAreas, state } from './cli-repo.ts'

const TODAY = /^\d{4}-\d{2}-\d{2}$/
const NOBODY_LOOKED = /Nobody has looked for indirect competitors here .*\/lidar discover does\n$/
const add = (id: string, ...rest: string[]) =>
  ['competitor', 'add', id, '--name', id, '--url', `https://${id}.example`, '--why', 'the same job', ...rest]
const list = () => readJson('competitors.json')
const groupOf = (id: string) => list().competitors.find((c: { id: string }) => c.id === id).group

describe('groups of competitors', () => {
  it('writes version 2 exactly while a competitor is indirect', () => {
    seed()
    assert.deepEqual([list().version, groupOf('acme')], [1, undefined])
    ok('competitor', 'searched', 'indirect')
    assert.equal(list().version, 1)
    ok(...add('globex', '--group', 'direct'))
    assert.deepEqual([list().version, groupOf('globex')], [1, 'direct'])

    assert.match(ok(...add('initech', '--group', 'indirect')), /Tracking initech \(initech\), indirect/)
    assert.deepEqual([list().version, groupOf('initech')], [2, 'indirect'])
    ok('competitor', 'group', 'initech', 'direct')
    assert.equal(list().version, 1)
    ok('competitor', 'group', 'initech', 'indirect')
    assert.equal(list().version, 2)
    ok('competitor', 'remove', 'initech')
    assert.equal(list().version, 1)
    assert.match(list().indirectSearchedAt, TODAY)
    assert.equal(readJson('features.json').version, 1)
  })

  it('keeps both fields through every command that saves the list', () => {
    seedAreas()
    ok('competitor', 'searched', 'indirect')
    ok('competitor', 'group', 'globex', 'indirect')
    ok('init')
    ok('competitor', 'areas', 'globex', 'billing')
    ok('competitor', 'areas', 'globex', '--all')
    ok(...add('initech'))
    ok('competitor', 'remove', 'initech')
    assert.equal(groupOf('globex'), 'indirect')
    assert.match(list().indirectSearchedAt, TODAY)
    commitAll('groups')
    assert.match(ok('diff'), /New gaps \(0\)/)
  })

  it('refuses a wrong group or search, and writes nothing', () => {
    seed()
    const before = state()
    for (const [args, message] of [
      [add('globex', '--group', 'rival'), /group "rival" is not one of: direct, indirect/],
      [['competitor', 'group', 'acme', 'rival'], /group "rival" is not one of: direct, indirect/],
      [['competitor', 'group', 'nope', 'direct'], /not tracked/],
      [['competitor', 'group', 'acme'], /^Usage: /],
      [['competitor', 'group', 'acme', 'direct', 'indirect'], /^Usage: /],
      [['competitor', 'searched'], /^Usage: /],
      [['competitor', 'searched', 'direct'], /^Usage: /],
      [['competitor', 'remove', 'acme', '--group', 'direct'], /--group is only for "competitor add"/]
    ] as [string[], RegExp][]) {
      const r = lidar(...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, message)
    }
    assert.deepEqual(state(), before)
  })

  it('refuses a hand-written date that is none, and leaves the file alone', () => {
    seed()
    writeFileSync(join(cwd, '.lidar', 'competitors.json'), JSON.stringify({ ...list(), indirectSearchedAt: 'yesterday' }))
    const before = state()
    for (const args of [['report'], ['competitor', 'searched', 'indirect']]) {
      const r = lidar(...args)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /competitors\.json: indirectSearchedAt "yesterday" is not a YYYY-MM-DD date/)
    }
    assert.deepEqual(state(), before)
  })

  it('prints the group where it is known', () => {
    seed()
    assert.doesNotMatch(ok('competitor', 'list') + ok('report', '--competitor', 'acme'), /group:/)
    ok('competitor', 'group', 'acme', 'indirect')
    assert.match(ok('competitor', 'list'), /\n {4}group: indirect\n/)
    assert.match(ok('report', '--competitor', 'acme'), /\n {4}group: indirect\n/)
    assert.equal(JSON.parse(ok('plan', '--json')).competitors[0].group, 'indirect')
  })

  it('says that nobody has looked, until somebody has', () => {
    seed()
    assert.match(ok('report'), NOBODY_LOOKED)
    assert.equal(JSON.parse(ok('report', '--json')).indirectSearchedAt, null)
    ok('competitor', 'searched', 'indirect')
    assert.doesNotMatch(ok('report'), /Nobody has looked/)
    assert.match(JSON.parse(ok('report', '--json')).indirectSearchedAt, TODAY)
  })

  it('counts the same whatever the groups are', () => {
    seedAreas()
    const before = ok('report')
    ok('competitor', 'group', 'acme', 'indirect')
    assert.equal(ok('report'), before)
    ok('competitor', 'group', 'acme', 'direct')
    ok('competitor', 'group', 'globex', 'indirect')
    assert.equal(ok('report'), before)
  })
})
