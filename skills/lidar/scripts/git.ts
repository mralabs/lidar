/**
 * The only place lidar spawns a process.
 *
 * core/ never imports this: it sees the GitInfo interface, and the CLI
 * hands it the object built here. git is best-effort. No git, no repo or
 * a hung call all answer null, and the plan then lists every row on our
 * side instead of pretending it knows what changed.
 */

import { execFileSync } from 'node:child_process'
import type { GitInfo } from './core/index.ts'

/** Runs git and returns stdout, or null when the call failed */
export type GitRunner = (args: string[]) => string | null

export function defaultRunner(cwd: string): GitRunner {
  return (args: string[]): string | null => {
    try {
      return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        timeout: 10_000,
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore']
      })
    } catch {
      return null
    }
  }
}

function lines(out: string): string[] {
  return out.split('\n').filter(line => line !== '')
}

/**
 * Build the GitInfo for `cwd`, or null when it is not inside a work tree.
 * The runner is a parameter so tests can fake every branch without
 * spawning anything.
 */
export function createGitInfo(cwd: string, run: GitRunner = defaultRunner(cwd)): GitInfo | null {
  const inside = run(['rev-parse', '--is-inside-work-tree'])
  if (inside === null || inside.trim() !== 'true') return null

  const knows = (ref: string): boolean => run(['cat-file', '-e', `${ref}^{commit}`]) !== null

  return {
    knows,

    head(): string | null {
      const out = run(['rev-parse', '--verify', 'HEAD'])
      return out === null ? null : out.trim()
    },

    changedSince(commit: string): string[] | null {
      // A commit that was rebased away, or that a shallow clone never had,
      // is "unknown", which is a different answer from "nothing changed".
      if (!knows(commit)) return null
      // --no-renames: a moved file must show up under its OLD path too, or
      // a row whose evidence was renamed would look untouched.
      // --relative: evidence paths are relative to where lidar runs.
      const tracked = run(['diff', '--name-only', '--no-renames', '--relative', commit, '--'])
      const untracked = run(['ls-files', '--others', '--exclude-standard'])
      if (tracked === null || untracked === null) return null
      return [...new Set([...lines(tracked), ...lines(untracked)])]
    },

    show(ref: string, path: string): string | null {
      // "./" makes the path relative to cwd instead of the repo root.
      return run(['show', `${ref}:./${path}`])
    }
  }
}
