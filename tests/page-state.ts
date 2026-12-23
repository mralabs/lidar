/**
 * A state holding every kind of row, written as one letter per product, and
 * prose that fits it. For the page tests in core and on the CLI.
 */

import type { CompetitorsFile, Feature, FeaturesFile, OursCell, TheirsCell } from '../skills/lidar/scripts/core/index.ts'

export const TODAY = '2026-12-01'

const STATUS = { h: 'have', p: 'partial', m: 'missing', u: 'unknown' } as const
type Letter = keyof typeof STATUS

export function oursCell(letter: string): OursCell | null {
  if (letter === '-') return null
  const status = STATUS[letter as Letter]
  const evidence = status === 'have' || status === 'partial' ? ['src/cli.ts'] : []
  return { status, evidence, note: `our note, ${status}`, checkedAt: TODAY, commit: null }
}

export function theirCell(letter: string, competitor: string): TheirsCell | null {
  if (letter === '-') return null
  const status = STATUS[letter as Letter]
  const cell: TheirsCell = { status, evidence: [`https://${competitor}.example/docs`], note: `${competitor} note, ${status}`, checkedAt: TODAY }
  if (status === 'have' || status === 'partial') cell.basis = 'seen'
  return cell
}

/** `letters`: our side, then each competitor. h has, p part, m missing, u unknown, - no cell */
export function row(id: string, area: string | undefined, letters: string, ids: string[]): Feature {
  const theirs: Record<string, TheirsCell> = {}
  ids.forEach((competitor, i) => {
    const cell = theirCell(letters[i + 1], competitor)
    if (cell) theirs[competitor] = cell
  })
  return { id, name: `Name of ${id}`, ...(area ? { area } : {}), addedAt: TODAY, ours: oursCell(letters[0]), theirs }
}

const IDS = ['sedgepad', 'fernleaf', 'marshlight']

export function everyKind(): { features: FeaturesFile; competitors: CompetitorsFile } {
  const add = (id: string, area: string | undefined, letters: string) => row(id, area, letters, IDS)
  return {
    competitors: {
      version: 1,
      competitors: [
        { id: 'sedgepad', name: 'Sedgepad', url: 'https://sedgepad.example', why: 'local notes', addedAt: TODAY },
        { id: 'fernleaf', name: 'Fernleaf', url: 'https://fernleaf.example', why: 'an app with an editor', addedAt: TODAY },
        // Compared in one area, so "Export" rows do not count for it.
        { id: 'marshlight', name: 'Marshlight', url: 'https://marshlight.example', why: 'finished app', areas: ['Search'], addedAt: TODAY }
      ]
    },
    features: {
      version: 1,
      features: [
        add('gap-all', 'Search', 'mhhp'),
        add('gap-one', 'Search', 'mhmm'),
        add('gap-part', 'Export', 'pmh-'),
        add('shared', 'Search', 'hhmu'),
        add('edge', 'Search', 'hmmm'),
        add('edge-unsure', 'Search', 'hmu-'),
        add('cannot-tell', 'Search', 'umhm'),
        add('page-down', 'Export', 'mum-'),
        add('not-looked', 'Export', 'm-m-'),
        add('ours-not-looked', undefined, '-hmm'),
        add('part-alone', 'Export', 'pmm-'),
        add('nobody', undefined, 'mmmm')
      ]
    }
  }
}

/** Prose without a `changed`, as on a first run */
export function prose(): Record<string, any> {
  return {
    project: 'notebracken',
    lang: 'en',
    result: 'notebracken finds notes. I would add `export` first.',
    competitors: [
      {
        id: 'sedgepad',
        line: 'Local-first notes.',
        points: [
          { feature: 'gap-all', they: 'They do it all', you: 'Nothing yet', user: 'Copies by hand' },
          { feature: 'edge', they: 'Not on their pages', you: 'We list them', user: 'Sees it first' }
        ]
      },
      { id: 'fernleaf', line: 'An editor.', points: [{ feature: 'gap-all', they: 'They do it too' }] }
    ],
    limits: 'Part of the docs is behind a sign-in.',
    wontAdd: [{ feature: 'gap-one', why: 'Not what notebracken is for' }],
    add: [
      { feature: 'gap-all', why: 'Everyone has it', where: '`src/cli.ts`' },
      { title: 'A shorter README', why: 'The README asks for it', where: '`README.md`' }
    ]
  }
}
