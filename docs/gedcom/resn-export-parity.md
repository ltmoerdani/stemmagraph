# RESN Export Privacy Parity (v135-ii)

## Flag Meaning

`exportPrivacyParity` is an optional boolean option on `ExportGedcom70Input` (and automatically on `ExportGedzipInput`) with a default value of `false`.

- `false` or unset: export behavior is exactly the same as the merged v135 state. Output bytes are identical, already proven by the byte-identity test.
- `true`: PRIVACY-level RESN values are also stripped from the output. The privacy restriction markers are not included in the shared archive, in line with the spirit of the GEDCOM specification on removing data.
- CONFIDENTIAL is always stripped whatever the flag value, because the data-removal chain must not leak into the export result. LOCKED always passes through because it marks data that must not be modified, not data that is hidden.

The implementation delegates enum normalization, event-over-record precedence, and CONFIDENTIAL stripping to the `resn-export-filter.ts` module (`resolveExportResn` and `filterResnForExport`). The flag only applies an extra filter on the already-normalized result, without duplicating the enum logic.

## Recommendation for the g7:enumset-RESN Spec

The RESN enumset in GEDCOM 7 defines access restriction values: CONFIDENTIAL, LOCKED, PRIVACY (see the RESN structure catalog, g7:enumset-RESN). Those values are valid to be written in a file, but the archive recipient is not always entitled to see the markers. Our recommendation:

1. A share-ready archive builder enables this flag so PRIVACY is not printed, per section 1.6 Removing data: the structural removal is actually performed, not merely hidden in the display.
2. A private archive keeps the old behavior with the flag disabled, so the private archive recipient still sees the RESN restriction markers.
3. A receiving application is FORBIDDEN to assume that the absence of a RESN tag means the data is unrestricted; the absence of the tag can mean the marker was deliberately removed at export time.

## References

FamilySearch GEDCOM 7.0 specification, section 1.6 Removing data:
https://gedcom.io/specifications/FamilySearchGEDCOMv7.html

That section governs the correct way to remove data from a GEDCOM file, including the RESN structure and the meaning of its removal for the data distribution chain.
