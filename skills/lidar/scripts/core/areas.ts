/**
 * Which rows a competitor is compared on.
 *
 * A specialist covers one part of a product: it belongs on the list for
 * that part, and must not be asked about, or counted on, the rest. record,
 * plan, report and diff all ask isCompared(), so they cannot disagree.
 */

import type { Competitor, Feature } from './types.ts'

/**
 * Two spellings of one area name. Not the letters-only comparison that
 * addFeature uses for names: that one drops everything outside a-z, so two
 * different names in another alphabet would come out equal.
 */
export function areaKey(area: string): string {
  return area.trim().normalize('NFC').toLowerCase()
}

/** A row without an area is compared with everyone: leaving it out would hide it */
export function isCompared(competitor: Pick<Competitor, 'areas'>, feature: Pick<Feature, 'area'>): boolean {
  if (!competitor.areas || !feature.area) return true
  const key = areaKey(feature.area)
  return competitor.areas.some(area => areaKey(area) === key)
}
