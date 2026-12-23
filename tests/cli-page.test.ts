/**
 * page on the CLI: the file it writes, and that a refusal leaves nothing behind.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd, lidar, ok, seedAreas, state } from './cli-repo.ts'
import { NOTHING_CHANGED, page, prose, reports, written } from './cli-page-run.ts'

describe('CLI: page', () => {
  it('writes a page and prints its path, and never overwrites one', () => {
    seedAreas()
    const paths = [1, 2, 3].map(i => {
      const r = page(prose({ ...NOTHING_CHANGED, result: `Run ${i}.` }))
      assert.equal(r.status, 0, r.stderr)
      return r.stdout.trim()
    })
    const day = /^\.lidar\/reports\/(\d{4}-\d{2}-\d{2})\.html$/.exec(paths[0])?.[1]
    assert.ok(day, paths[0])
    assert.deepEqual(paths.slice(1), [`.lidar/reports/${day}-2.html`, `.lidar/reports/${day}-3.html`])
    paths.forEach((path, i) => assert.match(written(path), new RegExp(`<p>Run ${i + 1}\\.</p>`)))
  })

  it('reads a file too, and leaves the two state files alone', () => {
    seedAreas()
    const before = state()
    writeFileSync(join(cwd, 'prose.json'), JSON.stringify(prose(NOTHING_CHANGED)))
    ok('page', '--from', 'prose.json')
    assert.deepEqual(state(), before)
  })

  it('names every problem, exits 1 and leaves no file and no folder', () => {
    seedAreas()
    const r = page(prose({ limits: undefined, links: [] }))
    assert.equal(r.status, 1)
    assert.match(r.stderr, /stdin has 3 problems/)
    assert.match(r.stderr, /unknown field "links"[\s\S]*changed is required[\s\S]*limits is required/)
    assert.equal(r.stdout, '')
    assert.equal(reports(), null)
  })

  it('prints the labels, and names the ones left in English', () => {
    seedAreas()
    const labels = JSON.parse(ok('page', '--labels'))
    assert.equal(labels.you, 'You')
    const all = page(prose({ ...NOTHING_CHANGED, lang: 'tr', labels }))
    assert.doesNotMatch(all.stdout, /left in English/)
    delete labels.you
    assert.match(page(prose({ ...NOTHING_CHANGED, lang: 'tr', labels })).stdout, /1 label not passed, left in English: you/)
  })

  it('is in the help, and says how it is used', () => {
    assert.match(ok('help'), /page --from <file> \[--since <ref>\]/)
    mkdirSync(join(cwd, '.lidar'))
    assert.match(lidar('page').stderr, /Usage: .* page --from/)
    assert.match(lidar('page', '--labels', '--from', 'x').stderr, /takes no other flag/)
  })
})
