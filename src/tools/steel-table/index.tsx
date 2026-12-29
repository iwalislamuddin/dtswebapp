import { ArrowDown, ArrowUp, Copy, PencilRuler, Save, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { outline, SHAPE_DIMS, type ShapeType } from '../../calc/shared/steel-shapes'
import {
  fmtNum, inUnit, loadStandard, sectionSheet, SHAPE_ORDER, shapeLabel, STANDARDS, stdLabel,
  type Col, type LibEntry, type SectionSheet, type StdKey, type StdTable, type UnitMode,
} from '../../calc/steel-table'
import { useToolInput, useToolReport } from '../../app/tool-state'
import { Card, Field, NumField, Panel, ResetButton, Segmented, SelectField, Sized, SubTabs } from '../../ui/kit'
import { DetailTab, MathText } from '../../ui/ReportView'
import type { ToolUIProps } from '../registry'
import { currentEntry, dimsOf, matches, STEEL_TABLE_DEFAULTS, templateDims, type DimKey, type SteelTableInput } from './model'
import { fromMark, steelTableReport } from './report'
import { useCustomProfiles } from './custom-store'
import './steel-table.css'

const ID = 'steel-table'

export default function SteelTable({ tab }: ToolUIProps) {
  const [input, setInput, reset] = useToolInput<SteelTableInput>(ID, STEEL_TABLE_DEFAULTS)
  const { entry, errors } = useMemo(() => currentEntry(input), [input])
  // profil sah terakhir tetap tampil (diredupkan) selama dimensi custom belum sah
  const last = useRef<LibEntry | null>(null)
  if (entry) last.current = entry
  const shown = entry ?? last.current
  const stale = !entry
  const sheet = useMemo(() => (shown ? sectionSheet(shown) : null), [shown])
  const unit: UnitMode = input.unit === 'mm' ? 'mm' : 'cm'
  const report = useMemo(() => (sheet ? steelTableReport(sheet, unit) : null), [sheet, unit])
  useToolReport(ID, stale ? null : report)
  const custom = useCustomProfiles()

  if (tab === 'detail')
    return (
      <DetailTab
        report={report}
        empty="Pilih profil dari tabel atau lengkapi dimensi profil custom."
        note={stale ? 'Dimensi custom sedang tidak valid — lembar di bawah dari profil sah terakhir.' : undefined}
      />
    )

  const editAsCustom = (e: LibEntry) =>
    setInput({ mode: 'custom', ctype: e.type, cname: e.std === 'CUSTOM' ? e.name : `${e.name} (ubahan)`, cdims: dimsOf(e) })

  return (
    <div className="tl stt">
      <div className={`tl-inputs stt-left${input.mode === 'table' ? ' stt-fill' : ''}`}>
        <Card title="Sumber profil" actions={<ResetButton onReset={reset} />}>
          <Field label="Sumber">
            <Segmented
              ariaLabel="Sumber profil"
              value={input.mode}
              options={[
                { value: 'table', label: 'Tabel standar' },
                { value: 'custom', label: 'Custom' },
              ]}
              onChange={(mode) => setInput({ mode })}
            />
          </Field>
          {input.mode === 'table' && <TableFilters input={input} setInput={setInput} />}
        </Card>
        {input.mode === 'table' ? (
          <SizeList input={input} setInput={setInput} picked={shown} />
        ) : (
          <CustomForm
            input={input}
            setInput={setInput}
            errors={errors}
            entry={entry}
            saved={custom.list}
            onSave={custom.save}
            onRemove={custom.remove}
            onEdit={editAsCustom}
          />
        )}
      </div>
      <div className="tl-preview">
        <Panel title={sheet ? <ProfileTitle sheet={sheet} /> : 'Penampang'}>
          <Sized>{(w, h) => (sheet ? <div className={stale ? 'stale' : ''}><ShapeSvg sheet={sheet} w={w} h={h} /></div> : null)}</Sized>
        </Panel>
      </div>
      <div className="tl-results">
        <Panel
          title="Properti penampang"
          tools={
            <SubTabs
              ariaLabel="Satuan"
              value={unit}
              tabs={[
                { id: 'cm', label: 'cm' },
                { id: 'mm', label: 'mm' },
              ]}
              onChange={(u) => setInput({ unit: u })}
            />
          }
        >
          {sheet && <Properties sheet={sheet} unit={unit} stale={stale} error={errors.cdims} onEdit={input.mode === 'table' ? () => editAsCustom(sheet.entry) : undefined} />}
        </Panel>
      </div>
    </div>
  )
}

function ProfileTitle({ sheet }: { sheet: SectionSheet }) {
  const e = sheet.entry
  return (
    <>
      {e.name}
      <span className="stt-title-sub">
        {e.alias ? `${e.alias} · ` : ''}
        {stdLabel(e.std)}
      </span>
    </>
  )
}

/* ------------------------------------------------------------------ tabel standar */

/** Tabel satu standar (dimuat malas); null selama memuat, 'error' bila gagal. */
function useStdTable(std: StdKey): { table: StdTable | null; error: boolean; retry: () => void } {
  const [state, setState] = useState<{ std: StdKey; table: StdTable | null; error: boolean }>({ std, table: null, error: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    loadStandard(std).then(
      (table) => live && setState({ std, table, error: false }),
      () => live && setState({ std, table: null, error: true }),
    )
    return () => {
      live = false
    }
  }, [std, attempt])
  const current = state.std === std
  return { table: current ? state.table : null, error: current && state.error, retry: () => setAttempt((n) => n + 1) }
}

/** Bentuk yang berlaku: pilihan pengguna bila ada di standar ini, selain itu bentuk pertama standar. */
const effectiveType = (table: StdTable | null, type: ShapeType): ShapeType => (table && !table.types.includes(type) ? table.types[0] : type)

function TableFilters({ input, setInput }: { input: SteelTableInput; setInput: (p: Partial<SteelTableInput>) => void }) {
  const { table } = useStdTable(input.std)
  const types = table?.types ?? SHAPE_ORDER
  const type = effectiveType(table, input.type)
  return (
    <>
      <SelectField label="Standar" value={input.std} options={STANDARDS.map((s) => ({ value: s.key, label: s.label }))} onChange={(std) => setInput({ std })} hint={STANDARDS.find((s) => s.key === input.std)?.full} />
      <SelectField label="Bentuk" value={type} options={types.map((t) => ({ value: t, label: shapeLabel(t, input.std) }))} onChange={(t) => setInput({ type: t })} />
      {input.std === 'IDN' && <p className="muted card-note">Dari katalog PT Gunung Garuda. Siku tidak sama kaki canai panas, I-Beam dan pipa tidak ada di katalog ini — pilih standar JIS. Siku canai dingin bertanda (CF).</p>}
    </>
  )
}

type SortKey = 'name' | Col | 'H' | 'B' | 'tw' | 'tf'

interface ListCol {
  key: SortKey
  label: string
  unit?: string
  get: (e: LibEntry, unit: UnitMode) => number | undefined
}

const dimCol = (key: 'H' | 'B' | 'tw' | 'tf', label: string): ListCol => ({ key, label, unit: 'mm', get: (e) => e.dims[key] })
const propCol = (col: Col, label: string): ListCol => ({ key: col, label, get: (e, u) => (e.v[col] === undefined ? undefined : inUnit(col, e.v[col], u).value) })

/**
 * Kolom daftar: properti utama; didahului dimensi pokok bila nama profilnya tidak memuat dimensi (W14X90, 310UB46.2,
 * IPE 300, 457x191x67 UB, I20a, [20a) — nama JIS / katalog Indonesia / H GB sudah H×B×tw×tf.
 */
function listCols(std: StdKey, type: ShapeType): ListCol[] {
  const webbed = type === 'WH' || type === 'I' || type === 'UNP'
  const coded = std === 'AISC' || std === 'AS' || std === 'EN' || std === 'BS' || (std === 'GB' && type !== 'WH')
  const dims = webbed && coded ? [dimCol('H', 'H'), dimCol('B', 'B'), dimCol('tw', 'tw'), dimCol('tf', 'tf')] : []
  return [...dims, propCol('W', 'W'), propCol('A', 'A'), propCol('Ix', 'Ix'), propCol('Iy', 'Iy'), propCol('ix', 'rx'), propCol('iy', 'ry'), propCol('Sx', 'Sx'), propCol('Sy', 'Sy')]
}

const colUnit = (c: ListCol, unit: UnitMode): string => c.unit ?? (c.key === 'name' ? '' : inUnit(c.key as Col, 1, unit).unit.replace(/\^\{(\d)\}/g, (_, d: string) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]))

function SizeList({ input, setInput, picked }: { input: SteelTableInput; setInput: (p: Partial<SteelTableInput>) => void; picked: LibEntry | null }) {
  const { table, error, retry } = useStdTable(input.std)
  const type = effectiveType(table, input.type)
  const unit: UnitMode = input.unit === 'mm' ? 'mm' : 'cm'
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null)
  const cols = useMemo(() => listCols(input.std, type), [input.std, type])
  const all = useMemo(() => {
    if (!table) return []
    const r = table.rows(type)
    // profil yang seluruhnya dihitung (CT JIS): kolom daftar dari lembar propertinya
    return r.map((e) => (e.computed ? { ...e, v: Object.fromEntries(sectionSheet(e).props.map((p) => [p.col, p.value])) } : e))
  }, [table, type])
  const rows = useMemo(() => {
    const f = all.filter((e) => matches(e, input.q))
    if (!sort) return f
    const col = cols.find((c) => c.key === sort.key)
    const val = (e: LibEntry) => (col ? (col.get(e, 'cm') ?? -Infinity) : 0)
    return [...f].sort((a, b) => (sort.key === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : val(a) - val(b)) * sort.dir)
  }, [all, input.q, sort, cols])

  const isPicked = (e: LibEntry) => !!picked && picked.std === e.std && picked.type === e.type && picked.name === e.name
  const pick = (e: LibEntry) => setInput({ pick: table?.rows(type).find((x) => x.name === e.name) ?? e })
  const body = useRef<HTMLDivElement>(null)
  const move = (d: 1 | -1) => {
    const k = rows.findIndex(isPicked)
    const next = rows[Math.max(0, Math.min(rows.length - 1, k < 0 ? 0 : k + d))]
    if (!next) return
    pick(next)
    requestAnimationFrame(() => body.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' }))
  }
  const toggle = (key: SortKey) => setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null))
  const th = (key: SortKey, label: string, u: string, cls = '') => (
    <th key={key} className={cls} aria-sort={sort?.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => toggle(key)} title="Urutkan">
        {label}
        {sort?.key === key && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
        {u && <span className="stt-unit">{u}</span>}
      </button>
    </th>
  )

  return (
    <section className="card stt-list">
      <header className="stt-search">
        <Search size={14} />
        <input
          className="ctl"
          type="search"
          placeholder="Cari ukuran, mis. 300 150 atau W14"
          aria-label="Cari ukuran profil"
          value={input.q}
          onChange={(e) => setInput({ q: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              move(e.key === 'ArrowDown' ? 1 : -1)
            }
          }}
          spellCheck={false}
        />
        <span className="muted stt-count">{table ? `${rows.length}${rows.length !== all.length ? ` / ${all.length}` : ''} ukuran` : ''}</span>
      </header>
      <div
        className="stt-scroll"
        ref={body}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            move(e.key === 'ArrowDown' ? 1 : -1)
          }
        }}
      >
        {error ? (
          <p className="msg bad stt-msg">
            Tabel gagal dimuat (periksa koneksi).{' '}
            <button type="button" className="btn small" onClick={retry}>
              Coba lagi
            </button>
          </p>
        ) : !table ? (
          <p className="muted stt-msg">Memuat tabel…</p>
        ) : rows.length === 0 ? (
          <p className="muted stt-msg">Tidak ada ukuran yang cocok dengan “{input.q}”.</p>
        ) : (
          <table>
            <thead>
              <tr>
                {th('name', 'Profil', '', 'stt-name')}
                {cols.map((c) => th(c.key, c.label, colUnit(c, unit)))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.name} className={isPicked(e) ? 'on' : ''} onClick={() => pick(e)}>
                  <td className="stt-name">
                    {e.name}
                    {!e.common && <span title="Bukan ukuran umum (bertanda * di JIS G 3192)"> *</span>}
                    {e.alias && <span className="stt-alias">{e.alias}</span>}
                  </td>
                  {cols.map((c) => (
                    <td key={c.key} className="num">
                      {fmtNum(c.get(e, unit))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ profil custom */

function CustomForm({
  input,
  setInput,
  errors,
  entry,
  saved,
  onSave,
  onRemove,
  onEdit,
}: {
  input: SteelTableInput
  setInput: (p: Partial<SteelTableInput>) => void
  errors: Record<string, string>
  entry: LibEntry | null
  saved: LibEntry[]
  onSave: (e: LibEntry) => void
  onRemove: (name: string) => void
  onEdit: (e: LibEntry) => void
}) {
  const type = input.ctype in SHAPE_DIMS ? input.ctype : 'WH'
  const exists = !!entry && saved.some((s) => s.name === entry.name)
  return (
    <>
      <Card n={1} title="Template & dimensi">
        <SelectField
          label="Template bentuk"
          value={type}
          options={SHAPE_ORDER.map((t) => ({ value: t, label: shapeLabel(t) }))}
          onChange={(ctype) => setInput({ ctype, cdims: templateDims(ctype) })}
          hint="Memilih template mengisi dimensi dengan ukuran lazim bentuk itu."
        />
        <Field label="Nama profil">
          <input className="ctl" value={input.cname} maxLength={60} onChange={(e) => setInput({ cname: e.target.value })} spellCheck={false} />
        </Field>
        {SHAPE_DIMS[type].map(([k, sym, label]) => (
          <NumField
            key={k}
            label={
              <>
                {label} <MathText s={sym} />
              </>
            }
            unit={k === 'slope' ? '°' : 'mm'}
            value={input.cdims[k as DimKey] ?? ''}
            error={errors[`cdims.${k}`]}
            hint={k === 'ro' ? (type === 'L' ? 'Kosong = sudut tajam (canai panas). Canai dingin: r1 + t.' : 'Kosong = 2t (profil dingin JIS).') : k === 'slope' ? 'JIS: I 8°, kanal 5°; 0 = sayap sejajar.' : k === 'r' ? '0 = profil las (tanpa fillet).' : undefined}
            onChange={(v) => setInput({ cdims: { ...input.cdims, [k]: v } })}
          />
        ))}
        {errors.cdims && <p className="msg bad">{errors.cdims}</p>}
        <div className="stt-actions">
          <button type="button" className="btn small" disabled={!entry} onClick={() => entry && onSave(entry)}>
            <Save size={14} /> {exists ? 'Perbarui simpanan' : 'Simpan profil'}
          </button>
          <span className="muted card-note">Tersimpan di browser ini.</span>
        </div>
      </Card>
      <Card n={2} title="Profil custom tersimpan">
        {saved.length === 0 ? (
          <p className="muted card-note">Belum ada. Isi dimensi lalu tekan Simpan profil — atau buka profil tabel dan pilih “Ubah sebagai custom”.</p>
        ) : (
          <ul className="stt-saved">
            {saved.map((s) => (
              <li key={s.name}>
                <button type="button" className="stt-saved-open" onClick={() => onEdit(s)} title="Buka di form">
                  <span>{s.name}</span>
                  <span className="muted">{shapeLabel(s.type)}</span>
                </button>
                <button type="button" className="icon-btn" onClick={() => onRemove(s.name)} aria-label={`Hapus ${s.name}`} title="Hapus">
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

/* ------------------------------------------------------------------ gambar & properti */

const d1 = (n: number) => String(Number(n.toFixed(2)))

/** Penampang sebenarnya (dengan radius) + ukuran kotak batas + sumbu lewat titik berat. */
function ShapeSvg({ sheet, w, h }: { sheet: SectionSheet; w: number; h: number }) {
  const rings = useMemo(() => outline(sheet.shape), [sheet.shape])
  if (w < 120 || h < 100) return null
  const g = sheet.geom
  const bw = g.x1 - g.x0, bh = g.y1 - g.y0
  const mL = 58, mR = 26, mT = 20, mB = 34
  const sc = Math.min((w - mL - mR) / bw, (h - mT - mB) / bh)
  const ox = mL + (w - mL - mR - bw * sc) / 2, oy = mT + (h - mT - mB - bh * sc) / 2
  const X = (x: number) => ox + (x - g.x0) * sc
  const Y = (y: number) => oy + (g.y1 - y) * sc
  const d = rings.map((r) => r.map(([x, y], k) => `${k ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ') + ' Z').join(' ')
  const W = bw * sc, H = bh * sc
  const cx = X(g.x0 + g.Cy), cy = Y(g.y0 + g.Cx)
  const t = sheet.entry.type
  const symW = t === 'PIPE' ? 'D' : t === 'Z' ? '' : 'B'
  const symH = t === 'PIPE' ? 'D' : t === 'L' ? 'A' : t === 'SHS' ? 'B' : 'H'
  return (
    <svg width={w} height={h} className="bp" role="img" aria-label={`Penampang ${sheet.entry.name}`}>
      <g className="bp-plate">
        <path d={d} fillRule="evenodd" />
      </g>
      <g className="stt-axis">
        <line x1={ox - 12} y1={cy} x2={ox + W + 12} y2={cy} />
        <line x1={cx} y1={oy - 10} x2={cx} y2={oy + H + 10} />
        <text x={ox + W + 15} y={cy + 4}>
          x
        </text>
        <text x={cx} y={oy - 12} textAnchor="middle">
          y
        </text>
        <circle cx={cx} cy={cy} r={2.2} />
      </g>
      <g className="bp-dim">
        <line x1={ox} y1={oy + H + 14} x2={ox + W} y2={oy + H + 14} />
        <line x1={ox} y1={oy + H + 10} x2={ox} y2={oy + H + 18} />
        <line x1={ox + W} y1={oy + H + 10} x2={ox + W} y2={oy + H + 18} />
        <text x={ox + W / 2} y={oy + H + 28} textAnchor="middle">
          {symW} {d1(bw)}
        </text>
        <line x1={ox - 14} y1={oy} x2={ox - 14} y2={oy + H} />
        <line x1={ox - 18} y1={oy} x2={ox - 10} y2={oy} />
        <line x1={ox - 18} y1={oy + H} x2={ox - 10} y2={oy + H} />
        <text x={ox - 20} y={oy + H / 2 + 4} textAnchor="end">
          {symH} {d1(bh)}
        </text>
      </g>
    </svg>
  )
}

function Properties({ sheet, unit, stale, error, onEdit }: { sheet: SectionSheet; unit: UnitMode; stale: boolean; error?: string; onEdit?: () => void }) {
  const e = sheet.entry
  const [copied, setCopied] = useState(false)
  const rows = sheet.props.map((p) => ({ p, u: inUnit(p.col, p.value, unit) }))
  const copy = () => {
    const plain = (s: string) => s.replace(/[_^]\{([^{}]*)\}/g, '$1')
    const lines = [
      `${e.name}\t${stdLabel(e.std)}`,
      ...sheet.dims.map((d) => `${d.label}\t${plain(d.sym)}\t${fmtNum(d.value)}\t${d.unit}`),
      ...rows.map(({ p, u }) => `${plain(p.label)}\t${plain(p.sym)}\t${fmtNum(u.value)}\t${plain(u.unit)}`),
    ]
    void navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    })
  }
  return (
    <div className={`stt-props${stale ? ' stale' : ''}`}>
      {stale && <p className="msg bad">{error ?? 'Dimensi custom belum lengkap/valid'} — properti di bawah dari profil sah terakhir.</p>}
      <div className="stt-dims">
        {sheet.dims.map((d) => (
          <span key={d.key} className="stt-dim" title={d.label}>
            <MathText s={d.sym} /> <b className="num">{fmtNum(d.value)}</b>
            {d.unit === '°' ? '°' : ''}
          </span>
        ))}
        <span className="muted">mm</span>
      </div>
      <div className="stt-actions">
        <button type="button" className="btn small" onClick={copy} title="Salin dimensi & properti (tempel ke Excel)">
          <Copy size={14} /> {copied ? 'Tersalin' : 'Salin'}
        </button>
        {onEdit && (
          <button type="button" className="btn small" onClick={onEdit} title="Pakai profil ini sebagai titik berangkat profil custom">
            <PencilRuler size={14} /> Ubah sebagai custom
          </button>
        )}
      </div>
      <table className="stt-ptable">
        <tbody>
          {rows.map(({ p, u }) => (
            <tr key={p.col}>
              <td>
                <MathText s={p.label} />
              </td>
              <td className="stt-sym">
                <MathText s={p.sym} />
              </td>
              <td className="num stt-val" title={p.from === 'tabel' ? 'Nilai tabel' : p.from === 'geometri' ? 'Dihitung dari geometri' : 'Koreksi salah cetak tabel (nilai geometri)'}>
                {fmtNum(u.value)}
                {e.computed ? '' : fromMark(p.from)}
              </td>
              <td className="muted">
                <MathText s={u.unit} />
                {p.printed !== undefined && <span className="stt-printed"> tercetak {fmtNum(inUnit(p.col, p.printed, unit).value)}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {(e.src || sheet.notes.length > 0) && (
        <ul className="stt-notes muted">
          {e.src && <li>Sumber: {e.src}</li>}
          {sheet.notes.map((n) => (
            <li key={n}>
              <MathText s={n} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
