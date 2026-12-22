/** `diff` and the ref it compares against */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { commitAll, cwd, git, lidar, ok, seed } from './cli-repo.ts'

const FIRST_RUN = /No matrix committed at (\S+): everything below is new\./

describe('diff --since', () => {
  it('fails on a ref git cannot resolve, and names it', () => {
    seed()
    commitAll('lidar state')
    for (const flags of [[], ['--json']]) {
      const r = lidar('diff', '--since', 'nope', ...flags)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /--since nope: git knows no commit by that name/)
      assert.equal(r.stdout, '')
    }
  })

  it('a ref that exists but has no matrix reads as a first run', () => {
    seed()
    commitAll('lidar state')
    assert.match(ok('diff', '--since', 'HEAD~1'), FIRST_RUN)
    assert.equal(JSON.parse(ok('diff', '--since', 'HEAD~1', '--json')).hadBaseline, false)
  })

  it('the default HEAD in a repo without a commit reads as a first run', () => {
    git('init', '-q', '-b', 'main')
    ok('init')
    assert.match(ok('diff'), FIRST_RUN)
    assert.equal(JSON.parse(ok('diff', '--json')).hadBaseline, false)
  })

  it('without git the message is about git, not about the ref', () => {
    ok('init')
    const r = lidar('diff', '--since', 'nope')
    assert.equal(r.status, 1, cwd)
    assert.match(r.stderr, /this is not a git repo, or git could not run/)
  })
})
