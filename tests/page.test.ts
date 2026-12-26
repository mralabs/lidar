/**
 * The page in core: numbers from the matrix, prose held against it, text
 * from web pages kept as text.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { ENGLISH, buildPage, diffStates, summarize, versus } from '../skills/lidar/scripts/core/index.ts'
import { PAGE_CSS } from '../skills/lidar/scripts/core/page-css.ts'
import type { Baseline, CompetitorsFile, FeaturesFile } from '../skills/lidar/scripts/core/index.ts'
import { TODAY, everyKind, oursCell, prose, row, theirCell } from './page-state.ts'

type State = { features: FeaturesFile; competitors: CompetitorsFile }
const FIRST_RUN: Baseline = { kind: 'none' }

const build = (text: unknown, state: State = everyKind(), baseline: Baseline = FIRST_RUN) =>
  buildPage(JSON.stringify(text), 'prose.json', state, baseline, TODAY)
const html = (text: unknown = prose(), state?: State, baseline?: Baseline) => build(text, state, baseline).html

/** What the page is refused with */
function refusal(text: unknown, state?: State, baseline?: Baseline): string {
  let message: string | undefined
  try {
    build(text, state, baseline)
  } catch (err) {
    message = (err as Error).message
  }
  assert.ok(message, 'the prose was accepted')
  return message
}

/** The part from the opening of `from` to the first `to` after it */
function part(page: string, from: string, to = '</section>'): string {
  const start = page.indexOf(from)
  assert.notEqual(start, -1, `${from} is not on the page`)
  return page.slice(start, page.indexOf(to, start))
}
const namesIn = (text: string) => [...text.matchAll(/Name of ([a-z-]+)/g)].map(m => m[1])

describe('page: numbers', () => {
  it('shows the counts of report, and puts every row in one place at the top', () => {
    const state = everyKind()
    const page = html()
    const summary = summarize(state.features, state.competitors)
    const numberOf = (cls: string) => Number(/<span class="n">(\d+)</.exec(part(page, `class="b ${cls}"`))![1])
    assert.equal(numberOf('b1'), summary.gaps.length)
    assert.equal(numberOf('b3'), summary.edges.length)
    const top = part(page, '<div class="sheets">', '</header>')
    assert.deepEqual(namesIn(top).sort(), state.features.features.map(f => f.id).sort())

    const filter = part(page, '<fieldset class="fl"', '</fieldset>')
    const shown = Object.fromEntries([...filter.matchAll(/value="(\w+)".*?<b>(\d+)<\/b>/g)].map(m => [m[1], Number(m[2])]))
    assert.deepEqual(shown, {
      all: summary.rows.length,
      gap: summary.gaps.length,
      edge: summary.edges.length,
      unk: summary.unknowns.length,
      todo: summary.unchecked.length
    })
    for (const [kind, n] of Object.entries(shown)) {
      if (kind !== 'all') assert.equal([...page.matchAll(new RegExp(`class="row[^"]* ${kind}[ "]`, 'g'))].length, n, kind)
    }
  })

  it('counts each competitor as report --competitor does, told or not', () => {
    const state = everyKind()
    const sections = html().split('<section class="wrap rival">').slice(1).map(s => s.split('</section>')[0])
    assert.equal(sections.length, 3)
    for (const [i, id] of ['sedgepad', 'fernleaf', 'marshlight'].entries()) {
      const { theyHave, weHave } = versus(state.features, state.competitors, id)
      const numbers = [...sections[i].matchAll(/<p class="t[ab]"><b>(\d+)</g)].map(m => Number(m[1]))
      assert.deepEqual(numbers, [theyHave.length, weHave.length], id)
      assert.equal(sections[i].split('class="t them have" aria-hidden').length - 1, theyHave.length)
    }
  })

  it('gives each reason under the sheets its own sentence', () => {
    const box = part(html(), 'class="b4"')
    const sentences = [...box.matchAll(/<p>(.*?)<\/p>/g)].map(m => [m[1].split(':')[0], namesIn(m[1])])
    assert.deepEqual(sentences, [
      ['Nothing can be said yet, because something could not be checked', ['cannot-tell', 'page-down']],
      ['Nothing can be said yet, because something is not checked so far', ['not-looked', 'ours-not-looked']],
      ['You have a part, and no one else has it', ['part-alone']],
      ['Neither you nor they have it', ['nobody']]
    ])
    const state = everyKind()
    state.competitors.competitors.forEach(c => { c.areas = ['Search'] })
    assert.match(part(html({ ...prose(), wontAdd: [] }, state), 'class="b4"'), /Compared with no one: .*gap-part/)
  })

  it('says at how many competitors an edge is not known', () => {
    const sheet = part(html(), 'class="b b3"')
    assert.match(sheet, /edge-unsure<\/bdi> <small>\(not known at 2\)/)
    assert.match(sheet, /Name of edge<\/bdi><\/li>/)
  })

  it('leaves a zero out of the headline and the filter', () => {
    const only = (...letters: string[]): State => {
      const state = everyKind()
      state.features.features = letters.map((l, i) => row(`f${i}`, undefined, l, ['sedgepad', 'fernleaf', 'marshlight']))
      return state
    }
    const bare = { ...prose(), competitors: [], wontAdd: [], add: [], addNote: 'Nothing fits.' }
    const h1 = (state: State) => part(html(bare, state), '<h1>', '</h1>').replace(/<[^>]+>/g, '')
    assert.equal(h1(only('mhhh', 'hmmm', 'hmmm')), 'Behind on 1 feature, alone with 2.')
    assert.equal(h1(only('mhhh', 'mhhh')), 'Behind on 2 features.')
    assert.equal(h1(only('hmmm')), 'Alone with 1 feature.')
    assert.equal(h1(only('hhhh')), 'No gap and nothing of your own found so far.')
    assert.doesNotMatch(html(bare, only('hhhh')), /value="(gap|edge|unk|todo|unc)"/)
    assert.doesNotMatch(html(bare, only('hhhh')), /class="b4"/)
  })

  it('names 24 gaps and 12 of the others, most widespread first, and the rest by number', () => {
    const state = everyKind()
    const rows = (n: number, letters: string, id: string) =>
      Array.from({ length: n }, (_, i) => row(`${id}-${String.fromCharCode(97 + i)}`, undefined, letters, ['sedgepad', 'fernleaf', 'marshlight']))
    state.features.features = [...rows(20, 'mhmm', 'one'), ...rows(10, 'mhhm', 'two'), ...rows(13, 'hhhh', 'both'), ...rows(12, 'hmmm', 'mine')]
    const page = html({ ...prose(), competitors: [], wontAdd: [], add: [], addNote: 'Nothing fits.' }, state)
    const gapSheet = part(page, 'class="b b1"')
    assert.equal(namesIn(gapSheet).length, 24)
    assert.ok(namesIn(gapSheet).slice(0, 10).every(id => id.startsWith('two')))
    assert.match(gapSheet, /<a href="#all">6 more/)
    assert.match(part(page, 'class="b b2"'), /<a href="#all">1 more/)
    assert.doesNotMatch(part(page, 'class="b b3"'), /more/)
    assert.equal(page.split('<details class="row').length - 1, 55)
  })
})

describe('page: parts', () => {
  it('fills links, basis and squares from the cells', () => {
    const state = everyKind()
    state.features.features[0].theirs.sedgepad.basis = 'claimed'
    const point = part(html(prose(), state), 'class="pt"', '</li>')
    assert.match(point, /side them have/)
    assert.match(point, /<a href="https:\/\/sedgepad\.example\/docs" rel="noreferrer"><bdi>docs<\/bdi><\/a>, their own claim\)/)
    assert.match(point, /side us none/)
  })

  it('says when the points are a selection', () => {
    const page = html()
    assert.match(part(page, 'Sedgepad</bdi>: they have it', '</h3>'), /the most telling 1 of 2/)
    const all = { ...prose(), competitors: [{ id: 'marshlight', line: 'Done.', points: [{ feature: 'gap-all', they: 'a', you: 'b', user: 'c' }] }] }
    assert.doesNotMatch(part(html(all), 'Marshlight</bdi>: they have it', '</h3>'), /telling/)
  })

  it('keeps an untold competitor with its counts and why, and its areas', () => {
    const section = html().split('<section class="wrap rival">')[3]
    assert.match(section, /finished app/)
    assert.match(section, /Compared only in: <bdi>Search<\/bdi>\./)
    assert.doesNotMatch(part(section, '<header>'), /class="pt"/)
  })

  it('links an advice item to every competitor that has the feature, and a title to none', () => {
    const items = part(html(), '<ol class="yes">', '</ol>').split('<li><span class="n">')
    assert.deepEqual([...items[1].matchAll(/href="([^"]+)"/g)].map(m => m[1]), [
      'https://sedgepad.example/docs',
      'https://fernleaf.example/docs',
      'https://marshlight.example/docs'
    ])
    assert.doesNotMatch(items[2], /href|class="who"/)
  })

  it('says above the advice what it rests on and what a comparison cannot show', () => {
    const opening = part(html(), '<p class="open">', '</p>')
    assert.match(opening, /own documents/)
    assert.match(opening, /a need that no competitor serves/)
    assert.doesNotMatch(opening, /README/)
  })

  it('puts features without an area last, and two spellings of an area together', () => {
    const state = everyKind()
    state.features.features[1].area = 'SEARCH'
    const heads = [...html(prose(), state).matchAll(/<div class="hd"><h3>(.*?)(<small>|<\/h3>)/g)].map(m => m[1])
    assert.deepEqual(heads, ['<bdi>Search</bdi>', '<bdi>Export</bdi>', 'Without an area'])
  })

  it('names every square of a row for a screen reader', () => {
    const line = part(html(), 'Name of <span class="lw">gap-part', '</summary>')
    const labels = [...line.matchAll(/role="img" aria-label="([^"]+)"/g)].map(m => m[1])
    assert.deepEqual(labels, ['You: In part', 'Sedgepad: Not there', 'Fernleaf: There', 'Marshlight: Not compared'])
  })

  it('has no script, no style or address of its own, and asks for no referrer', () => {
    const page = html()
    assert.doesNotMatch(page, /<script|<link|<img|@import|url\(/)
    assert.match(page, /default-src 'none'; style-src 'unsafe-inline'/)
    assert.match(page, /<meta name="referrer" content="no-referrer">/)
    const addresses = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1])
    assert.ok(addresses.every(a => a.startsWith('#') || /^https:\/\/(sedgepad|fernleaf|marshlight)\.example/.test(a)))
  })

  it('refuses to make a page of nothing', () => {
    const state = everyKind()
    assert.match(refusal(prose(), { ...state, competitors: { version: 1, competitors: [] } }), /no competitor is tracked, so there is nothing to show/)
    assert.match(refusal(prose(), { ...state, features: { version: 1, features: [] } }), /no feature, so there is nothing to show/)
  })
})

describe('page: direct and indirect competitors', () => {
  /** everyKind with the named ones indirect, which leaves them where they are on the list */
  const grouped = (...ids: string[]): State => {
    const state = everyKind()
    for (const c of state.competitors.competitors) if (ids.includes(c.id)) c.group = 'indirect'
    return state
  }
  const told = (page: string) => [...page.matchAll(/<section class="wrap rival"><header><div><h2><a[^>]*><bdi>(\w+)/g)].map(m => m[1])
  const heads = (page: string) => part(page, '<div class="hd">', '</div>')

  it('has no trace of a group without an indirect one', () => {
    const state = everyKind()
    state.competitors.competitors[0].group = 'direct'
    assert.equal(html(prose(), state), html())
    const body = html().split('</style>')[1]
    assert.doesNotMatch(body, /class="(grp|g|ln|[^"]* two|[^"]*g2)"/)
    for (const label of [ENGLISH.indirectTitle, ENGLISH.indirectMeans, ENGLISH.afterLine]) assert.ok(!body.includes(label), label)
  })

  it('shows the direct ones first everywhere, and the indirect ones under one heading that explains the word', () => {
    // Sedgepad is first on the list and told first otherwise.
    const text = prose()
    text.competitors.reverse()
    Object.assign(text.competitors[0].points[0], { you: 'Nothing yet', user: 'Copies by hand' })
    const page = html(text, grouped('sedgepad'))
    assert.deepEqual(told(page), ['Fernleaf', 'Marshlight', 'Sedgepad'])
    const band = page.indexOf('<section class="grp">')
    assert.ok(page.indexOf('>Marshlight</bdi></a></h2>') < band && band < page.indexOf('>Sedgepad</bdi></a></h2>'))
    assert.equal(page.split('<section class="grp">').length, 2)
    assert.ok(part(page, '<section class="grp">').includes(`<h2>${ENGLISH.indirectTitle}</h2><p>${ENGLISH.indirectMeans}</p>`))
    assert.deepEqual([...heads(page).matchAll(/<bdi>(Fernleaf|Marshlight|Sedgepad)</g)].map(m => m[1]), ['Fernleaf', 'Marshlight', 'Sedgepad'])
  })

  it('draws one line in the table, before the first indirect one, and names both sides', () => {
    const page = html(prose(), grouped('fernleaf', 'marshlight'))
    assert.match(heads(page), /<b class="g" style="grid-column:3\/span 1"[^>]*>Direct<\/b><b class="g" style="grid-column:4\/span 2"[^>]*>Indirect<\/b>/)
    assert.match(heads(page), /<span class="g2" aria-hidden="true"><bdi>Fernleaf/)
    for (const row of page.split('<details class="row').slice(1)) {
      const cells = [...row.split('</summary>')[0].matchAll(/<span class="(c|c g2)">/g)].map(m => m[1])
      assert.deepEqual(cells, ['c', 'c', 'c g2', 'c'])
    }
    assert.ok(part(page, '<ul class="lg">', '</ul>').includes(`</i>${ENGLISH.afterLine}</li>`))
  })

  it('explains the line either by the words above it or in the legend, never by both', () => {
    assert.match(PAGE_CSS, /\.g\{display:none\}[\s\S]*@media print,\(min-width:601px\)\{[^@]*\.g\{display:block;[^@]*\.lg \.ln\{display:none\}\}/)
    // Paper turns the names of a wide table upright, as a phone does.
    assert.match(PAGE_CSS.slice(PAGE_CSS.lastIndexOf('@media print{')), /\.wide \.g\{display:none\}.*\.lg:has\(\+\.wide\) \.ln\{display:flex\}/)
  })

  it('fits many competitors on a tablet without scrolling, in columns that hold a long name', () => {
    const wide = PAGE_CSS.slice(PAGE_CSS.indexOf('@media screen and (min-width:601px){.wide'))
    const px = (rule: RegExp) => Number(wide.match(rule)?.[1])
    const feature = px(/minmax\((\d+)px,1fr\) repeat\(var\(--k\),minmax\(var\(--cw\),/)
    const column = px(/\.wide\{--cw:(\d+)px\}/)
    // The room measured in a browser: 699 px at a viewport of 768, 983 at 1080. Our own column comes on top of theirs.
    assert.ok(feature + 7 * column <= 699, 'six at 768 px')
    assert.ok(feature + 11 * column <= 983, 'ten at 1080 px')
    // "Burrowpad" is 65.5 px wide in the heading's type.
    assert.ok(column - 2 * px(/\.wide \.hd span\{padding-inline:(\d+)px\}/) >= 65.5, 'a name of nine letters')
  })

  it('needs no line when every one is indirect', () => {
    const page = html(prose(), grouped('sedgepad', 'fernleaf', 'marshlight')).split('</style>')[1]
    assert.doesNotMatch(page, /g2"|class="ln"/)
    assert.match(heads(page), /<b class="g" style="grid-column:3\/span 3"[^>]*>Indirect<\/b>/)
    assert.doesNotMatch(heads(page), />Direct</)
  })

  it('shows the same numbers whatever the groups are', () => {
    const numbers = (page: string) => [...part(page, '<div class="sheets">', '</header>').matchAll(/<span class="n">(\d+)/g), ...part(page, '<fieldset class="fl"', '</fieldset>').matchAll(/<b>(\d+)/g)].map(m => m[1])
    assert.deepEqual(numbers(html(prose(), grouped('fernleaf'))), numbers(html()))
  })

  it('refuses a direct one told after an indirect one, because a short point may refer to it', () => {
    assert.match(refusal(prose(), grouped('sedgepad')), /competitors\[1\] competitor "fernleaf" is direct and stands after an indirect one: put the direct ones first/)
  })

  it('says that nobody has looked for indirect ones, until somebody has', () => {
    const next = (page: string) => part(page, '<footer', '</footer>')
    const looked = everyKind()
    looked.competitors.indirectSearchedAt = TODAY
    assert.match(next(html()), /which nobody has looked for here: <code>\/lidar discover<\/code>/)
    assert.match(next(html(prose(), looked)), /you do not track yet: <code>\/lidar discover<\/code>/)
  })
})

describe('page: hostile text', () => {
  const HOSTILE = `</style><script>alert("1")</script><img src=x onerror='x'>&amp;`

  it('shows markup as text wherever it comes from', () => {
    const state = everyKind()
    const [first] = state.features.features
    first.name = HOSTILE
    first.area = HOSTILE
    first.ours!.note = HOSTILE
    first.theirs.sedgepad.note = HOSTILE
    first.theirs.sedgepad.evidence = ['https://sedgepad.example/"><script>x</script>?a=\'&b']
    state.competitors.competitors[0].name = HOSTILE
    state.competitors.competitors[0].url = 'https://sedgepad.example/"onclick="x'
    state.competitors.competitors[2].why = HOSTILE
    state.competitors.competitors[2].areas = [HOSTILE]
    const text = prose()
    text.project = text.result = text.limits = text.addNote = HOSTILE
    text.competitors[0].line = HOSTILE
    Object.assign(text.competitors[0].points[0], { they: HOSTILE, you: HOSTILE, user: HOSTILE })
    text.wontAdd[0].why = HOSTILE
    Object.assign(text.add[1], { title: HOSTILE, why: HOSTILE, where: HOSTILE, they: HOSTILE, you: HOSTILE, user: HOSTILE })
    text.labels = { you: HOSTILE, have: HOSTILE, allTitle: HOSTILE }
    const page = html(text, state)
    assert.doesNotMatch(page, /<script|<img/i)
    assert.equal(page.split('</style>').length, 2)
    // Every attribute is one the page writes itself.
    const attributes = new Set([...page.replace(/<style>.*<\/style>/s, '').matchAll(/<[a-z0-9]+((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>/gi)]
      .flatMap(m => [...m[1].matchAll(/([a-z-]+)(?:="[^"]*")?/gi)].map(a => a[1])))
    assert.ok(!attributes.has('onclick') && !attributes.has('onerror'))
    assert.match(page, /&#60;script&#62;alert\(&#34;1&#34;\)/)
  })

  it('shows backticks in a name of the feature list as code', () => {
    const listed = (name: string) => {
      const state = everyKind()
      state.features.features[0].name = name
      return /<span class="fn"><bdi>(.*?)<\/bdi>/.exec(html(prose(), state).slice(html(prose(), state).indexOf('<details class="row')))![1]
    }
    assert.equal(listed('Search with `--tag`'), 'Search with <span class="lw"><code>--tag</code></span>')
    assert.equal(listed('Search with `find <b>`'), 'Search with <code>find &#60;b&#62;</code><span class="lw"></span>')
  })

  it('reads backticks as code and nothing else, and leaves a brace in prose alone', () => {
    const page = html({ ...prose(), project: '{n}', result: 'Use `a <b>` and **c** {name}' })
    assert.match(page, /Use <code>a &#60;b&#62;<\/code> and \*\*c\*\* \{name\}/)
    assert.match(page, /<b><bdi>\{n\}<\/bdi><\/b> compared with/)
  })

  it('shows the real host of a link', () => {
    const state = everyKind()
    state.features.features[0].theirs.sedgepad.evidence = ['https://sedgepad.example@evil.example/a']
    assert.match(html(prose(), state), /<bdi>evil\.example\/a<\/bdi>/)
  })
})

describe('page: what changed', () => {
  /** gap-one new at sedgepad, edge won by us, export closed for Marshlight, one row new */
  function twoStates(): { state: State; baseline: Baseline } {
    const state = everyKind()
    const before = everyKind()
    const old = (id: string) => before.features.features.find(f => f.id === id)!
    old('gap-one').theirs.sedgepad = theirCell('m', 'sedgepad')!
    old('gap-all').theirs.fernleaf = theirCell('m', 'fernleaf')!
    old('edge').ours = oursCell('m')
    old('shared').ours = oursCell('m')
    old('nobody').ours = oursCell('u')
    old('nobody').theirs.sedgepad = theirCell('u', 'sedgepad')!
    before.features.features = before.features.features.filter(f => f.id !== 'gap-part')
    before.competitors.competitors[1].areas = ['Export']
    return { state, baseline: { kind: 'matrix', ...before } }
  }
  const changedPage = (items: unknown[], note?: string) => {
    const { state, baseline } = twoStates()
    return html({ ...prose(), changed: { items, ...(note ? { note } : {}) } }, state, baseline)
  }
  const card = (feature: string, competitor?: string) => {
    const item = part(changedPage([{ feature, competitor, text: 'It moved' }]), '<ul class="ch">', '</ul>')
    return {
      squares: [...item.matchAll(/<i class="t (\w+ \w+)" role="img"/g)].map(m => m[1]),
      heading: /<p class="k">(.*?)<\/p>/.exec(item)![1].replace(/<[^>]+>/g, '')
    }
  }

  it('takes both squares and the heading from the two states', () => {
    assert.deepEqual(card('gap-one', 'sedgepad'), { squares: ['them none', 'them have'], heading: 'New gap' })
    assert.deepEqual(card('shared'), { squares: ['us none', 'us have'], heading: 'Gap closed' })
    assert.deepEqual(card('edge'), { squares: ['us none', 'us have'], heading: 'Only yours now' })
    assert.deepEqual(card('gap-part', 'fernleaf'), { squares: ['them todo', 'them have'], heading: 'New in the comparison' })
    assert.deepEqual(card('gap-one', 'fernleaf'), { squares: ['them out', 'them none'], heading: 'New in the comparison' })
  })

  it('is neutral where neither a gap nor an edge opened or closed', () => {
    assert.deepEqual(card('nobody'), { squares: ['us unk', 'us none'], heading: 'Changed on your side' })
    assert.deepEqual(card('nobody', 'sedgepad'), { squares: ['them unk', 'them none'], heading: 'Changed at Sedgepad' })
  })

  it('says "New gap" only at the cell that opened it', () => {
    const headings = (id: string, ours: string, theirs: Record<string, string>, asked: (string | undefined)[]) => {
      const state = everyKind()
      const before = everyKind()
      const old = before.features.features.find(f => f.id === id)!
      old.ours = oursCell(ours)
      for (const [competitor, letter] of Object.entries(theirs)) old.theirs[competitor] = theirCell(letter, competitor)!
      const items = asked.map(competitor => ({ feature: id, competitor, text: 'It moved' }))
      const page = html({ ...prose(), changed: { items } }, state, { kind: 'matrix', ...before })
      return [...page.matchAll(/<p class="k">(.*?)<\/p>/g)].map(m => m[1].replace(/<[^>]+>/g, ''))
    }
    // Ours lacked it before as well: the competitor opened the gap.
    assert.deepEqual(headings('gap-part', 'm', { fernleaf: 'm' }, [undefined, 'fernleaf']), ['Changed on your side', 'New gap'])
    assert.deepEqual(headings('gap-one', 'p', { sedgepad: 'm' }, [undefined, 'sedgepad']), ['Changed on your side', 'New gap'])
    // Sedgepad had it all along: losing ours opened the gap, Fernleaf only joined.
    assert.deepEqual(headings('gap-all', 'h', { fernleaf: 'm' }, [undefined, 'fernleaf']), ['New gap', 'Changed at Fernleaf'])
    // Neither alone would have opened it.
    assert.deepEqual(headings('gap-part', 'h', { fernleaf: 'm' }, [undefined, 'fernleaf']), ['New gap', 'New gap'])
    // Two at once: neither was first.
    assert.deepEqual(headings('gap-all', 'm', { sedgepad: 'm', fernleaf: 'm', marshlight: 'm' }, ['sedgepad', 'fernleaf']), ['New gap', 'New gap'])
  })

  it('refuses an item on a new row at a competitor that is not compared there', () => {
    const { state, baseline } = twoStates()
    const text = { ...prose(), changed: { items: [{ feature: 'gap-part', competitor: 'marshlight', text: 'x' }] } }
    assert.match(refusal(text, state, baseline), /"gap-part" did not change at marshlight/)
  })

  describe('a cell without a record in one of the states', () => {
    /** Sedgepad on gap-part, area "Export". Without a letter there is no record */
    type Side = { letter?: string; areas?: string[]; area?: string; listed?: boolean }
    const stateOf = ({ letter, areas, area, listed = true }: Side): State => {
      const state = everyKind()
      const feature = state.features.features.find(f => f.id === 'gap-part')!
      if (area) feature.area = area
      if (letter) feature.theirs.sedgepad = theirCell(letter, 'sedgepad')!
      else delete feature.theirs.sedgepad
      if (areas) state.competitors.competitors[0].areas = areas
      if (!listed) state.competitors.competitors.shift()
      return state
    }
    const text = { ...prose(), competitors: [], changed: { items: [{ feature: 'gap-part', competitor: 'sedgepad', text: 'x' }] } }
    const shown = (before: Side, now: Side) => {
      const item = part(html(text, stateOf(now), { kind: 'matrix', ...stateOf(before) }), '<ul class="ch">', '</ul>')
      return [...[...item.matchAll(/<i class="t them (\w+)"/g)].map(m => m[1]), /<p class="k">(.*?)<\/p>/.exec(item)![1].replace(/<[^>]+>/g, '')]
    }

    it('was not compared before the areas were widened', () => {
      assert.deepEqual(shown({ areas: ['Search'] }, { letter: 'h' }), ['out', 'have', 'New in the comparison'])
      assert.deepEqual(shown({ areas: ['Export'] }, { letter: 'h' }), ['todo', 'have', 'Changed at Sedgepad'])
    })

    it('was not checked where the competitor was not on the list', () => {
      assert.deepEqual(shown({ listed: false }, { letter: 'm' }), ['todo', 'none', 'Changed at Sedgepad'])
    })

    it('is judged by the area the feature had in that state', () => {
      const areas = ['Search']
      assert.deepEqual(shown({ areas }, { areas, area: 'Search', letter: 'm' }), ['out', 'none', 'New in the comparison'])
      assert.deepEqual(shown({ areas, area: 'Search' }, { letter: 'm' }), ['todo', 'none', 'Changed at Sedgepad'])
    })

    it('is not compared now where the record went and the areas leave it out', () => {
      assert.deepEqual(shown({ letter: 'm' }, { areas: ['Search'] }), ['none', 'out', 'No longer in the comparison'])
    })

    it('did not change on the page where neither state compares it', () => {
      const [before, now] = [stateOf({ areas: ['Search'] }), stateOf({ areas: ['Search'], letter: 'h' })]
      assert.match(refusal(text, now, { kind: 'matrix', ...before }), /"gap-part" did not change at sedgepad/)
    })
  })

  it('calls an edge lost only where a competitor got the feature', () => {
    const state = everyKind()
    const before = everyKind()
    before.features.features[3].theirs.sedgepad = theirCell('m', 'sedgepad')!
    const text = { ...prose(), changed: { items: [{ feature: 'shared', competitor: 'sedgepad', text: 'Now they have it' }] } }
    assert.match(html(text, state, { kind: 'matrix', ...before }), /<p class="k">No longer only yours</)
  })

  it('refuses an item that did not change and a missing part, and names --since', () => {
    const { state, baseline } = twoStates()
    const unchanged = { ...prose(), changed: { items: [{ feature: 'gap-all', competitor: 'sedgepad', text: 'x' }] } }
    assert.match(refusal(unchanged, state, baseline), /"gap-all" did not change at sedgepad .*--since/)
    assert.match(refusal(prose(), state, baseline), /changed is required.*--since/)
    assert.match(refusal({ ...prose(), changed: {} }, state, baseline), /neither items nor a note/)
  })

  it('leaves the part out on a first run and refuses an item there', () => {
    assert.doesNotMatch(html(), /What changed since/)
    assert.match(refusal({ ...prose(), changed: { items: [{ feature: 'edge', text: 'x' }] } }), /no earlier matrix is committed/)
  })

  it('needs a note when git could not be read, and takes no item', () => {
    const unreadable: Baseline = { kind: 'unreadable' }
    assert.match(html({ ...prose(), changed: { note: 'It is unknown.' } }, undefined, unreadable), /What changed since last time<\/h2><p class="note">It is unknown\./)
    assert.match(refusal(prose(), undefined, unreadable), /changed\.note is required: git could not be read/)
    const item = { items: [{ feature: 'edge', text: 'x' }] }
    assert.match(refusal({ ...prose(), changed: item }, undefined, unreadable), /changed\.note is required[\s\S]*no change can be shown/)
  })

  it('agrees with diff on what moved', () => {
    const { state, baseline } = twoStates()
    assert.equal(baseline.kind, 'matrix')
    if (baseline.kind !== 'matrix') return
    const diff = diffStates(baseline.features, baseline.competitors, state.features, state.competitors)
    const all = [...diff.oursChanges, ...diff.theirsChanges, ...diff.comparisonChanges]
    assert.ok(all.length > 5)
    const page = changedPage(all.map(({ feature, competitor }) => ({ feature, competitor, text: 'x' })))
    assert.equal(part(page, '<ul class="ch">', '</ul>').split('<li>').length - 1, all.length)
  })
})

describe('page: the mark where the page changes its size or its ground', () => {
  it('has colours for the blue advice section, for every state that can stand there', () => {
    // full, half and hollow draw their edge from --e; the other two have colours of their own
    for (const rule of ['.do .them{--e:', '.do .todo{border-color:', '.do .unk{background:']) assert.ok(PAGE_CSS.includes(rule), rule)
    // the sixth, "not compared", cannot: a competitor not compared on the feature is not listed
    const state = everyKind()
    const gap = state.features.features.find(f => f.id === 'gap-part')!
    state.competitors.competitors.find(c => c.id === 'fernleaf')!.areas = ['An area of its own']
    const text = { ...prose(), competitors: [], wontAdd: [], add: [{ feature: gap.id, why: 'x', where: 'y' }] }
    const advice = html(text, state).split('<section class="do"')[1]
    assert.match(advice, /class="who"/)
    assert.doesNotMatch(advice, /class="t them out"|Fernleaf/)
  })

  it('draws the "not compared" dash at 3:1 or more on every ground, light, dark and on paper', () => {
    const colour = PAGE_CSS.match(/\.t\.out\{[^}]*background:var\((--\w+)\)/)![1]!
    // paper sets the colour again, and it has to be the same one
    const again = new RegExp(`\\.out\\{background-color:var\\(${colour}\\)!important\\}`)
    assert.match(PAGE_CSS, again)
    assert.doesNotMatch(PAGE_CSS.replace(/\.t\.out\{[^}]*\}/, '').replace(again, ''), /\.out\{[^}]*(?:background|opacity)/)
    const [light, dark, paper, ...more] = [...PAGE_CSS.matchAll(/:root\{([^}]*)/g)].map(m => new Map([...m[1]!.matchAll(/(--\w+):#([0-9a-f]+)/g)].map(v => [v[1]!, v[2]!])))
    assert.deepEqual(more, [])
    // paper is the light page with its own values on top
    const themes = [light!, dark!, new Map([...light!, ...paper!])]
    const luminance = (hex: string) => {
      const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
      const [r, g, b] = [0, 2, 4].map(at => parseInt(full.slice(at, at + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    for (const theme of themes) {
      for (const ground of ['--bg', '--sheet']) {
        const [low, high] = [luminance(theme.get(colour)!), luminance(theme.get(ground)!)].sort((a, b) => a - b)
        assert.ok((high! + 0.05) / (low! + 0.05) >= 3, `${colour} on ${ground}`)
      }
    }
  })

  it('keeps the short dash short in the change cards', () => {
    const sizes = [...PAGE_CSS.matchAll(/([^{}]*\.ba2 [^{}]*)\{width:64px/g)].map(m => m[1].trim())
    assert.deepEqual(sizes, ['.ba2 .t:not(.out)'])
    assert.match(PAGE_CSS, /\.ba2 \.out\{width:32px;height:4px/)
  })
})

describe('page: light or dark', () => {
  it('follows the system until the reader chooses, and runs no script for it', () => {
    const page = html(prose())
    const choice = part(page, '<fieldset class="th"', '</fieldset>')
    assert.deepEqual([...choice.matchAll(/name="theme" value="(\w+)"( checked)?>(\w+)/g)].map(m => [m[1], !!m[2], m[3]]), [
      ['system', true, 'System'],
      ['light', false, 'Light'],
      ['dark', false, 'Dark']
    ])
    assert.doesNotMatch(page, /<script/)
  })

  it('gives a choice the same colours as the system would, and none of it to paper', () => {
    const colours = (start: string) => {
      const from = PAGE_CSS.indexOf(start)
      assert.ok(from >= 0, start)
      return PAGE_CSS.slice(from + start.length, PAGE_CSS.indexOf('}', from)).match(/--[\w-]+:#\w+/g)
    }
    const chosen = (value: string) => `:root:has([name=theme][value=${value}]:checked){color-scheme:${value};`
    assert.deepEqual(colours(chosen('light')), colours(':root{color-scheme:light dark;'))
    assert.deepEqual(colours(chosen('dark')), colours('@media screen and (prefers-color-scheme:dark){:root{'))
    assert.match(PAGE_CSS, /@media screen\{:root:has\([^{]*light[^{]*\{[^}]*\}\s*:root:has\([^{]*dark[^{]*\{[^}]*\}\}/)
    // a colour left out of the dark look keeps its light value, so these four are meant
    const names = (list: RegExpMatchArray | null) => (list ?? []).map(c => c.split(':')[0])
    const dark = names(colours(chosen('dark')))
    assert.deepEqual(names(colours(chosen('light'))).filter(n => !dark.includes(n)), ['--on-us', '--them', '--on-them', '--on-mix'])
    assert.match(PAGE_CSS.slice(PAGE_CSS.lastIndexOf('@media print{')), /\.th\{display:none\}/)
  })

  it('shows the choice only where it works, and where the keyboard is', () => {
    assert.match(PAGE_CSS, /\n\.th\{display:none;/)
    assert.ok(PAGE_CSS.includes('@supports selector(:has(a)){.th{display:flex}}'))
    assert.match(PAGE_CSS, /\.th label:has\(:focus-visible\)\{outline:3px solid/)
  })
})

describe('page: on paper', () => {
  const paper = PAGE_CSS.slice(PAGE_CSS.lastIndexOf('@media print{'))

  it('takes one layout and one set of colours, whatever the window and the system are', () => {
    // WebKit answers a width query on paper with the width of the window, so none may stand alone
    const widths = [...PAGE_CSS.matchAll(/@media ([^{]*max-width[^{]*)\{/g)].map(m => m[1])
    assert.deepEqual(widths, ['print,(max-width:1100px)', 'print,(max-width:860px)', 'screen and (max-width:600px)'])
    const dark = [...PAGE_CSS.matchAll(/@media ([^{]*prefers-color-scheme[^{]*)\{/g)].map(m => m[1])
    assert.deepEqual(dark, ['screen and (prefers-color-scheme:dark)'])
    assert.doesNotMatch(paper, /\dvw/)
  })

  it('keeps the colours of the marks when backgrounds are left out', () => {
    assert.match(paper, /:root\{[^}]*-webkit-print-color-adjust:exact;print-color-adjust:exact\}/)
  })

  it('holds everything that moves on screen at the place where it ends', () => {
    assert.ok(paper.includes('.c1,.c2,.b1,.b2,.b3,.t{transform:none!important;opacity:1!important}'))
    for (const state of ['have', 'unk', 'todo', 'out']) assert.match(paper, new RegExp(`\\.ba2 \\.${state}\\{[^}]*!important`), state)
  })

  it('lets a page end between blocks and rows, not through them', () => {
    assert.ok(paper.includes('main,.tabs>div{display:flow-root}'))
    assert.ok(paper.includes('.lead,.sheets,.ch,.no,.yes,.tabs,.gs>div{display:block}'))
    const whole = paper.match(/([^{}]*)\{break-inside:avoid\}\n\.do/)![1].trim().split(',')
    for (const block of ['.b2', '.b3', '.c2', '.b4', '.rival header', '.row']) assert.ok(whole.includes(block), block)
  })

  it('leaves no page empty', () => {
    // a caption, or the heading of an empty sheet, that holds on to what follows sends all the sheets to page 2 in Chrome
    const held = [...paper.matchAll(/([^{}]*)\{break-after:avoid\}/g)].map(m => m[1].split('\n').at(-1))
    assert.deepEqual(held, [':is(h1,h2,h3,h4,.hd):not(:last-child)'])
    assert.ok(paper.includes('main+footer{padding-bottom:0}'))
  })
})

describe('page: prose that is refused', () => {
  it('names every problem in one message', () => {
    const text = prose()
    delete text.limits
    text.links = ['https://x.example']
    text.lang = 'turkish'
    text.competitors[0].points[0].feature = 'nope'
    text.competitors[1].id = 'nobody-tracks-this'
    text.wontAdd[0].count = 3
    text.add = Array.from({ length: 6 }, (_, i) => ({ title: `T${i}`, why: 'w', where: 'x' }))
    text.labels = { nonsense: 'x', behindOnly: 'Behind' }
    const message = refusal(text)
    for (const problem of [
      /limits is required/,
      /unknown field "links"/,
      /lang "turkish" is not a language tag/,
      /competitors\[0\] points\[0\] feature "nope" is not in the matrix/,
      /competitors\[1\] competitor "nobody-tracks-this" is not tracked/,
      /wontAdd\[0\] unknown field "count"/,
      /add has 6 items: at most 5/,
      /unknown label "nonsense"/,
      /labels\.behindOnly has no placeholder, and needs \{n\}/
    ]) assert.match(message, problem)
    assert.match(message, /^no page was written: prose\.json has \d+ problems\n/)
  })

  it('refuses a point against the matrix', () => {
    const point = (feature: string) => ({ ...prose(), competitors: [{ id: 'sedgepad', line: 'l', points: [{ feature, they: 'a', you: 'b', user: 'c' }] }] })
    for (const feature of ['shared', 'nobody', 'page-down', 'not-looked']) {
      assert.match(refusal(point(feature)), /the matrix puts neither side ahead/, feature)
    }
  })

  it('lets only a feature told above go without You and Your user', () => {
    const text = prose()
    text.competitors.reverse()
    assert.match(refusal(text), /competitors\[0\] points\[0\] you is required[\s\S]*points\[0\] user is required/)
  })

  it('takes at most three points in one direction', () => {
    const state = everyKind()
    state.features.features = 'abcd'.split('').map(id => row(id, undefined, 'mhmm', ['sedgepad', 'fernleaf', 'marshlight']))
    const points = 'abcd'.split('').map(feature => ({ feature, they: 'a', you: 'b', user: 'c' }))
    const text = { ...prose(), competitors: [{ id: 'sedgepad', line: 'l', points }], wontAdd: [], add: [], addNote: 'n' }
    assert.match(refusal(text, state), /4 points on what they have: at most 3/)
  })

  it('refuses the same thing twice, an item that is feature and title, and an empty add without a note', () => {
    const text = prose()
    text.competitors.push(text.competitors[1])
    text.add = [{ feature: 'gap-all', title: 'x', why: 'w', where: 'x' }, { why: 'w', where: 'x' }]
    const message = refusal(text)
    assert.match(message, /competitor "fernleaf" is given twice/)
    assert.match(message, /add\[0\] needs a feature .* one of the two/)
    assert.match(message, /add\[1\] needs a feature/)
    assert.match(refusal({ ...prose(), add: [] }), /addNote is required when add is empty/)
    const both = { ...prose(), wontAdd: [{ feature: 'gap-all', why: 'w' }, { feature: 'edge', why: 'w' }], add: [{ feature: 'gap-all', why: 'w', where: 'w' }, { feature: 'shared', why: 'w', where: 'w' }] }
    assert.match(refusal(both), /wontAdd\[1\] feature "edge": the matrix says that your side has it[\s\S]*add\[0\] feature "gap-all" is in wontAdd too[\s\S]*add\[1\] feature "shared": the matrix says/)
  })

  it('refuses what is not a JSON object, and values of the wrong type', () => {
    assert.match(refusal([]), /not a JSON object/)
    assert.throws(() => buildPage('{', 'stdin', everyKind(), FIRST_RUN, TODAY), /stdin is not JSON/)
    const message = refusal({ ...prose(), result: 3, competitors: 'x', wontAdd: [1], labels: [] })
    assert.match(message, /result is not a text/)
    assert.match(message, /competitors is not a list/)
    assert.match(message, /wontAdd\[0\] is not an object/)
    assert.match(message, /labels is not an object/)
  })
})

describe('page: language', () => {
  it('sets the language and lays translated labels over the English ones', () => {
    const { html: page, englishLabels } = build({ ...prose(), lang: 'tr', labels: { allTitle: 'Bütün özellikler', filterGaps: '{n} eksik' } })
    assert.match(page, /<html lang="tr" dir="ltr">/)
    assert.match(page, /<h2>Bütün özellikler<\/h2>/)
    assert.match(page, /<b>3<\/b> eksik/)
    assert.match(page, /1 Aralık 2026/)
    assert.match(page, /What I would not add/)
    assert.equal(englishLabels.length, Object.keys(ENGLISH).length - 2)
    assert.ok(englishLabels.includes('wontAddTitle'))
    assert.deepEqual(build(prose()).englishLabels, [])
  })

  it('picks the plural form of the language, and refuses one it does not have', () => {
    const forms = { one: '{n} брешь', few: '{n} бреши', many: '{n} брешей', other: '{n} бреши' }
    assert.match(html({ ...prose(), lang: 'ru', labels: { filterGaps: forms } }), /<b>3<\/b> бреши/)
    const message = refusal({ ...prose(), lang: 'tr', labels: { filterGaps: { few: '{n} x' }, you: { other: 'Sen' } } })
    assert.match(message, /labels\.filterGaps has no "other" form/)
    assert.match(message, /labels\.filterGaps\.few: the plural forms of tr are/)
    assert.match(message, /labels\.you holds no number/)
  })

  it('runs right to left where the language does, with names kept apart', () => {
    const page = html({ ...prose(), lang: 'ar' })
    assert.match(page, /<html lang="ar" dir="rtl">/)
    assert.match(page, /<bdi>Sedgepad<\/bdi>/)
    assert.match(page, /<bdi lang="en"><b>3<\/b> gaps<\/bdi>/)
    assert.match(html({ ...prose(), lang: 'pt-BR' }), /<html lang="pt-BR" dir="ltr">/)
  })

  it('refuses a tag that is not one', () => {
    for (const lang of ['tr_TR', 'turkish', '"><script>', 'x']) assert.match(refusal({ ...prose(), lang }), /is not a language tag/, lang)
  })
})
