import type { CoreAreaKey } from './types'
import type { SectionId } from '../../data/units'

/**
 * The eight core areas of the new unit structure, in display order. Presentation metadata only (order, number, existing i18n key). It is NOT a
 * required-section table: what a unit requires comes from the manifest, what exists from the catalog, and both through the availability port.
 * Sprechen is deliberately not here (outside the new mandatory structure; it stays an extra row).
 */
export interface AreaDef {
  key: CoreAreaKey
  no: number
  section: SectionId
  labelKey: string
}

export const CORE_AREAS: readonly AreaDef[] = [
  { key: 'vocabulary', no: 1, section: 'vocabulary', labelKey: 'sec_vocabulary' },
  { key: 'grammar', no: 2, section: 'grammar', labelKey: 'sec_grammar' },
  { key: 'merksaetze', no: 3, section: 'merksaetze', labelKey: 'sec_merksaetze' },
  { key: 'reading', no: 4, section: 'reading', labelKey: 'sec_reading' },
  { key: 'listening', no: 5, section: 'listening', labelKey: 'sec_listening' },
  { key: 'writing', no: 6, section: 'writing', labelKey: 'sec_writing' },
  { key: 'review', no: 7, section: 'review', labelKey: 'sec_review' },
  { key: 'test', no: 8, section: 'test', labelKey: 'sec_test' },
]
