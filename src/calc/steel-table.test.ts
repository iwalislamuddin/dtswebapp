import { describe, expect, it } from 'vitest'
import { shapeProps, type ShapeType } from './shared/steel-shapes'
import jis from './shared/steel-tables/jis.json'
import {
  customEntry, DEFAULT_ENTRY, entryShape, fmtNum, inUnit, isLibEntry, loadStandard, normalize, sectionSheet, STANDARDS,
  type Col, type LibEntry, type StdKey,
} from './steel-table'

const prop = (e: LibEntry, col: Col) => sectionSheet(e).props.find((p) => p.col === col)
const find = async (std: StdKey, type: ShapeType, name: string) => {
  const e = (await loadStandard(std)).rows(type).find((x) => x.name === name)
  if (!e) throw new Error(`tidak ada ${std} ${type} ${name}`)
  return e
}

describe('tabel profil baja — data', () => {
  it('jumlah ukuran per standar & bentuk (sama dengan sumber EDFS Matrix)', async () => {
    const count = async (std: StdKey) => {
      const t = await loadStandard(std)
      return Object.fromEntries(t.types.map((k) => [k, t.rows(k).length]))
    }
    expect(await count('JIS')).toEqual({ WH: 53, I: 20, UNP: 16, L: 53, CT: 53, CNP: 37, LC: 31, Z: 2, SHS: 53, RHS: 59, PIPE: 128 })
    expect(await count('IDN')).toEqual({ WH: 28, UNP: 16, L: 126, CT: 26, CNP: 11, LC: 37, SHS: 39, RHS: 38 })
    expect(await count('AISC')).toEqual({ WH: 305, I: 28, UNP: 72, L: 137, SHS: 107, RHS: 281, PIPE: 179 })
    expect(await count('GB')).toEqual({ WH: 807, I: 45, UNP: 41, L: 186, CT: 80, SHS: 121, RHS: 170, PIPE: 82 })
    expect(await count('AS')).toEqual({ WH: 41, UNP: 10, L: 65, SHS: 90, RHS: 89, PIPE: 73 })
    expect(await count('EN')).toEqual({ WH: 287, I: 21, UNP: 39, L: 291, SHS: 106, RHS: 112, PIPE: 215 })
    expect(await count('BS')).toEqual({ WH: 149, I: 12, UNP: 16, L: 81, SHS: 170, RHS: 128, PIPE: 165 })
  })

  it('profil bawaan = baris JIS G 3192 表15', () => {
    const row = (jis.WH as Record<string, unknown>[]).find((r) => r.name === DEFAULT_ENTRY.name)!
    expect(normalize('JIS', 'WH', row as never)).toEqual(DEFAULT_ENTRY)
    expect(isLibEntry(DEFAULT_ENTRY)).toBe(true)
    expect(isLibEntry(JSON.parse(JSON.stringify(DEFAULT_ENTRY)))).toBe(true)
    expect(isLibEntry({ ...DEFAULT_ENTRY, dims: { H: 300 } })).toBe(false)
    expect(isLibEntry({ name: 'x' })).toBe(false)
  })

  it('setiap baris: dimensi sah, nama unik, dan A, Ix, Iy tabel cocok dengan geometrinya', async () => {
    let n = 0
    for (const { key } of STANDARDS) {
      const t = await loadStandard(key)
      for (const type of t.types) {
        const rows = t.rows(type)
        expect(new Set(rows.map((r) => r.name)).size, `${key} ${type}`).toBe(rows.length)
        for (const e of rows) {
          expect(isLibEntry(e), `${key} ${e.name}`).toBe(true)
          if (e.computed) continue
          const g = shapeProps(entryShape(e), { plastic: false })
          const id = `${key} ${type} ${e.name}`
          // toleransi: pembulatan tabel 3 angka + radius hasil cocokan (AISC); errata JIS G 3350 CNP 125x50x20x4 Iy 33,1 (geometri 31,1) dibiarkan sesuai tabel resmi
          expect(Math.abs((e.v.A as number) * 100 - g.A) / g.A, `${id} A`).toBeLessThan(0.035)
          expect(Math.abs((e.v.Ix as number) * 1e4 - g.Ix) / g.Ix, `${id} Ix`).toBeLessThan(0.035)
          expect(Math.abs((e.v.Iy as number) * 1e4 - g.Iy) / g.Iy, `${id} Iy`).toBeLessThan(0.07)
          n++
        }
      }
    }
    expect(n).toBeGreaterThan(5000)
  })
})

describe('tabel profil baja — lembar properti', () => {
  it('JIS: nilai tabel apa adanya; J & modulus plastis dari geometri', async () => {
    const s = sectionSheet(await find('JIS', 'WH', 'WH 400x200x8x13'))
    const v = Object.fromEntries(s.props.map((p) => [p.col, p]))
    expect(v.A).toMatchObject({ value: 83.37, from: 'tabel' })
    expect(v.Ix).toMatchObject({ value: 23500, from: 'tabel' })
    expect(v.Sx).toMatchObject({ value: 1170, from: 'tabel' })
    expect(v.Zx.from).toBe('geometri')
    expect(v.Zx.value / v.Sx.value).toBeGreaterThan(1.1) // faktor bentuk profil I ≈ 1,12
    expect(v.Zx.value / v.Sx.value).toBeLessThan(1.16)
    expect(v.J.from).toBe('geometri')
    expect(s.entry.alias).toBe('WF 400x200')
    expect(s.dims.map((d) => `${d.key}=${d.value}`)).toEqual(['H=400', 'B=200', 'tw=8', 'tf=13', 'r=13'])
  })

  it('katalog Indonesia: WF 250x125 radius lama (Ix 4050) vs JIS sekarang (Ix 3960); salah cetak iy WF 500x200 dikoreksi', async () => {
    expect((await find('IDN', 'WH', 'WF 250x125x6x9')).v.Ix).toBe(4050)
    expect((await find('JIS', 'WH', 'WH 250x125x6x9')).v.Ix).toBe(3960)
    const p = prop(await find('IDN', 'WH', 'WF 500x200x10x16'), 'iy')!
    expect(p).toMatchObject({ value: 4.33, from: 'koreksi', printed: 4.43 })
  })

  it('AISC W14X90: A, I, J, Z dari database; S dan r dari geometri (AISC Manual: Sx 143 in³, rx 6,14 in)', async () => {
    const e = await find('AISC', 'WH', 'W14X90')
    const s = Object.fromEntries(sectionSheet(e).props.map((p) => [p.col, p]))
    expect(s.A.from).toBe('tabel')
    expect(s.A.value).toBeCloseTo(26.5 * 6.4516, 0)
    expect(s.Zx.from).toBe('tabel')
    expect(s.Zx.value).toBeCloseTo(157 * 16.387, -1)
    expect(s.Sx.from).toBe('geometri')
    expect(s.Sx.value / (143 * 16.387)).toBeCloseTo(1, 2)
    expect(s.ix.value / (6.14 * 2.54)).toBeCloseTo(1, 2)
    expect(s.iy.value / (3.7 * 2.54)).toBeCloseTo(1, 2)
  })

  it('AS/NZS 310UB46.2 dan siku: nilai tabel lengkap termasuk J dan modulus plastis', async () => {
    const s = Object.fromEntries(sectionSheet(await find('AS', 'WH', '310UB46.2')).props.map((p) => [p.col, p]))
    for (const c of ['A', 'Ix', 'Sx', 'Zx', 'J'] as const) expect(s[c].from, c).toBe('tabel')
    expect(s.Ix.value).toBe(10000)
    expect(s.Zx.value).toBe(729)
    const l = Object.fromEntries(sectionSheet(await find('AS', 'L', '100x100x10EA')).props.map((p) => [p.col, p]))
    expect(l.iv.from).toBe('tabel')
    expect(l.tan.value).toBe(1)
  })

  it('EN IPE 300 & BS 457x191x67 UB: A, I, J, Z dari database (katalog: Wel 557 / 1300); salah cetak IPE 80 Iy dikoreksi', async () => {
    const s = Object.fromEntries(sectionSheet(await find('EN', 'WH', 'IPE 300')).props.map((p) => [p.col, p]))
    expect(s.A).toMatchObject({ value: 53.8, from: 'tabel' })
    expect(s.Zx).toMatchObject({ value: 628, from: 'tabel' })
    expect(s.Sx.from).toBe('geometri')
    expect(s.Sx.value / 557).toBeCloseTo(1, 2)
    expect(s.ix.value / 12.5).toBeCloseTo(1, 2)
    const b = Object.fromEntries(sectionSheet(await find('BS', 'WH', '457x191x67 UB')).props.map((p) => [p.col, p]))
    expect(b.Ix.value).toBe(29400)
    expect(b.Sx.value / 1300).toBeCloseTo(1, 2)
    const p = prop(await find('EN', 'WH', 'IPE 80'), 'Iy')!
    expect(p).toMatchObject({ from: 'koreksi', printed: 9 })
    expect(p.value / 8.49).toBeCloseTo(1, 1)
    // baris database rusak: L 75 x 50 x 10 A 16,6 → geometri 11,6 (katalog EN 10056-1)
    expect(prop(await find('EN', 'L', 'L 75 x 50 x 10'), 'A')).toMatchObject({ value: 11.6, from: 'koreksi', printed: 16.6 })
    // kanal Eropa: x̄ tidak ada di database → dari geometri (UPN 200: katalog 2,01 cm)
    const c = prop(await find('EN', 'UNP', 'UPN 200'), 'Cy')!
    expect(c.from).toBe('geometri')
    expect(c.value / 2.01).toBeCloseTo(1, 1)
  })

  it('Gunung Garuda: bentuk dari katalog (siku, U-Channel, kanal canai dingin, hollow, T-Beam) dan salah cetaknya', async () => {
    expect(prop(await find('IDN', 'WH', 'WF 588x300x12x20'), 'Ix')).toMatchObject({ value: 118000, from: 'tabel' })
    expect(prop(await find('IDN', 'UNP', 'UNP 200x80x7.5x11'), 'Ix')).toMatchObject({ value: 1950, from: 'tabel' })
    expect(prop(await find('IDN', 'L', 'L 50x50x5'), 'A')).toMatchObject({ value: 4.802, from: 'tabel' })
    // salah cetak katalog: Z siku 75x75x9 tercetak 21,1 (JIS 12,1)
    const z = prop(await find('IDN', 'L', 'L 75x75x9'), 'Sx')!
    expect(z).toMatchObject({ from: 'koreksi', printed: 21.1 })
    expect(z.value / 12.1).toBeCloseTo(1, 2)
    // baris 40x40x4 di katalog mengulang 40x40x3: seluruhnya dari geometri
    const a = prop(await find('IDN', 'L', 'L 40x40x4'), 'A')!
    expect(a.from).toBe('geometri')
    expect(a.value).toBeGreaterThan(2.9)
    // hollow tebal: radius sudut 3t → luas tabel cocok (150x150x12: 60,05 cm²)
    const s = await find('IDN', 'SHS', 'SHS 150x150x12')
    expect(s.dims.ro).toBe(36)
    expect(prop(s, 'A')).toMatchObject({ value: 60.05, from: 'tabel' })
    expect(prop(s, 'Zx')).toMatchObject({ value: 297.62, from: 'tabel' })
    expect(prop(await find('IDN', 'RHS', 'RHS 300x200x8'), 'A')).toMatchObject({ from: 'koreksi', printed: 75.64 })
    // siku canai dingin: radius dalam t, luar 2t; Iu (rusak di pindaian) diturunkan dari Ix + Iy − Iv
    const c = await find('IDN', 'L', 'L 150x150x6 (CF)')
    expect(c.dims).toMatchObject({ r1: 6, r2: 0, ro: 12 })
    expect(prop(c, 'A')).toMatchObject({ value: 17.41, from: 'tabel' })
    expect(prop(c, 'Iu')!.value).toBeCloseTo(635.4, 0)
    expect(prop(await find('IDN', 'L', 'L 200x80x6 (CF)'), 'Ix')).toMatchObject({ value: 692.66, from: 'tabel' })
    expect(prop(await find('IDN', 'L', 'L 100x100x6 (CF)'), 'A')).toMatchObject({ value: 11.4, from: 'koreksi', printed: 1.41 })
    // siku canai panas tetap bersudut tajam
    expect((await find('IDN', 'L', 'L 50x50x5')).dims.ro).toBeUndefined()
    // T-Beam = belahan WF (T 150x150 katalog: A 23,39 cm², Ix 463 cm⁴)
    const t = await find('IDN', 'CT', 'CT 150x150x6.5x9')
    expect(t.computed).toBe(true)
    expect(prop(t, 'A')!.value / 23.39).toBeCloseTo(1, 2)
    expect(prop(t, 'Ix')!.value / 463).toBeCloseTo(1, 1)
  })

  it('GB: salah cetak I25b Iy diganti geometri (≈ I24b 297), nilai cetak 309 disimpan', async () => {
    const p = prop(await find('GB', 'I', 'I25b'), 'Iy')!
    expect(p.from).toBe('koreksi')
    expect(p.printed).toBe(309)
    expect(p.value / 297).toBeCloseTo(1, 1)
  })

  it('CT JIS dihitung dari belahan WH; C_x dari muka luar sayap', async () => {
    const e = await find('JIS', 'CT', 'CT 150x150x6.5x9')
    expect(e.computed).toBe(true)
    const s = Object.fromEntries(sectionSheet(e).props.map((p) => [p.col, p]))
    expect(s.A.value).toBeCloseTo(46.78 / 2, 1)
    expect(s.Cx.value).toBeGreaterThan(2.5)
    expect(s.Cx.value).toBeLessThan(4)
    expect(Object.values(s).every((p) => p.from === 'geometri')).toBe(true)
  })

  it('satuan tampilan mm & format angka', () => {
    expect(inUnit('A', 46.78, 'mm')).toEqual({ value: 4678, unit: 'mm^{2}' })
    expect(inUnit('Ix', 7210, 'mm')).toEqual({ value: 72.1, unit: '10^{6} mm^{4}' })
    expect(inUnit('ix', 12.4, 'mm')).toEqual({ value: 124, unit: 'mm' })
    expect(inUnit('Sx', 481, 'mm')).toEqual({ value: 481, unit: '10^{3} mm^{3}' })
    expect(inUnit('W', 36.7, 'mm')).toEqual({ value: 36.7, unit: 'kg/m' })
    expect(fmtNum(46.78 * 100)).toBe('4678')
    expect(fmtNum(0.797)).toBe('0.797')
    expect(fmtNum(118000)).toBe('118000')
    expect(fmtNum(undefined)).toBe('–')
  })
})

describe('profil custom', () => {
  it('I las tanpa fillet = rumus pelat', () => {
    const r = customEntry('WH', 'PG 600x250', { H: 600, B: 250, tw: 10, tf: 16, r: 0 })
    if ('error' in r) throw new Error(r.error)
    const s = Object.fromEntries(sectionSheet(r.entry).props.map((p) => [p.col, p.value]))
    const A = 2 * 250 * 16 + (600 - 32) * 10
    const Ix = (250 * 600 ** 3 - 240 * 568 ** 3) / 12
    const Zx = 250 * 16 * (600 - 16) + (10 * 568 ** 2) / 4
    expect(s.A).toBeCloseTo(A / 100, 1)
    expect(s.Ix / (Ix / 1e4)).toBeCloseTo(1, 3)
    expect(s.Zx / (Zx / 1e3)).toBeCloseTo(1, 3)
    expect(s.W).toBeCloseTo(A * 7.85e-3, 1)
    expect(r.entry.std).toBe('CUSTOM')
  })

  it('pipa: luas & inersia eksak; hollow memakai radius sudut bawaan 2t', () => {
    const r = customEntry('PIPE', '', { D: 114.3, t: 4.5 })
    if ('error' in r) throw new Error(r.error)
    const s = Object.fromEntries(sectionSheet(r.entry).props.map((p) => [p.col, p.value]))
    const A = (Math.PI / 4) * (114.3 ** 2 - 105.3 ** 2)
    expect(s.A / (A / 100)).toBeCloseTo(1, 3)
    expect(s.Zx / ((114.3 ** 3 - 105.3 ** 3) / 6 / 1e3)).toBeCloseTo(1, 3)
    expect(r.entry.name).toBe('Profil custom')
    const b = customEntry('SHS', 'x', { B: 100, t: 4 })
    if ('error' in b) throw new Error(b.error)
    expect(b.entry.dims.ro).toBe(8)
  })

  it('dimensi yang tidak membentuk penampang ditolak dengan pesan', () => {
    expect(customEntry('WH', 'x', { H: 100, B: 100, tw: 6, tf: 60, r: 0 })).toEqual({ error: 'tf/tw/r terlalu besar untuk H × B' })
    expect(customEntry('PIPE', 'x', { D: 50, t: 0 })).toEqual({ error: 't harus > 0' })
    expect(customEntry('L', 'x', { a: 50, b: 50, t: 5, r1: -1, r2: 0 })).toEqual({ error: 'r1 harus ≥ 0' })
  })
})
