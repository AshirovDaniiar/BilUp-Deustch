// @vitest-environment node
/**
 * `allUnits` follows the canonical registry order whatever order the lazy levels register in (P1 / S2.1a).
 * Each case starts from a fresh module graph, because the catalog is a singleton that registers levels once.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UNIT_IDENTITIES } from '../../src/data/registry'

const registryIds = UNIT_IDENTITIES.map(r => r.id)

async function fresh() {
  vi.resetModules()
  const catalog = await import('../../src/data/catalog')
  const { A2_CONTENT } = await import('../../src/data/a2/a2-content')
  const { B1_CONTENT } = await import('../../src/data/b1/b1-content')
  return { catalog, A2_CONTENT, B1_CONTENT }
}

afterEach(() => vi.resetModules())

// each case loads a fresh copy of the (large) lazy content modules, so the first one is slow on a cold cache
vi.setConfig({ testTimeout: 60_000 })

describe('allUnits order is the registry order', () => {
  it('A1 is in registry order before any lazy level loads, and nothing else is listed', async () => {
    const { catalog } = await fresh()
    expect(catalog.allUnits.map(u => u.id)).toEqual(registryIds.slice(0, 47))
  })

  it('A2 then B1', async () => {
    const { catalog, A2_CONTENT, B1_CONTENT } = await fresh()
    catalog.registerLevelContent('A2', A2_CONTENT)
    catalog.registerLevelContent('B1', B1_CONTENT)
    expect(catalog.allUnits.map(u => u.id)).toEqual(registryIds)
  })

  it('B1 then A2 gives exactly the same order (this was the nondeterministic case)', async () => {
    const { catalog, A2_CONTENT, B1_CONTENT } = await fresh()
    catalog.registerLevelContent('B1', B1_CONTENT)
    expect(catalog.allUnits.map(u => u.id)).toEqual([...registryIds.slice(0, 47), ...registryIds.slice(100)]) // B1 first: still sorted
    catalog.registerLevelContent('A2', A2_CONTENT)
    expect(catalog.allUnits.map(u => u.id)).toEqual(registryIds)
  })

  it('loading through loadLevelContent in either order gives the registry order too', async () => {
    for (const order of [
      ['A2', 'B1'],
      ['B1', 'A2'],
    ] as const) {
      const { catalog } = await fresh()
      for (const level of order) await catalog.loadLevelContent(level)
      expect(
        catalog.allUnits.map(u => u.id),
        order.join(','),
      ).toEqual(registryIds)
    }
  })

  it('keeps the exported array (same reference), all 148 units once, and the same unit objects', async () => {
    const { catalog, A2_CONTENT, B1_CONTENT } = await fresh()
    const ref = catalog.allUnits
    const a1 = [...ref]
    catalog.registerLevelContent('B1', B1_CONTENT)
    catalog.registerLevelContent('A2', A2_CONTENT)
    expect(catalog.allUnits).toBe(ref)
    expect(ref).toHaveLength(148)
    expect(new Set(ref.map(u => u.id)).size).toBe(148)
    expect(ref.filter(u => u.id === 1)).toHaveLength(1)
    expect(ref.slice(0, 47)).toEqual(a1)
    for (const u of [...A2_CONTENT.units, ...A2_CONTENT.legacyUnits, ...B1_CONTENT.units, ...B1_CONTENT.legacyUnits])
      expect(ref).toContain(u)
    expect(ref.filter(u => catalog.isCurrentUnitId(u.id))).toHaveLength(117)
    expect(ref.filter(u => catalog.isLegacyUnitId(u.id))).toHaveLength(31)
  })

  it('registering a level twice changes nothing, and a lazy level stays unloaded until it is registered', async () => {
    const { catalog, A2_CONTENT } = await fresh()
    expect(catalog.isLevelContentLoaded('A2')).toBe(false)
    expect(catalog.allUnits.some(u => u.level === 'A2')).toBe(false)
    catalog.registerLevelContent('A2', A2_CONTENT)
    const once = catalog.allUnits.map(u => u.id)
    catalog.registerLevelContent('A2', A2_CONTENT)
    expect(catalog.allUnits.map(u => u.id)).toEqual(once)
  })
})
