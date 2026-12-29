import { useCallback, useState } from 'react'
import { isLibEntry, type LibEntry } from '../../calc/steel-table'

// Profil custom tersimpan: daftar kecil di localStorage browser ini (bertahan antar sesi; belum tersinkron akun —
// menunggu Library Data). Entri yang rusak/tidak sah dibuang saat dibaca.

const KEY = 'edfs-civil-tools:steel-custom'
const MAX = 100

function read(): LibEntry[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((e): e is LibEntry => isLibEntry(e) && e.std === 'CUSTOM').slice(0, MAX) : []
  } catch {
    return []
  }
}

function write(list: LibEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // penyimpanan diblokir/penuh: daftar hanya bertahan selama halaman terbuka
  }
}

export function useCustomProfiles() {
  const [list, setList] = useState<LibEntry[]>(read)
  /** Simpan; nama yang sama menimpa simpanan lama. */
  const save = useCallback((e: LibEntry) => {
    setList((prev) => {
      const next = [e, ...prev.filter((x) => x.name !== e.name)].slice(0, MAX)
      write(next)
      return next
    })
  }, [])
  const remove = useCallback((name: string) => {
    setList((prev) => {
      const next = prev.filter((x) => x.name !== name)
      write(next)
      return next
    })
  }, [])
  return { list, save, remove }
}
