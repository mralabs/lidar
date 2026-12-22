/**
 * What the cli-*.test.ts files share: the real CLI entry point in a
 * throwaway repo, one per test. Importing it registers the hooks that make
 * and remove that repo. The CLI tests are several files because node runs
 * files at the same time (at most one fewer than the cores) and the tests
 * inside one file after each other.
 */

import { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const CLI = join(ROOT, 'skills', 'lidar', 'scripts', 'lidar.js')

/** The temp dir of the running test; each test file is its own process, so it is never shared */
export let cwd: string

export function lidar(...args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' })
}

/**
 * The CLI as if it ran on a terminal. node has no pty of its own, so a
 * preload marks the two pipes as TTYs before the CLI reads them.
 */
export function lidarOnTerminal(extraEnv: Record<string, string>, ...args: string[]) {
  const preload = 'data:text/javascript,process.stdout.isTTY=process.stderr.isTTY=true'
  const { NO_COLOR: _, ...env } = process.env
  return spawnSync(process.execPath, ['--import', preload, CLI, ...args], { cwd, encoding: 'utf8', env: { ...env, ...extraEnv } })
}

export function git(...args: string[]) {
  const result = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=test', ...args], { cwd, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

export function commitAll(message: string): void {
  git('add', '-A')
  git('commit', '-q', '-m', message)
}

export const readJson = (name: string) => JSON.parse(readFileSync(join(cwd, '.lidar', name), 'utf8'))

/** A repo with one source file, one competitor and one feature */
export function seed(): void {
  git('init', '-q', '-b', 'main')
  mkdirSync(join(cwd, 'src'))
  writeFileSync(join(cwd, 'src', 'cart.ts'), 'export const cart = 1\n')
  commitAll('init')
  assert.equal(lidar('init').status, 0)
  assert.equal(lidar('competitor', 'add', 'acme', '--name', 'Acme', '--url', 'https://acme.example', '--why', 'same buyers').status, 0)
  assert.equal(lidar('feature', 'add', 'cart-expiry', '--name', 'Cart reservation expires').status, 0)
}

beforeEach(() => { cwd = mkdtempSync(join(tmpdir(), 'lidar-cli-')) })
afterEach(() => { rmSync(cwd, { recursive: true, force: true }) })

/** Both files of .lidar/, as text */
export const state = () => ['competitors.json', 'features.json'].map(f => readFileSync(join(cwd, '.lidar', f), 'utf8'))

/** Runs a command that must succeed, and returns what it printed */
export const ok = (...args: string[]) => {
  const r = lidar(...args)
  assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`)
  return r.stdout
}

/** acme and globex; csv in export, refunds in billing; acme has both, globex has refunds only */
export function seedAreas(): void {
  seed()
  ok('feature', 'remove', 'cart-expiry')
  ok('competitor', 'add', 'globex', '--name', 'Globex', '--url', 'https://globex.example', '--why', 'same buyers')
  ok('feature', 'add', 'csv', '--name', 'CSV export', '--area', 'export')
  ok('feature', 'add', 'refunds', '--name', 'Refunds', '--area', 'billing')
  const have = (feature: string, competitor: string) => ({ feature, competitor, status: 'have', evidence: [`https://${competitor}.example`], basis: 'seen' })
  writeFileSync(join(cwd, 'cells.json'), JSON.stringify([
    { feature: 'csv', status: 'missing' },
    { feature: 'refunds', status: 'missing' },
    have('csv', 'acme'),
    have('refunds', 'acme'),
    have('refunds', 'globex'),
    { feature: 'csv', competitor: 'globex', status: 'missing', evidence: ['https://globex.example'] }
  ]))
  ok('record', '--from', 'cells.json')
  commitAll('lidar state')
}
