/**
 * The report as one page: state, baseline, prose and date in, HTML out.
 *
 * Every count, list, square, link and basis comes from the cells. Names,
 * notes and URLs in them come from web pages, so all text goes through
 * esc() or prose(), and nothing here writes a script, a style or an
 * address of its own.
 */

import type { Basis, Competitor, CompetitorsFile, Feature, FeaturesFile } from './types.ts'
import type { LabelKey } from './page-labels.ts'
import type { Baseline, Prose, ProseAdvice, ProsePoint } from './page-prose.ts'
import type { CellState, Row } from './report.ts'
import { areaKey, isCompared } from './areas.ts'
import { PAGE_CSS } from './page-css.ts'
import { readProse } from './page-prose.ts'
import { summarize, versus } from './report.ts'

export interface Page {
  html: string
  /** Labels nobody passed for a page that is not in English */
  englishLabels: LabelKey[]
}

/** What the sheets name before the rest becomes one line */
const GAPS_NAMED = 24
const OTHERS_NAMED = 12
/** From here on one area takes the width of the page */
const WIDE_FROM = 5

const RTL_SCRIPTS = ['Arab', 'Hebr', 'Syrc', 'Thaa', 'Nkoo', 'Adlm', 'Rohg', 'Mand', 'Samr']

const esc = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
/** Plain text, except that backticks mark code */
const prose = (text: string) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>')
/** Text whose direction is its own and not the page's */
const own = (text: string) => `<bdi>${prose(text)}</bdi>`

const STATE: Record<CellState, { css: string; label: LabelKey }> = {
  have: { css: 'have', label: 'have' },
  partial: { css: 'part', label: 'partial' },
  missing: { css: 'none', label: 'missing' },
  unknown: { css: 'unk', label: 'unknown' },
  unchecked: { css: 'todo', label: 'unchecked' },
  'not-compared': { css: 'out', label: 'notCompared' }
}

type Side = 'us' | 'them'

/** The one mark of the page. Without a label the words next to it already say it */
function tile(state: CellState, side: Side, label?: string): string {
  const name = label === undefined ? 'aria-hidden="true"' : `role="img" aria-label="${esc(label)}"`
  return `<i class="t ${side} ${STATE[state].css}" ${name}>${state === 'unknown' ? '?' : ''}</i>`
}

/**
 * Where a link goes, as the reader sees it: always the real host, except on
 * the site of the product the text is about, where the path says enough.
 */
function shownUrl(url: string, site?: string): string {
  const bareHost = (u: URL) => u.host.replace(/^www\./, '')
  const target = new URL(url)
  const path = target.pathname.replace(/\/$/, '') + target.search + target.hash
  const atHome = site !== undefined && bareHost(new URL(site)) === bareHost(target)
  return atHome && path !== '' ? path.replace(/^\//, '') : bareHost(target) + path
}

const link = (url: string, site?: string) => `<a href="${esc(url)}" rel="noreferrer"><bdi>${esc(shownUrl(url, site))}</bdi></a>`

type Place = 'gap' | 'both' | 'edge' | 'outUnknown' | 'outUnchecked' | 'outUncompared' | 'outPartOnlyYours' | 'outNeither'
const OUTSIDE = ['outUnknown', 'outUnchecked', 'outUncompared', 'outPartOnlyYours', 'outNeither'] as const

/** Every row has exactly one place at the top; outside the sheets it is the first reason that applies */
function placeOf(row: Row, gaps: Set<string>, edges: Set<string>): Place {
  if (gaps.has(row.id)) return 'gap'
  if (edges.has(row.id)) return 'edge'
  if (row.ours === 'have' && row.haveIt.length > 0) return 'both'
  if (row.unknownCells.length > 0) return 'outUnknown'
  if (row.ours === 'unchecked' || row.tally.unchecked > 0) return 'outUnchecked'
  if (row.compared === 0) return 'outUncompared'
  return row.ours === 'partial' ? 'outPartOnlyYours' : 'outNeither'
}

interface Area {
  name: string | null
  rows: Row[]
}

/** In the order of the matrix, two spellings as one area, rows without an area last */
function areasOf(rows: Row[]): Area[] {
  const areas = new Map<string, Area>()
  const without: Area = { name: null, rows: [] }
  for (const row of rows) {
    if (!row.area) {
      without.rows.push(row)
      continue
    }
    const key = areaKey(row.area)
    if (!areas.has(key)) areas.set(key, { name: row.area, rows: [] })
    areas.get(key)!.rows.push(row)
  }
  return without.rows.length > 0 ? [...areas.values(), without] : [...areas.values()]
}

/** Two columns of about the same height, the order kept */
function inColumns(areas: Area[]): Area[][] {
  const height = (part: Area[]) => part.reduce((sum, area) => sum + area.rows.length + 2, 0)
  let best = areas.length
  let least = Infinity
  for (let i = 1; i < areas.length; i++) {
    const tallest = Math.max(height(areas.slice(0, i)), height(areas.slice(i)))
    if (tallest < least) [best, least] = [i, tallest]
  }
  return [areas.slice(0, best), areas.slice(best)].filter(column => column.length > 0)
}

const isIndirect = (competitor: Competitor) => competitor.group === 'indirect'

function render(features: FeaturesFile, tracked: CompetitorsFile, text: Prose, today: string): string {
  // Direct ones first, wherever products stand next to each other.
  const direct = tracked.competitors.filter(c => !isIndirect(c))
  const indirect = tracked.competitors.filter(isIndirect)
  const competitors = [...direct, ...indirect]
  /** Where the line between the groups goes: only a table with both has one */
  const lineBefore = direct.length > 0 ? indirect[0] : undefined
  const { labels, lang } = text
  const listed: CompetitorsFile = { version: 1, competitors }
  const summary = summarize(features, listed)
  const { rows, gaps, edges } = summary
  const gapIds = new Set(gaps.map(r => r.id))
  const edgeIds = new Set(edges.map(r => r.id))
  const placed = new Map<Place, Row[]>()
  for (const row of rows) {
    const place = placeOf(row, gapIds, edgeIds)
    placed.set(place, [...(placed.get(place) ?? []), row])
  }
  const featureOf = new Map(features.features.map(f => [f.id, f]))

  // ── words ──

  const inEnglish = new Set(new Intl.Locale(lang).language === 'en' ? [] : labels.english)
  /** A label as HTML; `values` are HTML already. One left in English keeps its own direction */
  const say = (key: LabelKey, values: Record<string, string> = {}, n?: number) => {
    const html = prose(labels.template(key, n)).replace(/\{([a-z]+)\}/g, (hole, name: string) => values[name] ?? hole)
    return inEnglish.has(key) ? `<bdi lang="en">${html}</bdi>` : html
  }
  const count = (key: LabelKey, n: number) => say(key, { n: String(n) }, n)
  const boldCount = (key: LabelKey, n: number) => say(key, { n: `<b>${n}</b>` }, n)
  const arabic = new Intl.Locale(lang).maximize().script === 'Arab'
  const named = (names: string[]) => names.map(own).join(arabic ? '، ' : ', ')
  const sentence = (names: string[]) =>
    new Intl.ListFormat(lang, { type: 'conjunction', style: 'long' })
      .formatToParts(names)
      .map(part => (part.type === 'element' ? own(part.value) : esc(part.value)))
      .join('')
  const stateLabel = (who: string, state: CellState) => `${who}: ${labels.template(STATE[state].label)}`
  const you = labels.template('you')
  const basisWords = (basis: Basis | undefined) => (basis === 'claimed' || basis === 'reported' ? say(basis) : '')

  const oursState = (feature: Feature): CellState => feature.ours?.status ?? 'unchecked'
  const theirState = (feature: Feature, competitor: Competitor): CellState =>
    isCompared(competitor, feature) ? (feature.theirs[competitor.id]?.status ?? 'unchecked') : 'not-compared'

  // ── top ──

  const headline = (): string => {
    const line = (html: string) => `<span>${html}</span>`
    if (gaps.length > 0 && edges.length > 0) {
      return `${line(count('behindFirst', gaps.length))} ${line(count('aloneSecond', edges.length))}`
    }
    if (gaps.length > 0) return line(count('behindOnly', gaps.length))
    return line(edges.length > 0 ? count('aloneOnly', edges.length) : say('neither'))
  }

  const nameItem = (row: Row, extra = '') => `<li>${own(row.name)}${extra && ` <small>(${extra})</small>`}</li>`
  const more = (n: number) => (n > 0 ? `<p class="more"><a href="#all">${count('moreInList', n)}</a></p>` : '')

  const gapSheet = (): string => {
    const byReach = [...gaps].sort((a, b) => b.haveIt.length - a.haveIt.length)
    const shown = byReach.slice(0, GAPS_NAMED)
    const groups = [...new Set(shown.map(r => r.haveIt.length))].map(n => {
      const items = shown.filter(r => r.haveIt.length === n)
      return `<div><h3>${count('atCompetitors', n)}</h3><ul>${items.map(r => nameItem(r, r.ours === 'partial' ? say('youHavePart') : '')).join('')}</ul></div>`
    })
    return (groups.length > 0 ? `<div class="gs">${groups.join('')}</div>` : '') + more(gaps.length - shown.length)
  }
  const otherSheet = (all: Row[], extra: (row: Row) => string = () => ''): string => {
    const shown = all.slice(0, OTHERS_NAMED)
    return (shown.length > 0 ? `<ul>${shown.map(r => nameItem(r, extra(r))).join('')}</ul>` : '') + more(all.length - shown.length)
  }
  const both = placed.get('both') ?? []
  const notEstablished = (row: Row): string => {
    const n = row.tally.unknown + row.tally.unchecked
    return n > 0 ? count('notKnownAt', n) : ''
  }

  const outside = OUTSIDE.flatMap((reason): Array<[LabelKey, Row[]]> => {
    const found = placed.get(reason)
    return found ? [[reason, found]] : []
  })
  const outsideCount = outside.reduce((sum, [, found]) => sum + found.length, 0)
  const outsideBox = outsideCount === 0 ? '' : `
<section class="b4"><span class="q" aria-hidden="true">?</span><div><h2>${count('outsideSheets', outsideCount)}</h2>${outside
    .map(([reason, found]) => `<p>${say(reason, { names: named(found.map(r => r.name)) })}</p>`)
    .join('')}</div></section>`

  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' })
  const themeSwitch = `<fieldset class="th"><legend class="sr">${say('theme')}</legend>${(
    [['system', 'themeSystem'], ['light', 'themeLight'], ['dark', 'themeDark']] as const
  )
    .map(([value, key]) => `<label><input type="radio" name="theme" value="${value}"${value === 'system' ? ' checked' : ''}>${say(key)}</label>`)
    .join('')}</fieldset>`
  const top = `<header><div class="wrap lead"><div class="bar"><p class="meta">${say('compared', {
    name: `<b>${own(text.project)}</b>`,
    names: sentence(competitors.map(c => c.name))
  })} · ${count('features', rows.length)} · ${esc(date.format(new Date(today)))}</p>${themeSwitch}</div>
<h1>${headline()}</h1>
<div><h2 class="sr">${say('result')}</h2><p>${prose(text.result)}</p><p class="go"><a href="#add">${say('toAdvice')}</a></p></div></div>
<div class="sheets"><div class="s1"></div><div class="s2"></div><div class="s3"></div>
<p class="cap c1">${say('theyHaveSheet')}</p>
<section class="b b1"><h2><span class="n">${gaps.length}</span> <span>${say('gapSheet')}</span></h2>${gapSheet()}</section>
<section class="b b2"><h2><span class="n">${both.length}</span> ${say('bothSheet')}</h2>${otherSheet(both)}</section>
<section class="b b3"><h2><span class="n">${edges.length}</span> ${say('edgeSheet')}</h2>${otherSheet(edges, notEstablished)}</section>
<p class="cap c2">${say('youHaveSheet')}</p>${outsideBox}
</div></header>`

  // ── what changed ──

  const arrow =
    '<svg viewBox="0 0 28 16" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M1 8h24M18 1l7 7-7 7"/></svg>'
  const nameOf = (id: string) => competitors.find(c => c.id === id)!.name
  const changes = (): string => {
    if (!text.changed) return ''
    const { note, items } = text.changed
    const cards = items.map(item => {
      const side: Side = item.competitor === undefined ? 'us' : 'them'
      const who = item.competitor === undefined ? you : nameOf(item.competitor)
      const square = (state: CellState, when: LabelKey) =>
        `<div>${tile(state, side, labels.template(STATE[state].label))}${say(when)}</div>`
      return `<li><div class="ba2">${square(item.from, 'before')}${arrow}${square(item.to, 'now')}<strong>${own(who)}</strong></div><p class="k">${say(item.heading, { name: own(who) })}</p><h3>${own(featureOf.get(item.feature)!.name)}</h3><p>${prose(item.text)}</p></li>`
    })
    return `<section class="wrap"><h2>${say('changedTitle')}</h2>${note ? `<p class="note">${prose(note)}</p>` : ''}${
      cards.length > 0 ? `<ul class="ch">${cards.join('')}</ul>` : ''
    }</section>\n`
  }

  // ── each competitor ──

  const points = (competitor: Competitor, heading: 'theyHave' | 'youHave', told: ProsePoint[], total: number): string => {
    if (told.length === 0) return ''
    const selection =
      told.length < total ? ` <small>(${say('selection', { n: String(told.length), total: String(total) }, told.length)})</small>` : ''
    const items = told.map(({ name, ours, theirs, they, you: mine, user }) => {
      const sources = [theirs.evidence.map(url => link(url, competitor.url)).join(', '), basisWords(theirs.basis)].filter(Boolean).join(', ')
      return `<li class="pt"><div class="what"><h4>${own(name)}</h4>${user ? `<p><b>${say('yourUser')}:</b> ${prose(user)}</p>` : ''}</div>
<div class="side them ${STATE[theirs.status].css}"><b>${tile(theirs.status, 'them', labels.template(STATE[theirs.status].label))}${own(competitor.name)}</b><p>${prose(they)} <span class="src">(${sources})</span></p></div>
<div class="side us ${STATE[ours.status].css}"><b>${tile(ours.status, 'us', labels.template(STATE[ours.status].label))}${say('you')}</b><p>${mine ? prose(mine) : say(STATE[ours.status].label)}</p></div></li>`
    })
    return `<h3>${say(heading, { name: own(competitor.name) })}${selection}</h3><ul>${items.join('')}</ul>`
  }

  const rival = (competitor: Competitor): string => {
    const told = text.competitors.find(c => c.id === competitor.id)
    const { theyHave, weHave } = versus(features, listed, competitor.id)
    const areas = competitor.areas ? ` <strong>${say('onlyInAreas', { names: named(competitor.areas) })}</strong>` : ''
    return `<section class="wrap rival"><header><div><h2><a href="${esc(competitor.url)}" rel="noreferrer">${own(competitor.name)}</a></h2><p>${told ? prose(told.line) : own(competitor.why)}${areas && !told ? '<br>' : ''}${areas}</p></div>
<div class="tug"><p class="ta">${boldCount('theyAhead', theyHave.length)}</p><p class="tb">${boldCount('youAhead', weHave.length)}</p><span class="ba">${tile('have', 'them').repeat(theyHave.length)}</span><span class="bb">${tile('have', 'us').repeat(weHave.length)}</span></div></header>
${told ? points(competitor, 'theyHave', told.they, theyHave.length) + points(competitor, 'youHave', told.we, weHave.length) : ''}</section>`
  }
  // The ones the report tells first, in its order: a short point refers to an earlier one.
  // readProse has seen to it that no direct one is told after an indirect one.
  const toldFirst = [
    ...text.competitors.map(told => competitors.find(c => c.id === told.id)!),
    ...competitors.filter(c => !text.competitors.some(told => told.id === c.id))
  ]

  const indirectPart = indirect.length === 0 ? [] : [
    `<section class="grp"><div class="wrap"><h2>${say('indirectTitle')}</h2><p>${say('indirectMeans')}</p></div></section>`,
    ...toldFirst.filter(isIndirect).map(rival)
  ]

  // ── every feature ──

  const unknownIds = new Set(summary.unknowns.map(r => r.id))
  const uncheckedIds = new Set(summary.unchecked.map(r => r.id))
  const uncomparedIds = new Set(summary.uncompared.map(r => r.id))
  const FILTERS: Array<[string, Set<string>, LabelKey]> = [
    ['gap', gapIds, 'filterGaps'],
    ['edge', edgeIds, 'filterEdges'],
    ['unk', unknownIds, 'filterUnknown'],
    ['todo', uncheckedIds, 'filterUnchecked'],
    ['unc', uncomparedIds, 'filterUncompared']
  ]
  const filterChoice = (value: string, n: number, key: LabelKey) =>
    `<label><input type="radio" name="show" value="${value}"${value === 'all' ? ' checked' : ''}><span>${boldCount(key, n)}</span></label>`

  const detail = (who: string, state: CellState, say2: string, from: string) =>
    `<div><dt>${who}</dt><dd><b>${say(STATE[state].label)}</b>${say2 && `: ${say2}`}${from && ` <span class="src">(${from})</span>`}</dd></div>`
  const details = (feature: Feature): string => {
    const { ours } = feature
    const mine = detail(
      say('you'),
      oursState(feature),
      ours?.note ? own(ours.note) : '',
      (ours?.evidence ?? []).map(path => `<code>${esc(path)}</code>`).join(', ')
    )
    const theirs = competitors.filter(c => isCompared(c, feature)).map(c => {
      const state = theirState(feature, c)
      const cell = state === 'unchecked' ? undefined : feature.theirs[c.id]
      const note = cell?.note ? own(cell.note) : state === 'missing' ? say('notOnPages') : ''
      return detail(own(c.name), state, note, [...(cell?.evidence ?? []).map(url => link(url, c.url)), basisWords(cell?.basis)].filter(Boolean).join(', '))
    })
    return mine + theirs.join('')
  }
  /** The arrow of a row stays on the line of the last word, unless that word needs the whole line */
  const withArrow = (name: string): string => {
    const [, start, last] = /^(.*?)(\S+)$/s.exec(name)!
    const insideCode = start.split('`').length % 2 === 0
    return last.length > 20 || insideCode ? `${prose(name)}<span class="lw"></span>` : `${prose(start)}<span class="lw">${prose(last)}</span>`
  }
  const rowHtml = (row: Row): string => {
    const feature = featureOf.get(row.id)!
    const kinds = FILTERS.filter(([, ids]) => ids.has(row.id)).map(([kind]) => ` ${kind}`)
    const cell = (html: string, css = 'c') => `<span class="${css}">${html}</span>`
    const cells = [
      cell(tile(oursState(feature), 'us', stateLabel(you, oursState(feature)))),
      ...competitors.map(c => cell(tile(theirState(feature, c), 'them', stateLabel(c.name, theirState(feature, c))), c === lineBefore ? 'c g2' : 'c'))
    ]
    return `<details class="row${kinds.join('')}"><summary><span class="fn"><bdi>${withArrow(row.name)}</bdi></span>${cells.join('')}</summary><dl>${details(feature)}</dl></details>`
  }
  const press = (a: Row, b: Row) =>
    Number(gapIds.has(b.id)) - Number(gapIds.has(a.id)) || Number(edgeIds.has(a.id)) - Number(edgeIds.has(b.id)) || b.haveIt.length - a.haveIt.length
  // The first column holds the feature, the second one our side.
  const groupHead = (key: LabelKey, before: number, n: number) =>
    n === 0 ? '' : `<b class="g" style="grid-column:${before + 3}/span ${n}" aria-hidden="true">${say(key)}</b>`
  const groupHeads =
    indirect.length === 0 ? '' : groupHead('directGroup', 0, direct.length) + groupHead('indirectGroup', direct.length, indirect.length)
  const areaHtml = (area: Area): string => {
    const numbers = ([['filterGaps', gapIds], ['filterEdges', edgeIds]] as const)
      .map(([key, ids]) => [key, area.rows.filter(r => ids.has(r.id)).length] as const)
      .filter(([, n]) => n > 0)
      .map(([key, n]) => count(key, n))
    const heads = [`<span class="me" aria-hidden="true">${say('you')}</span>`, ...competitors.map(c => `<span${c === lineBefore ? ' class="g2"' : ''} aria-hidden="true">${own(c.name)}</span>`)]
    return `<section class="area"><div class="hd"><h3>${area.name === null ? say('noArea') : own(area.name)}${numbers.length > 0 ? `<small>${numbers.join(', ')}</small>` : ''}</h3>${groupHeads}${heads.join('')}</div>${[...area.rows].sort(press).map(rowHtml).join('')}</section>`
  }
  const areas = areasOf(rows)
  const columns = competitors.length >= WIDE_FROM || areas.length === 1 ? [areas] : inColumns(areas)
  const layout = `tabs${columns.length === 1 ? ' one' : ''}${competitors.length >= WIDE_FROM ? ' wide' : ''}${indirect.length > 0 ? ' two' : ''}`
  const legend = (['have', 'partial', 'missing'] as const)
    .map(state => `<li>${tile(state, 'us')}${tile(state, 'them')}${say(STATE[state].label)}</li>`)
    .concat((['unknown', 'unchecked', 'not-compared'] as const).map(state => `<li>${tile(state, 'them')}${say(STATE[state].label)}</li>`))
    .concat(lineBefore ? [`<li class="ln"><i aria-hidden="true"></i>${say('afterLine')}</li>`] : [])
  const list = `<section class="wrap list" id="all"><h2>${say('allTitle')}</h2>
<fieldset class="fl"><legend class="sr">${say('show')}</legend>${filterChoice('all', rows.length, 'filterAll')}${FILTERS.filter(([, ids]) => ids.size > 0)
    .map(([value, ids, key]) => filterChoice(value, ids.size, key))
    .join('')}</fieldset>
<p class="trust">${prose(text.limits)}</p>
<ul class="lg">${legend.join('')}</ul>
<div class="${layout}" style="--k:${competitors.length + 1}">${columns.map(column => `<div>${column.map(areaHtml).join('')}</div>`).join('')}</div></section>`

  // ── advice ──

  const who = (featureId: string): string => {
    const feature = featureOf.get(featureId)!
    const items = competitors.filter(c => isCompared(c, feature)).map(c => {
      const state = theirState(feature, c)
      return `<li>${tile(state, 'them', labels.template(STATE[state].label))}${own(c.name)}</li>`
    })
    return items.length > 0 ? `<ul class="who">${items.join('')}</ul>` : ''
  }
  const wontAdd = text.wontAdd.length === 0 ? '' : `<section class="wrap"><h2>${say('wontAddTitle')}</h2><ul class="no">${text.wontAdd
    .map(({ feature, why }) => `<li><h3>${own(featureOf.get(feature)!.name)}</h3>${who(feature)}<p>${prose(why)}</p></li>`)
    .join('')}</ul></section>\n`

  /** The pages of every compared competitor that has the feature */
  const pagesOf = (featureId: string): string[] => {
    const feature = featureOf.get(featureId)!
    const haveIt = rows.find(r => r.id === featureId)!.haveIt
    return [...new Set(haveIt.flatMap(id => feature.theirs[id].evidence))]
  }
  const advice = (item: ProseAdvice, i: number): string => {
    const line = (key: LabelKey, value: string | undefined) => (value ? `<p><b>${say(key)}:</b> ${prose(value)}</p>` : '')
    const pages = item.feature ? pagesOf(item.feature) : []
    return `<li><span class="n">${i + 1}</span><div><h3>${own(item.feature ? featureOf.get(item.feature)!.name : item.title!)}</h3>${item.feature ? who(item.feature) : ''}${
      pages.length > 0 ? `<p class="src">${say('pages')}: ${pages.map(url => link(url)).join(', ')}</p>` : ''
    }</div><div>${line('they', item.they)}${line('you', item.you)}${line('yourUser', item.user)}${item.they || item.you || item.user ? line('why', item.why) : `<p>${prose(item.why)}</p>`}${line('where', item.where)}</div></li>`
  }
  const advices = `<section class="do" id="add"><div class="wrap"><h2>${say('addTitle')}</h2>${
    text.add.length > 0 ? `<p class="open">${say('adviceBasis')}</p>` : ''
  }${text.addNote ? `<p class="open">${prose(text.addNote)}</p>` : ''}${
    text.add.length > 0 ? `<ol class="yes">${text.add.map(advice).join('')}</ol>` : ''
  }</div></section>`

  const rtl = RTL_SCRIPTS.includes(new Intl.Locale(lang).maximize().script ?? '')
  return `<!DOCTYPE html>
<html lang="${esc(new Intl.Locale(lang).toString())}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer">
<title>lidar: ${esc(text.project)}</title><style>
${PAGE_CSS}
</style></head><body>
${top}
<main>
${changes()}${[...toldFirst.filter(c => !isIndirect(c)).map(rival), ...indirectPart].join('\n')}
${list}
${wontAdd}${advices}
</main>
<footer class="wrap"><p><b>${say('next')}:</b> ${say('nextCommit')}</p><p>${say(tracked.indirectSearchedAt === undefined ? 'nextDiscoverIndirect' : 'nextDiscover')}</p></footer>
</body></html>
`
}

/**
 * The whole page, or an error that names every problem of the prose.
 * `label` is what the prose came from, for that message.
 */
export function buildPage(
  raw: string,
  label: string,
  state: { features: FeaturesFile; competitors: CompetitorsFile },
  baseline: Baseline,
  today: string
): Page {
  const { features, competitors } = state
  if (competitors.competitors.length === 0) throw new Error('no page was written: no competitor is tracked, so there is nothing to show')
  if (features.features.length === 0) throw new Error('no page was written: the matrix has no feature, so there is nothing to show')
  const text = readProse(raw, label, features, competitors, baseline)
  const isEnglish = new Intl.Locale(text.lang).language === 'en'
  return { html: render(features, competitors, text, today), englishLabels: isEnglish ? [] : text.labels.english }
}
