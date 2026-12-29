import type { Rings } from '../../calc/shared/steel-shapes'
import { outline } from '../../calc/shared/steel-shapes'
import { DEFAULT_ENTRY, fmtNum, inUnit, sectionSheet, shapeLabel, stdLabel, type SectionSheet, type UnitMode } from '../../calc/steel-table'
import { kv, type FigOp, type Figure, type Report, type Row } from '../../report/model'
import { currentEntry, STEEL_TABLE_DEFAULTS, type SteelTableInput } from './model'

// Laporan Tabel Profil Baja: lembar data satu profil — identitas, dimensi, gambar penampang, seluruh properti dengan
// asal tiap angka (tabel / geometri / koreksi salah cetak).

export { STEEL_TABLE_DEFAULTS }

/** Tanda asal nilai di samping angka: * dari geometri, † koreksi salah cetak. */
export const fromMark = (from: 'tabel' | 'geometri' | 'koreksi'): string => (from === 'geometri' ? ' *' : from === 'koreksi' ? ' †' : '')

/** Kontur (mm, y ke atas) → poligon gambar (pt, y ke bawah) dalam kotak; mengembalikan transformasi. */
function outlineOps(ops: FigOp[], rings: Rings, box: { x0: number; x1: number; y0: number; y1: number }, x: number, y: number, maxW: number, maxH: number) {
  const w = box.x1 - box.x0, h = box.y1 - box.y0
  const sc = Math.min(maxW / w, maxH / h)
  const ox = x + (maxW - w * sc) / 2, oy = y + (maxH - h * sc) / 2
  const T = (px: number, py: number): [number, number] => [ox + (px - box.x0) * sc, oy + (box.y1 - py) * sc]
  const pts = rings.map((r) => r.map(([px, py]) => T(px, py)))
  // isian: cincin luar lalu lubang (arah berlawanan → aturan nonzero melubangi)
  const fill = pts.length > 1 ? [...pts[0], pts[0][0], ...pts[1], pts[1][0]] : pts[0]
  ops.push({ t: 'poly', pts: fill, fill: true, c: 'support', op: 0.22 })
  for (const p of pts) ops.push({ t: 'poly', pts: p, close: true, lw: 0.9, c: 'ink' })
  return { T, sc, ox, oy, W: w * sc, H: h * sc }
}

function figSection(s: SectionSheet): Figure {
  const ops: FigOp[] = []
  const g = s.geom
  const f = outlineOps(ops, outline(s.shape), g, 164, 10, 200, 150)
  // sumbu x–x dan y–y lewat titik berat
  const [cx, cy] = f.T(g.x0 + g.Cy, g.y0 + g.Cx)
  ops.push({ t: 'line', x1: f.ox - 14, y1: cy, x2: f.ox + f.W + 14, y2: cy, lw: 0.5, dash: [5, 2, 1, 2], c: 'muted' })
  ops.push({ t: 'line', x1: cx, y1: f.oy - 8, x2: cx, y2: f.oy + f.H + 8, lw: 0.5, dash: [5, 2, 1, 2], c: 'muted' })
  ops.push({ t: 'text', x: f.ox + f.W + 17, y: cy + 2.5, s: 'x', size: 7, c: 'muted' })
  ops.push({ t: 'text', x: cx, y: f.oy - 10, s: 'y', size: 7, align: 'c', c: 'muted' })
  const wide = fmtNum(g.x1 - g.x0), tall = fmtNum(g.y1 - g.y0)
  ops.push({ t: 'text', x: f.ox + f.W / 2, y: f.oy + f.H + 19, s: `${wide} mm`, size: 7, align: 'c' })
  ops.push({ t: 'text', x: f.ox - 18, y: f.oy + f.H / 2 + 2.5, s: `${tall} mm`, size: 7, align: 'r' })
  return {
    h: Math.ceil((f.oy + f.H + 26) / 11.5),
    ops,
    alt: 'Penampang profil baja',
    caption: `Gbr. 1 — Penampang ${s.entry.name} dengan sumbu x–x dan y–y melalui titik berat.`,
  }
}

export function steelTableReport(s: SectionSheet, unit: UnitMode): Report {
  const e = s.entry
  const val = (col: (typeof s.props)[number]['col']) => {
    const p = s.props.find((x) => x.col === col)
    if (!p) return '–'
    const u = inUnit(p.col, p.value, unit)
    return `${fmtNum(u.value)}${u.unit ? ` ${u.unit}` : ''}`
  }
  const identity: Row[] = [
    kv('Profil', e.alias ? `${e.name} (${e.alias})` : e.name),
    kv('Bentuk', shapeLabel(e.type)),
    kv('Standar', stdLabel(e.std)),
    ...(e.src ? [kv('Tabel sumber', e.src)] : []),
  ]
  return {
    title: 'Tabel Profil Baja',
    summary: [kv('Profil', e.name), kv('Berat W', val('W')), kv('Luas A', val('A')), kv('I_{x}', val('Ix')), kv('I_{y}', val('Iy'))],
    sections: [
      {
        title: 'Profil & dimensi',
        blocks: [
          { k: 'rows', rows: identity },
          {
            k: 'table',
            head: ['Dimensi', 'Simbol', 'Nilai', 'Satuan'],
            align: ['l', 'l', 'r', 'l'],
            rows: s.dims.map((d) => [d.label, d.sym, fmtNum(d.value), d.unit]),
          },
          { k: 'figure', fig: figSection(s) },
        ],
      },
      {
        title: 'Properti penampang',
        strong: true,
        blocks: [
          {
            k: 'table',
            head: ['Besaran', 'Simbol', 'Nilai', 'Satuan', 'Asal nilai'],
            align: ['l', 'l', 'r', 'l', 'l'],
            rows: s.props.map((p) => {
              const u = inUnit(p.col, p.value, unit)
              const printed = p.printed !== undefined ? ` (tercetak ${fmtNum(inUnit(p.col, p.printed, unit).value)})` : ''
              return [p.label, p.sym, `${fmtNum(u.value)}${e.computed ? '' : fromMark(p.from)}`, u.unit || '–', `${p.from}${printed}`]
            }),
          },
          ...(s.notes.length ? [{ k: 'notes' as const, items: s.notes }] : []),
        ],
      },
    ],
    warnings: [],
    scope: [
      'Nilai tabel disalin dari tabel standar/katalog sumber dengan satuan yang diseragamkan; untuk keperluan kontrak, cocokkan dengan dokumen resmi atau sertifikat pabrik.',
      'Notasi modulus mengikuti SNI 1729: S = modulus elastis, Z = modulus plastis.',
    ],
  }
}

const build = (i: SteelTableInput): Report => steelTableReport(sectionSheet(currentEntry(i).entry ?? DEFAULT_ENTRY), i.unit === 'mm' ? 'mm' : 'cm')

export default { defaults: STEEL_TABLE_DEFAULTS, build }
