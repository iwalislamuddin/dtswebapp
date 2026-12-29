// Geometri penampang baja — port dari EDFS Matrix (frontend/src/model/steel/shapes.ts), dipangkas ke bentuk yang
// dipakai Tabel Profil Baja. Tiap bentuk disusun sebagai kontur poligon (fillet & tekukan profil dingin dijadikan
// busur bersegmen halus), lalu propertinya diintegrasikan eksak atas poligon itu (teorema Green).
//   Dipakai untuk: profil custom, kolom yang tidak dicetak tabel sumber, dan cek silang tabel (steel-table.test.ts).
//   Koordinat mm: x mendatar (lebar sayap), y tegak (tinggi). Hasil: A mm², I mm⁴, modulus mm³, i/C mm.
//   Profil canai panas memakai radius standar (r fillet, r1 akar, r2 ujung); profil dingin (CNP, LC, Z, SHS, RHS)
//   konvensi JIS G 3350 / G 3466: radius sudut luar 2t, dalam t.

export type ShapeType = 'WH' | 'I' | 'UNP' | 'CNP' | 'LC' | 'Z' | 'L' | 'CT' | 'SHS' | 'RHS' | 'PIPE'

export interface ShapeDims {
  WH: { H: number; B: number; tw: number; tf: number; r: number }
  /** I gilas bersayap miring: kemiringan sisi dalam sayap `slope` derajat (JIS 8° = bawaan, GB 1:6), tf di (B − tw)/4 dari ujung. */
  I: { H: number; B: number; tw: number; tf: number; r1: number; r2: number; slope?: number | null }
  /** Kanal gilas: `slope` derajat (JIS 5° = bawaan, GB 1:10, 0 = sayap sejajar), tf di (B − tw)/2. */
  UNP: { H: number; B: number; tw: number; tf: number; r1: number; r2: number; slope?: number | null }
  CNP: { H: number; B: number; C: number; t: number }
  /** Kanal ringan canai dingin tanpa bibir (JIS G 3350). */
  LC: { H: number; B: number; t: number }
  /** Z berbibir canai dingin: sayap atas ke +x, sayap bawah ke −x. */
  Z: { H: number; B: number; C: number; t: number }
  /** a = kaki tegak, b = kaki mendatar. */
  /** ro: radius sudut luar siku canai dingin (pelat tekuk; biasanya r1 + t). Kosong / 0 = siku canai panas (sudut tajam). */
  L: { a: number; b: number; t: number; r1: number; r2: number; ro?: number | null }
  /** T potongan (setengah profil H): sayap di atas, badan ke bawah, H = tinggi total. */
  CT: { H: number; B: number; tw: number; tf: number; r: number }
  /** Tabung canai dingin: radius sudut luar ro (bawaan 2t), dalam ro − t. */
  SHS: { B: number; t: number; ro?: number | null }
  RHS: { H: number; B: number; t: number; ro?: number | null }
  PIPE: { D: number; t: number }
}

export type ShapeOf<T extends ShapeType> = { type: T } & ShapeDims[T]
export type Shape = { [T in ShapeType]: ShapeOf<T> }[ShapeType]

/** Urutan field dimensi tiap bentuk (kunci, simbol, keterangan). Semua mm kecuali `slope` (derajat). */
export const SHAPE_DIMS: Record<ShapeType, [key: string, symbol: string, label: string][]> = {
  WH: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['tw', 't_{w}', 'Tebal badan'], ['tf', 't_{f}', 'Tebal sayap'], ['r', 'r', 'Radius fillet']],
  I: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['tw', 't_{w}', 'Tebal badan'], ['tf', 't_{f}', 'Tebal sayap (rata-rata)'], ['r1', 'r_{1}', 'Radius akar'], ['r2', 'r_{2}', 'Radius ujung'], ['slope', 'θ', 'Kemiringan sayap']],
  UNP: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['tw', 't_{w}', 'Tebal badan'], ['tf', 't_{f}', 'Tebal sayap (rata-rata)'], ['r1', 'r_{1}', 'Radius akar'], ['r2', 'r_{2}', 'Radius ujung'], ['slope', 'θ', 'Kemiringan sayap']],
  CNP: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['C', 'C', 'Tinggi bibir'], ['t', 't', 'Tebal']],
  LC: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['t', 't', 'Tebal']],
  Z: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar sayap'], ['C', 'C', 'Tinggi bibir'], ['t', 't', 'Tebal']],
  L: [['a', 'A', 'Kaki tegak'], ['b', 'B', 'Kaki mendatar'], ['t', 't', 'Tebal'], ['r1', 'r_{1}', 'Radius akar'], ['r2', 'r_{2}', 'Radius ujung'], ['ro', 'r_{o}', 'Radius sudut luar']],
  CT: [['H', 'H', 'Tinggi total'], ['B', 'B', 'Lebar sayap'], ['tw', 't_{w}', 'Tebal badan'], ['tf', 't_{f}', 'Tebal sayap'], ['r', 'r', 'Radius fillet']],
  SHS: [['B', 'B', 'Sisi'], ['t', 't', 'Tebal'], ['ro', 'r_{o}', 'Radius sudut luar']],
  RHS: [['H', 'H', 'Tinggi'], ['B', 'B', 'Lebar'], ['t', 't', 'Tebal'], ['ro', 'r_{o}', 'Radius sudut luar']],
  PIPE: [['D', 'D', 'Diameter luar'], ['t', 't', 'Tebal']],
}

/** Nilai dimensi opsional bila tidak diisi (konvensi JIS). */
export function dimDefault(s: Shape, key: string): number | undefined {
  if (key === 'slope') return s.type === 'I' ? 8 : s.type === 'UNP' ? 5 : undefined
  if (key === 'ro') return s.type === 'SHS' || s.type === 'RHS' ? 2 * s.t : undefined
  return undefined
}

/** Dimensi bentuk, dengan bawaan untuk yang opsional. */
export const dimOf = (s: Shape, key: string): number =>
  (s as unknown as Record<string, number | null | undefined>)[key] ?? dimDefault(s, key) ?? NaN

const flangeSlope = (s: ShapeOf<'I'> | ShapeOf<'UNP'>) => dimOf(s, 'slope')
const cornerRadius = (s: ShapeOf<'SHS'> | ShapeOf<'RHS'>) => dimOf(s, 'ro')

export type Pt = [number, number]
/** Cincin tertutup; luar berlawanan jarum jam, lubang searah jarum jam (luas bertanda < 0). */
export type Rings = Pt[][]

const SEG = 24 // segmen per seperempat lingkaran — galat luas fillet r = 20 mm < 0,01 mm²

const unit = (p: Pt): Pt => {
  const l = Math.hypot(p[0], p[1])
  return [p[0] / l, p[1] / l]
}

/** Ganti tiap titik sudut ber-radius > 0 dengan busur singgung (sudut cembung maupun cekung). */
function rounded(poly: Pt[], radii: number[]): Pt[] {
  const out: Pt[] = []
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const P = poly[i]
    const r = radii[i]
    if (!(r > 0)) {
      out.push(P)
      continue
    }
    const A = poly[(i + n - 1) % n]
    const C = poly[(i + 1) % n]
    const u = unit([A[0] - P[0], A[1] - P[1]])
    const v = unit([C[0] - P[0], C[1] - P[1]])
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2
    const d = r / Math.tan(half)
    const bis = unit([u[0] + v[0], u[1] + v[1]])
    const O: Pt = [P[0] + (bis[0] * r) / Math.sin(half), P[1] + (bis[1] * r) / Math.sin(half)]
    const T1: Pt = [P[0] + u[0] * d, P[1] + u[1] * d]
    const T2: Pt = [P[0] + v[0] * d, P[1] + v[1] * d]
    const a1 = Math.atan2(T1[1] - O[1], T1[0] - O[0])
    let sweep = Math.atan2(T2[1] - O[1], T2[0] - O[0]) - a1
    while (sweep > Math.PI) sweep -= 2 * Math.PI
    while (sweep < -Math.PI) sweep += 2 * Math.PI
    // −1e-9: sudut 90° yang terbulatkan 90,0000001° tetap SEG segmen, sehingga sudut sama mendapat busur sama
    const k = Math.max(2, Math.ceil((Math.abs(sweep) / (Math.PI / 2)) * SEG - 1e-9))
    for (let j = 0; j <= k; j++) {
      const a = a1 + (sweep * j) / k
      out.push([O[0] + r * Math.cos(a), O[1] + r * Math.sin(a)])
    }
  }
  return out
}

function circle(cx: number, cy: number, r: number, cw = false): Pt[] {
  const n = SEG * 4 * 4
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = ((cw ? -1 : 1) * 2 * Math.PI * i) / n
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return pts
}

/** Kontur kotak (cincin luar + lubang) dengan radius sudut ro (luar) dan ro − t (dalam). */
function box(H: number, B: number, t: number, ro: number): Rings {
  const ri = Math.max(0, ro - t)
  const outer: Pt[] = [[0, 0], [B, 0], [B, H], [0, H]]
  const inner: Pt[] = [[t, t], [t, H - t], [B - t, H - t], [B - t, t]]
  return [rounded(outer, [ro, ro, ro, ro]), rounded(inner, [ri, ri, ri, ri])]
}

/** Kontur penampang (mm; y ke atas, origin kiri-bawah kotak batas kecuali Z yang sayap bawahnya ke −x). */
export function outline(s: Shape): Rings {
  switch (s.type) {
    case 'WH': {
      const { H, B, tw, tf, r } = s
      const w0 = (B - tw) / 2
      const w1 = (B + tw) / 2
      const p: Pt[] = [[0, 0], [B, 0], [B, tf], [w1, tf], [w1, H - tf], [B, H - tf], [B, H], [0, H], [0, H - tf], [w0, H - tf], [w0, tf], [0, tf]]
      return [rounded(p, [0, 0, 0, r, r, 0, 0, 0, 0, r, r, 0])]
    }
    case 'I': {
      // Sayap miring; tf = tebal di tengah lebar sayap satu sisi ((B − tw)/4 dari ujung). JIS G 3192 表6: suku luas
      // 0,615 (r1² − r2²) = sudut akar & ujung 98° (8°); GB/T 706 表4: 0,577 (r² − r1²) = kemiringan 1:6 (9,46°).
      const { H, B, tw, tf, r1, r2 } = s
      const dy = ((B - tw) / 4) * Math.tan((flangeSlope(s) * Math.PI) / 180)
      const [yTip, yRoot] = [tf - dy, tf + dy]
      const w0 = (B - tw) / 2
      const w1 = (B + tw) / 2
      const p: Pt[] = [
        [0, 0], [B, 0], [B, yTip], [w1, yRoot], [w1, H - yRoot], [B, H - yTip],
        [B, H], [0, H], [0, H - yTip], [w0, H - yRoot], [w0, yRoot], [0, yTip],
      ]
      return [rounded(p, [0, 0, r2, r1, r1, r2, 0, 0, r2, r1, r1, r2])]
    }
    case 'UNP': {
      // Kanal JIS: sayap dalam miring 5°, tf di (B − tw)/2 dari muka badan (suku luas 0,349 (r1² − r2²) 表6 G 3192);
      // GB/T 706 表4: 0,339 (r² − r1²) = 1:10 (5,71°). Kanal sayap sejajar (PFC AS): slope 0.
      const { H, B, tw, tf, r1, r2 } = s
      const dy = ((B - tw) / 2) * Math.tan((flangeSlope(s) * Math.PI) / 180)
      const [yTip, yRoot] = [tf - dy, tf + dy]
      const p: Pt[] = [[0, 0], [B, 0], [B, yTip], [tw, yRoot], [tw, H - yRoot], [B, H - yTip], [B, H], [0, H]]
      return [rounded(p, [0, 0, r2, r1, r1, r2, 0, 0])]
    }
    case 'CNP': {
      const { H, B, C, t } = s
      const p: Pt[] = [[0, 0], [B, 0], [B, C], [B - t, C], [B - t, t], [t, t], [t, H - t], [B - t, H - t], [B - t, H - C], [B, H - C], [B, H], [0, H]]
      const o = 2 * t
      return [rounded(p, [o, o, 0, 0, t, t, t, t, 0, 0, o, o])]
    }
    case 'LC': {
      const { H, B, t } = s
      const p: Pt[] = [[0, 0], [B, 0], [B, t], [t, t], [t, H - t], [B, H - t], [B, H], [0, H]]
      return [rounded(p, [2 * t, 0, 0, t, t, 0, 0, 2 * t])]
    }
    case 'Z': {
      // Badan x ∈ [0, t]; sayap atas ke +x dengan bibir turun, sayap bawah ke −x dengan bibir naik.
      const { H, B, C, t } = s
      const p: Pt[] = [
        [t - B, 0], [t, 0], [t, H - t], [B - t, H - t], [B - t, H - C], [B, H - C],
        [B, H], [0, H], [0, t], [2 * t - B, t], [2 * t - B, C], [t - B, C],
      ]
      const o = 2 * t
      return [rounded(p, [o, o, t, t, 0, 0, o, o, t, t, 0, 0])]
    }
    case 'CT': {
      const { H, B, tw, tf, r } = s
      const w0 = (B - tw) / 2
      const w1 = (B + tw) / 2
      const p: Pt[] = [[w0, 0], [w1, 0], [w1, H - tf], [B, H - tf], [B, H], [0, H], [0, H - tf], [w0, H - tf]]
      return [rounded(p, [0, 0, r, 0, 0, 0, 0, r])]
    }
    case 'L': {
      const { a, b, t, r1, r2 } = s
      const p: Pt[] = [[0, 0], [b, 0], [b, t], [t, t], [t, a], [0, a]]
      return [rounded(p, [s.ro ?? 0, 0, r2, r1, r2, 0])]
    }
    case 'SHS':
      return box(s.B, s.B, s.t, cornerRadius(s))
    case 'RHS':
      return box(s.H, s.B, s.t, cornerRadius(s))
    case 'PIPE':
      return [circle(s.D / 2, s.D / 2, s.D / 2), circle(s.D / 2, s.D / 2, s.D / 2 - s.t, true)]
  }
}

interface Moments {
  A: number
  Sx: number // ∫y dA
  Sy: number // ∫x dA
  Ixx: number // ∫y² dA
  Iyy: number // ∫x² dA
  Ixy: number // ∫xy dA
}

function moments(rings: Rings): Moments {
  const m: Moments = { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 }
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i]
      const [x1, y1] = ring[(i + 1) % ring.length]
      const c = x0 * y1 - x1 * y0
      m.A += c / 2
      m.Sy += (c * (x0 + x1)) / 6
      m.Sx += (c * (y0 + y1)) / 6
      m.Ixx += (c * (y0 * y0 + y0 * y1 + y1 * y1)) / 12
      m.Iyy += (c * (x0 * x0 + x0 * x1 + x1 * x1)) / 12
      m.Ixy += (c * (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0)) / 24
    }
  }
  return m
}

/** Bagian cincin di sisi koordinat ≤ c (axis 1 = y, 0 = x): Sutherland–Hodgman terhadap satu setengah-bidang. */
function clip(rings: Rings, axis: 0 | 1, c: number, below: boolean): Rings {
  const inside = (p: Pt) => (below ? p[axis] <= c : p[axis] >= c)
  return rings.map((ring) => {
    const out: Pt[] = []
    for (let i = 0; i < ring.length; i++) {
      const P = ring[i]
      const Q = ring[(i + 1) % ring.length]
      const pin = inside(P)
      const qin = inside(Q)
      if (pin) out.push(P)
      if (pin !== qin) {
        const f = (c - P[axis]) / (Q[axis] - P[axis])
        out.push([P[0] + f * (Q[0] - P[0]), P[1] + f * (Q[1] - P[1])])
      }
    }
    return out
  })
}

/** Modulus plastis terhadap sumbu luas-sama yang sejajar x (axis = 1) atau y (axis = 0). */
function plastic(rings: Rings, axis: 0 | 1, A: number): number {
  let lo = Infinity
  let hi = -Infinity
  for (const ring of rings)
    for (const p of ring) {
      if (p[axis] < lo) lo = p[axis]
      if (p[axis] > hi) hi = p[axis]
    }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (moments(clip(rings, axis, mid, true)).A < A / 2) lo = mid
    else hi = mid
  }
  const c = (lo + hi) / 2
  const first = (m: Moments) => (axis === 1 ? m.Sx : m.Sy)
  const lower = moments(clip(rings, axis, c, true))
  const upper = moments(clip(rings, axis, c, false))
  return c * lower.A - first(lower) + (first(upper) - c * upper.A)
}

/** Konstanta torsi Saint-Venant, pendekatan dinding tipis (terbuka: Σ b·t³/3 di garis tengah; tertutup: Bredt). mm⁴. */
export function torsionConstant(s: Shape): number {
  switch (s.type) {
    case 'WH':
    case 'I':
    case 'UNP':
      return (2 * s.B * s.tf ** 3 + (s.H - s.tf) * s.tw ** 3) / 3
    case 'CNP':
    case 'Z':
      return ((s.H - s.t + 2 * (s.B - s.t) + 2 * (s.C - s.t / 2)) * s.t ** 3) / 3
    case 'LC':
      return ((s.H - s.t + 2 * (s.B - s.t / 2)) * s.t ** 3) / 3
    case 'CT':
      return (s.B * s.tf ** 3 + (s.H - s.tf / 2) * s.tw ** 3) / 3
    case 'L':
      return ((s.a + s.b - s.t) * s.t ** 3) / 3
    case 'SHS':
    case 'RHS': {
      const H = s.type === 'SHS' ? s.B : s.H
      const rm = Math.max(0, cornerRadius(s) - s.t / 2) // radius sudut garis tengah
      const Am = (s.B - s.t) * (H - s.t) - (4 - Math.PI) * rm * rm
      const p = 2 * (s.B - s.t + H - s.t) - 2 * (4 - Math.PI) * rm
      return (4 * Am * Am * s.t) / p
    }
    case 'PIPE':
      return (Math.PI * (s.D ** 4 - (s.D - 2 * s.t) ** 4)) / 32
  }
}

/** Properti geometris lengkap, satuan mm (A mm², I mm⁴, modulus mm³, i/C mm). */
export interface ShapeProps {
  A: number
  /** Momen inersia sumbu kuat/mendatar x (lentur pada bidang tinggi H) dan sumbu tegak y. */
  Ix: number
  Iy: number
  Ixy: number
  /** Momen utama (Iu ≥ Iv) dan tan sudut antara x dan u (hanya siku & Z yang berbeda dari Ix/Iy). */
  Iu: number
  Iv: number
  tan: number
  ix: number
  iy: number
  /** Modulus elastis ke serat terluar (S pada notasi SNI 1729 / AISC). */
  Sx: number
  Sy: number
  /** Modulus plastis (Z pada notasi SNI 1729 / AISC); NaN bila dilewati (`plastic: false`). */
  Zx: number
  Zy: number
  J: number
  /** Titik berat: Cx = tinggi sumbu x di atas sisi bawah, Cy = jarak sumbu y dari sisi kiri kotak batas. */
  Cx: number
  Cy: number
  /** Kotak batas kontur (mm). */
  x0: number
  x1: number
  y0: number
  y1: number
  /** Berat per meter, kg/m (7,85 t/m³). */
  W: number
}

/** Properti dari kontur. `plastic: false` melewati modulus plastis (bagian termahal) untuk daftar panjang. */
export function shapeProps(s: Shape, opt: { plastic?: boolean } = {}): ShapeProps {
  const rings = outline(s)
  const m = moments(rings)
  const xc = m.Sy / m.A
  const yc = m.Sx / m.A
  const Ix = m.Ixx - m.A * yc * yc
  const Iy = m.Iyy - m.A * xc * xc
  const Ixy = m.Ixy - m.A * xc * yc
  const avg = (Ix + Iy) / 2
  const R = Math.hypot((Ix - Iy) / 2, Ixy)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  const withPlastic = opt.plastic !== false
  return {
    A: m.A,
    Ix,
    Iy,
    Ixy,
    Iu: avg + R,
    Iv: avg - R,
    tan: Math.abs(Ixy) < 1e-9 * avg ? 0 : Math.abs(Math.tan(0.5 * Math.atan2(-2 * Ixy, Ix - Iy))),
    ix: Math.sqrt(Ix / m.A),
    iy: Math.sqrt(Iy / m.A),
    Sx: Ix / Math.max(y1 - yc, yc - y0),
    Sy: Iy / Math.max(x1 - xc, xc - x0),
    Zx: withPlastic ? plastic(rings, 1, m.A) : NaN,
    Zy: withPlastic ? plastic(rings, 0, m.A) : NaN,
    J: torsionConstant(s),
    Cx: yc - y0,
    Cy: xc - x0,
    x0, x1, y0, y1,
    W: m.A * 7.85e-3,
  }
}

/** Pemeriksaan dasar dimensi custom; pesan kesalahan atau null. */
export function checkDims(s: Shape): string | null {
  const d = s as unknown as Record<string, number>
  for (const [k, sym] of SHAPE_DIMS[s.type]) {
    if (d[k] == null && (dimDefault(s, k) !== undefined || (s.type === 'L' && k === 'ro'))) continue
    const allowZero = k === 'r' || k === 'r1' || k === 'r2' || k === 'slope' || k === 'ro'
    if (!Number.isFinite(d[k]) || d[k] < 0 || (!allowZero && d[k] === 0)) return `${sym.replace(/_\{(.*)\}/, '$1')} harus ${allowZero ? '≥' : '>'} 0`
  }
  if ((s.type === 'I' || s.type === 'UNP') && flangeSlope(s) >= 20) return 'Kemiringan sayap harus < 20°'
  if ((s.type === 'SHS' || s.type === 'RHS') && 2 * cornerRadius(s) >= Math.min(s.B, s.type === 'SHS' ? s.B : s.H))
    return 'ro terlalu besar untuk ukuran penampang'
  switch (s.type) {
    case 'WH':
      return 2 * s.tf + 2 * s.r >= s.H || s.tw + 2 * s.r >= s.B ? 'tf/tw/r terlalu besar untuk H × B' : null
    case 'I':
      return 2 * s.tf + 2 * s.r1 >= s.H || s.tw + 2 * s.r1 + 2 * s.r2 >= s.B ? 'tf/tw/radius terlalu besar untuk H × B' : null
    case 'UNP':
      return 2 * s.tf + 2 * s.r1 >= s.H || s.tw + s.r1 + s.r2 >= s.B ? 'tf/tw/radius terlalu besar untuk H × B' : null
    case 'CNP':
    case 'Z':
      return s.C < 3 * s.t || 2 * s.C >= s.H || s.B < 5 * s.t ? 'Syarat: C ≥ 3t, 2C < H, B ≥ 5t' : null
    case 'LC':
      return s.B < 3 * s.t || s.H < 5 * s.t ? 'Syarat: B ≥ 3t dan H ≥ 5t' : null
    case 'CT':
      return s.tf + s.r >= s.H || s.tw + 2 * s.r >= s.B ? 'tf/tw/r terlalu besar untuk H × B' : null
    case 'L':
      return s.t + s.r1 + s.r2 >= Math.min(s.a, s.b) || (s.ro ?? 0) >= Math.min(s.a, s.b) ? 't/radius terlalu besar untuk kaki A, B' : null
    case 'SHS':
      return 2 * s.t >= s.B ? 't terlalu besar: perlu B > 2t' : null
    case 'RHS':
      // tabung tebal canai panas ada di tabel (EN 10210 RHS 80 x 40 x 8): cukup rongga dalamnya masih ada
      return 2 * s.t >= Math.min(s.B, s.H) ? 't terlalu besar: perlu B, H > 2t' : null
    case 'PIPE':
      return 2 * s.t >= s.D ? 't terlalu besar: perlu D > 2t' : null
  }
}
