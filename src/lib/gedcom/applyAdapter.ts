// Transactional Prisma adapter for applyImportPlan (v418 AC2).
//
// Wiring module: connects the pure ImportApplyIO interface
// (src/lib/gedcom/applyImportPlan.ts) to the database through Prisma
// TransactionClient. Each instance is bound to one transaction and one
// tree: applyImportPlan receives this io so that every member + relation
// write happens ATOMICALLY: any error escaping the adapter makes
// prisma.$transaction revert (roll back) all of it.
//
// PM DECISION on the NOT NULL columns (prisma/schema.prisma model
// FamilyMember: name String NOT NULL, birthDate String NOT NULL):
//   - name undefined  → fallback literal '(tanpa nama)' (persisted, must not change)
//   - birthDate undefined → empty string ''
//
// v466 DECISION on the associations column (prisma/schema.prisma model
// FamilyMember: associations Json?, NULL = no associations):
//   - associations undefined: NULL column (INDI without a valid ASSO).
//   - associations array: written verbatim (ParsedAssociation from the
//     import capture: xref null for @VOID@, verbatim case-sensitive
//     role, phrase when present). Cast pattern from
//     src/lib/adapters/prisma.adapter.ts (as never).

import type { Prisma } from '../../../generated/prisma/client';
import type {
  CreateMemberInput,
  ImportApplyIO,
} from './applyImportPlan';

/**
 * Builds a pair of transaction-bound write callbacks (io) used by
 * applyImportPlan. tx is used for every write so that the whole import
 * stays inside a single database transaction.
 */
export function createPrismaApplyAdapter(
  tx: Prisma.TransactionClient,
  treeId: string,
): ImportApplyIO {
  return {
    treeId,
    async createMember(input: CreateMemberInput): Promise<string> {
      const created = await tx.familyMember.create({
        data: {
          treeId,
          name: input.name ?? '(tanpa nama)',
          gender: input.gender,
          // v262 SEX verbatim from the plan; undefined stays NULL.
          sexGed: input.sexGed ?? null,
          birthDate: input.birthDate ?? '',
          deathDate: input.deathDate ?? null,
          birthPlace: input.birthPlace ?? null,
          privacyStatus: input.privacyStatus ?? 'private',
          // GOAL v423 AC2 RESN verbatim (ADR 0014): undefined stays NULL.
          resnVerbatim: input.resnVerbatim ?? null,
          // v466 ASSO wiring: verbatim from the plan, undefined stays NULL.
          associations: input.associations as never,
        },
      });
      return created.id;
    },
    async createRelation(
      treeId: string,
      memberId: string,
      relatedId: string,
      type: 'spouse' | 'parent',
    ): Promise<string | void> {
      const created = await tx.familyRelationship.create({
        data: { treeId, memberId, relatedId, type },
      });
      return created.id;
    },
  };
}
