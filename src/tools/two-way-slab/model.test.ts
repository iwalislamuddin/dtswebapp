import { describe, expect, it } from 'vitest'
import golden from '../../calc/__golden__/two-way-slab.json'
import { goldenDiff, type GoldenCase } from '../../calc/__golden__/golden'
import { buildSlabReport } from './report'
import { computeSlab, rejectReason, SLAB_DEFAULTS, validate, type SlabInput } from './model'

const cases = golden as GoldenCase[]
const byName = (n: string) => cases.find((c) => c.name.startsWith(n))!

/** Kasus golden (angka) → input UI (teks). */
function fromGolden(name: string): SlabInput {
  const a = byName(name).args[0] as Record<string, string | number>
  const out = {} as Record<string, string>
  for (const [k, v] of Object.entries(a)) out[k] = String(v)
  return { ...SLAB_DEFAULTS, ...out } as unknown as SlabInput
}

describe('pelat dua arah — input UI', () => {
  it('input bawaan UI = kasus default golden', () => {
    expect(goldenDiff(computeSlab(SLAB_DEFAULTS)!, byName('default').output)).toEqual([])
  })

  it.each(['sendi-sendi', 'jepit-sendi', 'campuran', 'Ly < Lx', 'Ly/Lx > 2', 'beban 1,4D', 'bentang besar', 'pelat tipis', 'fc 40', 'nilai string'])(
    'kasus golden "%s" lewat input UI identik',
    (name) => {
      const ui = fromGolden(name)
      expect(validate(ui)).toEqual({})
      expect(goldenDiff(computeSlab(ui)!, byName(name).output)).toEqual([])
    },
  )

  it('validasi; tinggi efektif ≤ 0 → alasan', () => {
    expect(validate({ ...SLAB_DEFAULTS, Lx: '0', qLL: '-1' })).toEqual({ Lx: 'Harus > 0', qLL: 'Tidak boleh negatif' })
    const tipis = fromGolden('tinggi efektif')
    expect(computeSlab(tipis)).toBeNull()
    expect(rejectReason(tipis)).toMatch(/Tinggi efektif/)
  })
})

describe('pelat dua arah — laporan', () => {
  it('momen tabel & lendutan konsisten dengan hasil hitung; jalur tepi ikut ditabelkan', () => {
    const r = computeSlab(SLAB_DEFAULTS)!
    const rep = buildSlabReport(SLAB_DEFAULTS)!
    const mt = rep.sections[3].blocks.find((b) => b.k === 'table')
    expect(mt?.k === 'table' && mt.rows[0][5]).toBe(r.mX!.Mpos.toFixed(2))
    const dt = rep.sections[4].blocks.find((b) => b.k === 'table')
    expect(dt?.k === 'table' && dt.rows.length).toBe(8) // jepit-jepit: lapangan + tumpuan × 2 arah × 2 jalur
    const steps = rep.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === 'calc' ? b.steps : []))
    expect(steps.find((s) => s.lhs === 'δ_{x}')!.value).toBe(r.dX!.toFixed(2))
    expect(steps.find((s) => s.lhs === 'w_{u}')!.value).toBe(r.wu!.toFixed(2))
  })
})

describe('pelat dua arah — lendutan jangka panjang (24.2.4)', () => {
  it('ρ′ = 0 (kasus terburuk) → λΔ = ξ; komponen lendutan konsisten', () => {
    const r = computeSlab(SLAB_DEFAULTS)!
    expect(r.rhoP).toBe(0)
    expect(r.lambda).toBe(2)
    expect(r.defTot!.d).toBeCloseTo(r.dMax!, 12)
    expect(r.dL).toBeCloseTo(r.defTot!.d - r.defD!.d, 12)
    expect(r.dLT).toBeCloseTo(2 * r.defSus!.d, 12)
    expect(r.dAfter).toBeCloseTo(r.dLT! + r.defTot!.d - r.defSus!.d, 12)
    expect(r.limAfter).toBeCloseTo(4000 / 480, 9)
    expect(r.limL).toBeCloseTo(4000 / 360, 9)
    // pelat utuh (tak retak) → lendutan linear terhadap beban
    expect(r.defTot!.ieX.cracked).toBe(false)
    expect(r.defSus!.d / r.defD!.d).toBeCloseTo((r.qD! + 0.25 * r.qL!) / r.qD!, 9)
  })

  it('ξ, beban hidup tetap & batas mengikuti input', () => {
    const a = computeSlab({ ...SLAB_DEFAULTS, xi: '1', sustL: '0', lim: 'l240' })!
    expect(a.lambda).toBe(1)
    expect(a.defSus!.d).toBeCloseTo(a.defD!.d, 12)
    expect(a.limAfter).toBeCloseTo(4000 / 240, 9)
    const b = computeSlab({ ...SLAB_DEFAULTS, sustL: '100' })!
    expect(b.defSus!.d).toBeCloseTo(b.defTot!.d, 12)
    expect(b.dAfter).toBeCloseTo(2 * b.defTot!.d, 12)
    expect(validate({ ...SLAB_DEFAULTS, sustL: '120' })).toEqual({ sustL: 'Antara 0 dan 100' })
  })

  it('pelat retak: I_e tiap taraf beban dihitung pada momennya sendiri', () => {
    const r = computeSlab({ ...SLAB_DEFAULTS, Lx: '6', Ly: '7', h: '120', condX: 'ss', condY: 'ss', qLL: '5' })!
    expect(r.defTot!.ieX.cracked).toBe(true)
    expect(r.defTot!.ieX.Ie).toBeLessThan(r.defD!.ieX.Ie)
    expect(r.dL).toBeGreaterThan(0)
    const rep = buildSlabReport({ ...SLAB_DEFAULTS, Lx: '6', Ly: '7', h: '120', condX: 'ss', condY: 'ss', qLL: '5' })!
    const lt = rep.sections.find((s) => s.title.startsWith('Lendutan jangka panjang'))!
    const steps = lt.blocks.flatMap((b) => (b.k === 'calc' ? b.steps : []))
    expect(steps.find((s) => s.lhs === 'δ_{sesudah}')!.value).toBe(r.dAfter!.toFixed(2))
  })

  it('laporan menjelaskan dasar koefisien k_x / k_y', () => {
    const rep = buildSlabReport(SLAB_DEFAULTS)!
    const sec = rep.sections.find((s) => s.title === 'Pembagian beban jalur silang')!
    const kt = sec.blocks.find((b) => b.k === 'table')
    expect(kt?.k === 'table' && kt.rows.map((r) => r[2])).toEqual(['5/384', '1/192 = 2/384', '1/384'])
    expect(sec.blocks.some((b) => b.k === 'figure')).toBe(true)
  })
})
