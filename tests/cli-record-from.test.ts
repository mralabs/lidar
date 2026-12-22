/** `record --from`: many cells at once. */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CLI, cwd, lidar, readJson, seed } from './cli-repo.ts'

describe('record --from', () => {
  const matrix = () => readFileSync(join(cwd, '.lidar', 'features.json'), 'utf8')
  const lidarWithStdin = (input: string, ...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', input })
  const cells = [
    { feature: 'cart-expiry', competitor: 'acme', status: 'have', evidence: ['https://acme.example/cart'], basis: 'seen', note: 'help page' },
    { feature: 'cart-expiry', status: 'partial', evidence: ['src/cart.ts'], note: 'no expiry job' }
  ]

  it('writes the same features.json as the single form, from a file and from stdin, and prints the count per side', () => {
    seed()
    const empty = matrix()
    assert.equal(lidar('record', 'theirs', 'cart-expiry', 'acme', 'have', '--evidence', 'https://acme.example/cart', '--basis', 'seen', '--note', 'help page').status, 0)
    assert.equal(lidar('record', 'ours', 'cart-expiry', 'partial', '--evidence', 'src/cart.ts', '--note', 'no expiry job').status, 0)
    const single = matrix()
    assert.notEqual(single, empty)

    writeFileSync(join(cwd, 'cells.json'), JSON.stringify(cells))
    for (const run of [() => lidar('record', '--from', 'cells.json'), () => lidarWithStdin(JSON.stringify(cells), 'record', '--from', '-')]) {
      writeFileSync(join(cwd, '.lidar', 'features.json'), empty)
      const r = run()
      assert.equal(r.status, 0, r.stderr)
      assert.equal(r.stdout, 'Recorded 1 on our side, 1 on the competitor side\n')
      assert.equal(matrix(), single)
    }
  })

  it('with two bad cells names both, exits 1 and leaves the file byte-identical', () => {
    seed()
    const before = matrix()
    const bad = [cells[0], { feature: 'nope', status: 'missing' }, { ...cells[1], evidence: ['src/gone.ts'] }]
    const r = lidarWithStdin(JSON.stringify(bad), 'record', '--from', '-')
    assert.equal(r.status, 1)
    assert.equal(r.stdout, '')
    assert.match(r.stderr, /2 of 3 cells refused/)
    assert.match(r.stderr, /\n {2}\[1\] feature "nope", ours: feature "nope" does not exist/)
    assert.match(r.stderr, /\n {2}\[2\] feature "cart-expiry", ours: evidence not found in this repo: src\/gone\.ts/)
    assert.equal(matrix(), before)
  })

  it('keeps a row added while it waits for stdin', async () => {
    seed()
    const child = spawn(process.execPath, [CLI, 'record', '--from', '-'], { cwd, stdio: ['pipe', 'ignore', 'ignore'] })
    const exit = new Promise(resolve => child.on('exit', resolve))
    // Time to start and reach the read. Too short hides the bug, it never fails good code.
    await new Promise(resolve => setTimeout(resolve, 1000))
    assert.equal(lidar('feature', 'add', 'gift-wrap', '--name', 'Gift wrapping').status, 0)
    child.stdin.end(JSON.stringify(cells))
    assert.equal(await exit, 0)
    const [cart, gift] = readJson('features.json').features
    assert.equal(cart.ours.status, 'partial')
    assert.equal(gift.id, 'gift-wrap')
  })

  it('refuses a side, a flag of the single form, a second file and a file that is not there', () => {
    seed()
    writeFileSync(join(cwd, 'cells.json'), JSON.stringify(cells))
    const before = matrix()
    for (const [args, message] of [
      [['ours'], /without a side/],
      [['theirs', 'cart-expiry', 'acme', 'have'], /without a side/],
      [['--evidence', 'src/cart.ts'], /without a side, --evidence/],
      [['--note', 'x'], /without a side, --evidence, --note/],
      [['--basis', 'seen'], /without a side, --evidence, --note or --basis/],
      [['--from', 'cells.json'], /takes one file/]
    ] as [string[], RegExp][]) {
      const r = lidar('record', '--from', 'cells.json', ...args)
      assert.equal(r.status, 1, args.join(' '))
      assert.match(r.stderr, message)
    }
    const gone = lidar('record', '--from', 'gone.json')
    assert.equal(gone.status, 1)
    assert.match(gone.stderr, /gone\.json/)
    assert.equal(matrix(), before)
  })

  it('outside git, says our rows cannot be pinned, and only when there are some', () => {
    lidar('init')
    lidar('competitor', 'add', 'acme', '--name', 'Acme', '--url', 'https://acme.example', '--why', 'same buyers')
    lidar('feature', 'add', 'cart-expiry', '--name', 'Cart reservation expires')
    const theirs = lidarWithStdin(JSON.stringify([cells[0]]), 'record', '--from', '-')
    assert.equal(theirs.status, 0)
    assert.doesNotMatch(theirs.stdout, /No git commit/)
    const ours = lidarWithStdin('[{"feature": "cart-expiry", "status": "missing"}]', 'record', '--from', '-')
    assert.equal(ours.status, 0)
    assert.match(ours.stdout, /No git commit to pin our side to/)
  })
})
