/** What the commands print. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { lidar, lidarOnTerminal, readJson, seed } from './cli-repo.ts'

describe('output an agent reads', () => {
  it('report names each unknown cell with its competitor and reason, each reason once', () => {
    seed()
    assert.equal(lidar('feature', 'add', 'gift-wrap', '--name', 'Gift wrapping').status, 0)
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'unknown', '--note', 'generated code').status, 0)
    assert.equal(lidar('record', 'theirs', 'cart-expiry', 'acme', 'unknown', '--note', 'behind a login').status, 0)
    assert.equal(lidar('record', 'theirs', 'gift-wrap', 'acme', 'unknown', '--note', 'behind a login').status, 0)
    const r = lidar('report')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\n {2}ours: generated code\n {6}cart-expiry\n {2}acme: behind a login\n {6}cart-expiry, gift-wrap\n/)
    const json = JSON.parse(lidar('report', '--json').stdout)
    assert.deepEqual(json.unknowns[0].unknownCells, [{ note: 'generated code' }, { competitor: 'acme', note: 'behind a login' }])
  })

  it('report keeps every line of a multi-line note indented, and the stored note as it was', () => {
    seed()
    const note = 'behind a login\nasked for a phone number'
    assert.equal(lidar('record', 'theirs', 'cart-expiry', 'acme', 'unknown', '--note', note).status, 0)
    const r = lidar('report')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\n {2}acme: behind a login\n {4}asked for a phone number\n {6}cart-expiry\n/)
    assert.equal(readJson('features.json').features[0].theirs.acme.note, note)
  })

  it('report keeps a CRLF note with a blank line indented on every line', () => {
    seed()
    const note = 'behind a login\r\n\r\nasked for a phone number'
    assert.equal(lidar('record', 'theirs', 'cart-expiry', 'acme', 'unknown', '--note', note).status, 0)
    const r = lidar('report')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\n {2}acme: behind a login\n {4}\n {4}asked for a phone number\n {6}cart-expiry\n/)
    assert.doesNotMatch(r.stdout, /\r/)
  })

  it('competitor list keeps every line of a multi-line why indented, and the stored why as it was', () => {
    seed()
    const why = 'line one\nline two'
    assert.equal(lidar('competitor', 'add', 'beta', '--name', 'Beta', '--url', 'https://beta.example', '--why', why).status, 0)
    const r = lidar('competitor', 'list')
    assert.equal(r.status, 0)
    assert.match(r.stdout, /\nbeta {2}Beta {2}https:\/\/beta\.example\n {4}line one\n {4}line two\n$/)
    assert.equal(readJson('competitors.json').competitors[1].why, why)
  })

  it('prints no colour codes into a pipe, on stdout or stderr', () => {
    seed()
    const ok = lidar('report')
    const refused = lidar('record', 'ours', 'cart-expiry', 'have')
    assert.equal(refused.status, 1)
    assert.ok(ok.stdout.length > 0 && refused.stderr.length > 0)
    assert.doesNotMatch(ok.stdout + refused.stderr, /\x1b\[/)
  })

  it('colours a terminal, on stdout and stderr, unless NO_COLOR is set', () => {
    seed()
    const ok = lidarOnTerminal({}, 'report')
    const refused = lidarOnTerminal({}, 'record', 'ours', 'cart-expiry', 'have')
    assert.equal(ok.status, 0)
    assert.equal(refused.status, 1)
    assert.match(ok.stdout, /\x1b\[34mGaps \(0\).*\x1b\[0m\n/)
    assert.match(refused.stderr, /^\x1b\[31m.*\x1b\[0m\n$/)

    const plain = lidarOnTerminal({ NO_COLOR: '1' }, 'report')
    const plainRefused = lidarOnTerminal({ NO_COLOR: '1' }, 'record', 'ours', 'cart-expiry', 'have')
    assert.match(plain.stdout, /\nGaps \(0\)/)
    assert.match(plainRefused.stderr, /needs at least one --evidence/)
    assert.doesNotMatch(plain.stdout + plainRefused.stderr, /\x1b\[/)
  })
})
