/**
 * What the cli-page*.test.ts files share: prose that fits seedAreas(), and
 * the command with it on stdin.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CLI, cwd } from './cli-repo.ts'

/** The files in .lidar/reports/, or null when there is no such folder */
export const reports = () => (existsSync(join(cwd, '.lidar', 'reports')) ? readdirSync(join(cwd, '.lidar', 'reports')).sort() : null)
export const written = (stdout: string) => readFileSync(join(cwd, stdout.trim()), 'utf8')

/** Both rows of seedAreas() are gaps; globex has refunds only */
export const prose = (extra: object = {}) => ({
  project: 'shop',
  lang: 'en',
  result: 'Behind on both.',
  competitors: [{ id: 'acme', line: 'A shop.', points: [{ feature: 'csv', they: 'A file', you: 'None', user: 'Copies' }] }],
  limits: 'Read from their own pages.',
  wontAdd: [],
  add: [{ feature: 'csv', why: 'Asked for', where: '`src/cart.ts`' }],
  ...extra
})
export const page = (text: object, ...args: string[]) =>
  spawnSync(process.execPath, [CLI, 'page', '--from', '-', ...args], { cwd, encoding: 'utf8', input: JSON.stringify(text) })
export const NOTHING_CHANGED = { changed: { note: 'Nothing changed.' } }
