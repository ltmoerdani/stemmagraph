/**
 * Pure family-graph builder for GOAL v171-i.
 *
 * This module has no imports (storage, schema, prisma, react).
 * Input is a list of INDI with FAMS and FAMC pointers. Each FAM
 * yields exactly one marriage node (union), and each FAMC
 * yields one parent edge with PEDI and FAMC-STAT metadata carried
 * verbatim. Remarriages do not overwrite one another.
 */

export interface FamPointerInput {
  fam: string;
  marr?: string;
}

export interface FamcPointerInput {
  fam: string;
  pedi?: string;
  famcStat?: string;
}

export interface IndiInput {
  id: string;
  /** FAMS pointer: a plain string or an object with MARR metadata. */
  fams?: Array<string | FamPointerInput>;
  /** FAMC pointer with verbatim PEDI and FAMC-STAT metadata. */
  famc?: FamcPointerInput[];
}

export interface UnionNode {
  fam: string;
  spouses: string[];
  marr?: string;
}

export interface ParentEdge {
  child: string;
  fam: string;
  parents: string[];
  pedi?: string;
  famcStat?: string;
}

export interface FamilyGraph {
  personIds: string[];
  unions: UnionNode[];
  parentEdges: ParentEdge[];
}

/**
 * Build a family graph from a list of INDI.
 *
 * Deterministic output order: union nodes follow the order of first
 * FAM pointer occurrence, parent edges follow FAMC occurrence order,
 * personIds follow INDI order without duplicates. Spouses and parents
 * are filled after all INDI are processed so both relation directions stay
 * complete regardless of declaration order.
 */
export function buildFamilyGraph(indis: IndiInput[]): FamilyGraph {
  const personIds: string[] = [];
  const seenPersons = new Set<string>();
  const unionByFam = new Map<string, UnionNode>();
  const unions: UnionNode[] = [];
  const parentEdges: ParentEdge[] = [];
  const seenEdgeKeys = new Set<string>();
  const spousesByFam = new Map<string, string[]>();

  const ensureUnion = (fam: string): UnionNode => {
    const existing = unionByFam.get(fam);
    if (existing) {
      return existing;
    }
    const node: UnionNode = { fam, spouses: [] };
    unionByFam.set(fam, node);
    unions.push(node);
    return node;
  };

  for (const indi of indis) {
    if (!seenPersons.has(indi.id)) {
      seenPersons.add(indi.id);
      personIds.push(indi.id);
    }

    const seenFamPointer = new Set<string>();
    for (const raw of indi.fams ?? []) {
      const pointer: FamPointerInput = typeof raw === 'string' ? { fam: raw } : raw;
      if (!seenFamPointer.has(pointer.fam)) {
        seenFamPointer.add(pointer.fam);
        const spouses = spousesByFam.get(pointer.fam) ?? [];
        spouses.push(indi.id);
        spousesByFam.set(pointer.fam, spouses);
      }
      const node = ensureUnion(pointer.fam);
      if (pointer.marr !== undefined && node.marr === undefined) {
        node.marr = pointer.marr;
      }
    }

    for (const famc of indi.famc ?? []) {
      const key = [indi.id, famc.fam, famc.pedi ?? '', famc.famcStat ?? ''].join('|');
      if (seenEdgeKeys.has(key)) {
        continue;
      }
      seenEdgeKeys.add(key);
      ensureUnion(famc.fam);
      const edge: ParentEdge = { child: indi.id, fam: famc.fam, parents: [] };
      if (famc.pedi !== undefined) {
        edge.pedi = famc.pedi;
      }
      if (famc.famcStat !== undefined) {
        edge.famcStat = famc.famcStat;
      }
      parentEdges.push(edge);
    }
  }

  for (const node of unions) {
    node.spouses = spousesByFam.get(node.fam) ?? [];
  }
  for (const edge of parentEdges) {
    edge.parents = spousesByFam.get(edge.fam) ?? [];
  }

  return { personIds, unions, parentEdges };
}
