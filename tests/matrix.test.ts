/**
 * The rules for what may be written into the matrix, and for what a
 * features.json on disk may contain: the same rules, checked twice.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyCompetitors,
  emptyFeatures,
  parseFeatures,
  parseCompetitors,
  addCompetitor,
  removeCompetitor,
  setCompetitorAreas,
  addFeature,
  removeFeature,
  setFeatureArea,
  recordOurs,
  recordTheirs
} from '../skills/lidar/scripts/core/index.ts'
import type { CompetitorsFile, FeaturesFile, OursContext } from '../skills/lidar/scripts/core/index.ts'

const TODAY = '2026-12-01'
const ctx = (files: string[] = ['src/cart.ts'], commit: string | null = 'c1'): OursContext => ({
  today: TODAY,
  commit,
  exists: path => files.includes(path)
})

function seeded(): { competitors: CompetitorsFile; features: FeaturesFile } {
  const competitors = emptyCompetitors()
  addCompetitor(competitors, { id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'same buyers' }, TODAY)
  const features = emptyFeatures()
  addFeature(features, { id: 'cart-expiry', name: 'Cart reservation expires' }, TODAY)
  return { competitors, features }
}

function matrixOf(rows: [id: string, name: string][]): FeaturesFile {
  const features = emptyFeatures()
  for (const [id, name] of rows) addFeature(features, { id, name }, TODAY)
  return features
}

describe('competitors', () => {
  it('needs a name, a URL and a reason', () => {
    const file = emptyCompetitors()
    assert.throws(() => addCompetitor(file, { id: 'acme', url: 'https://a.example', why: 'x' }, TODAY), /--name is required/)
    assert.throws(() => addCompetitor(file, { id: 'acme', name: 'Acme', why: 'x' }, TODAY), /--url is required/)
    assert.throws(() => addCompetitor(file, { id: 'acme', name: 'Acme', url: 'https://a.example' }, TODAY), /--why is required/)
    assert.throws(() => addCompetitor(file, { id: 'acme', name: 'Acme', url: 'acme', why: 'x' }, TODAY), /not a URL/)
    assert.throws(() => addCompetitor(file, { id: 'Acme Inc', name: 'Acme', url: 'https://a.example', why: 'x' }, TODAY), /not a slug/)
    assert.equal(file.competitors.length, 0)
  })

  it('refuses a second entry under the same id', () => {
    const { competitors } = seeded()
    assert.throws(
      () => addCompetitor(competitors, { id: 'acme', name: 'Acme 2', url: 'https://b.example', why: 'x' }, TODAY),
      /already tracked/
    )
  })

  it('refuses the id "ours", which names our own side', () => {
    const file = emptyCompetitors()
    assert.throws(() => addCompetitor(file, { id: 'ours', name: 'Ours', url: 'https://ours.example', why: 'x' }, TODAY), /"ours" is reserved/)
    assert.equal(file.competitors.length, 0)
  })

  it('refuses a line break inside a name or a URL, and trims one at the ends', () => {
    const file = emptyCompetitors()
    const input = { id: 'acme', name: 'Acme', url: 'https://a.example/', why: 'line one\nline two' }
    for (const br of ['\n', '\r', '\r\n']) {
      assert.throws(() => addCompetitor(file, { ...input, name: `B${br}name` }, TODAY), /^Error: --name "B.*" has a line break/)
      assert.throws(() => addCompetitor(file, { ...input, url: `https://a.example/${br}second` }, TODAY), /^Error: --url "https.*" has a line break/)
    }
    assert.equal(file.competitors.length, 0)
    const added = addCompetitor(file, { ...input, name: ' Acme\r\n', url: '\nhttps://a.example/\n' }, TODAY)
    assert.deepEqual(added, { ...input, addedAt: TODAY })
  })

  it('removing one drops its column and says how many cells went', () => {
    const { competitors, features } = seeded()
    recordTheirs(features, competitors, 'cart-expiry', 'acme', { status: 'have', evidence: ['https://acme.example/cart'], basis: 'seen' }, TODAY)
    assert.equal(removeCompetitor(competitors, features, 'acme'), 1)
    assert.deepEqual(features.features[0].theirs, {})
    assert.throws(() => removeCompetitor(competitors, features, 'acme'), /not tracked/)
  })
})

describe('features', () => {
  it('refuses the same id or the same name twice', () => {
    const { features } = seeded()
    assert.throws(() => addFeature(features, { id: 'cart-expiry', name: 'Other' }, TODAY), /already exists/)
    assert.throws(() => addFeature(features, { id: 'cart-ttl', name: 'cart reservation EXPIRES' }, TODAY), /already has the name/)
  })

  it('tells names in non-Latin letters apart, and still refuses the same one in another case', () => {
    const features = matrixOf([['orders', 'Заказы'], ['returns', 'Возврат']])
    assert.deepEqual(features.features.map(f => f.name), ['Заказы', 'Возврат'])
    assert.throws(() => addFeature(features, { id: 'orders-2', name: 'ЗАКАЗЫ' }, TODAY), /"orders" already has the name/)
  })

  it('tells Turkish names apart by their non-ASCII letters alone, and matches İ with i', () => {
    const features = matrixOf([['angle', 'Açı'], ['vaccine', 'Aşı'], ['return', 'iade']])
    assert.equal(features.features.length, 3)
    assert.throws(() => addFeature(features, { id: 'return-2', name: 'İADE' }, TODAY), /"return" already has the name/)
  })

  it('counts a composed and a decomposed form as the same name', () => {
    const features = matrixOf([['pay', 'Ödeme'.normalize('NFC')]])
    assert.throws(() => addFeature(features, { id: 'pay-2', name: 'Ödeme'.normalize('NFD') }, TODAY), /"pay" already has the name/)
  })

  it('compares names of symbols only by their text', () => {
    // Both emoji end in U+FE0F, a combining mark.
    const features = matrixOf([['star', '\u2B50\uFE0F'], ['heart', '\u2764\uFE0F'], ['plus', '++']])
    assert.equal(features.features.length, 3)
    assert.throws(() => addFeature(features, { id: 'plus-2', name: ' ++ ' }, TODAY), /"plus" already has the name/)
  })

  it('refuses a line break inside a name or an area, and trims one at the ends', () => {
    const features = emptyFeatures()
    for (const br of ['\n', '\r', '\r\n']) {
      assert.throws(() => addFeature(features, { id: 'x', name: `X${br}second` }, TODAY), /^Error: --name "X.*" has a line break/)
      assert.throws(() => addFeature(features, { id: 'x', name: 'X', area: `A${br}area` }, TODAY), /^Error: --area "A.*" has a line break/)
    }
    assert.equal(features.features.length, 0)
    const { feature } = addFeature(features, { id: 'x', name: 'X\n', area: '\r\nCart\n' }, TODAY)
    assert.equal(feature.name, 'X')
    assert.equal(feature.area, 'Cart')
  })

  it('points at similar rows instead of deciding for the agent', () => {
    const { features } = seeded()
    const { similar } = addFeature(features, { id: 'cart-timeout', name: 'Cart reservation timeout' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['cart-expiry'])
    const { similar: none } = addFeature(features, { id: 'csv-export', name: 'CSV export of orders' }, TODAY)
    assert.deepEqual(none, [])
  })

  // Every name carries the product's domain word, as in a real matrix.
  const shop = () => matrixOf([
    ['csv-export', 'Export orders to CSV'],
    ['refund', 'Refund orders'],
    ['split', 'Split orders between suppliers'],
    ['notes', 'Private notes on orders'],
    ['repeat', 'Repeat past orders'],
    ['tracking', 'Track orders on a map']
  ])

  it('does not call a row similar for sharing only the word most rows have', () => {
    const { similar } = addFeature(shop(), { id: 'gift', name: 'Gift orders' }, TODAY)
    assert.deepEqual(similar, [])
  })

  it('points at a reworded duplicate among rows that share a word', () => {
    const { similar } = addFeature(shop(), { id: 'orders-csv', name: 'CSV export of orders' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['csv-export'])
  })

  it('points at a reworded duplicate in a matrix of two rows', () => {
    const features = matrixOf([
      ['cart-expiry', 'Cart reservation expires'],
      ['csv-export', 'Export orders to CSV']
    ])
    const { similar } = addFeature(features, { id: 'orders-csv', name: 'Download orders as CSV' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['csv-export'])
  })

  it('points at a reworded duplicate in a non-Latin script', () => {
    const features = matrixOf([['csv-export', 'Экспорт заказов в CSV'], ['refund', 'Возврат товара']])
    const { similar } = addFeature(features, { id: 'orders-download', name: 'Скачать экспорт заказов' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['csv-export'])
  })

  it('keeps a word with non-ASCII letters whole', () => {
    const features = matrixOf([['pay', 'Ödeme takibi']])
    const { similar } = addFeature(features, { id: 'node', name: 'Üdeme listesi' }, TODAY)
    assert.deepEqual(similar, [])
  })

  it('counts exactly half the weight as similar', () => {
    const features = matrixOf([['a', 'red green blue one two three']])
    const { similar } = addFeature(features, { id: 'b', name: 'red green blue four five six' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['a'])
  })

  it('lists the closest row first', () => {
    const features = matrixOf([
      ['coupon', 'Coupon codes for returning buyers'],
      ['coupon-expiry', 'Coupon codes expire']
    ])
    const { similar } = addFeature(features, { id: 'coupon-end', name: 'Coupon codes that expire for buyers' }, TODAY)
    assert.deepEqual(similar.map(f => f.id), ['coupon-expiry', 'coupon'])
  })

  it('removes a row, and says so when there is none', () => {
    const { features } = seeded()
    assert.equal(removeFeature(features, 'cart-expiry').id, 'cart-expiry')
    assert.throws(() => removeFeature(features, 'cart-expiry'), /does not exist/)
  })
})

describe('areas', () => {
  /** acme tracked; csv in export, refunds and invoices in billing, plain without an area */
  function withAreas() {
    const { competitors } = seeded()
    const features = emptyFeatures()
    addFeature(features, { id: 'csv', name: 'CSV export', area: 'export' }, TODAY)
    addFeature(features, { id: 'refunds', name: 'Refunds', area: 'Billing' }, TODAY)
    addFeature(features, { id: 'invoices', name: 'Invoices', area: 'Billing' }, TODAY)
    addFeature(features, { id: 'plain', name: 'Dark theme' }, TODAY)
    const have = { status: 'have', evidence: ['https://acme.example/x'], basis: 'seen' }
    recordTheirs(features, competitors, 'csv', 'acme', have, TODAY)
    recordTheirs(features, competitors, 'refunds', 'acme', have, TODAY)
    recordTheirs(features, competitors, 'invoices', 'acme', { status: 'missing', evidence: ['https://acme.example/x'] }, TODAY)
    return { competitors, features }
  }

  it('limits a competitor, keeps its cells, and names the ones where it has the feature', () => {
    const { competitors, features } = withAreas()
    const before = JSON.stringify(features)
    const { competitor, outside, haveIt } = setCompetitorAreas(competitors, features, 'acme', [' Export '])
    assert.deepEqual(competitor.areas, ['Export'])
    assert.equal(outside, 2)
    assert.deepEqual(haveIt, ['refunds'])
    assert.equal(JSON.stringify(features), before)

    assert.deepEqual(setCompetitorAreas(competitors, features, 'acme', ['billing']).competitor.areas, ['billing'], 'the list replaces the old one')
    const all = setCompetitorAreas(competitors, features, 'acme', null)
    assert.ok(!('areas' in all.competitor))
    assert.equal(all.outside, 0)
  })

  it('refuses an area no row has, naming the areas in use, and leaves the competitor as it was', () => {
    const { competitors, features } = withAreas()
    const set = (...areas: string[]) => () => setCompetitorAreas(competitors, features, 'acme', areas)
    assert.throws(set('export', 'exprot'), /^Error: no row has the area "exprot": the areas in use are: export, Billing$/)
    assert.throws(set('export', 'EXPORT'), /"EXPORT" is given twice/)
    assert.throws(set('export', ' '), /an area is blank/)
    assert.throws(set('de\nbts'), /has a line break/)
    assert.throws(() => setCompetitorAreas(competitors, features, 'globex', ['export']), /not tracked/)
    assert.throws(() => setCompetitorAreas(competitors, emptyFeatures(), 'acme', ['export']), /no row has an area yet/)
    assert.ok(!('areas' in competitors.competitors[0]))
  })

  it('gives a row its area, or changes it', () => {
    const { features } = withAreas()
    assert.equal(setFeatureArea(features, 'plain', ' looks ').area, 'looks')
    assert.equal(setFeatureArea(features, 'plain', 'export').area, 'export')
    assert.throws(() => setFeatureArea(features, 'plain', ' '), /area is required/)
    assert.throws(() => setFeatureArea(features, 'plain', 'a\nb'), /has a line break/)
    assert.throws(() => setFeatureArea(features, 'nope', 'export'), /does not exist/)
  })

  it('refuses a cell outside the areas, says which they are, and takes one on a row without an area', () => {
    const { competitors, features } = withAreas()
    setCompetitorAreas(competitors, features, 'acme', ['export'])
    const before = JSON.stringify(features)
    const rec = (id: string) => recordTheirs(features, competitors, id, 'acme', { status: 'unknown', evidence: [], note: 'login' }, TODAY)
    assert.throws(() => rec('refunds'), /feature "refunds" is in the area "Billing", and acme is compared only in: export\. .*"competitor areas acme <area>\.\.\."/)
    assert.equal(JSON.stringify(features), before)
    assert.equal(rec('csv').status, 'unknown')
    assert.equal(rec('plain').status, 'unknown')
  })
})

describe('record ours', () => {
  it('stamps the date and the commit it was checked at', () => {
    const { features } = seeded()
    const cell = recordOurs(features, 'cart-expiry', { status: 'have', evidence: ['./src/cart.ts'] }, ctx())
    assert.deepEqual(cell, { status: 'have', evidence: ['src/cart.ts'], checkedAt: TODAY, commit: 'c1' })
    assert.equal(features.features[0].ours, cell)
  })

  it('have and partial need a file that exists in the repo', () => {
    const { features } = seeded()
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'have', evidence: [] }, ctx()), /needs at least one --evidence/)
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'have', evidence: ['src/gone.ts'] }, ctx()), /not found in this repo: src\/gone.ts/)
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'partial', evidence: ['src/cart.ts'] }, ctx()), /needs a --note/)
    assert.equal(features.features[0].ours, null, 'a refused record leaves the row untouched')
  })

  it('refuses evidence that would not survive: absolute, outside, or line-numbered', () => {
    const { features } = seeded()
    const rec = (path: string) => recordOurs(features, 'cart-expiry', { status: 'have', evidence: [path] }, ctx())
    assert.throws(() => rec('/home/me/app/src/cart.ts'), /absolute/)
    assert.throws(() => rec('../other/cart.ts'), /outside the repo/)
    assert.throws(() => rec('src/cart.ts:42'), /line number/)
    assert.throws(() => rec('src/cart.ts:10-20'), /line number/)
  })

  it('missing takes no evidence, unknown must say why', () => {
    const { features } = seeded()
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'missing', evidence: ['src/cart.ts'] }, ctx()), /takes no evidence/)
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'unknown', evidence: [] }, ctx()), /needs a --note/)
    assert.equal(recordOurs(features, 'cart-expiry', { status: 'missing', evidence: [] }, ctx()).status, 'missing')
  })

  it('refuses an unknown feature, an unknown status and a basis', () => {
    const { features } = seeded()
    assert.throws(() => recordOurs(features, 'nope', { status: 'missing', evidence: [] }, ctx()), /does not exist/)
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'yes', evidence: [] }, ctx()), /not one of/)
    assert.throws(() => recordOurs(features, 'cart-expiry', { status: 'missing', evidence: [], basis: 'seen' }, ctx()), /does not apply/)
  })
})

describe('record theirs', () => {
  it('have needs a URL and a basis', () => {
    const { competitors, features } = seeded()
    const rec = (input: { status: string; evidence: string[]; basis?: string; note?: string }) =>
      recordTheirs(features, competitors, 'cart-expiry', 'acme', input, TODAY)
    assert.throws(() => rec({ status: 'have', evidence: [] }), /needs at least one --evidence URL/)
    assert.throws(() => rec({ status: 'have', evidence: ['their pricing page'] }), /not a URL/)
    assert.throws(() => rec({ status: 'have', evidence: ['ftp://acme.example/x'] }), /not an http/)
    assert.throws(() => rec({ status: 'have', evidence: ['https://acme.example/x'] }), /needs --basis/)
    assert.throws(() => rec({ status: 'have', evidence: ['https://acme.example/x'], basis: 'guessed' }), /not one of/)
    assert.deepEqual(rec({ status: 'have', evidence: ['https://acme.example/x'], basis: 'claimed' }), {
      status: 'have',
      evidence: ['https://acme.example/x'],
      checkedAt: TODAY,
      basis: 'claimed'
    })
  })

  it('refuses a line break inside an evidence URL, which URL parsing drops, and keeps one in a note', () => {
    const { competitors, features } = seeded()
    const rec = (url: string) =>
      recordTheirs(features, competitors, 'cart-expiry', 'acme', { status: 'have', evidence: [url], basis: 'seen', note: 'one\ntwo' }, TODAY)
    for (const br of ['\n', '\r', '\r\n']) {
      assert.throws(() => rec(`https://acme.example/${br}second`), /^Error: evidence "https.*" has a line break/)
    }
    assert.deepEqual(features.features[0].theirs, {})
    const cell = rec('https://acme.example/x\n')
    assert.deepEqual(cell.evidence, ['https://acme.example/x'])
    assert.equal(cell.note, 'one\ntwo')
  })

  it('missing needs the pages that were read, unknown needs the reason', () => {
    const { competitors, features } = seeded()
    const rec = (input: { status: string; evidence: string[]; basis?: string; note?: string }) =>
      recordTheirs(features, competitors, 'cart-expiry', 'acme', input, TODAY)
    assert.throws(() => rec({ status: 'missing', evidence: [] }), /URLs you checked/)
    assert.throws(() => rec({ status: 'missing', evidence: ['https://acme.example/x'], basis: 'seen' }), /does not apply/)
    assert.throws(() => rec({ status: 'unknown', evidence: [] }), /needs a --note/)
    assert.equal(rec({ status: 'unknown', evidence: [], note: 'checkout is behind a login' }).status, 'unknown')
  })

  it('says how to record our own side when the competitor is "ours"', () => {
    const { competitors, features } = seeded()
    assert.throws(
      () => recordTheirs(features, competitors, 'cart-expiry', 'ours', { status: 'unknown', evidence: [], note: 'login' }, TODAY),
      /^Error: competitor id "ours" is reserved for this repo's own side: use "record ours", or leave "competitor" out/
    )
  })

  it('refuses a competitor the user never approved', () => {
    const { competitors, features } = seeded()
    assert.throws(
      () => recordTheirs(features, competitors, 'cart-expiry', 'globex', { status: 'have', evidence: ['https://g.example'], basis: 'seen' }, TODAY),
      /not tracked/
    )
  })
})

describe('files on disk are held to the same rules', () => {
  const feature = (extra: object) =>
    JSON.stringify({ features: [{ id: 'cart-expiry', name: 'Cart', addedAt: TODAY, ours: null, theirs: {}, ...extra }] })

  it('fails loud on JSON that does not parse or has the wrong shape', () => {
    assert.throws(() => parseFeatures('{ nope', 'features.json'), /features\.json is corrupt/)
    assert.throws(() => parseFeatures('[]', 'features.json'), /not a features file/)
    assert.throws(() => parseCompetitors('{"competitors": {}}', 'competitors.json'), /not a competitors file/)
  })

  it('refuses a hand-written "have" with no evidence, naming the row', () => {
    const raw = feature({ ours: { status: 'have', evidence: [], checkedAt: TODAY, commit: 'c1' } })
    assert.throws(() => parseFeatures(raw, 'features.json'), /feature "cart-expiry": ours: "have" needs at least one/)
  })

  it('refuses a competitor cell with no basis, naming the cell', () => {
    const raw = feature({ theirs: { acme: { status: 'have', evidence: ['https://acme.example'], checkedAt: TODAY } } })
    assert.throws(() => parseFeatures(raw, 'features.json'), /feature "cart-expiry": theirs\.acme: "have" needs --basis/)
  })

  it('refuses a competitor called "ours", in the list and as a column', () => {
    const list = JSON.stringify({ competitors: [{ id: 'ours', name: 'Ours', url: 'https://ours.example', why: 'x', addedAt: TODAY }] })
    assert.throws(() => parseCompetitors(list, 'competitors.json'), /competitors\[0\]: competitor id "ours" is reserved/)
    const column = feature({ theirs: { ours: { status: 'unknown', evidence: [], note: 'login', checkedAt: TODAY } } })
    assert.throws(() => parseFeatures(column, 'features.json'), /theirs\.ours: competitor id "ours" is reserved/)
  })

  it('refuses a line break inside a name, an area or a URL, and trims one at the ends', () => {
    const list = (extra: object) =>
      JSON.stringify({ competitors: [{ id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'one\ntwo', addedAt: TODAY, ...extra }] })
    const cell = (url: string) => ({ theirs: { acme: { status: 'missing', evidence: [url], checkedAt: TODAY } } })
    for (const br of ['\n', '\r', '\r\n']) {
      assert.throws(() => parseCompetitors(list({ name: `B${br}name` }), 'competitors.json'), /competitors\[0\]: name "B.*" has a line break/)
      assert.throws(() => parseCompetitors(list({ url: `https://a.example/${br}b` }), 'competitors.json'), /competitors\[0\]: url "https.*" has a line break/)
      assert.throws(() => parseFeatures(feature({ name: `X${br}second` }), 'features.json'), /feature "cart-expiry": name "X.*" has a line break/)
      assert.throws(() => parseFeatures(feature({ area: `A${br}area` }), 'features.json'), /feature "cart-expiry": area "A.*" has a line break/)
      assert.throws(() => parseFeatures(feature(cell(`https://a.example/${br}b`)), 'features.json'), /theirs\.acme: evidence "https.*" has a line break/)
    }
    const { name, url, why } = parseCompetitors(list({ name: 'Acme\n', url: 'https://acme.example\n' }), 'competitors.json').competitors[0]
    assert.deepEqual({ name, url, why }, { name: 'Acme', url: 'https://acme.example', why: 'one\ntwo' })
    const row = parseFeatures(feature({ name: 'Cart\n', area: 'Shop\n' }), 'features.json').features[0]
    assert.deepEqual([row.name, row.area], ['Cart', 'Shop'])
  })

  it('holds the areas of a competitor to the rules of the command', () => {
    const list = (areas: unknown) =>
      JSON.stringify({ competitors: [{ id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'x', addedAt: TODAY, areas }] })
    for (const [areas, message] of [
      ['export', /areas is not a list/],
      [null, /areas is not a list/],
      [[], /areas is empty/],
      [[1], /area 1 is not a string/],
      [['export', ' '], /an area is blank/],
      [['de\nbts'], /area "de\\nbts" has a line break/],
      [['Export', 'export '], /area "export" is given twice/]
    ] as [unknown, RegExp][]) {
      assert.throws(() => parseCompetitors(list(areas), 'competitors.json'), message)
      assert.throws(() => parseCompetitors(list(areas), 'competitors.json'), /^Error: competitors\.json competitors\[0\]: /)
    }
    assert.deepEqual(parseCompetitors(list([' export ']), 'competitors.json').competitors[0].areas, ['export'])
  })

  it('refuses a file from a later format instead of rewriting it in an older one', () => {
    assert.throws(() => parseFeatures('{"version": 2, "features": []}', 'features.json'), /format version 2, and this lidar reads version 1\./)
    assert.throws(() => parseCompetitors('{"version": 3, "competitors": []}', 'competitors.json'), /format version 3, and this lidar reads version 1 and 2\./)
    assert.deepEqual(parseFeatures('{"features": []}', 'features.json'), { version: 1, features: [] })
  })

  it('reads the group and the search date in both versions, and refuses what is neither', () => {
    const file = (version: number, group: unknown, indirectSearchedAt: unknown) =>
      JSON.stringify({ version, indirectSearchedAt, competitors: [{ id: 'acme', name: 'Acme', url: 'https://acme.example', why: 'x', addedAt: TODAY, group }] })
    for (const version of [1, 2]) {
      const read = parseCompetitors(file(version, 'indirect', TODAY), 'competitors.json')
      assert.deepEqual([read.version, read.indirectSearchedAt, read.competitors[0].group], [1, TODAY, 'indirect'])
      const bare = parseCompetitors(file(version, undefined, undefined), 'competitors.json')
      assert.ok(!('indirectSearchedAt' in bare) && !('group' in bare.competitors[0]))
    }
    for (const group of ['Indirect', '', null, 1]) {
      assert.throws(() => parseCompetitors(file(2, group, TODAY), 'competitors.json'), /^Error: competitors\.json competitors\[0\]: group .* is not one of: direct, indirect/)
    }
    for (const date of ['today', '', null, true]) {
      assert.throws(() => parseCompetitors(file(1, 'direct', date), 'competitors.json'), /^Error: competitors\.json: indirectSearchedAt .* is not a YYYY-MM-DD date/)
    }
  })

  it('refuses duplicate ids', () => {
    const row = { id: 'a', name: 'A', addedAt: TODAY, ours: null, theirs: {} }
    assert.throws(() => parseFeatures(JSON.stringify({ features: [row, row] }), 'features.json'), /duplicate id/)
  })

  it('round-trips what record wrote', () => {
    const { competitors, features } = seeded()
    recordOurs(features, 'cart-expiry', { status: 'partial', evidence: ['src/cart.ts'], note: 'no expiry job' }, ctx())
    recordTheirs(features, competitors, 'cart-expiry', 'acme', { status: 'missing', evidence: ['https://acme.example/faq'] }, TODAY)
    // Narrowed after the cell was recorded: the kept cell is outside, and loads.
    setFeatureArea(features, 'cart-expiry', 'cart')
    addFeature(features, { id: 'csv-export', name: 'CSV export', area: 'export' }, TODAY)
    setCompetitorAreas(competitors, features, 'acme', ['export'])
    assert.deepEqual(parseFeatures(JSON.stringify(features), 'features.json'), features)
    assert.deepEqual(parseCompetitors(JSON.stringify(competitors), 'competitors.json'), competitors)
  })
})
