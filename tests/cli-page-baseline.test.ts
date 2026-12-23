/**
 * page on the CLI, by what git and .lidar/ hold: a commit in between, a
 * first run, no git, nothing to show.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { commitAll, cwd, ok, seedAreas } from './cli-repo.ts'
import { NOTHING_CHANGED, page, prose, reports, written } from './cli-page-run.ts'

describe('CLI: page and the committed matrix', () => {
  it('shows the change after .lidar/ was committed, once --since names the commit before it', () => {
    seedAreas()
    ok('record', 'theirs', 'csv', 'globex', 'have', '--evidence', 'https://globex.example', '--basis', 'seen')
    commitAll('second run')
    const changed = { changed: { items: [{ feature: 'csv', competitor: 'globex', text: 'Globex shipped it' }] } }
    assert.match(page(prose(changed)).stderr, /did not change at globex .*--since/)
    assert.match(page(prose()).stderr, /changed is required.*--since/)
    assert.equal(reports(), null)

    const r = page(prose(changed), '--since', 'HEAD~1')
    assert.equal(r.status, 0, r.stderr)
    const card = /<ul class="ch">.*?<\/ul>/s.exec(written(r.stdout))![0]
    assert.deepEqual([...card.matchAll(/class="t them (\w+)"/g)].map(m => m[1]), ['none', 'have'])
    assert.match(page(prose(changed), '--since', 'nope').stderr, /git knows no commit by that name/)
  })

  it('makes a page on a first run and without git', () => {
    seedAreas()
    rmSync(join(cwd, '.git'), { recursive: true })
    const without = page(prose({ changed: { note: 'What changed is unknown.' } }))
    assert.equal(without.status, 0, without.stderr)
    assert.match(written(without.stdout), /What changed is unknown\./)
    assert.match(page(prose(NOTHING_CHANGED), '--since', 'HEAD').stderr, /--since HEAD: .*out of reach/)

    spawnSync('git', ['init', '-q'], { cwd })
    const first = page(prose())
    assert.equal(first.status, 0, first.stderr)
    assert.doesNotMatch(written(first.stdout), /What changed since/)
  })

  it('says that there is nothing to show', () => {
    const early = page(prose())
    assert.equal(early.status, 1)
    assert.match(early.stderr, /init/)
    ok('init')
    assert.match(page(prose()).stderr, /no competitor is tracked, so there is nothing to show/)
    ok('competitor', 'add', 'acme', '--name', 'Acme', '--url', 'https://acme.example', '--why', 'same buyers')
    const r = page(prose())
    assert.equal(r.status, 1)
    assert.match(r.stderr, /the matrix has no feature, so there is nothing to show/)
    assert.equal(reports(), null)
  })
})
