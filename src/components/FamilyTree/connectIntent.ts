import type { Connection } from '@xyflow/react';
import type { FamilyMember } from '../../types/family';

/**
 * BUG 1: makna garis hasil tarikan pengguna di canvas.
 *
 * Sebelumnya onConnect hanya memanggil addEdge pada state React Flow lokal,
 * sehingga garis yang digambar hilang pada recompute layout berikutnya
 * (setEdges(initialEdges)) dan tidak pernah sampai ke adapter. Modul ini
 * menerjemahkan handle → intent relasi murni (tanpa React) supaya bisa
 * diuji terpisah dan tidak menambah ekspor non-komponen di file komponen.
 */

/** Jenis relasi yang bisa lahir dari tarikan garis di canvas. */
export type ConnectIntentType = 'parent' | 'spouse' | 'sibling';

/** Hasil terjemahan handle → relasi. memberId = ortu untuk type parent. */
export interface ConnectIntent {
  memberId: string;
  relatedId: string;
  type: ConnectIntentType;
}

/**
 * Menerjemahkan satu Connection jadi intent relasi (pure, mudah diuji).
 *
 * Aturan (selaras layout TB top-down):
 * - handle bawah sumber -> sumber adalah ortu target
 * - handle atas sumber -> target adalah ortu sumber
 * - handle kiri/kanan -> pasangan (spouse)
 * - handle tidak dikenali (null, mis. node lama tanpa id) -> sumber ortu target
 */
export const resolveConnectIntent = (
  connection: Pick<Connection, 'source' | 'target' | 'sourceHandle'>
): ConnectIntent | null => {
  const { source, target, sourceHandle } = connection;
  if (!source || !target || source === target) return null;

  switch (sourceHandle) {
    case 'bottom':
      return { memberId: source, relatedId: target, type: 'parent' };
    case 'top':
      return { memberId: target, relatedId: source, type: 'parent' };
    case 'left':
    case 'right':
      return { memberId: source, relatedId: target, type: 'spouse' };
    default:
      return { memberId: source, relatedId: target, type: 'parent' };
  }
};

/**
 * Deteksi relasi yang sudah ada untuk pasangan yang sama (dedup BUG 1).
 * Patokannya sama dengan createFamilyEdgeSpecs(): spouseIds untuk edge
 * marriage, parentIds untuk edge parentChild, siblingIds/ortu bersama untuk
 * edge sibling. Tanpa cek ini, satu pasangan bisa punya dua edge marriage.
 */
export const hasExistingRelation = (
  membersById: Map<string, FamilyMember>,
  intent: ConnectIntent
): boolean => {
  const { memberId, relatedId, type } = intent;
  const member = membersById.get(memberId);
  const related = membersById.get(relatedId);
  if (!member || !related) return false;

  const isSpouseOf = (a: FamilyMember, b: FamilyMember): boolean =>
    (a.spouseIds ?? []).includes(b.id) || a.spouseId === b.id;

  switch (type) {
    case 'spouse':
      return isSpouseOf(member, related) || isSpouseOf(related, member);
    case 'parent':
      // Konvensi edge parentChild: memberId = ortu, relatedId = anak.
      return (related.parentIds ?? []).includes(memberId);
    case 'sibling': {
      if (
        (member.siblingIds ?? []).includes(relatedId) ||
        (related.siblingIds ?? []).includes(memberId)
      ) {
        return true;
      }
      const memberParents = new Set(member.parentIds ?? []);
      return (related.parentIds ?? []).some((parentId) => memberParents.has(parentId));
    }
    default:
      return false;
  }
};
