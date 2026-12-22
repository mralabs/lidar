/**
 * record --from in core: a batch is held to the rules of single records,
 * and one bad cell refuses all of it.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyCompetitors,
  emptyFeatures,
  addCompetitor,
  addFeature,
  recordOurs,
  recordTheirs,
  recordBatch
} from '../skills/lidar/scripts/core/index.ts'
import type { CompetitorsFile, FeaturesFile, OursContext } from '../skills/lidar/scripts/core/index.ts'

const TODAY = '2026-12-01'
const ctx: OursContext = { today: TODAY, commit: 'c1', exists: path => path === 'src/cart.ts' }
const PAGE = 'https://acme.example/cart'

function seeded(): { competitors: CompetitorsFile; features: FeaturesFile } {
  const competitors = emptyCompetitors()
  addCompetitor(competitors, { id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'same buyers' }, TODAY)
  addCompetitor(competitors, { id: 'globex', name: 'Globex', url: 'https://globex.example', why: 'same buyers' }, TODAY)
  const features = emptyFeatures()
  addFeature(features, { id: 'cart-expiry', name: 'Cart reservation expires' }, TODAY)
  addFeature(features, { id: 'csv-export', name: 'CSV export of orders' }, TODAY)
  return { competitors, features }
}

/** The message a batch is refused with; fails when it is accepted or changes the matrix */
function refusal(batch: unknown): string {
  const { competitors, features } = seeded()
  recordOurs(features, 'cart-expiry', { status: 'missing', evidence: [] }, ctx)
  const before = JSON.stringify(features)
  let message: string | undefined
  try {
    recordBatch(features, competitors, typeof batch === 'string' ? batch : JSON.stringify(batch), 'cells.json', ctx)
  } catch (err) {
    message = (err as Error).message
  }
  assert.ok(message !== undefined, `accepted: ${JSON.stringify(batch)}`)
  assert.equal(JSON.stringify(features), before, 'a refused batch leaves the matrix as it was')
  return message
}

describe('recordBatch', () => {
  it('gives the same matrix as the same cells recorded one by one', () => {
    const batch = seeded()
    const count = recordBatch(
      batch.features,
      batch.competitors,
      JSON.stringify([
        { feature: 'csv-export', competitor: 'globex', status: 'missing', evidence: ['https://globex.example/docs', 'https://globex.example/docs'] },
        { feature: 'csv-export', competitor: 'acme', status: 'have', evidence: [PAGE], basis: 'seen', note: ' line one\nline two ' },
        { feature: 'csv-export', status: 'missing', note: 'looked in src/export' },
        { feature: 'cart-expiry', status: 'partial', evidence: ['./src/cart.ts'], note: 'no expiry job' },
        { feature: 'cart-expiry', competitor: 'acme', status: 'unknown', note: 'behind a login' }
      ]),
      'cells.json',
      ctx
    )
    assert.deepEqual(count, { ours: 2, theirs: 3 })

    const { competitors, features } = seeded()
    recordTheirs(features, competitors, 'csv-export', 'globex', { status: 'missing', evidence: ['https://globex.example/docs', 'https://globex.example/docs'] }, TODAY)
    recordTheirs(features, competitors, 'csv-export', 'acme', { status: 'have', evidence: [PAGE], basis: 'seen', note: ' line one\nline two ' }, TODAY)
    recordOurs(features, 'csv-export', { status: 'missing', evidence: [], note: 'looked in src/export' }, ctx)
    recordOurs(features, 'cart-expiry', { status: 'partial', evidence: ['./src/cart.ts'], note: 'no expiry job' }, ctx)
    recordTheirs(features, competitors, 'cart-expiry', 'acme', { status: 'unknown', evidence: [], note: 'behind a login' }, TODAY)
    // As text: the order of the keys is part of the file git tracks.
    assert.equal(JSON.stringify(batch.features), JSON.stringify(features))
  })

  it('names every bad cell with its position, feature, competitor and reason, and not the good one', () => {
    const message = refusal([
      { feature: 'cart-expiry', competitor: 'acme', status: 'have', evidence: [PAGE] },
      { feature: 'csv-export', competitor: 'acme', status: 'have', evidence: [PAGE], basis: 'seen' },
      { feature: 'csv-export', status: 'have', evidence: ['src/gone.ts'] }
    ])
    assert.deepEqual(message.split('\n'), [
      'nothing was recorded: 2 of 3 cells refused (positions count from 0)',
      '  [0] feature "cart-expiry", competitor "acme": "have" needs --basis: seen, claimed, reported',
      '  [2] feature "csv-export", ours: evidence not found in this repo: src/gone.ts'
    ])
  })

  it('says how to record our own side when the competitor is "ours"', () => {
    assert.match(refusal([{ feature: 'cart-expiry', competitor: 'ours', status: 'missing' }]), /"ours" is reserved .*leave "competitor" out of a cell/)
  })

  it('refuses text that is not JSON, anything but an array, and an empty array', () => {
    assert.match(refusal('[{'), /^cells\.json is not JSON/)
    assert.match(refusal(''), /^cells\.json is not JSON/)
    assert.match(refusal({ feature: 'cart-expiry', status: 'missing' }), /^cells\.json is not a JSON array/)
    assert.match(refusal('null'), /^cells\.json is not a JSON array/)
    assert.match(refusal([]), /^cells\.json is an empty array/)
  })

  it('refuses an entry that is not an object', () => {
    for (const entry of [null, 'cart-expiry', 1, ['cart-expiry', 'missing']]) {
      assert.match(refusal([entry]), /\n {2}\[0\] not an object$/)
    }
  })

  it('refuses an unknown field, a typo included', () => {
    const message = refusal([{ feature: 'cart-expiry', competitor: 'acme', status: 'unknown', note: 'login', evidnce: [PAGE] }])
    assert.match(message, /\[0\] feature "cart-expiry", competitor "acme": unknown field "evidnce": the fields are feature, /)
  })

  it('refuses a cell without a feature or a status', () => {
    assert.match(refusal([{ status: 'missing' }]), /\[0\] no feature, ours: feature is required$/)
    assert.match(refusal([{ feature: 'cart-expiry' }]), /ours: status is required$/)
  })

  it('refuses a wrong type in any field, null included', () => {
    const good = { feature: 'cart-expiry', competitor: 'acme', status: 'have', evidence: [PAGE], basis: 'seen', note: 'x' }
    for (const field of ['feature', 'competitor', 'status', 'basis', 'note']) {
      for (const value of [null, 1, [], {}]) {
        assert.match(refusal([{ ...good, [field]: value }]), new RegExp(`: ${field} is not a string$`))
      }
    }
    for (const value of [null, PAGE, {}, [PAGE, 1], [null]]) {
      assert.match(refusal([{ ...good, evidence: value }]), /: evidence is not a list of strings$/)
    }
  })

  it('an empty competitor is a bad id, not our side', () => {
    assert.match(refusal([{ feature: 'cart-expiry', competitor: '', status: 'missing' }]), /competitor id "" is not a slug/)
  })

  it('refuses the same cell twice, on either side, and says where the first one is', () => {
    const theirs = { feature: 'cart-expiry', competitor: 'acme', status: 'unknown', note: 'login' }
    const ours = { feature: 'cart-expiry', status: 'missing' }
    const message = refusal([theirs, ours, { ...theirs, note: 'other' }, { ...ours, note: 'other' }])
    assert.deepEqual(message.split('\n').slice(1), [
      '  [2] feature "cart-expiry", competitor "acme": the same cell as [0]: give each cell once',
      '  [3] feature "cart-expiry", ours: the same cell as [1]: give each cell once'
    ])
  })

  it('keeps a line break inside a reason off the column where an entry starts', () => {
    const message = refusal([{ feature: 'cart-expiry', status: 'have', evidence: ['src/a\nb.ts'] }])
    assert.match(message, /not found in this repo: src\/a\n {6}b\.ts$/)
  })
})
