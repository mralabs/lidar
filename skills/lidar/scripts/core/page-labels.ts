/**
 * The page's own words: English built in, translated ones checked and
 * laid over them.
 *
 * A label takes a bare name ("Sedgepad: they have it"), because code cannot
 * add a case ending to one. A label with a number may have one text per
 * plural form of the page's language.
 */

/** One text per plural form, as Intl.PluralRules names them */
type Forms = { other: string } & Partial<Record<Intl.LDMLPluralRule, string>>

/** An object here is what marks a label as one that takes plural forms */
export const ENGLISH = {
  you: 'You',
  compared: '{name} compared with {names}',
  features: { one: '{n} feature', other: '{n} features' },
  behindOnly: { one: 'Behind on {n} feature.', other: 'Behind on {n} features.' },
  behindFirst: { one: 'Behind on {n} feature,', other: 'Behind on {n} features,' },
  aloneSecond: { one: 'alone with {n}.', other: 'alone with {n}.' },
  aloneOnly: { one: 'Alone with {n} feature.', other: 'Alone with {n} features.' },
  neither: 'No gap and nothing of your own found so far.',
  theme: 'Colours',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  result: 'Result',
  toAdvice: 'What I would add',

  theyHaveSheet: 'Competitors have it',
  youHaveSheet: 'You have it',
  gapSheet: 'You do not have it, or only a part',
  bothSheet: 'You both have it',
  edgeSheet: 'Only you have it',
  atCompetitors: { one: '{n} has it', other: '{n} have it' },
  youHavePart: 'you have a part',
  notKnownAt: { one: 'not known at {n}', other: 'not known at {n}' },
  moreInList: { one: '{n} more, in the list below', other: '{n} more, in the list below' },
  outsideSheets: { one: '{n} feature is on neither sheet', other: '{n} features are on neither sheet' },
  outUnknown: 'Nothing can be said yet, because something could not be checked: {names}.',
  outUnchecked: 'Nothing can be said yet, because something is not checked so far: {names}.',
  outUncompared: 'Compared with no one: {names}.',
  outPartOnlyYours: 'You have a part, and no one else has it: {names}.',
  outNeither: 'Neither you nor they have it: {names}.',

  changedTitle: 'What changed since last time',
  before: 'Before',
  now: 'Now',
  newGap: 'New gap',
  gapClosed: 'Gap closed',
  onlyYoursNow: 'Only yours now',
  noLongerOnlyYours: 'No longer only yours',
  newInComparison: 'New in the comparison',
  noLongerCompared: 'No longer in the comparison',
  changedAt: 'Changed at {name}',
  changedYours: 'Changed on your side',

  directGroup: 'Direct',
  indirectGroup: 'Indirect',
  afterLine: 'After this line: indirect competitors',
  indirectTitle: 'Indirect competitors',
  indirectMeans: 'Another kind of product that people use for the same job. The numbers on this page count them too.',

  onlyInAreas: 'Compared only in: {names}.',
  theyAhead: { one: '{n} feature where they are ahead', other: '{n} features where they are ahead' },
  youAhead: { one: '{n} feature where you are ahead', other: '{n} features where you are ahead' },
  theyHave: '{name}: they have it, you do not or only in part',
  youHave: '{name}: you have it, they do not or only in part',
  selection: { one: 'the most telling {n} of {total}', other: 'the most telling {n} of {total}' },
  yourUser: 'Your user',
  claimed: 'their own claim',
  reported: 'a review says',

  allTitle: 'All features',
  show: 'Show',
  filterAll: { one: '{n} feature', other: '{n} features' },
  filterGaps: { one: '{n} gap', other: '{n} gaps' },
  filterEdges: { one: '{n} only yours', other: '{n} only yours' },
  filterUnknown: { one: '{n} could not be checked at one or more products', other: '{n} could not be checked at one or more products' },
  filterUnchecked: { one: '{n} not checked yet at one or more products', other: '{n} not checked yet at one or more products' },
  filterUncompared: { one: '{n} compared with no one', other: '{n} compared with no one' },
  noArea: 'Without an area',
  have: 'There',
  partial: 'In part',
  missing: 'Not there',
  unknown: 'Could not be checked',
  unchecked: 'Not checked yet',
  notCompared: 'Not compared',
  notOnPages: 'not on the pages that were read',

  wontAddTitle: 'What I would not add',
  addTitle: 'What I would add',
  adviceBasis: 'My advice, from the comparison above and this project\'s own documents. The first one first. A comparison cannot show a need that no competitor serves. I did not estimate effort.',
  they: 'They',
  why: 'Why',
  where: 'Where',
  pages: 'Pages',
  next: 'Next',
  nextCommit: 'commit `.lidar/`, so that the next run can show what changed.',
  nextDiscover: 'To look for competitors you do not track yet: `/lidar discover`',
  nextDiscoverIndirect: 'To look for competitors you do not track yet, also other kinds of products for the same job, which nobody has looked for here: `/lidar discover`'
} satisfies Record<string, string | Forms>

export type LabelKey = keyof typeof ENGLISH

/** A label ready to use: the texts, and the rules that pick one by number */
export interface Labels {
  /** The template for `key`. `n` picks the plural form */
  template(key: LabelKey, n?: number): string
  /** Labels nobody passed, so they stand in English */
  english: LabelKey[]
}

const placeholders = (text: string) => [...new Set(text.match(/\{[a-z]+\}/g) ?? [])].sort().join(' ')

function checkText(key: LabelKey, value: unknown, where: string): string | null {
  if (typeof value !== 'string' || value.trim() === '') return `${where} is not a text`
  const english: string | Forms = ENGLISH[key]
  const wanted = placeholders(typeof english === 'string' ? english : english.other)
  const found = placeholders(value)
  if (found !== wanted) return `${where} has ${found || 'no placeholder'}, and needs ${wanted || 'none'}`
  return null
}

/**
 * Every problem of the passed labels goes into `problems`. `lang` is null
 * when the tag was refused: then nothing can be said about plural forms.
 */
export function readLabels(passed: Record<string, unknown>, lang: string | null, problems: string[]): Labels {
  const rules = new Intl.PluralRules(lang ?? 'en')
  const forms: string[] | null = lang === null ? null : rules.resolvedOptions().pluralCategories
  for (const [key, value] of Object.entries(passed)) {
    const where = `labels.${key}`
    if (!Object.hasOwn(ENGLISH, key)) {
      problems.push(`unknown label ${JSON.stringify(key)}: "page --labels" prints them all`)
      continue
    }
    const label = key as LabelKey
    if (typeof value !== 'object' || value === null) {
      const problem = checkText(label, value, where)
      if (problem) problems.push(problem)
      continue
    }
    if (typeof ENGLISH[label] === 'string') {
      problems.push(`${where} holds no number, so it is one text`)
      continue
    }
    if (!Object.hasOwn(value, 'other')) problems.push(`${where} has no "other" form`)
    for (const [form, text] of Object.entries(value)) {
      const problem = forms && !forms.includes(form)
        ? `${where}.${form}: the plural forms of ${lang} are ${forms.join(', ')}`
        : checkText(label, text, `${where}.${form}`)
      if (problem) problems.push(problem)
    }
  }
  // English texts keep English plurals on a page in another language.
  const englishRules = new Intl.PluralRules('en')
  const isPassed = (key: string) => Object.hasOwn(passed, key)
  return {
    template(key, n = 0) {
      const label = (isPassed(key) ? passed[key] : ENGLISH[key]) as string | Forms
      if (typeof label === 'string') return label
      return label[(isPassed(key) ? rules : englishRules).select(n)] ?? label.other
    },
    english: (Object.keys(ENGLISH) as LabelKey[]).filter(key => !isPassed(key))
  }
}
