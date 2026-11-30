#!/usr/bin/env node
/**
 * GEDCOM 7 structure validation table generator (Stemmagraph phase i, v120).
 *
 * Official source: FamilySearch/GEDCOM repo, tag v7.0.18, extracted-files directory.
 * The download happens once; the input copy is stored in
 * src/lib/gedcom/schema/vendor-snapshot/ so regeneration can work offline.
 *
 * Output: src/lib/gedcom/schema/gedcom7-structures.json
 *   - meta      : version, source, entry count
 *   - payloads  : structure URI -> payload type (null when there is no payload)
 *   - substructures : superstructure URI -> { TAG -> { uri, cardinality, payload } }
 *     The root superstructure (document) uses the empty key "".
 *
 * Usage: node scripts/generate-gedcom-schema-tables.mjs
 * Without arguments it reads the local snapshot; with --fetch it re-downloads from the tag.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT_TAG = 'v7.0.18';
const BASE_RAW = `https://raw.githubusercontent.com/FamilySearch/GEDCOM/${ROOT_TAG}/extracted-files`;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = join(HERE, '..', 'src', 'lib', 'gedcom', 'schema');
const SNAPSHOT_DIR = join(SCHEMA_DIR, 'vendor-snapshot');
const OUT_FILE = join(SCHEMA_DIR, 'gedcom7-structures.json');

const INPUTS = ['payloads.tsv', 'substructures.tsv', 'cardinalities.tsv'];

async function fetchInputs() {
  for (const name of INPUTS) {
    const res = await fetch(`${BASE_RAW}/${name}`);
    if (!res.ok) {
      throw new Error(`download failed ${name}: HTTP ${res.status}`);
    }
    const body = await res.text();
    writeFileSync(join(SNAPSHOT_DIR, name), body);
    console.log(`downloaded ${name}: ${body.length} bytes`);
  }
}

/** Parse a simple TSV: data rows (not comments/blank) split by tab. */
function parseTsv(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => line.split('\t'));
}

function readSnapshot(name) {
  const path = join(SNAPSHOT_DIR, name);
  if (!existsSync(path)) {
    throw new Error(`snapshot ${name} missing; run with --fetch`);
  }
  return readFileSync(path, 'utf8');
}

async function main() {
  if (process.argv.includes('--fetch')) {
    await fetchInputs();
  }

  const payloadsRows = parseTsv(readSnapshot('payloads.tsv'));
  const subsRows = parseTsv(readSnapshot('substructures.tsv'));
  const cardsRows = parseTsv(readSnapshot('cardinalities.tsv'));

  // payloads.tsv: <structureURI> <payloadType?> ; empty column = no payload.
  const payloads = {};
  for (const [uri, payloadType] of payloadsRows) {
    if (uri in payloads) {
      throw new Error(`duplicate payload for ${uri}`);
    }
    payloads[uri] = payloadType === '' ? null : payloadType;
  }

  // cardinalities.tsv: <superURI> <subURI> <cardinality>
  const cardinality = new Map();
  for (const [superUri, subUri, card] of cardsRows) {
    cardinality.set(`${superUri}\t${subUri}`, card);
  }

  // substructures.tsv: <superURI?> <tag> <subURI> ; empty super = document root.
  // The document root cardinality is not in cardinalities.tsv; take it from
  // the official grammar.gedstruct: Dataset := 0 <<HEADER>> {1:1}, 0 <<RECORD>> {0:M}, 0 TRLR {1:1}.
  const ROOT_CARDINALITY = {
    HEAD: '{1:1}',
    TRLR: '{1:1}',
  };
  const rootCardinalityFallback = (tag) =>
    ROOT_CARDINALITY[tag] ?? '{0:M}';
  const substructures = {};
  let entryCount = 0;
  for (const [superUri, tag, subUri] of subsRows) {
    const superKey = superUri; // "" for root
    if (!substructures[superKey]) {
      substructures[superKey] = {};
    }
    if (tag in substructures[superKey]) {
      throw new Error(`duplicate substructure ${superKey || '<root>'} + ${tag}`);
    }
    const card = cardinality.get(`${superUri}\t${subUri}`) ?? rootCardinalityFallback(tag);
    if (card === undefined) {
      throw new Error(`cardinality not found for ${superUri || '<root>'} + ${subUri}`);
    }
    if (!(subUri in payloads)) {
      throw new Error(`payload not found for ${subUri}`);
    }
    substructures[superKey][tag] = {
      uri: subUri,
      cardinality: card,
      payload: payloads[subUri],
    };
    entryCount += 1;
  }

  const rootTags = Object.keys(substructures[''] ?? {});
  const output = {
    meta: {
      gedcomVersion: '7.0.18',
      source: `FamilySearch/GEDCOM tag ${ROOT_TAG}, extracted-files`,
      sourceUrl: BASE_RAW,
      generatedAt: new Date().toISOString(),
      counts: {
        structures: Object.keys(payloads).length,
        substructureEntries: entryCount,
        superstructures: Object.keys(substructures).length,
        rootTags: rootTags.length,
      },
    },
    payloads,
    substructures,
  };

  writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`wrote ${OUT_FILE}`);
  console.log(
    `structures: ${output.meta.counts.structures}, sub entries: ${entryCount}, root: ${rootTags.join(', ')}`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
