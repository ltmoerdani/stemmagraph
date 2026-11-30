# GEDCOM 7 Sourcing Spec Map for the Stemmagraph Data Model

This document maps the GEDCOM 7.0 sourcing structure onto the Stemmagraph data model, covering SOURCE_RECORD, SOURCE_CITATION, QUAY, and PLAC along with the two spec edge cases and the round-trip parity rules. This map is the reference for designing the schema of the Source/Citation entities before implementation of the import and export parser begins.

## AC1: SOURCE_RECORD Mapping

SOURCE_RECORD (the `SOUR` tag at record level) carries the metadata of a single genealogical source. The following table details the substructures it allows along with their cardinality per the GEDCOM 7 spec.

| Substructure | Cardinality | Description |
|---|---|---|
| ABBR | {0:1} | Short name of the source |
| AUTH | {0:1} | Creator of the source |
| PUBL | {0:1} | Publication details |
| TEXT | {0:1} | Text excerpt from the source |
| TITL | {0:1} | Title of the source |
| DATA | {0:1} | Data taken from the source |
| REPO | {0:M} | Repository where the source is held |
| EXID | {0:M} | External identifier |
| NOTE | {0:M} | Local note |
| SNOTE | {0:M} | Shared note |
| OBJE | {0:M} | Multimedia object |
| UID | {0:M} | Stable unique identifier |
| CHAN | {0:1} | Last-change timestamp |
| CREA | {0:1} | Record creation timestamp |

Source: https://gedcom.io/terms/v7/record-SOUR.html

## AC2: SOURCE_CITATION Mapping

SOURCE_CITATION (the `SOUR` tag nested inside another record or event) links a claim's data to its source. The citation payload is a pointer to a SOURCE_RECORD.

| Substructure | Cardinality | Description |
|---|---|---|
| PAGE | {0:1} | Reference location inside the source, for example a page or entry |
| QUAY | {0:1} | Reliability ranking of the data from this citation |
| SOUR-DATA | {0:1} | Detail of the data obtained from the source at this citation |
| SOUR-EVEN | {0:1} | The event that source records |
| NOTE | {0:M} | Local note on the citation |
| OBJE | {0:M} | Multimedia object on the citation |
| SNOTE | {0:M} | Shared note on the citation |

For a citation without a SOURCE_RECORD, the spec provides the voidPtr pattern: the pointer payload is left empty and the location information is written through PAGE. The spec recommendation still suggests that every citation point to a SOURCE_RECORD, so the voidPtr plus PAGE pattern is only for legacy data or special cases.

Source: https://gedcom.io/terms/v7/SOUR.html

## AC3: QUAY as a 0-3 Enum

QUAY values follow enumset-QUAY, four selectable numbers: 0, 1, 2, 3. Their meaning is a credibility ranking used for display order in the interface. Readers still evaluate the source themselves; this value is only an initial pointer.

| Value | Meaning |
|---|---|
| 0 | Evidence cannot be trusted, the estimate may be wrong |
| 1 | Reliability is questionable |
| 2 | Indirect evidence |
| 3 | Direct and clear evidence |

Source: https://gedcom.io/terms/v7/QUAY.html and https://gedcom.io/types/enumset-QUAY.html

## AC4: PLAC Mapping

The PLAC payload is a comma-separated list of jurisdictions, ordered from the smallest area to the largest (for example: subdistrict, city, province, country). The mapping rules are as follows.

| Substructure | Cardinality | Description |
|---|---|---|
| FORM | {0:1} | Determines the type of each element in the jurisdiction list |
| TRAN | {0:M} | Translation of the place name into another language |
| MAP | {0:1} | Coordinates (latitude and longitude) |

Region names containing a comma are FORBIDDEN because they would break parsing of the jurisdiction list. The spec also notes a deprecation: using EXID on PLAC without TYPE is no longer recommended.

Source: https://gedcom.io/terms/v7/PLAC.html

## AC5: Two Spec Edge Cases

### NOTE Nesting Containing SOURCE_CITATION

NOTE may contain SOURCE_CITATION, and that citation may itself contain NOTE again, so nesting depth is potentially unbounded per the spec. Our parser strategy imposes an explicit depth limit through the `MAX_CITATION_DEPTH` constant; its value is decided at implementation time.

### Sourcing Model Limitations

The record-SOUR spec warns that the GEDCOM sourcing model is known to be insufficient for some use cases. The implication for the Stemmagraph schema design: the Source and Citation entities use a superset of columns over the GEDCOM structure with loose nullability, so data the model does not cover can still be accommodated without a large migration.

## AC6: Round-Trip Parity Rules

The following fields are MANDATORY to pass per-field round-trip parity (identical value before export and after import):

- AUTH
- TITL
- PAGE
- QUAY
- MAP
- PLAC contents
- REPO/CALN order

Import validation rules:

1. A citation without a SOURCE_RECORD is still valid as long as it uses the voidPtr plus PAGE pattern.
2. PLAC without FORM is still valid as long as its jurisdiction order is lowest-to-highest.

## References

All URLs accessed 2026-11-27, first-hand reading by Sena.

- https://gedcom.io/terms/v7/record-SOUR.html
- https://gedcom.io/terms/v7/SOUR.html
- https://gedcom.io/terms/v7/QUAY.html
- https://gedcom.io/types/enumset-QUAY.html
- https://gedcom.io/terms/v7/PLAC.html
