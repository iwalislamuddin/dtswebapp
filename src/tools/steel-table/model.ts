import { SHAPE_DIMS, type ShapeType } from '../../calc/shared/steel-shapes'
import { customEntry, DEFAULT_ENTRY, isLibEntry, type LibEntry, type StdKey, type UnitMode } from '../../calc/steel-table'
import { parseNum, type FieldErrors } from '../form'

// Tabel Profil Baja — bentuk input UI. Tool ini tabel rujukan, bukan perhitungan: "input" = pilihan tabel + profil
// terpilih (salinan baris tabelnya, supaya laporan & file pekerjaan tidak bergantung pada tabel yang dimuat malas)
// atau dimensi profil custom.

export { parseNum }

export type Mode = 'table' | 'custom'

/** Semua kunci dimensi yang dipakai bentuk mana pun (teks form). */
export type DimKey = 'H' | 'B' | 'tw' | 'tf' | 'r' | 'r1' | 'r2' | 'slope' | 'C' | 't' | 'a' | 'b' | 'D' | 'ro'

export interface SteelTableInput {
  mode: Mode
  std: StdKey
  type: ShapeType
  /** Kata cari di daftar ukuran. */
  q: string
  unit: UnitMode
  /** Profil terpilih dari tabel (atau profil custom tersimpan); null = profil bawaan. */
  pick: LibEntry | null
  /** Template bentuk profil custom. */
  ctype: ShapeType
  cname: string
  cdims: Record<DimKey, string>
}

/** Dimensi awal tiap template bentuk (ukuran lazim) — titik berangkat profil custom. */
export const TEMPLATES: Record<ShapeType, Partial<Record<DimKey, string>>> = {
  WH: { H: '300', B: '150', tw: '6.5', tf: '9', r: '13' },
  I: { H: '200', B: '100', tw: '7', tf: '10', r1: '10', r2: '5', slope: '8' },
  UNP: { H: '150', B: '75', tw: '6.5', tf: '10', r1: '10', r2: '5', slope: '5' },
  L: { a: '75', b: '75', t: '6', r1: '8.5', r2: '4', ro: '' },
  CT: { H: '150', B: '150', tw: '6.5', tf: '9', r: '13' },
  CNP: { H: '150', B: '65', C: '20', t: '2.3' },
  LC: { H: '100', B: '50', t: '2.3' },
  Z: { H: '100', B: '50', C: '20', t: '2.3' },
  SHS: { B: '100', t: '3.2', ro: '6.4' },
  RHS: { H: '150', B: '100', t: '4.5', ro: '9' },
  PIPE: { D: '114.3', t: '4.5' },
}

const EMPTY: Record<DimKey, string> = { H: '', B: '', tw: '', tf: '', r: '', r1: '', r2: '', slope: '', C: '', t: '', a: '', b: '', D: '', ro: '' }

/** Dimensi form untuk sebuah template (kunci bentuk lain dikosongkan). */
export const templateDims = (type: ShapeType): Record<DimKey, string> => ({ ...EMPTY, ...TEMPLATES[type] })

/** Dimensi form dari profil yang ada (titik berangkat custom dari profil tabel). */
export function dimsOf(e: LibEntry): Record<DimKey, string> {
  const out = { ...EMPTY }
  for (const [k] of SHAPE_DIMS[e.type]) if (e.dims[k] !== undefined) out[k as DimKey] = String(Number(e.dims[k].toPrecision(6)))
  return out
}

export const STEEL_TABLE_DEFAULTS: SteelTableInput = {
  mode: 'table',
  std: 'JIS',
  type: 'WH',
  q: '',
  unit: 'cm',
  pick: null,
  ctype: 'WH',
  cname: 'Profil custom',
  cdims: templateDims('WH'),
}

/** Profil yang sedang ditampilkan + kesalahan field (mode custom). `entry` null bila dimensi custom belum sah. */
export function currentEntry(i: SteelTableInput): { entry: LibEntry | null; errors: FieldErrors } {
  if (i.mode !== 'custom') return { entry: isLibEntry(i.pick) ? i.pick : DEFAULT_ENTRY, errors: {} }
  const errors: FieldErrors = {}
  const dims: Record<string, number> = {}
  const fields = SHAPE_DIMS[i.ctype] ?? SHAPE_DIMS.WH
  for (const [k, , label] of fields) {
    const text = i.cdims[k as DimKey] ?? ''
    const optional = k === 'slope' || k === 'ro'
    if (optional && text.trim() === '') continue
    const n = parseNum(text)
    if (n === null) errors[`cdims.${k}`] = `${label}: isi angka`
    else dims[k] = n
  }
  if (Object.keys(errors).length) return { entry: null, errors }
  const r = customEntry(i.ctype in SHAPE_DIMS ? i.ctype : 'WH', i.cname, dims)
  if ('error' in r) return { entry: null, errors: { cdims: r.error } }
  return { entry: r.entry, errors }
}

/** Cocokkan kata cari dengan nama/sebutan profil: tiap kata harus ada ("300 150", "w14x90", "wf 400"). */
export function matches(e: LibEntry, q: string): boolean {
  const words = q.toLowerCase().replace(/[×*]/g, 'x').split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = `${e.name} ${e.alias ?? ''}`.toLowerCase()
  return words.every((w) => hay.includes(w))
}
