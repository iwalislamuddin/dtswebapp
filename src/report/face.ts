import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib'

// Font laporan PDF: DINish (turunan DIN 1451, lisensi OFL — ./fonts/OFL.txt). DINish tidak punya huruf Yunani dan
// sebagian simbol matematika (φ, γ, ≤, √, …); karakter itu diambil dari DejaVu Sans, dipilih per karakter.

type FontData = Uint8Array | ArrayBuffer

export interface PdfFonts {
  regular: FontData
  bold: FontData
  fallbackRegular: FontData
  fallbackBold: FontData
}

/** Satu ketebalan huruf: font utama + cadangan, dengan antarmuka ukur seperti PDFFont. */
export interface Face {
  main: PDFFont
  fallback: PDFFont
  has: Set<number>
  widthOfTextAtSize(s: string, size: number): number
}

/** Skala font cadangan agar tinggi huruf besarnya sama dengan DINish (0,690 em : 0,729 em). */
const FALLBACK_SCALE = 0.945

interface Run {
  s: string
  main: boolean
}

/** Potong teks per font; huruf + tanda gabung (mis. y + U+0304) selalu satu font agar posisinya benar. */
export function fontRuns(s: string, has: Set<number>): Run[] {
  const out: Run[] = []
  for (const ch of s.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []) {
    const main = !/\p{M}/u.test(ch) && has.has(ch.codePointAt(0)!)
    const last = out[out.length - 1]
    if (last?.main === main) last.s += ch
    else out.push({ s: ch, main })
  }
  return out
}

const pick = (f: Face, r: Run, size: number) => (r.main ? { font: f.main, size } : { font: f.fallback, size: size * FALLBACK_SCALE })

export async function embedFace(doc: PDFDocument, main: FontData, fallback: FontData): Promise<Face> {
  // tnum: angka selebar sama, supaya kolom angka di tabel lurus
  const m = await doc.embedFont(main, { subset: true, features: { tnum: true } })
  const widths = new Map<string, number>() // lebar per teks pada ukuran 1 (teks yang sama diukur berkali-kali)
  const face: Face = {
    main: m,
    fallback: await doc.embedFont(fallback, { subset: true }),
    has: new Set(m.getCharacterSet()),
    widthOfTextAtSize: (s, size) => {
      let w = widths.get(s)
      if (w === undefined) {
        w = fontRuns(s, face.has).reduce((sum, r) => {
          const p = pick(face, r, 1)
          return sum + p.font.widthOfTextAtSize(r.s, p.size)
        }, 0)
        widths.set(s, w)
      }
      return w * size
    },
  }
  return face
}

/** Padanan page.drawText untuk Face. */
export function drawStr(page: PDFPage, s: string, o: { x: number; y: number; size: number; font: Face; color: RGB }): void {
  let x = o.x
  for (const r of fontRuns(s, o.font.has)) {
    const p = pick(o.font, r, o.size)
    page.drawText(r.s, { x, y: o.y, color: o.color, ...p })
    x += p.font.widthOfTextAtSize(r.s, p.size)
  }
}
