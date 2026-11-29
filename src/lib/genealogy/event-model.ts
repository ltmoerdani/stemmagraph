import type { CalendarSystem } from './calendar-system'
import type { GenealogicalDate } from './genealogical-date'

/**
 * Tipe event genealogis inti, mengikuti kode GEDCOM 5.5.1/7:
 * BIRT (kelahiran), DEAT (kematian), MARR (pernikahan).
 */
export const EVENT_TYPES = ['BIRT', 'DEAT', 'MARR'] as const

export type EventType = (typeof EVENT_TYPES)[number]

/**
 * Event genealogis tunggal dengan full calendar support GEDCOM 7.
 *
 * @deprecated Definisi ini bentuk lama (date CalendarDate terstruktur,
 * properti `calendar`). Modul kanonik sekarang
 * src/lib/genealogy/genealogical-event.ts (date string verbatim,
 * properti calendarSystem, id + kind wajib) dan itu yang dipakai
 * src/types/family.ts serta grounding-context.ts. Definisi di sini
 * dipertahankan hanya selama schema-wiring.ts/kinship.ts masih memakainya.
 */
export interface GenealogicalEvent {
  type: EventType
  /** Tanggal terstruktur hasil parser teks (modifier/quality/year/phrase). */
  date: GenealogicalDate | null
  /** Tempat kejadian apa adanya, TIDAK dipecah kota/provinsi/negara.
   * Simpan verbatim untuk round-trip GEDCOM yang tidak kehilangan data.
   */
  place: string | null
  /**
   * Sistem kalender (GREGORIAN, JULIAN, FRENCH_R, HEBREW, DUAL).
   * Opsional: kedua builder di modul ini (makeEvent, rowToEvent) tidak
   * menetapkannya, dan tidak ada konsumen yang membacanya; nilai baku
   * berada di modul kanonik genealogical-event.ts (calendarSystem).
   */
  calendar?: CalendarSystem
  /** Tanggal ganda untuk dating ganda (seperti Julian/Gregori dual). */
  dualDate?: GenealogicalDate | null
}

export function isEventType(value: unknown): value is EventType {
  return (
    typeof value === 'string' &&
    (EVENT_TYPES as readonly string[]).includes(value)
  )
}

/**
 * Builder GenealogicalEvent dengan validasi type.
 *
 * Keputusan penanganan error: melempar Error bila type di luar EVENT_TYPES
 * (bukan mengembalikan union error). Alasannya: type salah berarti bug di
 * call site, bukan kondisi data yang wajar; gagal cepat lebih jelas daripada
 * memaksa setiap pemanggil menangani hasil error.
 *
 * @param type  kode event, harus salah satu dari EVENT_TYPES (case-sensitive)
 * @param date  tanggal hasil parseGenealogicalDate; null/undefined diizinkan
 * @param place teks tempat verbatim; null/undefined diizinkan
 */
export function makeEvent(
  type: string,
  date: GenealogicalDate | null = null,
  place: string | null = null,
): GenealogicalEvent {
  if (!isEventType(type)) {
    throw new Error(
      `Tipe event tidak dikenal: "${type}". Gunakan salah satu dari: ${EVENT_TYPES.join(', ')}`,
    )
  }
  return { type, date, place }
}
