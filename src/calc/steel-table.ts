// Tabel Profil Baja — pustaka profil JIS, katalog Indonesia (Gunung Garuda), AISC, GB, AS/NZS, EN dan BS + profil custom.
//
// Data: shared/steel-tables/*.json, salinan apa adanya dari EDFS Matrix (frontend/src/model/steel/*.json; cara
// pengambilan & verifikasi angka: docs/SECTIONS.md di repo Matrix). Angka = nilai CETAK tabel standar/katalog, hanya
// satuannya diseragamkan: dimensi mm · A cm² · W kg/m · I, J cm⁴ · modulus cm³ · i, C cm.
// Yang dikerjakan di sini (sama dengan library.ts Matrix):
//   - kolom yang tidak dimiliki sumber diisi dari geometri baris itu (`derived`): AISC / EN / BS (dari database
//     program struktur) tanpa i & modulus elastis, siku dan pipanya; J dan modulus plastis tabel JIS/GB;
//   - salah cetak tabel sumber diganti nilai geometri (`corrected`, nilai cetak disimpan di `printed`);
//   - T potongan JIS (CT) dihitung dari profil H JIS yang dibelah dua.
// Notasi modulus mengikuti SNI 1729 / AISC: S = elastis, Z = plastis (tabel JIS/GB menulis modulus elastis sebagai Z).
// Tiap standar dimuat malas (satu chunk per berkas JSON).

import { checkDims, dimDefault, shapeProps, SHAPE_DIMS, type Shape, type ShapeProps, type ShapeType } from './shared/steel-shapes'

export type StdKey = 'JIS' | 'IDN' | 'AISC' | 'GB' | 'AS' | 'EN' | 'BS'
/** Asal sebuah profil: tabel standar atau isian pengguna. */
export type EntryStd = StdKey | 'CUSTOM'

export const STANDARDS: { key: StdKey; label: string; full: string }[] = [
  { key: 'JIS', label: 'JIS (Jepang)', full: 'JIS G 3192 / G 3350 / G 3466 / G 3444' },
  { key: 'IDN', label: 'Gunung Garuda (Indonesia)', full: 'Katalog PT Gunung Garuda — WF/H-Beam (JIS 1993), T-Beam, siku, U-Channel, kanal canai dingin, hollow' },
  { key: 'AISC', label: 'AISC (Amerika)', full: 'AISC Shapes Database v15 (nilai metrik)' },
  { key: 'GB', label: 'GB (Tiongkok)', full: 'GB/T 706-2016, GB/T 11263-2024, GB/T 6728-2017' },
  { key: 'AS', label: 'AS/NZS (Australia)', full: 'AS/NZS 3679.1 & AS/NZS 1163' },
  { key: 'EN', label: 'EN (Eropa)', full: 'Profil Eropa: IPE, HE, HD, HL, HP, IPN, UPN, UPE, UAP, siku, EN 10210' },
  { key: 'BS', label: 'BS (Inggris)', full: 'Profil Inggris: UB, UC, UBP, Joist, PFC, siku, EN 10210' },
]

export const stdLabel = (std: EntryStd): string => (std === 'CUSTOM' ? 'Custom' : (STANDARDS.find((s) => s.key === std)?.label ?? std))

/** Urutan bentuk di pemilih. */
export const SHAPE_ORDER: ShapeType[] = ['WH', 'I', 'UNP', 'L', 'CT', 'CNP', 'LC', 'Z', 'SHS', 'RHS', 'PIPE']

export const SHAPE_LABEL: Record<ShapeType, string> = {
  WH: 'WF / H-Beam',
  I: 'I-Beam (sayap miring)',
  UNP: 'UNP (kanal U)',
  L: 'Siku (L)',
  CT: 'CT (T potongan)',
  CNP: 'CNP (kanal C berbibir)',
  LC: 'Kanal ringan (tanpa bibir)',
  Z: 'Z berbibir',
  SHS: 'Hollow persegi (SHS)',
  RHS: 'Hollow persegi panjang (RHS)',
  PIPE: 'Pipa (bundar)',
}

/** Sebutan profil di tiap standar, ditulis di samping nama bentuk. */
const SHAPE_LOCAL: Partial<Record<StdKey, Partial<Record<ShapeType, string>>>> = {
  JIS: { WH: 'H', L: 'sama & tidak sama kaki' },
  IDN: { WH: 'WF, H-Beam', CT: 'T-Beam', L: 'Equal Angle, siku canai dingin (CF)', UNP: 'U-Channel', CNP: 'Lipped Channel', LC: 'C-Channel canai dingin' },
  AISC: { WH: 'W, HP', I: 'S', UNP: 'C, MC', L: 'L', SHS: 'HSS', RHS: 'HSS', PIPE: 'HSS bulat, Pipe' },
  GB: { WH: 'H, HK', I: '工字钢', UNP: '槽钢', L: '角钢', CT: 'T', SHS: 'F', RHS: 'J', PIPE: 'Y' },
  AS: { WH: 'UB, UC', UNP: 'PFC', L: 'EA, UA', PIPE: 'CHS' },
  EN: { WH: 'IPE, HE, HD, HL, HP', I: 'IPN', UNP: 'UPN, UPE, UAP', PIPE: 'CHS' },
  BS: { WH: 'UB, UC, UBP', I: 'Joist', UNP: 'PFC', L: 'EA, UA', PIPE: 'CHS' },
}

export const shapeLabel = (type: ShapeType, std?: StdKey): string => {
  const local = std ? SHAPE_LOCAL[std]?.[type] : undefined
  return local ? `${SHAPE_LABEL[type]} — ${local}` : SHAPE_LABEL[type]
}

/** Kolom properti (satuan tabel: cm). `xo` = posisi pusat geser cetakan JIS G 3350 (S_x). */
export type Col = 'A' | 'W' | 'Ix' | 'Iy' | 'ix' | 'iy' | 'Sx' | 'Sy' | 'Zx' | 'Zy' | 'J' | 'Cx' | 'Cy' | 'Iu' | 'Iv' | 'iu' | 'iv' | 'tan' | 'xo'

export type Values = Partial<Record<Col, number>>

export interface LibEntry {
  std: EntryStd
  type: ShapeType
  name: string
  /** Sebutan dagang lokal (JIS: "WF 300x150" / "H-Beam 300x300"). */
  alias?: string
  /** false = bertanda * di JIS G 3192 (bukan ukuran umum). */
  common: boolean
  /** Tabel sumber, mis. "JIS G 3192 表15"; kosong untuk profil yang dihitung. */
  src: string
  /** Dimensi lengkap (mm; `slope` derajat). */
  dims: Record<string, number>
  /** Nilai kolom (satuan tabel). */
  v: Values
  /** Kolom yang diisi dari geometri karena sumbernya tidak mencetak. */
  derived: Col[]
  /** Kolom salah cetak yang diganti geometri, dan nilai cetaknya. */
  corrected: Col[]
  printed: Values
  /** Seluruh properti dari geometri (profil custom, CT JIS). */
  computed: boolean
}

type RawRow = Record<string, string | number | boolean | undefined>
type RawTables = Record<string, RawRow[]> & { sources?: Record<string, string> }

/** Nama kolom JSON sumber → kolom di sini (Z tabel = modulus elastis → S; Zp → Z; Sx CNP = pusat geser). */
const RAW_COL: Record<string, Col> = {
  A: 'A', W: 'W', Ix: 'Ix', Iy: 'Iy', ix: 'ix', iy: 'iy', Zx: 'Sx', Zy: 'Sy', Zpx: 'Zx', Zpy: 'Zy', J: 'J',
  Cx: 'Cx', Cy: 'Cy', Iu: 'Iu', Iv: 'Iv', iu: 'iu', iv: 'iv', tan: 'tan', Sx: 'xo',
}
const META = new Set(['name', 'common', 'src', 'code'])

/**
 * Salah cetak GB (dicek pada gambar halaman standar: memang tercetak begitu) — diganti geometri, keputusan pemilik
 * 2026-11-10 di EDFS Matrix. Nama kolom mengikuti JSON sumber. Rincian: docs/SECTIONS.md (Matrix) § Errata sumber GB.
 */
const GB_CORRECTED: Record<string, string[]> = {
  'I25b': ['Iy', 'iy', 'Zy'], 'I28b': ['Iy', 'iy', 'Zy'], 'I32b': ['Iy', 'iy', 'Zy'], 'I32c': ['Iy', 'iy', 'Zy'],
  'I50c': ['Zx'], 'I56b': ['Iy', 'iy', 'Zy'], 'I56c': ['Iy', 'iy', 'Zy'], 'I63b': ['Iy', 'iy', 'Zx', 'Zy'],
  'I63c': ['Iy', 'iy', 'Zx', 'Zy'],
  '[6.3': ['Zx', 'Zy', 'Cy'], '[6.5': ['Iy', 'ix', 'Zy', 'Cy'], '[25b': ['Ix', 'ix', 'Zx'],
  '[25c': ['Ix', 'ix', 'Zx', 'Zy', 'Cy'], '[28c': ['Iy', 'Cy'], '[30a': ['Cy'], '[32a': ['Ix', 'Zx'], '[32b': ['Ix', 'Zx'],
  '[32c': ['Ix', 'Iy', 'iy', 'Zy', 'Cy'],
  'L45x45x6': ['iv'], 'L125x125x12': ['Zx', 'Zy'], 'L180x180x18': ['Iv'],
  'H 654x301x14x22': ['ix', 'iy'],
  'T 235x150x7x13': ['Cx'], 'T 237.5x151.5x8.5x15.5': ['Cx'], 'T 241x153.5x10.5x19': ['Cx'], 'T 319x202x17x24': ['Iy'],
  'L25x16x3': ['Iv'], 'L32x20x4': ['iv'], 'L40x25x4': ['ix'], 'L63x40x6': ['ix'], 'L70x45x4': ['Ix', 'Iv', 'iv'],
  'L75x50x5': ['Iv'], 'L80x50x6': ['Iv'], 'L140x90x10': ['Iy'],
  'F 40x40x1.5': ['A'], 'F 100x100x4': ['A'], 'F 140x140x4': ['Zx', 'Zy'], 'F 190x190x8': ['Ix', 'Iy'],
  'J 50x25x2.5': ['A'], 'J 70x50x5': ['ix'], 'J 90x55x2.5': ['Iy'], 'J 90x60x5': ['iy'], 'J 95x50x2.5': ['ix'],
  'J 100x50x3': ['W'], 'J 120x80x4': ['A'], 'J 120x80x6': ['Ix'], 'J 140x80x6': ['Ix'], 'J 150x100x5': ['Zy'],
  'J 150x100x8': ['Iy'], 'J 160x80x4': ['Zx'], 'J 160x80x5': ['Iy'], 'J 160x80x6': ['Iy', 'Zy'], 'J 160x80x8': ['A'],
  'J 200x100x6': ['W'], 'J 200x150x8': ['Ix'], 'J 260x180x10': ['Zy'], 'Y 140x6': ['Zx', 'Zy'],
}

/** Katalog Indonesia: WF 500x200 iy tercetak 4,43 padahal √(Iy/A) = √(2140/114,2) = 4,33. */
// Salah cetak katalog Gunung Garuda: WF 500x200 iy 4,43 (√(2140/114,2) = 4,33); L 75x75x9 Z 21,1 (JIS 12,1);
// L 130x130x15 Z 41,6 (JIS 61,5); L 175x175x15 iv 3,48 (JIS 3,42); RHS 300x200x8 A 75,64 (SHS 250x250x8, keliling sama: 75,24)
// CNP 100x50x20x2.8 Ix 100, Zx 20,0, Zy 7,44 (di atas interpolasi t 2,3 dan 3,2; geometri 95,4 / 19,1 / 7,07)
const IDN_CORRECTED: Record<string, string[]> = {
  'WF 500x200x10x16': ['iy'], 'L 75x75x9': ['Zx', 'Zy'], 'L 130x130x15': ['Zx', 'Zy'], 'L 175x175x15': ['iv'], 'RHS 300x200x8': ['A'],
  'CNP 100x50x20x2.8': ['Ix', 'Zx', 'Zy'],
  // siku canai dingin: 35x35x2.5 Z 0,71 (I/c = 0,79); 50x50x2.5 C 1,74, Iv 2,47, iv 1,02 (tetangga 1,35 / 1,39; geometri 1,37 / 2,29 / 0,98);
  // 100x100x6 A 1,41 (11,41); 100x60x3 A 4,56 (W 3,65 → 4,65); 100x80x3 iy 4,27 (2,47)
  'L 35x35x2.5 (CF)': ['Zx', 'Zy'], 'L 50x50x2.5 (CF)': ['Cx', 'Cy', 'Iv', 'iv'], 'L 100x100x6 (CF)': ['A'],
  'L 100x60x3 (CF)': ['A'], 'L 100x80x3 (CF)': ['iy'],
}
/** Baris katalog tanpa nilai tercetak yang bisa dipakai (L 40x40x4 mengulang baris L 40x40x3): seluruhnya dari geometri. */
const IDN_BLANK: Col[] = ['A', 'W', 'Cx', 'Cy', 'Ix', 'Iy', 'Iu', 'Iv', 'ix', 'iy', 'iu', 'iv', 'Sx', 'Sy']
/** Profil H katalog Gunung Garuda yang tidak ada di tabel T-Beam-nya. */
const IDN_NO_TEE = new Set([148, 194])

/**
 * Nilai database EN / BS yang bertentangan dengan dimensi barisnya sendiri (pembulatan atau salah cetak database;
 * dicek terhadap ukuran tetangga dan katalog) — diganti geometri. IPE 80 Iy 9 (katalog 8,49); L 60 x 30 x 3 iv 1,06
 * (nilai 60 x 40; geometri 0,65); 45x45x5 EA A 3,90 (di bawah t (a + b − t)); 30x30x3.2 SHS Zp 2,67 (geometri 3,31).
 */
const DB_CORRECTED: Record<string, string[]> = {
  'IPE 80': ['Iy', 'Zpy'], 'IPE 120': ['Zpy'], 'IPE A 140': ['Zpy'], '127x76x16 Joist': ['Iy'],
  'L 60 x 30 x 3': ['iv'], 'L 75 x 50 x 10': ['A', 'W', 'iv'], '45x45x5 EA': ['A', 'W'], '65x60x7 UA': ['iv'],
  '30x30x3.2 SHS': ['Zpx', 'Zpy'],
}

/**
 * Dimensi database yang rusak. L 75 x 50 x 10: A tercetak 16,6 (t (a + b − t) = 11,5; katalog 11,6), sehingga radius
 * akar hasil cocokan luas di data sumber 48,75 mm — dipakai radius ukuran tetangganya (L 75 x 50 x 5…8: 4,83).
 */
const DB_DIMS: Record<string, Record<string, number>> = { 'L 75 x 50 x 10': { r1: 4.83 } }

/** Standar yang datanya dari database profil program struktur: kolomnya sama (A, I, J, modulus plastis, x̄ kanal, r_v siku). */
const FROM_DATABASE = new Set<StdKey>(['AISC', 'EN', 'BS'])

/** Kolom yang tidak dimiliki database sumber AISC / EN / BS. */
const AISC_DERIVED: Partial<Record<ShapeType, Col[]>> = {
  WH: ['ix', 'iy', 'Sx', 'Sy'],
  I: ['ix', 'iy', 'Sx', 'Sy'],
  UNP: ['ix', 'iy', 'Sx', 'Sy'],
  L: ['Ix', 'Iy', 'ix', 'iy', 'Sx', 'Sy', 'Cx', 'Cy', 'Iu', 'Iv', 'iu', 'tan'],
  SHS: ['ix', 'iy', 'Sx', 'Sy'],
  RHS: ['ix', 'iy', 'Sx', 'Sy'],
  // HSS bulat / Pipe: hanya dimensi di sumber (eksak dari D dan t; luas Pipe di sumber dibulatkan tidak konsisten)
  PIPE: ['A', 'W', 'Ix', 'Iy', 'ix', 'iy', 'Sx', 'Sy'],
}

const sig = (v: number, n = 3): number => Number(v.toPrecision(n))

/** Bentuk (dimensi mm) sebuah entri. */
export const entryShape = (e: Pick<LibEntry, 'type' | 'dims'>): Shape => ({ type: e.type, ...e.dims }) as unknown as Shape

/** Nilai kolom dari geometri, satuan tabel. CT: Cx dari muka luar sayap (seperti cetakan GB/T 11263). */
function geomValue(type: ShapeType, dims: Record<string, number>, g: ShapeProps, col: Col): number {
  switch (col) {
    case 'A': return g.A / 100
    case 'W': return (0.785 * g.A) / 100
    case 'Ix': return g.Ix / 1e4
    case 'Iy': return g.Iy / 1e4
    case 'ix': return g.ix / 10
    case 'iy': return g.iy / 10
    case 'Sx': return g.Sx / 1e3
    case 'Sy': return g.Sy / 1e3
    case 'Zx': return g.Zx / 1e3
    case 'Zy': return g.Zy / 1e3
    case 'J': return g.J / 1e4
    case 'Cx': return (type === 'CT' ? dims.H - g.Cx : g.Cx) / 10
    case 'Cy': return g.Cy / 10
    case 'Iu': return g.Iu / 1e4
    case 'Iv': return g.Iv / 1e4
    case 'iu': return Math.sqrt(g.Iu / g.A) / 10
    case 'iv': return Math.sqrt(g.Iv / g.A) / 10
    case 'tan': return g.tan
    case 'xo': return NaN
  }
}

/**
 * r dan S yang tidak dicetak tetapi I dan A-nya tercetak: dari nilai tabel itu (r = √(I/A), S = I/c dengan jarak serat
 * terluar c dari kontur), supaya konsisten dengan kolom tercetak. W14X90: S_x = 999 in⁴ / 7,0 in = 143 in³ (AISC Manual).
 */
function tableConsistent(col: Col, v: Values, g: ShapeProps): number | undefined {
  if (v.A === undefined || v.Ix === undefined || v.Iy === undefined) return undefined
  switch (col) {
    case 'ix': return Math.sqrt(v.Ix / v.A)
    case 'iy': return Math.sqrt(v.Iy / v.A)
    case 'Sx': return (v.Ix * 10) / (g.Ix / g.Sx)
    case 'Sy': return (v.Iy * 10) / (g.Iy / g.Sy)
    default: return undefined
  }
}

/** Sebutan dagang Indonesia untuk profil H JIS: "H-Beam" bila B ≥ 0,9H, selain itu "WF". */
function localAlias(std: StdKey, type: ShapeType, d: Record<string, number>): string | undefined {
  if (std !== 'JIS' || type !== 'WH') return undefined
  return `${d.B >= 0.9 * d.H ? 'H-Beam' : 'WF'} ${d.H}x${d.B}`
}

/** Baris JSON sumber → entri: dimensi dilengkapi, salah cetak dikoreksi, kolom tak tercetak (daftar) diisi geometri. */
export function normalize(std: StdKey, type: ShapeType, raw: RawRow): LibEntry {
  const dims: Record<string, number> = {}
  const v: Values = {}
  for (const [k, val] of Object.entries(raw)) {
    if (META.has(k) || typeof val !== 'number') continue
    if (SHAPE_DIMS[type].some(([key]) => key === k)) dims[k] = val
    else if (RAW_COL[k]) v[RAW_COL[k]] = val
  }
  if (std === 'EN' || std === 'BS') Object.assign(dims, DB_DIMS[String(raw.name)])
  const shape = { type, ...dims } as unknown as Shape
  for (const key of ['slope', 'ro']) {
    const def = dimDefault(shape, key)
    if (def !== undefined && dims[key] === undefined) dims[key] = def
  }
  // JIS mencetak Cx = 0 untuk kanal (diukur dari sumbu simetri): bukan informasi
  if (type === 'UNP' || type === 'CNP' || type === 'LC') delete v.Cx

  const e: LibEntry = {
    std, type, name: String(raw.name), alias: localAlias(std, type, dims), common: raw.common !== false,
    src: String(raw.src ?? ''), dims, v, derived: [], corrected: [], printed: {}, computed: false,
  }

  const fixes = std === 'GB' ? GB_CORRECTED : std === 'IDN' ? IDN_CORRECTED : std === 'EN' || std === 'BS' ? DB_CORRECTED : undefined
  const fix = fixes?.[e.name]?.map((c) => RAW_COL[c])
  const derive = FROM_DATABASE.has(std) ? (AISC_DERIVED[type] ?? []) : std === 'IDN' && v.A === undefined ? IDN_BLANK : []
  if (fix?.length || derive.length) {
    // modulus plastis (bagian termahal) hanya dihitung bila memang termasuk kolom yang dikoreksi
    const g = shapeProps(entryShape(e), { plastic: !!fix?.some((c) => c === 'Zx' || c === 'Zy') })
    for (const c of fix ?? []) {
      if (v[c] !== undefined) e.printed[c] = v[c]
      v[c] = sig(geomValue(type, dims, g, c))
      e.corrected.push(c)
    }
    for (const c of derive) {
      // berat: aturan massa pada luas (yang sudah dibulatkan), seperti tabel
      v[c] = c === 'W' ? sig((v.A as number) * 0.785) : sig(tableConsistent(c, v, g) ?? geomValue(type, dims, g, c))
      e.derived.push(c)
    }
  }
  // GB/T 706 表A.4 hanya mencetak sumbu utama minor: mayor dari Ix + Iy = Iu + Iv
  if (type === 'L' && v.Iu === undefined && v.Iv !== undefined && v.Ix !== undefined && v.Iy !== undefined && v.A !== undefined) {
    v.Iu = sig(v.Ix + v.Iy - v.Iv)
    v.iu = sig(Math.sqrt(v.Iu / v.A))
    e.derived.push('Iu', 'iu')
  }
  return e
}

/** Entri yang seluruhnya dihitung dari dimensi (profil custom, CT JIS). */
function computedEntry(std: EntryStd, type: ShapeType, name: string, dims: Record<string, number>, src: string, common = true): LibEntry {
  return { std, type, name, common, src, dims: { ...dims }, v: {}, derived: [], corrected: [], printed: {}, computed: true }
}

/** Profil custom dari dimensi isian; pesan kesalahan bila dimensinya tidak membentuk penampang. */
export function customEntry(type: ShapeType, name: string, dims: Record<string, number>): { entry: LibEntry } | { error: string } {
  const clean: Record<string, number> = {}
  for (const [k] of SHAPE_DIMS[type]) if (dims[k] !== undefined) clean[k] = dims[k]
  const shape = { type, ...clean } as unknown as Shape
  const error = checkDims(shape)
  if (error) return { error }
  for (const key of ['slope', 'ro']) {
    const def = dimDefault(shape, key)
    if (def !== undefined && clean[key] === undefined) clean[key] = def
  }
  return { entry: computedEntry('CUSTOM', type, name.trim() || 'Profil custom', clean, '') }
}

export interface StdTable {
  std: StdKey
  /** Bentuk yang punya data di standar ini, urut SHAPE_ORDER. */
  types: ShapeType[]
  /** Entri satu bentuk (dinormalkan saat pertama diminta). */
  rows: (type: ShapeType) => LibEntry[]
  sources: Record<string, string>
}

const LOADERS: Record<StdKey, () => Promise<unknown>> = {
  JIS: () => import('./shared/steel-tables/jis.json').then((m) => m.default),
  IDN: () => import('./shared/steel-tables/idn.json').then((m) => m.default),
  AISC: () => import('./shared/steel-tables/aisc.json').then((m) => m.default),
  GB: () => import('./shared/steel-tables/gb.json').then((m) => m.default),
  AS: () => import('./shared/steel-tables/as.json').then((m) => m.default),
  EN: () => import('./shared/steel-tables/en.json').then((m) => m.default),
  BS: () => import('./shared/steel-tables/bs.json').then((m) => m.default),
}

/** Susun tabel satu standar dari isi JSON-nya. */
export function buildTable(std: StdKey, data: unknown): StdTable {
  const raw = data as RawTables
  const cache = new Map<ShapeType, LibEntry[]>()
  const has = (t: ShapeType) => Array.isArray(raw[t]) && raw[t].length > 0
  // CT JIS / T-Beam Gunung Garuda: tiap profil H dibelah di tengah tinggi ("CT 150x150x6.5x9" dari WH 300x150x6.5x9), dihitung
  const tees = std === 'JIS' || std === 'IDN'
  const cutTees = (): LibEntry[] =>
    (raw.WH ?? []).filter((w) => std !== 'IDN' || !IDN_NO_TEE.has(w.H as number)).map((w) => {
      const d = { H: (w.H as number) / 2, B: w.B as number, tw: w.tw as number, tf: w.tf as number, r: w.r as number }
      const src = std === 'JIS' ? `belahan ${String(w.name)} (JIS G 3192 表15)` : `belahan ${String(w.name)} (T-Beam katalog Gunung Garuda)`
      return computedEntry(std, 'CT', `CT ${d.H}x${d.B}x${d.tw}x${d.tf}`, d, src, w.common !== false)
    })
  const rows = (type: ShapeType): LibEntry[] => {
    let r = cache.get(type)
    if (!r) {
      r = [...(tees && type === 'CT' ? cutTees() : []), ...(raw[type] ?? []).map((x) => normalize(std, type, x))]
      cache.set(type, r)
    }
    return r
  }
  return {
    std,
    types: SHAPE_ORDER.filter((t) => has(t) || (tees && t === 'CT')),
    rows,
    sources: raw.sources && !Array.isArray(raw.sources) ? raw.sources : {},
  }
}

const tables = new Map<StdKey, Promise<StdTable>>()

/** Tabel satu standar (dimuat sekali). */
export function loadStandard(std: StdKey): Promise<StdTable> {
  let p = tables.get(std)
  if (!p) {
    p = LOADERS[std]().then((d) => buildTable(std, d))
    p.catch(() => tables.delete(std))
    tables.set(std, p)
  }
  return p
}

/** Asal sebuah angka di lembar properti. */
export type From = 'tabel' | 'geometri' | 'koreksi'

export interface SheetProp {
  col: Col
  label: string
  /** Simbol dengan markup laporan (I_{x}). */
  sym: string
  /** Nilai pada satuan tabel (cm). */
  value: number
  unit: string
  from: From
  /** Nilai cetak tabel yang dikoreksi. */
  printed?: number
}

export interface SectionSheet {
  entry: LibEntry
  shape: Shape
  dims: { key: string; sym: string; label: string; value: number; unit: string }[]
  props: SheetProp[]
  /** Properti geometris (mm) dari kontur — untuk gambar (titik berat, kotak batas). */
  geom: ShapeProps
  notes: string[]
}

const PROP_META: Record<Col, [label: string, sym: string, unit: string]> = {
  A: ['Luas penampang', 'A', 'cm^{2}'],
  W: ['Berat', 'W', 'kg/m'],
  Ix: ['Momen inersia sumbu x', 'I_{x}', 'cm^{4}'],
  Iy: ['Momen inersia sumbu y', 'I_{y}', 'cm^{4}'],
  ix: ['Jari-jari girasi sumbu x', 'r_{x}', 'cm'],
  iy: ['Jari-jari girasi sumbu y', 'r_{y}', 'cm'],
  Sx: ['Modulus elastis sumbu x', 'S_{x}', 'cm^{3}'],
  Sy: ['Modulus elastis sumbu y', 'S_{y}', 'cm^{3}'],
  Zx: ['Modulus plastis sumbu x', 'Z_{x}', 'cm^{3}'],
  Zy: ['Modulus plastis sumbu y', 'Z_{y}', 'cm^{3}'],
  J: ['Konstanta torsi', 'J', 'cm^{4}'],
  Cx: ['Titik berat C_{x}', 'C_{x}', 'cm'],
  Cy: ['Titik berat C_{y}', 'C_{y}', 'cm'],
  Iu: ['Momen inersia utama maks', 'I_{u}', 'cm^{4}'],
  Iv: ['Momen inersia utama min', 'I_{v}', 'cm^{4}'],
  iu: ['Jari-jari girasi utama maks', 'r_{u}', 'cm'],
  iv: ['Jari-jari girasi utama min', 'r_{v}', 'cm'],
  tan: ['Arah sumbu utama', 'tan α', ''],
  xo: ['Pusat geser (JIS G 3350)', 'S_{x}', 'cm'],
}

/** Kolom yang ditampilkan per bentuk, berurutan. */
function sheetCols(type: ShapeType): Col[] {
  const base: Col[] = ['A', 'W', 'Ix', 'Iy', 'ix', 'iy', 'Sx', 'Sy', 'Zx', 'Zy', 'J']
  switch (type) {
    case 'UNP': return [...base, 'Cy']
    case 'CNP':
    case 'LC': return [...base, 'Cy', 'xo']
    case 'CT': return [...base, 'Cx']
    case 'L': return [...base, 'Cx', 'Cy', 'Iu', 'Iv', 'iu', 'iv', 'tan']
    case 'Z': return [...base, 'Iu', 'Iv', 'iu', 'iv', 'tan']
    default: return base
  }
}

/** Keterangan acuan titik berat per bentuk. */
function centroidLabel(type: ShapeType, col: 'Cx' | 'Cy'): string {
  if (type === 'CT') return 'Titik berat dari muka luar sayap'
  if (type === 'L') return col === 'Cx' ? 'Titik berat dari sisi luar kaki mendatar' : 'Titik berat dari sisi luar kaki tegak'
  return 'Titik berat dari punggung badan'
}

/** Lembar properti lengkap satu profil: nilai tabel bila tercetak, selain itu dari geometri (4 angka penting). */
export function sectionSheet(entry: LibEntry): SectionSheet {
  const shape = entryShape(entry)
  const geom = shapeProps(shape)
  const props: SheetProp[] = []
  for (const col of sheetCols(entry.type)) {
    const [label0, sym, unit] = PROP_META[col]
    const label = col === 'Cx' || col === 'Cy' ? centroidLabel(entry.type, col) : label0
    const tab = entry.computed ? undefined : entry.v[col]
    if (tab !== undefined) {
      const from: From = entry.corrected.includes(col) ? 'koreksi' : entry.derived.includes(col) ? 'geometri' : 'tabel'
      props.push({ col, label, sym, value: tab, unit, from, ...(entry.printed[col] !== undefined ? { printed: entry.printed[col] } : {}) })
      continue
    }
    if (col === 'xo') continue // hanya ada bila dicetak tabel
    const g = geomValue(entry.type, entry.dims, geom, col)
    if (!Number.isFinite(g)) continue
    props.push({ col, label, sym, value: col === 'tan' ? sig(g, 3) : sig(g, 4), unit, from: 'geometri' })
  }

  const dims = SHAPE_DIMS[entry.type]
    .filter(([k]) => entry.dims[k] !== undefined)
    .map(([key, sym, label]) => ({ key, sym, label, value: entry.dims[key], unit: key === 'slope' ? '°' : 'mm' }))

  const notes: string[] = []
  if (entry.computed) notes.push('Seluruh properti dihitung dari dimensi (integrasi kontur penampang, termasuk radius).')
  else {
    if (props.some((p) => p.from === 'geometri')) notes.push('Nilai bertanda * tidak dicetak tabel sumber dan dihitung dari geometri baris ini.')
    if (props.some((p) => p.from === 'koreksi')) notes.push('Nilai bertanda † menggantikan salah cetak tabel sumber dengan nilai geometri; nilai cetak ditulis di sampingnya.')
  }
  if (props.some((p) => p.col === 'J' && p.from === 'geometri'))
    notes.push(entry.type === 'SHS' || entry.type === 'RHS' || entry.type === 'PIPE' ? 'J tabung: rumus Bredt (pipa: eksak).' : 'J profil terbuka: pendekatan dinding tipis Σ b·t^{3}/3 (tanpa kontribusi fillet).')
  if (entry.std === 'AISC') notes.push('Dimensi AISC dikonversi dari inci (× 25,4). HSS dan Pipe memakai tebal desain 0,93 × tebal nominal.')
  if (entry.std === 'EN' || entry.std === 'BS') notes.push('Database sumber tidak menyimpan radius: radius fillet dan radius sudut tabung dicocokkan dari luas tabel.')
  if (entry.std === 'IDN' && (entry.type === 'SHS' || entry.type === 'RHS')) notes.push('Katalog Gunung Garuda tidak mencetak radius sudut: dicocokkan dari luas tabel (2t; 2,5t untuk t > 6 mm; 3t untuk t > 10 mm).')
  if (entry.std === 'IDN' && entry.type === 'L' && entry.dims.ro) notes.push('Siku canai dingin (pelat tekuk): katalog tidak mencetak radius; radius dalam = t dicocokkan dari luas tabel.')
  if (entry.std === 'IDN' && entry.type === 'UNP') notes.push('Katalog Gunung Garuda tidak mencetak radius U-Channel: r_{1} dan r_{2} diambil dari JIS G 3192.')
  if (entry.std === 'IDN' && (entry.type === 'WH' || entry.type === 'CT')) notes.push('Katalog pabrik Indonesia memakai dimensi JIS G 3192 dengan radius fillet edisi lama, sehingga A, I_{x} dan S_{x} sedikit lebih besar dari tabel JIS sekarang.')
  if (!entry.common) notes.push('Bertanda * di JIS G 3192: bukan ukuran umum (ketersediaan perlu dicek).')
  return { entry, shape, dims, props, geom, notes }
}

/** Satuan tampilan properti: cm (seperti tabel) atau mm (A mm², I 10⁶ mm⁴, modulus 10³ mm³, r mm, J 10³ mm⁴). */
export type UnitMode = 'cm' | 'mm'

/** Nilai & satuan sebuah kolom pada satuan tampilan. */
export function inUnit(col: Col, value: number, mode: UnitMode): { value: number; unit: string } {
  const cm = PROP_META[col][2]
  if (mode === 'cm' || cm === '' || col === 'W') return { value, unit: cm }
  switch (col) {
    case 'A': return { value: value * 100, unit: 'mm^{2}' }
    case 'Ix': case 'Iy': case 'Iu': case 'Iv': return { value: value / 100, unit: '10^{6} mm^{4}' }
    case 'J': return { value: value * 10, unit: '10^{3} mm^{4}' }
    case 'Sx': case 'Sy': case 'Zx': case 'Zy': return { value, unit: '10^{3} mm^{3}' }
    default: return { value: value * 10, unit: 'mm' }
  }
}

/** Angka tabel sebagai teks: hingga 6 angka penting tanpa nol ekor (46.78, 7210, 0.797). */
export function fmtNum(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '–'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e6) return String(Math.round(v))
  return String(Number(v.toPrecision(a >= 1000 ? 6 : 5)))
}

/** Baris JIS G 3192 表15 untuk WH 300x150x6.5x9 — profil bawaan tool sebelum tabel dimuat (dicek di uji). */
export const DEFAULT_ENTRY: LibEntry = {
  std: 'JIS', type: 'WH', name: 'WH 300x150x6.5x9', alias: 'WF 300x150', common: true, src: 'JIS G 3192 表15',
  dims: { H: 300, B: 150, tw: 6.5, tf: 9, r: 13 },
  v: { A: 46.78, W: 36.7, Ix: 7210, Iy: 508, ix: 12.4, iy: 3.29, Sx: 481, Sy: 67.7 },
  derived: [], corrected: [], printed: {}, computed: false,
}

/** Bentuk entri dari file pekerjaan/penyimpanan sah? (isi diperiksa lagi oleh checkDims saat dipakai) */
export function isLibEntry(x: unknown): x is LibEntry {
  if (!x || typeof x !== 'object') return false
  const e = x as Record<string, unknown>
  const plain = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o)
  if (typeof e.name !== 'string' || typeof e.type !== 'string' || !(e.type in SHAPE_DIMS)) return false
  if (!plain(e.dims) || !plain(e.v) || !plain(e.printed) || !Array.isArray(e.derived) || !Array.isArray(e.corrected)) return false
  if (!Object.values(e.dims).every((n) => typeof n === 'number' && Number.isFinite(n))) return false
  if (!Object.values(e.v).every((n) => typeof n === 'number' && Number.isFinite(n))) return false
  return checkDims(entryShape(e as unknown as LibEntry)) === null
}
