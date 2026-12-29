import { describe, expect, it } from 'vitest'
import { DEFAULT_ENTRY, loadStandard, sectionSheet } from '../../calc/steel-table'
import { conform } from '../../app/edft'
import { currentEntry, dimsOf, matches, STEEL_TABLE_DEFAULTS, templateDims, TEMPLATES, type SteelTableInput } from './model'
import report from './report'

const I = (p: Partial<SteelTableInput>): SteelTableInput => ({ ...STEEL_TABLE_DEFAULTS, ...p })

describe('steel-table — model UI', () => {
  it('bawaan: profil JIS WH 300x150 sebelum pengguna memilih', () => {
    expect(currentEntry(STEEL_TABLE_DEFAULTS)).toEqual({ entry: DEFAULT_ENTRY, errors: {} })
  })

  it('profil terpilih dipakai; pilihan rusak (file pekerjaan) kembali ke bawaan', async () => {
    const pick = (await loadStandard('AISC')).rows('WH').find((e) => e.name === 'W14X90')!
    expect(currentEntry(I({ pick })).entry).toBe(pick)
    expect(currentEntry(I({ pick: { name: 'x' } as never })).entry).toBe(DEFAULT_ENTRY)
    // lewat file pekerjaan: bentuk input disamakan dengan bawaan, profil terpilih tetap utuh
    const back = conform(STEEL_TABLE_DEFAULTS, JSON.parse(JSON.stringify(I({ pick, std: 'AISC' }))))
    expect(currentEntry(back).entry).toEqual(pick)
  })

  it('setiap template custom membentuk penampang sah', () => {
    for (const ctype of Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]) {
      const r = currentEntry(I({ mode: 'custom', ctype, cdims: templateDims(ctype) }))
      expect(r.errors, ctype).toEqual({})
      expect(r.entry?.std).toBe('CUSTOM')
      expect(sectionSheet(r.entry!).props.find((p) => p.col === 'A')!.value).toBeGreaterThan(0)
    }
  })

  it('custom: field kosong/teks ditandai; dimensi mustahil diberi pesan; koma desimal diterima', () => {
    const bad = currentEntry(I({ mode: 'custom', cdims: { ...templateDims('WH'), tw: 'abc', tf: '' } }))
    expect(bad.entry).toBeNull()
    expect(Object.keys(bad.errors)).toEqual(['cdims.tw', 'cdims.tf'])
    expect(currentEntry(I({ mode: 'custom', cdims: { ...templateDims('WH'), tf: '200' } })).errors).toEqual({ cdims: 'tf/tw/r terlalu besar untuk H × B' })
    expect(currentEntry(I({ mode: 'custom', cdims: { ...templateDims('WH'), tw: '6,5' } })).entry?.dims.tw).toBe(6.5)
    // radius sudut hollow boleh kosong (= 2t)
    expect(currentEntry(I({ mode: 'custom', ctype: 'SHS', cdims: { ...templateDims('SHS'), ro: '' } })).entry?.dims.ro).toBe(6.4)
  })

  it('profil tabel sebagai titik berangkat custom: dimensi sama → properti geometri dekat nilai tabel', () => {
    const r = currentEntry(I({ mode: 'custom', ctype: DEFAULT_ENTRY.type, cdims: dimsOf(DEFAULT_ENTRY) }))
    const A = sectionSheet(r.entry!).props.find((p) => p.col === 'A')!.value
    expect(A).toBeCloseTo(DEFAULT_ENTRY.v.A!, 1)
  })

  it('pencarian: tiap kata harus cocok dengan nama atau sebutan lokal', () => {
    expect(matches(DEFAULT_ENTRY, '')).toBe(true)
    expect(matches(DEFAULT_ENTRY, '300 150')).toBe(true)
    expect(matches(DEFAULT_ENTRY, 'wf 300×150')).toBe(true)
    expect(matches(DEFAULT_ENTRY, '300 200')).toBe(false)
  })

  it('laporan bawaan: identitas, dimensi, properti dengan asal nilai', () => {
    const r = report.build(report.defaults)
    expect(r.title).toBe('Tabel Profil Baja')
    expect(r.sections.map((s) => s.title)).toEqual(['Profil & dimensi', 'Properti penampang'])
    const table = r.sections[1].blocks[0]
    if (table.k !== 'table') throw new Error('bukan tabel')
    expect(table.rows[0]).toEqual(['Luas penampang', 'A', '46.78', 'cm^{2}', 'tabel'])
    expect(table.rows.find((x) => x[1] === 'Z_{x}')?.[4]).toBe('geometri')
    const mm = report.build({ ...report.defaults, unit: 'mm' }).sections[1].blocks[0]
    if (mm.k !== 'table') throw new Error('bukan tabel')
    expect(mm.rows[0]).toEqual(['Luas penampang', 'A', '4678', 'mm^{2}', 'tabel'])
  })
})
