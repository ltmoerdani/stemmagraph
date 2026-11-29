// ===== Prisma Adapter =====
// Reference implementation using Prisma ORM. NOT wired into the factory:
// src/lib/adapters/index.ts selects mock / rest / supabase via
// VITE_DATA_ADAPTER, and no module imports this class. Keep it as a
// documented example of the Prisma query patterns (SQLite for local dev;
// PostgreSQL / MySQL by changing the provider in schema).
//
// Generated client path: ./generated/prisma

import bcrypt from 'bcryptjs';
import { PrismaClient } from '../../../generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import {
  DataAdapter,
  AuthSession,
  AuthCredentials,
  RegisterInput,
  FamilyTreeRecord,
  CreateTreeInput,
  FamilyMemberRecord,
  CreateMemberInput,
  MemberRelationship,
  AuthError,
} from './types';

// Server-side adapter: DATABASE_URL is read from the Node runtime. The app
// tsconfig uses DOM libs without Node globals, so declare the narrow shape we
// actually consume instead of pulling @types/node into the browser config.
declare const process: { env: Record<string, string | undefined> };

/**
 * Gender di DB adalah payload GEDCOM hasil migrasi v116 (M/F/X/U), lebih
 * luas dari union FamilyMemberRecord.gender ('male'|'female'|'other').
 * Adapter referensi ini meneruskan nilai tersimpan apa adanya (pass-through)
 * supaya nilai X/U tidak disamarkan menjadi 'other'; nilai verbatim yang
 * sama juga tersedia lewat sexGed. Kolom NULL dipetakan ke 'U' (unknown),
 * satu-satunya nilai GEDCOM yang tidak mengarang jenis kelamin.
 * Kontrak DB tidak diubah di sini.
 */
function genderFromDb(raw: string | null | undefined): FamilyMemberRecord['gender'] {
  return (raw ?? 'U') as FamilyMemberRecord['gender'];
}

/** Prisma menyimpan birthDate sebagai DateTime; record memakai YYYY-MM-DD. */
function birthDateFromDb(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export class PrismaAdapter implements DataAdapter {
  readonly name = 'prisma';
  readonly version = '1.0.0';
  readonly description = 'Prisma ORM adapter (SQLite / PostgreSQL / MySQL)';

  private prisma: PrismaClient;
  private currentUserId: string | null = null;

  constructor() {
    this.prisma = new PrismaClient({
      adapter: new PrismaBetterSqlite3({ url: process.env['DATABASE_URL'] || 'file:./prisma/dev.db' }),
    });
  }

  // ── Auth ────────────────────────────────────────────────

  async login({ email, password }: AuthCredentials): Promise<AuthSession> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AuthError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    // Password disimpan sebagai hash bcrypt oleh aplikasi; perbandingan
    // plaintext lama selalu gagal (dan membocorkan kebiasaan buruk).
    const passwordOk = await bcrypt.compare(password, user.password);
    if (!passwordOk) {
      throw new AuthError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    this.currentUserId = user.id;
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        familyName: user.familyName ?? undefined,
        avatar: user.avatar ?? undefined,
        createdAt: user.createdAt.toISOString(),
      },
      token: `prisma-session-${user.id}`,
    };
  }

  async register(input: RegisterInput): Promise<AuthSession> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AuthError('Email is already registered', 'EMAIL_EXISTS');
    }
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        // Hash bcrypt, sama dengan jalur produksi; tanpa ini login
        // (bcrypt.compare) tidak akan pernah cocok untuk akun baru.
        password: await bcrypt.hash(input.password, 10),
        name: input.name,
        familyName: input.familyName,
      },
    });
    this.currentUserId = user.id;
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        familyName: user.familyName ?? undefined,
        createdAt: user.createdAt.toISOString(),
      },
      token: `prisma-session-${user.id}`,
    };
  }

  async logout(): Promise<void> {
    this.currentUserId = null;
  }

  async getSession(): Promise<AuthSession | null> {
    if (!this.currentUserId) return null;
    const user = await this.prisma.user.findUnique({ where: { id: this.currentUserId } });
    if (!user) return null;
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        familyName: user.familyName ?? undefined,
        avatar: user.avatar ?? undefined,
        createdAt: user.createdAt.toISOString(),
      },
    };
  }

  async refreshSession(): Promise<AuthSession | null> {
    return this.getSession();
  }

  // ── Family Trees ────────────────────────────────────────

  async listTrees(): Promise<FamilyTreeRecord[]> {
    const trees = await this.prisma.familyTree.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return trees.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description ?? undefined,
      memberCount: t.memberCount,
      generationCount: t.generationCount,
      thumbnail: t.thumbnail ?? undefined,
      createdAt: t.createdAt.toISOString(),
      lastUpdated: t.updatedAt.toISOString(),
    }));
  }

  async getTree(id: string): Promise<FamilyTreeRecord | null> {
    const t = await this.prisma.familyTree.findUnique({ where: { id } });
    if (!t) return null;
    return {
      id: t.id,
      name: t.name,
      description: t.description ?? undefined,
      memberCount: t.memberCount,
      generationCount: t.generationCount,
      thumbnail: t.thumbnail ?? undefined,
      createdAt: t.createdAt.toISOString(),
      lastUpdated: t.updatedAt.toISOString(),
    };
  }

  async createTree(input: CreateTreeInput): Promise<FamilyTreeRecord> {
    const t = await this.prisma.familyTree.create({
      data: { name: input.name, description: input.description },
    });
    return {
      id: t.id,
      name: t.name,
      description: t.description ?? undefined,
      memberCount: t.memberCount,
      generationCount: t.generationCount,
      createdAt: t.createdAt.toISOString(),
      lastUpdated: t.updatedAt.toISOString(),
    };
  }

  async updateTree(id: string, data: Partial<FamilyTreeRecord>): Promise<FamilyTreeRecord> {
    const t = await this.prisma.familyTree.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        memberCount: data.memberCount,
        generationCount: data.generationCount,
      },
    });
    return {
      id: t.id,
      name: t.name,
      description: t.description ?? undefined,
      memberCount: t.memberCount,
      generationCount: t.generationCount,
      thumbnail: t.thumbnail ?? undefined,
      createdAt: t.createdAt.toISOString(),
      lastUpdated: t.updatedAt.toISOString(),
    };
  }

  async deleteTree(id: string): Promise<void> {
    await this.prisma.familyTree.delete({ where: { id } });
  }

  // ── Family Members ──────────────────────────────────────

  async listMembers(treeId: string): Promise<FamilyMemberRecord[]> {
    const members = await this.prisma.familyMember.findMany({
      where: { treeId },
      orderBy: { generation: 'asc' },
    });
    return members.map((m) => ({
      id: m.id,
      treeId: m.treeId,
      name: m.name,
      nickname: m.nickname ?? undefined,
      marga: m.marga ?? undefined,
      birthDate: birthDateFromDb(m.birthDate),
      deathDate: m.deathDate ?? undefined,
      birthDateGed: m.birthDateGed ?? undefined,
      deathDateGed: m.deathDateGed ?? undefined,
      birthPlace: m.birthPlace ?? undefined,
      currentLocation: m.currentLocation ?? undefined,
      profession: m.profession ?? undefined,
      education: m.education ?? undefined,
      gender: genderFromDb(m.gender),
      photoUrl: m.photoUrl ?? undefined,
      email: m.email ?? undefined,
      phone: m.phone ?? undefined,
      isAlive: m.isAlive,
      privacyStatus: (m.privacyStatus ?? undefined) as 'shared' | 'private' | undefined,
      associations: (m.associations ?? undefined) as unknown[] | undefined,
      generation: m.generation,
      maritalStatus: m.maritalStatus as 'single' | 'married' | 'divorced' | 'widowed',
      notes: m.notes ?? undefined,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    }));
  }

  async getMember(id: string): Promise<FamilyMemberRecord | null> {
    const m = await this.prisma.familyMember.findUnique({ where: { id } });
    if (!m) return null;
    return {
      id: m.id,
      treeId: m.treeId,
      name: m.name,
      nickname: m.nickname ?? undefined,
      marga: m.marga ?? undefined,
      birthDate: birthDateFromDb(m.birthDate),
      deathDate: m.deathDate ?? undefined,
      birthDateGed: m.birthDateGed ?? undefined,
      deathDateGed: m.deathDateGed ?? undefined,
      birthPlace: m.birthPlace ?? undefined,
      currentLocation: m.currentLocation ?? undefined,
      profession: m.profession ?? undefined,
      education: m.education ?? undefined,
      gender: genderFromDb(m.gender),
      photoUrl: m.photoUrl ?? undefined,
      email: m.email ?? undefined,
      phone: m.phone ?? undefined,
      isAlive: m.isAlive,
      privacyStatus: (m.privacyStatus ?? undefined) as 'shared' | 'private' | undefined,
      associations: (m.associations ?? undefined) as unknown[] | undefined,
      generation: m.generation,
      maritalStatus: m.maritalStatus as 'single' | 'married' | 'divorced' | 'widowed',
      notes: m.notes ?? undefined,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  async createMember(treeId: string, input: CreateMemberInput): Promise<FamilyMemberRecord> {
    const m = await this.prisma.familyMember.create({
      data: {
        treeId,
        name: input.name,
        nickname: input.nickname,
        marga: input.marga,
        gender: input.gender,
        birthDate: input.birthDate,
        birthPlace: input.birthPlace,
        isAlive: input.isAlive ?? true,
        deathDate: input.deathDate,
        generation: input.generation ?? 1,
        maritalStatus: input.maritalStatus ?? 'single',
        privacyStatus: input.privacyStatus ?? 'shared',
        associations: input.associations as never,
      },
    });

    // Update tree member count
    const count = await this.prisma.familyMember.count({ where: { treeId } });
    const generations = await this.prisma.familyMember.findMany({
      where: { treeId },
      select: { generation: true },
      distinct: ['generation'],
    });
    await this.prisma.familyTree.update({
      where: { id: treeId },
      data: { memberCount: count, generationCount: generations.length },
    });

    return {
      id: m.id,
      treeId: m.treeId,
      name: m.name,
      nickname: m.nickname ?? undefined,
      marga: m.marga ?? undefined,
      birthDate: birthDateFromDb(m.birthDate),
      deathDate: m.deathDate ?? undefined,
      birthDateGed: m.birthDateGed ?? undefined,
      deathDateGed: m.deathDateGed ?? undefined,
      birthPlace: m.birthPlace ?? undefined,
      currentLocation: m.currentLocation ?? undefined,
      profession: m.profession ?? undefined,
      education: m.education ?? undefined,
      gender: genderFromDb(m.gender),
      photoUrl: m.photoUrl ?? undefined,
      email: m.email ?? undefined,
      phone: m.phone ?? undefined,
      isAlive: m.isAlive,
      privacyStatus: (m.privacyStatus ?? undefined) as 'shared' | 'private' | undefined,
      associations: (m.associations ?? undefined) as unknown[] | undefined,
      generation: m.generation,
      maritalStatus: m.maritalStatus as 'single' | 'married' | 'divorced' | 'widowed',
      notes: m.notes ?? undefined,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  async updateMember(id: string, data: Partial<FamilyMemberRecord>): Promise<FamilyMemberRecord> {
    const m = await this.prisma.familyMember.update({
      where: { id },
      data: {
        name: data.name,
        nickname: data.nickname,
        marga: data.marga,
        birthDate: data.birthDate,
        deathDate: data.deathDate,
        birthPlace: data.birthPlace,
        currentLocation: data.currentLocation,
        profession: data.profession,
        education: data.education,
        gender: data.gender,
        photoUrl: data.photoUrl,
        email: data.email,
        phone: data.phone,
        isAlive: data.isAlive,
        privacyStatus: data.privacyStatus,
        generation: data.generation,
        maritalStatus: data.maritalStatus,
        notes: data.notes,
      },
    });
    return {
      id: m.id,
      treeId: m.treeId,
      name: m.name,
      nickname: m.nickname ?? undefined,
      marga: m.marga ?? undefined,
      birthDate: birthDateFromDb(m.birthDate),
      deathDate: m.deathDate ?? undefined,
      birthDateGed: m.birthDateGed ?? undefined,
      deathDateGed: m.deathDateGed ?? undefined,
      birthPlace: m.birthPlace ?? undefined,
      currentLocation: m.currentLocation ?? undefined,
      profession: m.profession ?? undefined,
      education: m.education ?? undefined,
      gender: genderFromDb(m.gender),
      photoUrl: m.photoUrl ?? undefined,
      email: m.email ?? undefined,
      phone: m.phone ?? undefined,
      isAlive: m.isAlive,
      privacyStatus: (m.privacyStatus ?? undefined) as 'shared' | 'private' | undefined,
      associations: (m.associations ?? undefined) as unknown[] | undefined,
      generation: m.generation,
      maritalStatus: m.maritalStatus as 'single' | 'married' | 'divorced' | 'widowed',
      notes: m.notes ?? undefined,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  async deleteMember(id: string): Promise<void> {
    await this.prisma.familyMember.delete({ where: { id } });
  }

  // ── Relationships ───────────────────────────────────────

  async listRelationships(treeId: string): Promise<MemberRelationship[]> {
    const rels = await this.prisma.familyRelationship.findMany({
      where: { treeId },
    });
    return rels.map((r) => ({
      id: r.id,
      treeId: r.treeId,
      memberId: r.memberId,
      relatedId: r.relatedId,
      type: r.type as MemberRelationship['type'],
    }));
  }

  async createRelationship(
    treeId: string,
    memberId: string,
    relatedId: string,
    type: MemberRelationship['type'],
  ): Promise<MemberRelationship> {
    const r = await this.prisma.familyRelationship.create({
      data: { treeId, memberId, relatedId, type },
    });
    return {
      id: r.id,
      treeId: r.treeId,
      memberId: r.memberId,
      relatedId: r.relatedId,
      type: r.type as MemberRelationship['type'],
    };
  }

  async deleteRelationship(id: string): Promise<void> {
    await this.prisma.familyRelationship.delete({ where: { id } });
  }
}
