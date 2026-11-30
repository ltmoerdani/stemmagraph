# CONTRACT V335-STG-BIRTHS-BY-ZODIAC (PHASE I PURE MODULE)

Lock date: 2026-10-21 (PM Ardi, wake-103). Project: Stemmagraph. A pipeline fill item queued serially behind v334.

## FIRST-HAND VERIFIED ANCHOR

wt_statistic.php line 402: getBirthsByZodiacSign() delegating to ZodiacLabels::translateKeys(eventRepository->getBirthsByZodiacSign()). Doc comment: grouped by zodiac sign keyed to a locale-translated label, the view renders a map label => count. The canonical English keys live in EventRepository.

## ANTI-DUP

Grep zodiac in src/ and server/: NONE. GOAL.md and GOAL_HISTORY.md: NO zodiac entry. Substantively different from every live stats module (birth months are not modelled anywhere in src/lib/stats yet).

## LOCKED DESIGN

One pure module computeBirthsByZodiac + one test file. File names: birth-zodiac.ts and birth-zodiac.test.ts in src/lib/stats/.

Input: an array of entries following the v331 v333 module pattern: { birthDate?: { date?: string } } extended with birthDate.year, birthDate.month, birthDate.day (integers). Strict parser: a non-object entry throws Error, a non-object birthDate throws, a non-string birthDate.date throws, a month outside 1-12 throws, a day outside the month range throws (using the maximum-day rule per month, Gregorian leap years for February); a date without a complete year month day counts as excluded.

Deterministic output: { items: Array<{ label: string; count: number }>; totalDated: number; excludedEmpty: number }. items carry ONLY signs with count > 0, sorted by count desc, tie alphabetical asc (lowercase label). totalDated = the number of entries with a valid date that entered the count. excludedEmpty = entries without a complete date.

Sign boundaries (Western tropical, an internal design decision of this contract, NOT an institutional standard; optional calibration for Sena: no official genealogical standard exists): Aries 3/21-4/19, Taurus 4/20-5/20, Gemini 5/21-6/20, Cancer 6/21-7/22, Leo 7/23-8/22, Virgo 8/23-9/22, Libra 9/23-10/22, Scorpio 10/23-11/21, Sagittarius 11/22-12/21, Capricorn 12/22-1/19, Aquarius 1/20-2/18, Pisces 2/19-3/20. The canonical English Title Case key labels stay in this contract (no locale translation, that is the view's job).

26 February and the leap 29 February = Pisces (the 2/19-3/20 range covers them). The year is unbounded (no cutoff).

## VITEST TESTS, MINIMUM 16 CASES

1. Lower and upper boundary of every sign (pick representatives: 3/21 Aries, 3/20 Pisces, 12/22 Capricorn, 1/19 Capricorn, 1/20 Aquarius, 2/18 Aquarius, 2/19 Pisces, 11/22 Sagittarius, 11/21 Scorpio).
2. Leap 29 February = Pisces, a non-leap 29 February throws.
3. Aggregate count over several entries, order count desc tie alphabetical asc.
4. excludedEmpty for a partial date, exact totalDated.
5. Throws: a non-array input, a non-object entry, month 0, month 13, day 32, day 30 April, a non-string birthDate.date.
6. Empty input: items [], totalDated 0, excludedEmpty 0.
7. Lowercase label in the output.

## GATES (MIRROR V331 V333)

1. Scope ADD-ONLY exactly 2 new files in src/lib/stats/. Nothing else touched, lockfile NOT changed.
2. npm ci; dedicated vitest fully passing; npm run build rc 0; npx tsc --noEmit rc 0; eslint rc 0 on the new files.
3. Em dash 0 in both files.
4. PURE CORE: NO commercial code.
5. Granular commits on the existing branch, push origin after each commit, WIP commit at minute 5 to 10.
6. Self-merge into develop is FORBIDDEN. Touching main, staging is FORBIDDEN.
