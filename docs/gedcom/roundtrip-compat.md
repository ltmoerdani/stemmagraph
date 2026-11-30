# GEDCOM Round-Trip Compatibility (GOAL v115 AC2)

This document summarizes the list of valid exceptions (not considered material data loss) when performing a GEDCOM round-trip (import into the internal model then export back to GEDCOM 7.0).

## List of Valid Exceptions

1. _UID (unique identifier specific to third-party software)
2. CHAN / CHANGE_DATE (history change timestamp)
3. Custom tags prefixed with an underscore
4. REFN + TYPE (external reference number and its type)
5. RIN vs EXID (record ID vs external ID)
6. File header SUBM / DEST / COPR

The exceptions above are vendor-extension or administrative metadata that lie outside Stemmagraph's core silsilah (genealogy) model.
