/**
 * Pure helper to migrate legacy FamilyMember data to the v116-ii format.
 * Gender is normalized via normalizeGender (gender.ts), legacy string dates
 * are parsed via parseGenealogicalDate (genealogical-date.ts).
 * A parse failure yields null, the phrase stays stored in the structure.
 * Pure module: no import from server/ or prisma.
 */

import { normalizeGender, type Gender } from './gender'
import { parseGenealogicalDate, type GenealogicalDate } from './genealogical-date'

/**
 * Map legacy gender to M/F/X/U. Case-insensitive,
 * unknown or non-string input returns U.
 */
export function mapLegacyGender(input: unknown): Gender {
  if (typeof input !== 'string') return 'U'
  return normalizeGender(input)
}

/**
 * Parse a legacy birthDate string into GenealogicalDate JSON.
 * Non-string input other than null/undefined returns null.
 */
export function birthDateToJson(input: unknown): GenealogicalDate | null {
  if (input === null || input === undefined) return null
  if (typeof input !== 'string') return null
  return parseGenealogicalDate(input)
}

/**
 * Parse a legacy deathDate string into GenealogicalDate JSON.
 * Behavior is the same as birthDateToJson.
 */
export function deathDateToJson(input: unknown): GenealogicalDate | null {
  if (input === null || input === undefined) return null
  if (typeof input !== 'string') return null
  return parseGenealogicalDate(input)
}

export interface LegacyMemberDates {
  id: string
  birthDate?: string | null
  deathDate?: string | null
}

export interface MigratedMemberDates {
  id: string
  birthDateGed: GenealogicalDate | null
  deathDateGed: GenealogicalDate | null
}

/**
 * Migrate one member: each call returns a new object,
 * so two persons with different ids cannot overwrite each other (dedup safety).
 */
export function migrateMemberDates(member: LegacyMemberDates): MigratedMemberDates {
  return {
    id: member.id,
    birthDateGed: birthDateToJson(member.birthDate),
    deathDateGed: deathDateToJson(member.deathDate),
  }
}
