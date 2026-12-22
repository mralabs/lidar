/**
 * git.ts against a fake runner: every branch, nothing spawned.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createGitInfo } from '../skills/lidar/scripts/git.ts'
import type { GitRunner } from '../skills/lidar/scripts/git.ts'

/** Answers by the joined argument list; anything not listed fails like git would */
function runner(answers: Record<string, string>, calls: string[] = []): GitRunner {
  return args => {
    const key = args.join(' ')
    calls.push(key)
    return key in answers ? answers[key] : null
  }
}

const INSIDE = { 'rev-parse --is-inside-work-tree': 'true\n' }

describe('createGitInfo', () => {
  it('is null outside a work tree, when git is missing, or in a bare repo', () => {
    assert.equal(createGitInfo('/x', runner({})), null)
    assert.equal(createGitInfo('/x', runner({ 'rev-parse --is-inside-work-tree': 'false\n' })), null)
  })

  it('head is the trimmed commit, or null in a repo with no commits', () => {
    assert.equal(createGitInfo('/x', runner({ ...INSIDE, 'rev-parse --verify HEAD': 'abc123\n' }))?.head(), 'abc123')
    assert.equal(createGitInfo('/x', runner(INSIDE))?.head(), null)
  })

  it('changedSince joins tracked changes and untracked files', () => {
    const git = createGitInfo(
      '/x',
      runner({
        ...INSIDE,
        'cat-file -e c1^{commit}': '',
        'diff --name-only --no-renames --relative c1 --': 'src/a.ts\nsrc/b.ts\n',
        'ls-files --others --exclude-standard': 'src/new.ts\nsrc/a.ts\n'
      })
    )
    assert.deepEqual(git?.changedSince('c1'), ['src/a.ts', 'src/b.ts', 'src/new.ts'])
  })

  it('asks git not to follow renames, so a moved file shows under its old path', () => {
    const calls: string[] = []
    const git = createGitInfo(
      '/x',
      runner({ ...INSIDE, 'cat-file -e c1^{commit}': '', 'diff --name-only --no-renames --relative c1 --': '', 'ls-files --others --exclude-standard': '' }, calls)
    )
    assert.deepEqual(git?.changedSince('c1'), [])
    assert.ok(calls.some(c => c.includes('--no-renames')))
  })

  it('changedSince is null for a commit git does not know, never an empty list', () => {
    const git = createGitInfo('/x', runner({ ...INSIDE, 'diff --name-only --no-renames --relative gone --': '', 'ls-files --others --exclude-standard': '' }))
    assert.equal(git?.changedSince('gone'), null)
  })

  it('changedSince is null when either listing fails', () => {
    const git = createGitInfo('/x', runner({ ...INSIDE, 'cat-file -e c1^{commit}': '', 'ls-files --others --exclude-standard': '' }))
    assert.equal(git?.changedSince('c1'), null)
  })

  it('show reads a path relative to where lidar runs, and is null when absent', () => {
    const git = createGitInfo('/x', runner({ ...INSIDE, 'show HEAD:./.lidar/features.json': '{"features":[]}' }))
    assert.equal(git?.show('HEAD', '.lidar/features.json'), '{"features":[]}')
    assert.equal(git?.show('v1', '.lidar/features.json'), null)
  })
})
